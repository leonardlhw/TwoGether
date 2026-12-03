package app.twogether.items;

import app.twogether.common.Once;
import app.twogether.common.Times;
import app.twogether.live.LiveHub;
import app.twogether.push.PushService;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Monthly bills (rent, phone, Netflix…): on the bill's day each month the expense is added
 * for us, exactly once (even with both phones open), and the day before, its owner is reminded.
 * Runs every 10 minutes while the server is awake, and whenever the app opens Money.
 */
@RestController
public class Bills {

    private static final Logger log = LoggerFactory.getLogger(Bills.class);
    private static final ZoneId DEFAULT_ZONE = MemberZones.DEFAULT;

    private final ItemRepository items;
    private final Once once;
    private final LiveHub hub;
    private final PushService push;
    private final JsonMapper json;
    private final app.twogether.space.MemberRepository members;
    private final BudgetWatch budget;

    public Bills(ItemRepository items, Once once, LiveHub hub, PushService push, JsonMapper json,
            app.twogether.space.MemberRepository members, BudgetWatch budget) {
        this.members = members;
        this.budget = budget;
        this.items = items;
        this.once = once;
        this.hub = hub;
        this.push = push;
        this.json = json;
    }

    /** The app calls this when Money opens, so a bill due today appears straight away. */
    @PostMapping("/api/bills/run")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void runNow() {
        run(Instant.now());
    }

    @Scheduled(initialDelay = 90_000, fixedDelay = 600_000)
    public void tick() {
        try {
            run(Instant.now());
        } catch (RuntimeException e) {
            log.warn("Bills failed: {}", e.toString());
        }
    }

    public synchronized void run(Instant now) {
        Map<UUID, ZoneId> zones = new HashMap<>();
        for (Item p : items.allOfKindEverywhere("prefs")) {
            try {
                zones.put(p.ownerId(), ZoneId.of(json.readTree(p.data()).path("tz").asString("")));
            } catch (RuntimeException ignored) {
                // keep the default
            }
        }
        java.util.Set<String> changed = new java.util.HashSet<>();
        for (Item bill : items.allOfKindEverywhere("bill")) {
            JsonNode b = json.readTree(bill.data());
            if (!b.path("active").asBoolean(true)) {
                continue;
            }
            LocalDate today = now.atZone(zones.getOrDefault(bill.ownerId(), DEFAULT_ZONE)).toLocalDate();
            long amount = b.path("amount").asLong(0);
            if (amount <= 0) {
                continue;
            }
            if ("weekly".equals(b.path("repeat").asString("monthly"))) {
                weekly(bill, b, today, changed);
            } else {
                monthly(bill, b, today, changed);
            }
        }
        for (String key : changed) {
            String[] parts = key.split("\\|");
            hub.changed(UUID.fromString(parts[0]), parts[1]);
        }
    }

    private static boolean isIncome(JsonNode b) {
        return "income".equals(b.path("type").asString("expense"));
    }

    /** Every week on the chosen days (every day, weekdays, weekends, Sundays…). Catches up on the last 2 weeks. */
    private void weekly(Item bill, JsonNode b, LocalDate today, java.util.Set<String> changed) {
        java.util.Set<Integer> days = new java.util.HashSet<>();
        b.path("weekdays").forEach(d -> days.add(d.asInt()));
        if (days.isEmpty()) {
            return;
        }
        LocalDate first = today.minusDays(14);
        String start = b.path("start").asString("");
        if (!start.isBlank()) {
            LocalDate s = LocalDate.parse(start);
            if (s.isAfter(first)) {
                first = s;
            }
        }
        for (LocalDate d = first; !d.isAfter(today); d = d.plusDays(1)) {
            if (days.contains(d.getDayOfWeek().getValue() % 7) && once.claim("bill:" + bill.id() + ":" + d)) {
                add(bill, b, d, today, changed);
                // Once a week: say so. Every day or every weekday would be too many notifications.
                if (days.size() == 1) {
                    notifyAdded(bill, b, d, today);
                }
            }
        }
    }

