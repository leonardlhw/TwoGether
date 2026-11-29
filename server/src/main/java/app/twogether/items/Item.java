package app.twogether.items;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonRawValue;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * One record in our space. `data` is stored and sent as raw JSON, so new kinds of records
 * (expenses, goals, food places) need no database changes.
 */
public record Item(
        UUID id,
        String kind,
        @JsonProperty("owner") UUID ownerId,
        String visibility,
        @JsonRawValue String data,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {

    public static final String SHARED = "shared";
    public static final String PRIVATE = "private";

    @JsonIgnore
    public boolean isShared() {
        return SHARED.equals(visibility);
    }

    /** Shared items belong to both of us; private ones only to their owner. */
    public boolean visibleTo(UUID member) {
        return isShared() || ownerId.equals(member);
    }
}
