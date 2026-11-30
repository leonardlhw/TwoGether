package app.twogether.items;

import app.twogether.common.ApiException;
import app.twogether.common.Times;
import app.twogether.chat.AiBot;
import app.twogether.live.LiveHub;
import app.twogether.push.Notifier;
import app.twogether.space.MemberRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Create, read, update and delete items. Private items are only ever visible to their owner. */
@RestController
@RequestMapping("/api/items")
public class ItemController {

    private static final Pattern KIND = Pattern.compile("[a-z_]{1,32}");
    private static final int MAX_DATA_CHARS = 20_000;
    private static final int MAX_LATEST = 500;

    public record CreateRequest(@NotBlank String kind, String visibility, JsonNode data) {}

    public record UpdateRequest(JsonNode data, String visibility) {}

    private final ItemRepository items;
    private final LiveHub hub;
    private final Notifier notifier;
    private final JsonMapper json;
    private final AiBot bot;
    private final MemberRepository members;

    public ItemController(ItemRepository items, LiveHub hub, Notifier notifier, JsonMapper json, AiBot bot, MemberRepository members) {
        this.members = members;
        this.items = items;
        this.hub = hub;
        this.notifier = notifier;
        this.json = json;
        this.bot = bot;
    }

    /** ?kind=mood for all, oldest first; add &latest=20 for the newest 20, newest first. */
    @GetMapping
    public List<Item> list(@RequestParam String kind, @RequestParam(required = false) Integer latest,
            @AuthenticationPrincipal UUID me) {
        checkKind(kind);
        if (latest == null) {
            return Letters.sealForReader(items.listVisible(kind, me), me, json);
        }
        if (latest < 1 || latest > MAX_LATEST) {
            throw ApiException.badRequest("latest must be between 1 and " + MAX_LATEST);
        }
        return Letters.sealForReader(items.latestVisible(kind, me, latest), me, json);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Item create(@Valid @RequestBody CreateRequest r, @AuthenticationPrincipal UUID me) {
        checkKind(r.kind());
        String visibility = visibility(r.visibility(), Item.SHARED);
        OffsetDateTime now = Times.now();
        Item item = new Item(UUID.randomUUID(), r.kind(), me, visibility, json(r.data()), now, now, members.spaceOf(me));
        items.insert(item);
        announce(item, item.isShared());
        notifier.itemCreated(item);
        if ("chat".equals(item.kind())) {
            bot.onChatMessage(item);
        }
        return item;
    }

    @PutMapping("/{id}")
    public Item update(@PathVariable UUID id, @RequestBody UpdateRequest r, @AuthenticationPrincipal UUID me) {
        Item old = visibleItem(id, me);
        if (Letters.KIND.equals(old.kind()) && !old.ownerId().equals(me)) {
            throw ApiException.forbidden("Only the person who wrote this letter can change it.");
        }
        String visibility = visibility(r.visibility(), old.visibility());
        if (!visibility.equals(old.visibility()) && !old.ownerId().equals(me)) {
            throw ApiException.forbidden("Only the person who added this can change who sees it.");
        }
        Item updated = new Item(id, old.kind(), old.ownerId(), visibility, json(r.data()), old.createdAt(), Times.now(), old.spaceId());
        items.update(id, updated.visibility(), updated.data(), updated.updatedAt());
        announce(old, old.isShared() || updated.isShared());
        notifier.itemUpdated(old, updated, me);
        return updated;
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @AuthenticationPrincipal UUID me) {
        Item item = visibleItem(id, me);
        items.delete(id);
        announce(item, item.isShared());
    }

    /** Shared changes go to both of us (in this space only); private ones only to their owner's devices. */
    private void announce(Item item, boolean shared) {
        hub.changed(item.spaceId(), item.kind(), shared ? null : item.ownerId());
    }

    /** Someone else's private item, or another couple's, answers "not found", so its existence is not revealed. */
    private Item visibleItem(UUID id, UUID me) {
        return items.findVisible(id, me).orElseThrow(() -> ApiException.notFound("That item does not exist."));
    }

    private static void checkKind(String kind) {
        if (kind == null || !KIND.matcher(kind).matches()) {
            throw ApiException.badRequest("kind must be 1 to 32 lowercase letters or underscores");
        }
    }

    private static String visibility(String requested, String fallback) {
        if (requested == null) {
            return fallback;
        }
        if (!requested.equals(Item.SHARED) && !requested.equals(Item.PRIVATE)) {
            throw ApiException.badRequest("visibility must be shared or private");
        }
        return requested;
    }

    private static String json(JsonNode data) {
        if (data == null || !data.isObject()) {
            throw ApiException.badRequest("data must be a JSON object");
        }
        String text = data.toString();
        if (text.length() > MAX_DATA_CHARS) {
            throw ApiException.badRequest("data is too large");
        }
        return text;
    }
}