    /** Every month on its day (short months use their last day); spending is reminded the day before. */
    private void monthly(Item bill, JsonNode b, LocalDate today, java.util.Set<String> changed) {
        YearMonth month = YearMonth.from(today);
        int day = Math.max(1, Math.min(b.path("day").asInt(1), month.lengthOfMonth()));
        LocalDate due = month.atDay(day);
        // "from": the first month to add (so a bill created after its day starts next month).
        String from = b.path("from").asString("");
        boolean started = from.isBlank() || month.compareTo(YearMonth.parse(from)) >= 0;
        if (started && !today.isBefore(due) && once.claim("bill:" + bill.id() + ":" + month)) {
            add(bill, b, due, today, changed);
            notifyAdded(bill, b, due, today);
        }
        if (isIncome(b)) {
            return;
        }
        LocalDate next = today.isBefore(due) ? due : YearMonth.from(today).plusMonths(1).atDay(Math.min(b.path("day").asInt(1), YearMonth.from(today).plusMonths(1).lengthOfMonth()));
        if (today.plusDays(1).equals(next) && once.claim("billdue:" + bill.id() + ":" + YearMonth.from(next))) {
            String name = b.path("name").asString("Bill");
            String money = String.format("%.2f", b.path("amount").asLong(0) / 100.0);
            push.notify(bill.ownerId(), new PushService.Message(
                    "🔁 " + name + " is due tomorrow", money + " will be added to Money.",
                    "🔁 " + name + " 明天到期", money + " 会自动记入「钱」。", "bill"));
        }
    }

    /** Adds one spending or income record for `date`. */
    private void add(Item bill, JsonNode b, LocalDate date, LocalDate today, java.util.Set<String> changed) {
        boolean income = isIncome(b);
        ObjectNode e = json.createObjectNode();
        e.put("amount", b.path("amount").asLong(0));
        e.put("note", b.path("name").asString(income ? "Income" : "Bill"));
        e.put("category", b.path("category").asString(income ? "Salary" : "Home"));
        if (!income) {
            e.put("paidBy", b.path("paidBy").asString(bill.ownerId().toString()));
            e.put("split", b.path("split").asString("equal"));
        }
        e.put("date", date.toString());
        e.put("billId", bill.id().toString());
        if (!b.path("accountId").asString("").isBlank()) {
            e.put("accountId", b.path("accountId").asString(""));
        }
        var at = Times.now();
        String kind = income ? "income" : "expense";
        items.insert(new Item(UUID.randomUUID(), kind, bill.ownerId(), bill.visibility(), json.writeValueAsString(e), at, at));
        changed.add(bill.spaceId() + "|" + kind);
        if (!income && bill.isShared()) {
            budget.check(bill.spaceId(), YearMonth.from(date).toString());
        }
    }

    private void notifyAdded(Item bill, JsonNode b, LocalDate date, LocalDate today) {
        String name = b.path("name").asString("Bill");
        String money = String.format("%.2f", b.path("amount").asLong(0) / 100.0);
        boolean onTheDay = date.equals(today);
        if (isIncome(b)) {
            PushService.Message m = new PushService.Message("💰 " + name + " was added to income", money + (onTheDay ? "" : " for " + date) + ".",
                    "💰 " + name + " 已记入收入", money + (onTheDay ? "" : "（" + date + "）") + "。", "bill");
            push.notify(bill.ownerId(), m);
            return;
        }
        PushService.Message m = onTheDay
                ? new PushService.Message("🔁 " + name + " is due today", money + " was added to Money.",
                        "🔁 " + name + " 今天到期", money + " 已记入「钱」。", "bill")
                : new PushService.Message("🔁 " + name + " was added to Money", money + " for " + date + ".",
                        "🔁 " + name + " 已记入「钱」", money + "（" + date + "）。", "bill");
        // To both of us for a shared bill, else just its owner.
        if (bill.isShared()) {
            members.inSpace(bill.spaceId()).forEach(mem -> push.notify(mem.id(), m));
        } else {
            push.notify(bill.ownerId(), m);
        }
    }
}
