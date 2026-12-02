package app.twogether.items;

import app.twogether.common.Times;
import app.twogether.live.LiveHub;
import app.twogether.push.Notifier;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Letters written ahead of time ("letter_auto", private to the writer until sent) that go out by
 * themselves when the partner does something: taps Thinking of you, sends the daily love, a hug or
 * a kiss, logs a rough/low mood, says LET'S GO to a "Can I?", does a chore, goes to bed, or comes
 * back after 3+ days away. Once, or every time (at most once every 6 hours).
 */
@Service
public class AutoLetters {

    public static final String KIND = "letter_auto";
    /** "Every time": still not twice within this, so a burst of kisses doesn't send a pile of letters. */
    private static final Duration GAP = Duration.ofMinutes(30);

    private final ItemRepository items;
    private final JsonMapper json;
    private final LiveHub hub;
    private final Notifier notifier;
    private final org.springframework.jdbc.core.simple.JdbcClient jdbc;
    /** Away this long, then back: "welcome back" letters. */
    static final Duration AWAY = Duration.ofDays(3);

    public AutoLetters(ItemRepository items, JsonMapper json, LiveHub hub, Notifier notifier, org.springframework.jdbc.core.simple.JdbcClient jdbc) {
        this.jdbc = jdbc;
        this.items = items;
        this.json = json;
        this.hub = hub;
        this.notifier = notifier;
    }

    /** Who did what, for automatic letters. */
    record Moment(String trigger, UUID actor) {}

    /** What kind of moment this new item is, and whose (null: none). */
    Moment momentOf(Item item) {
        if (!item.isShared()) {
            return null;
        }
        JsonNode d = json.readTree(item.data());
        UUID owner = item.ownerId();
        String trigger = switch (item.kind()) {
            case "nudge" -> d.path("thinking").asBoolean(false) ? "thinking" : null;
            case "love_tap" -> "love";
            case "chat" -> switch (d.path("avatar").path("action").asString("")) {
                case "hug" -> "hug";
                case "kiss" -> "kiss";
                default -> null;
            };
            case "mood" -> d.path("level").asInt(3) <= 2 ? "sad" : null;
            case "sleep" -> d.path("end").isNull() || d.path("end").asString("").isBlank() ? "bedtime" : null;
            case "chore_done" -> d.path("bonus").asBoolean(false) ? null : "chore";
            // Her period just started (logged as ongoing, not an earlier one added afterwards).
            case "period" -> d.path("end").isNull() && startedLately(d.path("start").asString("")) ? "period" : null;
            default -> null;
        };
        if (trigger == null) {
            return null;
        }
        // A chore counts for whoever did it (I can tick "Sam did it"); done together counts for nobody.
        if ("chore".equals(trigger)) {
            String by = d.path("by").asString("");
            if ("both".equals(by)) {
                return null;
            }
            try {
                return new Moment(trigger, by.isBlank() ? owner : UUID.fromString(by));
            } catch (IllegalArgumentException e) {
                return null;
            }
        }
        // A period logged by the partner for her still counts as hers.
        if ("period".equals(trigger) && !d.path("who").asString("").isBlank()) {
            try {
                return new Moment(trigger, UUID.fromString(d.path("who").asString()));
            } catch (IllegalArgumentException e) {
                return null;
            }
        }
        return new Moment(trigger, owner);
    }

