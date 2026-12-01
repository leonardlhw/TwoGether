package app.twogether.items;

import com.fasterxml.jackson.annotation.JsonFormat;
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
        /* Always 3 digits after the second ("…15.870Z", not "…15.87Z"), so the app can sort these as text. */
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", timezone = "UTC") OffsetDateTime createdAt,
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", timezone = "UTC") OffsetDateTime updatedAt,
        /** The couple's space it belongs to (server side only; set from the owner's space when saved). */
        @JsonIgnore UUID spaceId) {

    /** A new item: its space comes from its owner when it's saved. */
    public Item(UUID id, String kind, UUID ownerId, String visibility, String data, OffsetDateTime createdAt, OffsetDateTime updatedAt) {
        this(id, kind, ownerId, visibility, data, createdAt, updatedAt, null);
    }

    public static final String SHARED = "shared";
    public static final String PRIVATE = "private";

    @JsonIgnore
    public boolean isShared() {
        return SHARED.equals(visibility);
    }

    /** Shared items belong to both of us (in our space); private ones only to their owner. */
    public boolean visibleTo(UUID member, UUID memberSpace) {
        return ownerId.equals(member) || (isShared() && spaceId != null && spaceId.equals(memberSpace));
    }
}
