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
    static final Set<String> KINDS = Set.of("food_plan");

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
                || !now.path("thenItemId").asString("").isBlank()) {
            return;
        }
        JsonNode then = now.path("then");
        String kind = then.path("kind").asString("");
        if (!KINDS.contains(kind) || !then.path("data").isObject()) {
            return;
        }
        ObjectNode data = ((ObjectNode) then.path("data")).deepCopy();
        data.put("fromAsk", current.id().toString());
        if ("food_plan".equals(kind)) {
            data.put("day", dayFor(data.path("when").asString(""), data.path("day").asString(""), current.spaceId(), current.ownerId()));
            data.put("done", false);
        }
        OffsetDateTime at = Times.now();
        Item added = new Item(UUID.randomUUID(), kind, current.ownerId(), Item.SHARED, data.toString(), at, at, current.spaceId());
        items.insert(added);
        ObjectNode next = ((ObjectNode) now).deepCopy();
        next.put("thenItemId", added.id().toString());
        items.update(current.id(), current.visibility(), next.toString(), at);
        hub.changed(current.spaceId(), kind);
        hub.changed(current.spaceId(), "ask");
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
