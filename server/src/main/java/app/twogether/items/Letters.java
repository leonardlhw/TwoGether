package app.twogether.items;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Letters to open later ("letter" items: to, title, body, openAt). Until openAt, the person the
 * letter is for gets it without its body, so it cannot be read early, even through the API.
 */
public final class Letters {

    public static final String KIND = "letter";

    private Letters() {}

    public static List<Item> sealForReader(List<Item> items, UUID reader, JsonMapper json) {
        return items.stream().map(item -> sealForReader(item, reader, json)).toList();
    }

    public static Item sealForReader(Item item, UUID reader, JsonMapper json) {
        if (!KIND.equals(item.kind()) || item.ownerId().equals(reader)) {
            return item; // only letters, and the writer can always read their own
        }
        ObjectNode data = (ObjectNode) json.readTree(item.data());
        if (!isSealed(data.path("openAt").asString(""))) {
            return item;
        }
        data.putNull("body");
        data.remove("photoIds"); // photos and a voice note inside stay hidden too
        data.remove("audioId");
        data.put("sealed", true);
        return new Item(item.id(), item.kind(), item.ownerId(), item.visibility(), data.toString(), item.createdAt(),
                item.updatedAt(), item.spaceId());
    }

    public static boolean isSealedPublic(String openAt) {
        return isSealed(openAt);
    }

    static boolean isSealed(String openAt) {
        if (openAt.isBlank()) {
            return false;
        }
        try {
            return Instant.now().isBefore(Instant.parse(openAt));
        } catch (DateTimeParseException e) {
            return false;
        }
    }
}
