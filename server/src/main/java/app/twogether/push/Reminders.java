package app.twogether.push;

import app.twogether.common.Once;
import app.twogether.items.Item;
import app.twogether.items.ItemRepository;
import app.twogether.space.Member;
import app.twogether.space.MemberRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Timed reminders: an afternoon nudge to drink water, "you earned your reward" for habit jars, to-dos,
 * and "last month's recap is ready" at the start of each month.
 * Checked every 5 minutes while the server is awake (the free host sleeps when nobody uses the app,
 * so a reminder may wait until one of us opens it). Each reminder is sent at most once.
 */
@Component
public class Reminders {

    private static final Logger log = LoggerFactory.getLogger(Reminders.class);
    static final ZoneId DEFAULT_ZONE = app.twogether.items.MemberZones.DEFAULT;
    private static final int WATER_FROM_HOUR = 15;
    private static final int WATER_UNTIL_HOUR = 21;

    private final ItemRepository items;
    private final MemberRepository members;
    private final PushService push;
    private final Once once;
    private final JsonMapper json;
    private final Notifier notifier;
    private final app.twogether.live.LiveHub hub;
    private final app.twogether.items.AskActions askActions;

    public Reminders(ItemRepository items, MemberRepository members, PushService push, Once once, JsonMapper json, Notifier notifier,
            app.twogether.live.LiveHub hub, app.twogether.items.AskActions askActions) {
        this.askActions = askActions;
        this.notifier = notifier;
        this.hub = hub;
        this.items = items;
        this.members = members;
        this.push = push;
        this.once = once;
        this.json = json;
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 60_000)
    public void tick() {
        try {
            run(Instant.now());
        } catch (RuntimeException e) {
            log.warn("Reminders failed: {}", e.toString());
        }
    }

    public void run(Instant now) {
        Map<UUID, JsonNode> prefs = new HashMap<>();
        for (Item p : items.allOfKindEverywhere("prefs")) {
            prefs.put(p.ownerId(), json.readTree(p.data()));
        }
        // Couple by couple: each only ever hears about their own space.
        Map<UUID, List<Member>> couples = new java.util.LinkedHashMap<>();
        for (Member m : members.findAll()) {
            couples.computeIfAbsent(m.spaceId(), k -> new java.util.ArrayList<>()).add(m);
        }
        for (Map.Entry<UUID, List<Member>> couple : couples.entrySet()) {
            UUID space = couple.getKey();
            List<Member> all = couple.getValue();
            for (Member m : all) {
                water(m, prefs.get(m.id()), now);
            }
            rewards(space, all, now);
            todos(space, all, prefs, now);
            for (Member m : all) {
                monthRecap(m, prefs.get(m.id()), now);
            }
            for (Member m : all) {
                closerCheckIn(m, all, prefs.get(m.id()), now);
            }
            for (Member m : all) {
                bedtime(m, prefs.get(m.id()), now);
            }
            periodHeadsUp(space, all, prefs, now);
            makeupFollowUp(space, all, prefs, now);
            silenceMeansYes(space, now);
            foodPlans(space, all, prefs, now);
            moneyPlans(space, prefs, now);
            cookTimers(space, all, now);
            pantryExpiring(space, all, prefs, now);
            defrost(space, all, prefs, now);
        }
    }

    /** When a planned meal's reminder goes out (local time): half an hour before the meal. No meal picked: 10 am. */
    static final Map<String, java.time.LocalTime> MEAL_REMINDER = Map.of(
            "breakfast", java.time.LocalTime.of(7, 30),
            "lunch", java.time.LocalTime.of(11, 30),
            "snack", java.time.LocalTime.of(15, 0),
            "dinner", java.time.LocalTime.of(17, 30),
            "supper", java.time.LocalTime.of(21, 30));
    static final java.time.LocalTime PLAN_DEFAULT = java.time.LocalTime.of(10, 0);

