package app.twogether.items;

import app.twogether.common.Times;
import app.twogether.live.LiveHub;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * "Can I?" that does something once it's a YES: a request may carry `then` ({kind, data}), a record
 * to add for the asker when it's approved (by a tap or by "silence means yes"). Added once only:
 * the request remembers it in `thenItemId`.
 */
@Component
public class AskActions {

    /** What an approved request may add. */
    static final Set<String> KINDS = Set.of("food_plan", "expense", "shopping", "event", "status", "trip", "bucket", "wish", "todo", "countdown");
    /** At most this many records per request. */
    static final int MAX = 4;

    private final ItemRepository items;
    private final JsonMapper json;
    private final LiveHub hub;
    private final MemberZones zones;

    public AskActions(ItemRepository items, JsonMapper json, LiveHub hub, MemberZones zones) {
        this.items = items;
        this.json = json;
        this.hub = hub;
        this.zones = zones;
    }

    /** Call after an ask changed: if it just became a YES, add what it carries. */
    public synchronized void onUpdated(Item before, Item after) {
        if (!"ask".equals(after.kind()) || after.spaceId() == null) {
            return;
        }
        JsonNode old = json.readTree(before.data());
        // Read again: another path (tap vs. silence) may have added it a moment ago.
        Item current = items.findInSpace(after.id(), after.spaceId()).orElse(after);
        JsonNode now = json.readTree(current.data());
        if (!"yes".equals(now.path("answer").asString("")) || "yes".equals(old.path("answer").asString(""))
                || !now.path("thenItemId").asString("").isBlank() || now.path("thenItemIds").isArray()) {
            return;
        }
        // One action (`then`, older requests) or several (`thens`).
        java.util.List<JsonNode> actions = new java.util.ArrayList<>();
        if (now.path("then").isObject()) {
            actions.add(now.path("then"));
        }
        if (now.path("thens").isArray()) {
            now.path("thens").forEach(actions::add);
        }
        OffsetDateTime at = Times.now();
        tools.jackson.databind.node.ArrayNode ids = json.createArrayNode();
        java.util.Set<String> kinds = new java.util.HashSet<>();
        for (JsonNode then : actions.subList(0, Math.min(actions.size(), MAX))) {
            String kind = then.path("kind").asString("");
            if (!KINDS.contains(kind) || !then.path("data").isObject()) {
                continue;
            }
            ObjectNode data = prepare(kind, ((ObjectNode) then.path("data")).deepCopy(), current, at);
            if (data == null) {
                continue;
            }
            data.put("fromAsk", current.id().toString());
            Item added = new Item(UUID.randomUUID(), kind, current.ownerId(), Item.SHARED, data.toString(), at, at, current.spaceId());
            items.insert(added);
            ids.add(added.id().toString());
            kinds.add(kind);
        }
        if (ids.isEmpty()) {
            return;
        }
        ObjectNode next = ((ObjectNode) now).deepCopy();
        next.put("thenItemId", ids.get(0).asString());
        next.set("thenItemIds", ids);
        items.update(current.id(), current.visibility(), next.toString(), at);
        kinds.forEach(k -> hub.changed(current.spaceId(), k));
        hub.changed(current.spaceId(), "ask");
    }

    /** Fills in what depends on the moment it's approved (and the asker); null to skip it. */
    private ObjectNode prepare(String kind, ObjectNode data, Item ask, OffsetDateTime at) {
        String today = LocalDate.now(zones.of(ask.spaceId(), ask.ownerId())).toString();
        switch (kind) {
            case "food_plan" -> {
                data.put("day", dayFor(data.path("when").asString(""), data.path("day").asString(""), ask.spaceId(), ask.ownerId()));
                data.put("done", false);
            }
            case "status" -> {
                // "For 30 minutes" counts from the YES; a fixed end time that's already gone: skip it.
                int minutes = data.path("minutes").asInt(0);
                data.remove("minutes");
                if (minutes > 0) {
                    data.put("until", at.plusMinutes(Math.min(minutes, 24 * 60)).toInstant().toString());
                } else if (!data.path("until").asString("").isBlank()) {
                    try {
                        if (!java.time.Instant.parse(data.path("until").asString()).isAfter(at.toInstant())) {
                            return null;
                        }
                    } catch (RuntimeException e) {
                        return null;
                    }
                }
            }
            case "expense" -> {
                if (data.path("amount").asLong(0) <= 0) {
                    return null;
                }
                data.put("paidBy", ask.ownerId().toString());
                if (data.path("date").asString("").isBlank()) {
                    data.put("date", today);
                }
            }
            case "shopping", "todo" -> data.put("done", false);
            case "bucket" -> {
                data.put("done", false);
                data.putNull("doneOn");
                data.putNull("memoryId");
            }
            case "event", "countdown", "trip" -> {
                if (data.path("date").isMissingNode() && data.path("start").isMissingNode()) {
                    return null;
                }
            }
            default -> {
                // as asked
            }
        }
        return data;
    }

    /** "now / today / tomorrow / weekend" in the asker's own time zone; a picked date stays; "someday" has none. */
    String dayFor(String when, String picked, UUID space, UUID member) {
        LocalDate today = LocalDate.now(zones.of(space, member));
        return switch (when) {
            case "now", "later", "today" -> today.toString();
            case "tomorrow" -> today.plusDays(1).toString();
            case "weekend" -> today.getDayOfWeek() == DayOfWeek.SATURDAY || today.getDayOfWeek() == DayOfWeek.SUNDAY
                    ? today.toString() : today.with(TemporalAdjusters.next(DayOfWeek.SATURDAY)).toString();
            case "date" -> picked.matches("\\d{4}-\\d{2}-\\d{2}") ? picked : "";
            default -> "";
        };
    }
}