    /** A period start within the last two days (not an old one added afterwards). */
    static boolean startedLately(String start) {
        try {
            LocalDate day = LocalDate.parse(start);
            LocalDate today = LocalDate.now(ZoneId.of("UTC"));
            return !day.isBefore(today.minusDays(2)) && !day.isAfter(today.plusDays(1));
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** Kept for the tests and older callers: just the kind of moment. */
    String triggerOf(Item item) {
        Moment m = momentOf(item);
        return m == null ? null : m.trigger();
    }

    /** Someone did something: send any letter their partner prepared for that moment. */
    public void onCreated(Item item) {
        Moment m = momentOf(item);
        if (m != null && item.spaceId() != null) {
            fire(item.spaceId(), m.actor(), m.trigger());
        }
    }

    /** A change: "Can I?" answered LET'S GO by the person asked (not "silence means yes"). */
    public void onUpdated(Item before, Item after, UUID by) {
        if (!"ask".equals(after.kind()) || after.spaceId() == null || by == null) {
            return;
        }
        JsonNode old = json.readTree(before.data());
        JsonNode now = json.readTree(after.data());
        boolean saidYes = "yes".equals(now.path("answer").asString("")) && !"yes".equals(old.path("answer").asString(""))
                && !now.path("auto").asBoolean(false);
        if (saidYes) {
            fire(after.spaceId(), by, "yes");
        }
    }

    /** Sends every letter in `space` written for `actor` that this moment (`trigger`) unlocks. */
    public synchronized void fire(UUID space, UUID by, String trigger) {
        Instant now = Instant.now();
        for (Item template : items.allOfKindEverywhere(KIND)) {
            if (!space.equals(template.spaceId()) || template.ownerId().equals(by)) {
                continue;
            }
            JsonNode t = json.readTree(template.data());
            if (!by.toString().equals(t.path("to").asString("")) || !trigger.equals(t.path("trigger").asString(""))) {
                continue;
            }
            // How often: "once", "daily" (once a day, the reader's day) or "every" time (older ones: the `once` flag).
            String repeat = t.path("repeat").asString(t.path("once").asBoolean(true) ? "once" : "every");
            int sent = t.path("sentCount").asInt(0);
            if ("once".equals(repeat) && sent > 0) {
                continue;
            }
            String last = t.path("lastSentAt").asString("");
            if (!last.isBlank()) {
                try {
                    Instant lastAt = Instant.parse(last);
                    if ("daily".equals(repeat)) {
                        ZoneId zone = zoneOf(space, by);
                        if (LocalDate.ofInstant(lastAt, zone).equals(LocalDate.ofInstant(now, zone))) {
                            continue;
                        }
                    } else if (Duration.between(lastAt, now).compareTo(GAP) < 0) {
                        continue;
                    }
                } catch (RuntimeException ignored) {
                    // send it
                }
            }
            // The real letter: from the writer, readable now.
            ObjectNode letter = json.createObjectNode();
            letter.put("to", by.toString());
            letter.put("title", t.path("title").asString(""));
            letter.put("body", t.path("body").asString(""));
            letter.put("openOn", LocalDate.now(zoneOf(space, by)).toString());
            letter.put("openAt", "");
            letter.put("auto", trigger);
            letter.put("fromAuto", template.id().toString());
            if (t.has("photoIds")) {
                letter.set("photoIds", t.get("photoIds"));
            }
            var at = Times.now();
            Item sentLetter = new Item(UUID.randomUUID(), Letters.KIND, template.ownerId(), Item.SHARED, letter.toString(), at, at, template.spaceId());
            items.insert(sentLetter);
            ObjectNode next = (ObjectNode) t.deepCopy();
            next.put("sentCount", sent + 1);
            next.put("lastSentAt", now.toString());
            items.update(template.id(), template.visibility(), next.toString(), at);
            hub.changed(template.spaceId(), Letters.KIND);
            hub.changed(template.spaceId(), KIND, template.ownerId());
            notifier.itemCreated(sentLetter);
        }
    }

    /**
     * The app was opened by `member`. Remembers when (at most every 10 minutes); if their last visit
     * was 3+ days ago, sends their "welcome back" letters.
     */
    public void seen(UUID member, UUID space, Instant now) {
        if (member == null || space == null) {
            return;
        }
        String key = "seen:" + member;
        Instant last = jdbc.sql("select setting_value from app_settings where setting_name = ?").param(key).query(String.class).optional()
                .map(v -> {
                    try {
                        return Instant.parse(v);
                    } catch (RuntimeException e) {
                        return null;
                    }
                })
                .orElse(null);
        if (last != null && Duration.between(last, now).compareTo(Duration.ofMinutes(10)) < 0) {
            return;
        }
        int changed = jdbc.sql("update app_settings set setting_value = ? where setting_name = ?").params(now.toString(), key).update();
        if (changed == 0) {
            try {
                jdbc.sql("insert into app_settings (setting_name, setting_value) values (?, ?)").params(key, now.toString()).update();
            } catch (RuntimeException e) {
                return; // the other phone just did it
            }
        }
        if (last != null && Duration.between(last, now).compareTo(AWAY) >= 0) {
            fire(space, member, "back");
        }
    }

    /** The reader's own "today" (their phone's time zone). */
    private ZoneId zoneOf(UUID space, UUID member) {
        return MemberZones.parse(items.allOfKind(space, "prefs").stream()
                .filter(p -> p.ownerId().equals(member)).findFirst().map(p -> json.readTree(p.data())).orElse(null));
    }
}