    /**
     * Plan to eat: on its day, a reminder to both of us before that meal ("🍲 Dinner plan: Nasi lemak ·
     * Village Park"). Once each, within 2 hours of its time, and never for a plan added after that time.
     */
    private void foodPlans(UUID space, List<Member> all, Map<UUID, JsonNode> prefs, Instant now) {
        for (Item plan : items.allOfKind(space, "food_plan")) {
            if (!plan.isShared()) {
                continue;
            }
            JsonNode d = json.readTree(plan.data());
            String day = d.path("day").asString("");
            if (day.isBlank() || d.path("done").asBoolean(false)) {
                continue;
            }
            String slot = d.path("slot").asString("");
            String[] meal = switch (slot) {
                case "breakfast" -> new String[] {"🍳", "Breakfast", "早餐"};
                case "lunch" -> new String[] {"🍱", "Lunch", "午餐"};
                case "dinner" -> new String[] {"🍲", "Dinner", "晚餐"};
                case "supper" -> new String[] {"🌙", "Supper", "宵夜"};
                case "snack" -> new String[] {"🧋", "Snack", "零食"};
                default -> new String[] {"🗓️", "Food", "吃饭"};
            };
            String what = d.path("what").asString("");
            String where = d.path("where").asString("");
            for (Member m : all) {
                Instant at;
                try {
                    at = LocalDate.parse(day).atTime(MEAL_REMINDER.getOrDefault(slot, PLAN_DEFAULT)).atZone(zoneOf(prefs.get(m.id()))).toInstant();
                } catch (RuntimeException e) {
                    continue;
                }
                if (now.isBefore(at) || Duration.between(at, now).toHours() >= 2 || plan.createdAt().toInstant().isAfter(at)) {
                    continue;
                }
                if (!once.claim("fp:" + plan.id() + ":" + m.id().toString().substring(0, 8))) {
                    continue;
                }
                push.notify(m.id(), new PushService.Message(
                        meal[0] + " " + meal[1] + " plan: " + what, where.isBlank() ? "From your Plan to eat 😋" : "📍 " + where + " · from your Plan to eat 😋",
                        meal[0] + " " + meal[2] + "计划：" + what, where.isBlank() ? "来自想吃清单 😋" : "📍 " + where + " · 来自想吃清单 😋", "food"));
            }
        }
    }

    /** Kitchen cooking timers: when one is up, both of us are told (once; skipped if over 10 minutes late). */
    private void cookTimers(UUID space, List<Member> all, Instant now) {
        for (Item timer : items.allOfKind(space, "cook_timer")) {
            JsonNode d = json.readTree(timer.data());
            Instant ends;
            try {
                ends = Instant.parse(d.path("endsAt").asString(""));
            } catch (RuntimeException e) {
                continue;
            }
            if (now.isBefore(ends)) {
                continue;
            }
            if (Duration.between(ends, now).toMinutes() >= 10) {
                // Long past: tidy it away.
                if (Duration.between(ends, now).toHours() >= 24) {
                    items.delete(timer.id());
                }
                continue;
            }
            if (!once.claim("ct:" + timer.id())) {
                continue;
            }
            String label = d.path("label").asString("");
            for (Member m : all) {
                push.notify(m.id(), new PushService.Message("⏰ Time's up!", label, "⏰ 时间到！", label, "food"));
            }
        }
    }

