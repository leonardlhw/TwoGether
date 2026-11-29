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
 * Timed reminders: an afternoon nudge to drink water, and "you earned your reward" for habit jars.
 * Checked every 10 minutes while the server is awake (the free host sleeps when nobody uses the app,
 * so a reminder may wait until one of us opens it). Each reminder is sent at most once.
 */
@Component
public class Reminders {

    private static final Logger log = LoggerFactory.getLogger(Reminders.class);
    static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Kuala_Lumpur");
    private static final int WATER_FROM_HOUR = 15;
    private static final int WATER_UNTIL_HOUR = 21;

    private final ItemRepository items;
    private final MemberRepository members;
    private final PushService push;
    private final Once once;
    private final JsonMapper json;

    public Reminders(ItemRepository items, MemberRepository members, PushService push, Once once, JsonMapper json) {
        this.items = items;
        this.members = members;
        this.push = push;
        this.once = once;
        this.json = json;
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 600_000)
    public void tick() {
        try {
            run(Instant.now());
        } catch (RuntimeException e) {
            log.warn("Reminders failed: {}", e.toString());
        }
    }

    public void run(Instant now) {
        Map<UUID, JsonNode> prefs = new HashMap<>();
        for (Item p : items.allOfKind("prefs")) {
            prefs.put(p.ownerId(), json.readTree(p.data()));
        }
        List<Member> all = members.findAll();
        for (Member m : all) {
            water(m, prefs.get(m.id()), now);
        }
        rewards(all, now);
    }

    static ZoneId zoneOf(JsonNode prefs) {
        try {
            return prefs == null || prefs.path("tz").asString("").isBlank() ? DEFAULT_ZONE : ZoneId.of(prefs.path("tz").asString());
        } catch (RuntimeException e) {
            return DEFAULT_ZONE;
        }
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
        List<Item> mine = items.allOfKind("water").stream().filter(w -> w.ownerId().equals(m.id())).toList();
        boolean usesTracker = mine.stream().anyMatch(w -> w.createdAt().toInstant().isAfter(now.minus(Duration.ofDays(7))));
        if (!usesTracker) {
            return;
        }
        int drunk = mine.stream()
                .filter(w -> w.createdAt().toInstant().atZone(zone).toLocalDate().equals(today))
                .mapToInt(w -> json.readTree(w.data()).path("ml").asInt(0))
                .sum();
        int goal = items.allOfKind("body_goal").stream()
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
    private void rewards(List<Member> all, Instant now) {
        List<Item> slips = items.allOfKind("habit_slip");
        for (Item habit : items.allOfKind("habit")) {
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
        return all.stream().filter(m -> m.id().toString().equals(id)).map(Member::displayName).findFirst().orElse("");
    }

    private static Instant instant(String iso) {
        try {
            return Instant.parse(iso);
        } catch (RuntimeException e) {
            return Instant.EPOCH;
        }
    }
}
