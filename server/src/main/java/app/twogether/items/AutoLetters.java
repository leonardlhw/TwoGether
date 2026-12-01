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
 * themselves when the partner does something: taps Thinking of you, sends the daily love, sends a
 * hug, or logs a rough/low mood. Once, or every time (at most once every 6 hours).
 */
@Service
public class AutoLetters {

    public static final String KIND = "letter_auto";
    private static final Duration GAP = Duration.ofHours(6);
    private static final ZoneId ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    private final ItemRepository items;
    private final JsonMapper json;
    private final LiveHub hub;
    private final Notifier notifier;

    public AutoLetters(ItemRepository items, JsonMapper json, LiveHub hub, Notifier notifier) {
        this.items = items;
        this.json = json;
        this.hub = hub;
        this.notifier = notifier;
    }

    /** What kind of moment this new item is, for automatic letters (null: none). */
    String triggerOf(Item item) {
        if (!item.isShared()) {
            return null;
        }
        JsonNode d = json.readTree(item.data());
        return switch (item.kind()) {
            case "nudge" -> d.path("thinking").asBoolean(false) ? "thinking" : null;
            case "love_tap" -> "love";
            case "chat" -> "hug".equals(d.path("avatar").path("action").asString("")) ? "hug" : null;
            case "mood" -> d.path("level").asInt(3) <= 2 ? "sad" : null;
            default -> null;
        };
    }

    /** Someone did something: send any letter their partner prepared for that moment. */
    public synchronized void onCreated(Item item) {
        String trigger = triggerOf(item);
        if (trigger == null || item.spaceId() == null) {
            return;
        }
        UUID by = item.ownerId();
        Instant now = Instant.now();
        for (Item template : items.allOfKindEverywhere(KIND)) {
            if (!item.spaceId().equals(template.spaceId()) || template.ownerId().equals(by)) {
                continue;
            }
            JsonNode t = json.readTree(template.data());
            if (!by.toString().equals(t.path("to").asString("")) || !trigger.equals(t.path("trigger").asString(""))) {
                continue;
            }
            boolean once = t.path("once").asBoolean(true);
            int sent = t.path("sentCount").asInt(0);
            if (once && sent > 0) {
                continue;
            }
            String last = t.path("lastSentAt").asString("");
            if (!last.isBlank()) {
                try {
                    if (Duration.between(Instant.parse(last), now).compareTo(GAP) < 0) {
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
            letter.put("openOn", LocalDate.now(ZONE).toString());
            letter.put("openAt", "");
            letter.put("auto", trigger);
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
}