    /**
     * Kitchen: a dish on the menu needs something from the freezer, so remind the cook to take it out
     * in time: about 9 am for lunch, 3 pm for dinner, the evening before for breakfast (once).
     */
    private void defrost(UUID space, List<Member> all, Map<UUID, JsonNode> prefs, Instant now) {
        List<Item> freezer = new java.util.ArrayList<>();
        for (Item p : items.allOfKind(space, "pantry")) {
            JsonNode d = json.readTree(p.data());
            if ("freezer".equals(d.path("place").asString("")) && !d.path("out").asBoolean(false) && !d.path("ing").asString("").isBlank()) {
                freezer.add(p);
            }
        }
        if (freezer.isEmpty()) {
            return;
        }
        List<Item> menu = items.allOfKind(space, "menu");
        for (Member m : all) {
            ZonedDateTime local = now.atZone(zoneOf(prefs.get(m.id())));
            int hour = local.getHour();
            LocalDate today = local.toLocalDate();
            for (Item item : menu) {
                JsonNode d = json.readTree(item.data());
                if (d.path("done").asBoolean(false) || d.path("request").asBoolean(false)) {
                    continue;
                }
                String slot = d.path("slot").asString("");
                String day = d.path("day").asString("");
                boolean due = ("lunch".equals(slot) && day.equals(today.toString()) && hour >= 9 && hour < 11)
                        || ("dinner".equals(slot) && day.equals(today.toString()) && hour >= 15 && hour < 17)
                        || ("breakfast".equals(slot) && day.equals(today.plusDays(1).toString()) && hour >= 20 && hour < 22);
                if (!due) {
                    continue;
                }
                String cook = d.path("cook").asString("");
                if (!cook.isBlank() && !cook.equals(m.id().toString())) {
                    continue;
                }
                java.util.Set<String> ids = new java.util.HashSet<>();
                for (JsonNode ing : d.path("ings")) {
                    String id = ing.path("id").asString("");
                    if (!id.isBlank()) {
                        ids.add(id);
                    }
                }
                List<String> names = new java.util.ArrayList<>();
                for (Item p : freezer) {
                    JsonNode pd = json.readTree(p.data());
                    if (ids.contains(pd.path("ing").asString(""))) {
                        names.add(pd.path("name").asString(""));
                    }
                }
                if (names.isEmpty() || !once.claim("df:" + item.id() + ":" + m.id().toString().substring(0, 8))) {
                    continue;
                }
                String dish = d.path("dish").asString("");
                String when = switch (slot) {
                    case "lunch" -> "today's lunch";
                    case "breakfast" -> "tomorrow's breakfast";
                    default -> "tonight's dinner";
                };
                String whenZh = switch (slot) {
                    case "lunch" -> "今天午餐";
                    case "breakfast" -> "明天早餐";
                    default -> "今晚";
                };
                push.notify(m.id(), new PushService.Message(
                        "❄️ Take out the " + String.join(", ", names) + " to defrost", "For " + when + ": " + dish,
                        "❄️ 记得把" + String.join("、", names) + "拿出来解冻", whenZh + "要煮" + dish, "food"));
            }
        }
    }

    /**
     * Kitchen: things that expire today or tomorrow, once a day at 9 am each person's time, in one
     * message ("🥬 Use soon: Bean sprouts, Chicken").
     */
    private void pantryExpiring(UUID space, List<Member> all, Map<UUID, JsonNode> prefs, Instant now) {
        List<Item> pantry = items.allOfKind(space, "pantry");
        if (pantry.isEmpty()) {
            return;
        }
        for (Member m : all) {
            ZonedDateTime local = now.atZone(zoneOf(prefs.get(m.id())));
            if (local.getHour() < 9 || local.getHour() >= 12) {
                continue;
            }
            LocalDate today = local.toLocalDate();
            List<String> soon = new java.util.ArrayList<>();
            for (Item p : pantry) {
                JsonNode d = json.readTree(p.data());
                String expires = d.path("expires").asString("");
                if (expires.isBlank() || d.path("out").asBoolean(false)) {
                    continue;
                }
                try {
                    LocalDate e = LocalDate.parse(expires);
                    if (!e.isBefore(today) && !e.isAfter(today.plusDays(1))) {
                        soon.add(d.path("name").asString(""));
                    }
                } catch (RuntimeException e) {
                    // not a date
                }
            }
            if (soon.isEmpty() || !once.claim("px:" + m.id().toString().substring(0, 8) + ":" + today)) {
                continue;
            }
            String list = String.join(", ", soon.subList(0, Math.min(4, soon.size()))) + (soon.size() > 4 ? "…" : "");
            push.notify(m.id(), new PushService.Message("🥬 Use soon: " + list, "Open Kitchen for dishes that use them",
                    "🥬 快过期：" + String.join("、", soon.subList(0, Math.min(4, soon.size()))) + (soon.size() > 4 ? "…" : ""), "打开厨房看看可以煮什么", "food"));
        }
    }

