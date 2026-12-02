package app.twogether.items;

import java.time.ZoneId;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Each person's own time zone, so "today", "last night" and "3 pm" mean their day wherever they live.
 * The phone keeps it up to date in that person's prefs (`tz`); Malaysia until it has.
 */
@Component
public class MemberZones {

    public static final ZoneId DEFAULT = ZoneId.of("Asia/Kuala_Lumpur");

    private final ItemRepository items;
    private final JsonMapper json;

    public MemberZones(ItemRepository items, JsonMapper json) {
        this.items = items;
        this.json = json;
    }

    /** The zone named in someone's prefs, or Malaysia if it's missing or not a real zone. */
    public static ZoneId parse(JsonNode prefs) {
        String tz = prefs == null ? "" : prefs.path("tz").asString("");
        if (tz.isBlank()) {
            return DEFAULT;
        }
        try {
            return ZoneId.of(tz);
        } catch (RuntimeException e) {
            return DEFAULT;
        }
    }

    /** `member`'s time zone (they belong to `space`). */
    public ZoneId of(UUID space, UUID member) {
        return parse(items.allOfKind(space, "prefs").stream()
                .filter(p -> p.ownerId().equals(member))
                .findFirst()
                .map(p -> json.readTree(p.data()))
                .orElse(null));
    }
}
