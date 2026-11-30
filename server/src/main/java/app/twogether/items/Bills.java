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
    private static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Kuala_Lumpur");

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
        java.util.Set<UUID> added = new java.util.HashSet<>();
        for (Item bill : items.allOfKindEverywhere("bill")) {
            JsonNode b = json.readTree(bill.data());
            if (!b.path("active").asBoolean(true)) {
                continue;
            }
            LocalDate today = now.atZone(zones.getOrDefault(bill.ownerId(), DEFAULT_ZONE)).toLocalDate();
            YearMonth month = YearMonth.from(today);
            int day = Math.max(1, Math.min(b.path("day").asInt(1), month.lengthOfMonth()));
            LocalDate due = month.atDay(day);
            String name = b.path("name").asString("Bill");
            long amount = b.path("amount").asLong(0);

            // "from": the first month to add (so a bill created after its day starts next month).
            String from = b.path("from").asString("");
            boolean started = from.isBlank() || month.compareTo(YearMonth.parse(from)) >= 0;
            if (started && !today.isBefore(due) && amount > 0 && once.claim("bill:" + bill.id() + ":" + month)) {
                ObjectNode e = json.createObjectNode();
                e.put("amount", amount);
                e.put("note", name);
                e.put("category", b.path("category").asString("Home"));
                e.put("paidBy", b.path("paidBy").asString(bill.ownerId().toString()));
                e.put("split", b.path("split").asString("equal"));
                e.put("date", due.toString());
                e.put("billId", bill.id().toString());
                var at = Times.now();
                items.insert(new Item(UUID.randomUUID(), "expense", bill.ownerId(), bill.visibility(), json.writeValueAsString(e), at, at));
                added.add(bill.spaceId());
                // On the day: say it's been added (to both of us for a shared bill, else just its owner).
                String money = String.format("%.2f", amount / 100.0);
                boolean onTheDay = due.equals(today);
                PushService.Message paid = onTheDay
                        ? new PushService.Message("🔁 " + name + " is due today", money + " was added to Money.",
                                "🔁 " + name + " 今天到期", money + " 已记入「钱」。", "bill")
                        : new PushService.Message("🔁 " + name + " was added to Money", money + " for " + due + ".",
                                "🔁 " + name + " 已记入「钱」", money + "（" + due + "）。", "bill");
                if (bill.isShared()) {
                    members.inSpace(bill.spaceId()).forEach(m -> push.notify(m.id(), paid));
                    budget.check(bill.spaceId(), month.toString());
                } else {
                    push.notify(bill.ownerId(), paid);
                }
            }

            LocalDate next = today.isBefore(due) ? due : YearMonth.from(today).plusMonths(1).atDay(Math.min(b.path("day").asInt(1), YearMonth.from(today).plusMonths(1).lengthOfMonth()));
            if (today.plusDays(1).equals(next) && once.claim("billdue:" + bill.id() + ":" + YearMonth.from(next))) {
                String money = String.format("%.2f", amount / 100.0);
                push.notify(bill.ownerId(), new PushService.Message(
                        "🔁 " + name + " is due tomorrow", money + " will be added to Money.",
                        "🔁 " + name + " 明天到期", money + " 会自动记入「钱」。", "bill"));
            }
        }
        added.forEach(space -> hub.changed(space, "expense"));
    }
}