    /** "Can I?" with "silence means yes": nobody answered in time, so it's a YES (once). */
    private void silenceMeansYes(UUID space, Instant now) {
        for (Item ask : items.allOfKind(space, "ask")) {
            JsonNode d = json.readTree(ask.data());
            String until = d.path("silenceYesAt").asString("");
            if (until.isBlank() || !d.path("answer").asString("").isBlank()) {
                continue;
            }
            try {
                if (now.isBefore(Instant.parse(until))) {
                    continue;
                }
            } catch (RuntimeException e) {
                continue;
            }
            if (!once.claim("askyes:" + ask.id())) {
                continue;
            }
            tools.jackson.databind.node.ObjectNode next = (tools.jackson.databind.node.ObjectNode) d.deepCopy();
            next.put("answer", "yes");
            next.put("auto", true);
            next.put("answeredAt", now.toString());
            var at = app.twogether.common.Times.now();
            Item after = new Item(ask.id(), ask.kind(), ask.ownerId(), ask.visibility(), next.toString(), ask.createdAt(), at, ask.spaceId());
            items.update(ask.id(), ask.visibility(), after.data(), at);
            hub.changed(space, "ask");
            notifier.itemUpdated(ask, after, null);
            askActions.onUpdated(ask, after);
        }
    }

    /** About a day after we made up (20 to 30 hours, between 9 am and 9 pm): "are we okay now?", once each. */
    private void makeupFollowUp(UUID space, List<Member> all, Map<UUID, JsonNode> prefs, Instant now) {
        for (Item talk : items.allOfKind(space, "makeup")) {
            JsonNode d = json.readTree(talk.data());
            String resolved = d.path("resolvedAt").asString("");
            if (!"resolved".equals(d.path("status").asString("")) || resolved.isBlank()) {
                continue;
            }
            Instant at;
            try {
                at = Instant.parse(resolved);
            } catch (RuntimeException e) {
                continue;
            }
            Duration since = Duration.between(at, now);
            if (since.toHours() < 20 || since.toHours() >= 30) {
                continue;
            }
            for (Member m : all) {
                int hour = now.atZone(zoneOf(prefs.get(m.id()))).getHour();
                if (hour < 9 || hour >= 21 || d.path("checkIn").has(m.id().toString())
                        || !once.claim("mkup:" + talk.id() + ":" + m.id().toString().substring(0, 8))) {
                    continue;
                }
                push.notify(m.id(), new PushService.Message("🕊️ Are you two okay now?", "A day after making up. Tap to check in 💕",
                        "🕊️ 你们现在还好吗？", "和好一天了，点进来说说感受 💕", "makeup"));
            }
        }
    }

    /**
     * My bedtime reminder (body_goal.bedtime, 'HH:MM'): within the hour after it, if I haven't said
     * good night yet, once a night.
     */
    private void bedtime(Member m, JsonNode prefs, Instant now) {
        JsonNode goal = items.allOfKind(m.spaceId(), "body_goal").stream()
                .filter(g -> g.ownerId().equals(m.id())).findFirst().map(g -> json.readTree(g.data())).orElse(null);
        String at = goal == null ? "" : goal.path("bedtime").asString("");
        if (!at.matches("\\d{2}:\\d{2}")) {
            return;
        }
        ZonedDateTime local = now.atZone(zoneOf(prefs));
        java.time.LocalTime bed = java.time.LocalTime.parse(at);
        // The night it belongs to: a bedtime after midnight still counts for the evening before.
        LocalDate night = local.getHour() < 12 ? local.toLocalDate().minusDays(1) : local.toLocalDate();
        ZonedDateTime due = (bed.getHour() < 12 ? night.plusDays(1) : night).atTime(bed).atZone(local.getZone());
        if (local.isBefore(due) || !local.isBefore(due.plusHours(1))) {
            return;
        }
        boolean asleep = items.allOfKind(m.spaceId(), "sleep").stream()
                .filter(s -> s.ownerId().equals(m.id()))
                .anyMatch(s -> s.createdAt().toInstant().isAfter(now.minus(Duration.ofHours(6))));
        if (asleep || !once.claim("bedtime:" + m.id() + ":" + night)) {
            return;
        }
        push.notify(m.id(), new PushService.Message("🌙 Time for bed", "It's " + at + ". Tap Good night when you sleep 😴",
                "🌙 该睡觉啦", "已经 " + at + " 了，睡前点一下「晚安」😴", "sleep"));
    }

    /**
     * Period tracking: the day before the next one is likely (from the average of past cycles),
     * a gentle note to the partner (only for periods shared with them) and to the person themself.
     * Sent from 9 am their time, once per predicted day.
     */
    private void periodHeadsUp(UUID space, List<Member> all, Map<UUID, JsonNode> prefs, Instant now) {
        List<Item> periods = items.allOfKind(space, "period");
        for (Member m : all) {
            List<LocalDate> starts = periods.stream().filter(p -> p.ownerId().equals(m.id()))
                    .map(p -> json.readTree(p.data()).path("start").asString(""))
                    .filter(d -> d.matches("\\d{4}-\\d{2}-\\d{2}")).map(LocalDate::parse).sorted().toList();
            if (starts.isEmpty()) {
                continue;
            }
            boolean shared = periods.stream().filter(p -> p.ownerId().equals(m.id())).max(java.util.Comparator.comparing(Item::createdAt))
                    .map(Item::isShared).orElse(false);
            List<Long> gaps = new java.util.ArrayList<>();
            for (int i = 1; i < starts.size(); i++) {
                long gap = java.time.temporal.ChronoUnit.DAYS.between(starts.get(i - 1), starts.get(i));
                if (gap >= 15 && gap <= 60) {
                    gaps.add(gap);
                }
            }
            List<Long> recent = gaps.subList(Math.max(0, gaps.size() - 6), gaps.size());
            long cycle = recent.isEmpty() ? 28 : Math.round(recent.stream().mapToLong(Long::longValue).average().orElse(28));
            LocalDate next = starts.get(starts.size() - 1).plusDays(cycle);
            for (Member to : all) {
                if (!to.id().equals(m.id()) && !shared) {
                    continue;
                }
                ZonedDateTime local = now.atZone(zoneOf(prefs.get(to.id())));
                if (local.getHour() < 9 || !local.toLocalDate().plusDays(1).equals(next)
                        || !once.claim("period:" + m.id() + ":" + next + (to.id().equals(m.id()) ? ":me" : ":pa"))) {
                    continue;
                }
                if (to.id().equals(m.id())) {
                    push.notify(to.id(), new PushService.Message("🌸 Your period may start tomorrow", "Pads ready? Take it easy 💗",
                            "🌸 你的经期可能明天来", "准备好卫生用品，照顾好自己 💗", "period"));
                } else {
                    push.notify(to.id(), new PushService.Message("🌸 " + m.shortName() + "'s period may start tomorrow", "Be extra gentle and sweet 💗",
                            "🌸 " + m.shortName() + " 的经期可能明天来", "多一点温柔和体贴 💗", "period"));
                }
            }
        }
    }

    /**
     * "Getting closer": when each part of the day opens (8 am, 12 pm, 6 pm my time) a reminder to
     * check in, and near its end (11 am, 5 pm, 10 pm) one more nudge if I still haven't.
     * Each once per window; off with prefs.closerReminder = false.
     */
    private void closerCheckIn(Member m, List<Member> all, JsonNode prefs, Instant now) {
        if (all.size() < 2 || (prefs != null && !prefs.path("closerReminder").asBoolean(true))) {
            return;
        }
        ZonedDateTime local = now.atZone(zoneOf(prefs));
        String[] when = switch (local.getHour()) {
            case 8, 9, 10 -> new String[] {"morning", "open"};
            case 11 -> new String[] {"morning", "last"};
            case 12, 13, 14 -> new String[] {"afternoon", "open"};
            case 17 -> new String[] {"afternoon", "last"};
            case 18, 19, 20 -> new String[] {"night", "open"};
            case 22, 23 -> new String[] {"night", "last"};
            default -> null;
        };
        if (when == null) {
            return;
        }
        String slot = when[0];
        boolean opening = "open".equals(when[1]);
        String day = local.toLocalDate().toString();
        boolean done = items.allOfKind(m.spaceId(), "daily_check").stream()
                .filter(c -> c.ownerId().equals(m.id()))
                .map(c -> json.readTree(c.data()))
                .anyMatch(d -> day.equals(d.path("day").asString("")) && slot.equals(d.path("slot").asString("")));
        String who = m.id().toString().substring(0, 8);
        if (done || !once.claim("close" + (opening ? "open:" : ":") + who + ":" + day + ":" + slot)) {
            return;
        }
        String partner = all.stream().filter(x -> !x.id().equals(m.id())).map(Member::shortName).findFirst().orElse("");
        String[] w = switch (slot) {
            case "afternoon" -> new String[] {"🌤️", "Afternoon", "下午"};
            case "night" -> new String[] {"🌙", "Night", "晚上"};
            default -> new String[] {"☀️", "Morning", "早上"};
        };
        if (opening) {
            push.notify(m.id(), new PushService.Message(
                    w[0] + " " + w[1] + " check-in is open", "Don't forget to check in. Every one brings you closer to " + partner + " 🌍",
                    w[0] + " " + w[2] + "打卡开始啦", "别忘了打卡，每一次都离 " + partner + " 更近一点 🌍", "closer"));
        } else {
            push.notify(m.id(), new PushService.Message(
                    w[0] + " Last call: " + w[1].toLowerCase(java.util.Locale.ROOT) + " check-in", "Check in before it ends to get closer to " + partner + " 🌍",
                    w[0] + " " + w[2] + "打卡快结束啦", "趁还没结束快打卡，离 " + partner + " 更近一点 🌍", "closer"));
        }
    }

    /** Early in a new month (1st to 3rd, from 9 am my time): "last month's recap is ready", once per month. */
    private void monthRecap(Member m, JsonNode prefs, Instant now) {
        ZonedDateTime local = now.atZone(zoneOf(prefs));
        if (local.getDayOfMonth() > 3 || local.getHour() < 9) {
            return;
        }
        java.time.YearMonth last = java.time.YearMonth.from(local).minusMonths(1);
        if (!once.claim("recap:" + m.id().toString().substring(0, 8) + ":" + last)) {
            return;
        }
        String name = last.getMonth().getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.ENGLISH);
        push.notify(m.id(), new PushService.Message(
                "🎁 Our " + name + " together is ready",
                "Everything we did, ate and shared last month. Tap to look back 💕",
                "🎁 我们的" + last.getMonthValue() + "月回顾来啦",
                "上个月我们一起做的、吃的、分享的，都在这里 💕",
                "recap"));
    }

    /**
     * To-dos with a date: remind whoever it's for (or both of us) at its time, or 9 am without
     * one, in their own time zone. Once per person per due time; skipped if more than 6 hours late.
     */
    private void todos(UUID space, List<Member> all, Map<UUID, JsonNode> prefs, Instant now) {
        for (Item todo : items.allOfKind(space, "todo")) {
            JsonNode d = json.readTree(todo.data());
            String date = d.path("dueDate").asString("");
            if (date.isBlank() || d.path("done").asBoolean(false)) {
                continue;
            }
            String time = d.path("dueTime").asString("");
            String assignee = d.path("assignee").asString("both");
            List<Member> to = all.stream()
                    .filter(m -> todo.isShared() ? ("both".equals(assignee) || m.id().toString().equals(assignee)) : m.id().equals(todo.ownerId()))
                    .toList();
            String text = d.path("text").asString("");
            for (Member m : to) {
                Instant due;
                try {
                    due = java.time.LocalDateTime.parse(date + "T" + (time.isBlank() ? "09:00" : time)).atZone(zoneOf(prefs.get(m.id()))).toInstant();
                } catch (RuntimeException e) {
                    continue;
                }
                // Early reminders I asked for (1 hour, 30, 10, 5 minutes before), only with a time set and
                // only while it's still ahead: each once, in the 30 minutes after its moment.
                if (!time.isBlank() && now.isBefore(due)) {
                    for (JsonNode before : d.path("remindBefore")) {
                        int min = before.asInt(0);
                        if (min <= 0 || min > 24 * 60) {
                            continue;
                        }
                        Instant at = due.minus(Duration.ofMinutes(min));
                        if (now.isBefore(at) || Duration.between(at, now).toMinutes() >= 30) {
                            continue;
                        }
                        if (!once.claim("td:" + todo.id() + ":" + m.id().toString().substring(0, 4) + ":" + Integer.toHexString((date + time).hashCode()) + ":" + min)) {
                            continue;
                        }
                        String inEn = min >= 60 ? (min / 60) + (min >= 120 ? " hours" : " hour") : min + " min";
                        String inZh = min >= 60 ? (min / 60) + " 小时" : min + " 分钟";
                        push.notify(m.id(), new PushService.Message("⏰ In " + inEn + ": " + text, "At " + time + ".", "⏰ " + inZh + "后：" + text, time + " 开始。", "todo"));
                    }
                }
                if (now.isBefore(due) || Duration.between(due, now).toHours() >= 6) {
                    continue;
                }
                String key = "todo:" + todo.id() + ":" + m.id().toString().substring(0, 6) + ":" + Integer.toHexString((date + time).hashCode());
                if (!once.claim(key)) {
                    continue;
                }
                String when = time.isBlank() ? "today" : "now";
                push.notify(m.id(), new PushService.Message(
                        "⏰ " + text, "To-do due " + when + ". Tap to tick it off.",
                        "⏰ " + text, time.isBlank() ? "今天要完成的待办。" : "待办时间到了。", "todo"));
            }
        }
    }

    /**
     * Money I expect to collect or spend ("coming up" in Money): on its day at 9 am my time, a reminder
     * to me only. Once each; skipped if more than 12 hours late.
     */
    private void moneyPlans(UUID space, Map<UUID, JsonNode> prefs, Instant now) {
        for (Item plan : items.allOfKind(space, "money_plan")) {
            JsonNode d = json.readTree(plan.data());
            String date = d.path("due").asString("");
            if (date.isBlank()) {
                continue;
            }
            Instant due;
            try {
                due = LocalDate.parse(date).atTime(9, 0).atZone(zoneOf(prefs.get(plan.ownerId()))).toInstant();
            } catch (RuntimeException e) {
                continue;
            }
            if (now.isBefore(due) || Duration.between(due, now).toHours() >= 12) {
                continue;
            }
            if (!once.claim("mp:" + plan.id() + ":" + date)) {
                continue;
            }
            boolean in = "in".equals(d.path("type").asString(""));
            String note = d.path("note").asString("");
            String amount = d.path("amount").isNumber()
                    ? (d.path("approx").asBoolean(false) ? "~" : "") + String.format(java.util.Locale.ROOT, "%,.2f", d.path("amount").asLong() / 100.0)
                    : "";
            String tail = amount.isEmpty() ? "" : " · " + amount;
            push.notify(plan.ownerId(), new PushService.Message(
                    (in ? "📥 To collect today: " : "📤 To pay today: ") + note + tail,
                    in ? "Got it? Tap ✓ Got it in Money to add it to income." : "Paid? Tap ✓ Paid in Money to add it to spending.",
                    (in ? "📥 今天要收：" : "📤 今天要付：") + note + tail,
                    in ? "收到了吗？在钱里点 ✓ 收到 记入收入。" : "付了吗？在钱里点 ✓ 已付 记入支出。",
                    "money"));
        }
    }

    static ZoneId zoneOf(JsonNode prefs) {
        return app.twogether.items.MemberZones.parse(prefs);
    }

    /** Between 3 and 9 pm my time, if I'm under half my water goal today (and I use the water tracker). */
    private void water(Member m, JsonNode prefs, Instant now) {
        if (prefs != null && !prefs.path("waterReminder").asBoolean(true)) {
            return;
        }
        ZoneId zone = zoneOf(prefs);
        ZonedDateTime local = now.atZone(zone);
        if (local.getHour() < WATER_FROM_HOUR || local.getHour() >= WATER_UNTIL_HOUR) {
            return;
        }
        LocalDate today = local.toLocalDate();
        List<Item> mine = items.allOfKind(m.spaceId(), "water").stream().filter(w -> w.ownerId().equals(m.id())).toList();
        boolean usesTracker = mine.stream().anyMatch(w -> w.createdAt().toInstant().isAfter(now.minus(Duration.ofDays(7))));
        if (!usesTracker) {
            return;
        }
        int drunk = mine.stream()
                .filter(w -> w.createdAt().toInstant().atZone(zone).toLocalDate().equals(today))
                .mapToInt(w -> json.readTree(w.data()).path("ml").asInt(0))
                .sum();
        int goal = items.allOfKind(m.spaceId(), "body_goal").stream()
                .filter(g -> g.ownerId().equals(m.id()))
                .map(g -> json.readTree(g.data()).path("waterMl").asInt(2000))
                .findFirst()
                .orElse(2000);
        if (drunk * 2 >= goal || !once.claim("water:" + m.id() + ":" + today)) {
            return;
        }
        String litres = String.format("%.1f / %.1f", drunk / 1000.0, goal / 1000.0);
        push.notify(m.id(), new PushService.Message(
                "💧 Time for some water",
                litres + " L so far today. One glass now?",
                "💧 该喝水啦",
                "今天已喝 " + litres + " 升，现在来一杯吧？",
                "water"));
    }

    /** A habit jar whose clean streak reached its goal: tell both of us, once per streak. */
    private void rewards(UUID space, List<Member> all, Instant now) {
        List<Item> slips = items.allOfKind(space, "habit_slip");
        for (Item habit : items.allOfKind(space, "habit")) {
            if (!habit.isShared()) {
                continue;
            }
            JsonNode h = json.readTree(habit.data());
            String id = habit.id().toString();
            List<Item> mine = slips.stream().filter(s -> json.readTree(s.data()).path("habitId").asString("").equals(id)).toList();
            Instant resetAt = instant(h.path("resetAt").asString(""));
            Instant streakFrom = instant(h.path("rewardFrom").asString(""));
            for (Item s : mine) {
                if (s.createdAt().toInstant().isAfter(streakFrom)) {
                    streakFrom = s.createdAt().toInstant();
                }
            }
            long coins = mine.stream().filter(s -> s.createdAt().toInstant().isAfter(resetAt)).count();
            long cleanDays = Duration.between(streakFrom, now).toDays();
            int rewardDays = Math.max(1, h.path("rewardDays").asInt(7));
            if (coins >= h.path("limit").asInt(5) || cleanDays < rewardDays) {
                continue;
            }
            if (!once.claim("reward:" + id + ":" + Long.toHexString(streakFrom.getEpochSecond()))) {
                continue;
            }
            String who = nameOf(all, h.path("who").asString(""));
            String title = h.path("title").asString("");
            String reward = h.path("reward").asString("");
            var message = new PushService.Message(
                    "🎉 " + who + " earned a reward!",
                    rewardDays + " clean days of " + title + ". Reward: " + reward,
                    "🎉 " + who + " 赢得奖励啦！",
                    title + " 已坚持 " + rewardDays + " 天。奖励：" + reward,
                    "habit");
            all.forEach(m -> push.notify(m.id(), message));
        }
    }

    static String nameOf(List<Member> all, String id) {
        return all.stream().filter(m -> m.id().toString().equals(id)).map(Member::shortName).findFirst().orElse("");
    }

    private static Instant instant(String iso) {
        try {
            return Instant.parse(iso);
        } catch (RuntimeException e) {
            return Instant.EPOCH;
        }
    }
}
