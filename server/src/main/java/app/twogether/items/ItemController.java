package app.twogether.items;

import app.twogether.common.ApiException;
import app.twogether.common.Times;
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
    /** New items per person: far above real use, low enough that a script can't fill the free database. */
    private static final int WRITES_PER_MINUTE = 120;
    private static final int WRITES_PER_DAY = 5000;

    public record CreateRequest(@NotBlank String kind, String visibility, JsonNode data) {}

    public record UpdateRequest(JsonNode data, String visibility) {}

    /** One list the app wants: like GET /api/items?kind=…&latest=…, plus `since` = the newest `updatedAt` it already has. */
    public record Query(String kind, Integer latest, OffsetDateTime since, Boolean hashIds) {
        public Query(String kind, Integer latest, OffsetDateTime since) {
            this(kind, latest, since, null);
        }
    }

    public record QueryRequest(List<Query> queries) {}

    /**
     * Without `since`: `items` is the whole list and `ids` is null. With it: `ids` is the whole list's ids
     * in order, and `items` only holds the ones changed since then (the app already has the rest).
     */
    public record QueryResult(String kind, Integer latest, List<UUID> ids, List<Item> items, Integer count, String idsHash) {
        QueryResult(String kind, Integer latest, List<UUID> ids, List<Item> items) {
            this(kind, latest, ids, items, null, null);
        }
    }

    /**
     * A short fingerprint of a list's ids in order (FNV-1a, 32 bits, over "id,id,…"). The app works out
     * the same from its own copy; if they match it needs no id list (thousands of ids that don't compress).
     */
    static String idsHash(List<UUID> ids) {
        int h = 0x811c9dc5;
        boolean first = true;
        for (UUID id : ids) {
            if (!first) {
                h = (h ^ ',') * 0x01000193;
            }
            first = false;
            String s = id.toString();
            for (int i = 0; i < s.length(); i++) {
                h = (h ^ s.charAt(i)) * 0x01000193;
            }
        }
        return String.format("%08x", h);
    }

    public record QueryResponse(List<QueryResult> results) {}

    private static final int MAX_QUERIES = 60;
    /** Notifications are worked out after the reply is sent, so adding something never waits for them. */
    private final java.util.concurrent.ExecutorService background = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor();

    private final ItemRepository items;
    private final LiveHub hub;
    private final Notifier notifier;
    private final JsonMapper json;
    private final MemberRepository members;
    private final app.twogether.auth.AttemptLimiter limiter;
    private final BudgetWatch budget;
    private final AutoLetters autoLetters;
    private final AskActions askActions;

    public ItemController(ItemRepository items, LiveHub hub, Notifier notifier, JsonMapper json, MemberRepository members,
            app.twogether.auth.AttemptLimiter limiter, BudgetWatch budget, AutoLetters autoLetters, AskActions askActions) {
        this.askActions = askActions;
        this.autoLetters = autoLetters;
        this.budget = budget;
        this.limiter = limiter;
        this.members = members;
        this.items = items;
        this.hub = hub;
        this.notifier = notifier;
        this.json = json;
    }

    /**
     * ?kind=mood for all, oldest first; add &latest=20 for the newest 20, newest first; add
     * &beforeAt=…&beforeId=… (an item's createdAt and id) for the 20 just older than that one.
     */
    @GetMapping
    public List<Item> list(@RequestParam String kind, @RequestParam(required = false) Integer latest,
            @RequestParam(required = false) java.time.OffsetDateTime beforeAt, @RequestParam(required = false) UUID beforeId,
            @AuthenticationPrincipal UUID me) {
        checkKind(kind);
        if (latest == null) {
            return Letters.sealForReader(items.listVisible(kind, me), me, json);
        }
        if (latest < 1 || latest > MAX_LATEST) {
            throw ApiException.badRequest("latest must be between 1 and " + MAX_LATEST);
        }
        if (beforeAt != null && beforeId != null) {
            return Letters.sealForReader(items.latestVisibleBefore(kind, me, latest, beforeAt, beforeId), me, json);
        }
        return Letters.sealForReader(items.latestVisible(kind, me, latest), me, json);
    }

    /**
     * Many lists in one request (the app asks for everything a screen shows at once). Lists without
     * `latest` come from a single database query.
     */
    @PostMapping("/query")
    public QueryResponse query(@RequestBody QueryRequest r, @AuthenticationPrincipal UUID me) {
        List<Query> queries = r.queries() == null ? List.of() : r.queries();
        if (queries.size() > MAX_QUERIES) {
            throw ApiException.badRequest("Ask for at most " + MAX_QUERIES + " lists at once");
        }
        for (Query q : queries) {
            checkKind(q.kind());
            if (q.latest() != null && (q.latest() < 1 || q.latest() > MAX_LATEST)) {
                throw ApiException.badRequest("latest must be between 1 and " + MAX_LATEST);
            }
        }
        java.util.Set<String> allKinds = new java.util.LinkedHashSet<>();
        queries.stream().filter(q -> q.latest() == null).forEach(q -> allKinds.add(q.kind()));
        java.util.Map<String, List<Item>> byKind = new java.util.HashMap<>();
        if (!allKinds.isEmpty()) {
            // Lists the phone already has (`since`) only need what changed; others (and letters, which
            // open by themselves without changing) come whole. Still one database trip.
            java.util.Set<String> whole = new java.util.HashSet<>();
            OffsetDateTime oldest = null;
            for (Query q : queries) {
                if (q.latest() != null) {
                    continue;
                }
                if (q.since() == null || Letters.KIND.equals(q.kind())) {
                    whole.add(q.kind());
                } else if (oldest == null || q.since().isBefore(oldest)) {
                    oldest = q.since();
                }
            }
            List<Item> found = oldest == null ? items.listVisible(allKinds, me) : items.listVisibleChanged(allKinds, whole, oldest, me);
            for (Item item : found) {
                byKind.computeIfAbsent(item.kind(), k -> new java.util.ArrayList<>()).add(item);
            }
        }
        // The few "newest N" lists run side by side, each in its own database trip.
        java.util.Map<Query, java.util.concurrent.Future<List<Item>>> latest = new java.util.LinkedHashMap<>();
        for (Query q : queries) {
            if (q.latest() != null && !latest.containsKey(q)) {
                latest.put(q, background.submit(() -> items.latestVisible(q.kind(), me, q.latest())));
            }
        }
        List<QueryResult> results = new java.util.ArrayList<>();
        for (Query q : queries) {
            List<Item> list;
            try {
                list = q.latest() == null ? byKind.getOrDefault(q.kind(), List.of()) : latest.get(q).get();
            } catch (InterruptedException | java.util.concurrent.ExecutionException e) {
                throw new IllegalStateException("Could not load " + q.kind(), e);
            }
            list = Letters.sealForReader(list, me, json);
            // Letters open by themselves at their time, without changing: always send them whole.
            if (q.since() == null || Letters.KIND.equals(q.kind())) {
                results.add(new QueryResult(q.kind(), q.latest(), null, list));
            } else {
                List<UUID> ids = list.stream().map(Item::id).toList();
                List<Item> changed = list.stream().filter(i -> i.data() != null && !i.updatedAt().isBefore(q.since())).toList();
                // Newer apps check a fingerprint instead of getting every id (they ask again without it if it doesn't match).
                results.add(Boolean.TRUE.equals(q.hashIds())
                        ? new QueryResult(q.kind(), q.latest(), null, changed, ids.size(), idsHash(ids))
                        : new QueryResult(q.kind(), q.latest(), ids, changed));
            }
        }
        return new QueryResponse(results);
    }

    /**
     * A meal we logged (shared) also shows up in our chat, as a little card from whoever logged it.
     * No push for the card: the meal's own notification already says it.
     */
    private void shareMealInChat(Item meal) {
        if (!"meal_log".equals(meal.kind()) || !meal.isShared()) {
            return;
        }
        JsonNode m = json.readTree(meal.data());
        if (!m.path("chat").asBoolean(true)) {
            return; // "Also share in chat" was unticked
        }
        var card = json.createObjectNode();
        card.put("id", meal.id().toString());
        for (String f : new String[] {"date", "slot", "text", "who", "place", "time"}) {
            card.put(f, m.path(f).asString(""));
        }
        if (!m.path("photoId").asString("").isBlank()) {
            card.put("photoId", m.path("photoId").asString(""));
        }
        if (m.path("photoIds").isArray() && m.path("photoIds").size() > 1) {
            card.set("photoIds", m.path("photoIds"));
        }
        card.put("rating", m.path("rating").asInt(0));
        var chat = json.createObjectNode();
        chat.set("meal", card);
        OffsetDateTime now = Times.now();
        Item message = new Item(UUID.randomUUID(), "chat", meal.ownerId(), Item.SHARED, json.writeValueAsString(chat), now, now, meal.spaceId());
        items.insert(message);
        announce(message, true);
    }

    /** Shared spending changed: tell us if we just reached 80% of the budget, or went over. */
    private void watchBudget(Item item) {
        if (!"expense".equals(item.kind()) || !item.isShared()) {
            return;
        }
        String date = json.readTree(item.data()).path("date").asString("");
        if (date.length() >= 7) {
            later(() -> budget.check(item.spaceId(), date.substring(0, 7)));
        }
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Item create(@Valid @RequestBody CreateRequest r, @AuthenticationPrincipal UUID me) {
        checkKind(r.kind());
        limiter.take("write:" + me, WRITES_PER_MINUTE, java.time.Duration.ofMinutes(1), "Slow down a little and try again in a minute.");
        limiter.take("write-day:" + me, WRITES_PER_DAY, java.time.Duration.ofDays(1), "That's a lot for one day. Try again tomorrow.");
        if ("chat".equals(r.kind()) && r.data() instanceof tools.jackson.databind.node.ObjectNode d) {
            d.remove("bot"); // only the old @ai helper wrote these; nobody can post as it now
            // Sent again because the reply got lost on a shaky connection? Give back the saved one.
            String cid = d.path("cid").asString("");
            if (cid.matches("out-[a-z0-9-]{1,40}")) {
                var saved = items.recentChatWithCid(me, cid, Times.now().minusHours(1));
                if (saved.isPresent()) {
                    return saved.get();
                }
            } else {
                d.remove("cid");
            }
        }
        String visibility = visibility(r.visibility(), Item.SHARED);
        OffsetDateTime now = Times.now();
        Item item = new Item(UUID.randomUUID(), r.kind(), me, visibility, json(r.data()), now, now, members.spaceOf(me));
        items.insert(item);
        announce(item, item.isShared());
        shareMealInChat(item);
        later(() -> notifier.itemCreated(item));
        later(() -> autoLetters.onCreated(item));
        watchBudget(item);
        return item;
    }

    @PutMapping("/{id}")
    public Item update(@PathVariable UUID id, @RequestBody UpdateRequest r, @AuthenticationPrincipal UUID me) {
        Item old = visibleItem(id, me);
        if (Letters.KIND.equals(old.kind()) && !old.ownerId().equals(me)) {
            throw ApiException.forbidden("Only the person who wrote this letter can change it.");
        }
        if (Letters.KIND.equals(old.kind()) && letterOpened(old)) {
            throw ApiException.forbidden("This letter has been opened already, so it can't be changed.");
        }
        String visibility = visibility(r.visibility(), old.visibility());
        if (!visibility.equals(old.visibility()) && !old.ownerId().equals(me)) {
            throw ApiException.forbidden("Only the person who added this can change who sees it.");
        }
        Item updated = new Item(id, old.kind(), old.ownerId(), visibility, json(r.data()), old.createdAt(), Times.now(), old.spaceId());
        items.update(id, updated.visibility(), updated.data(), updated.updatedAt());
        announce(updated, old.isShared() || updated.isShared());
        later(() -> notifier.itemUpdated(old, updated, me));
        later(() -> autoLetters.onUpdated(old, updated, me));
        later(() -> askActions.onUpdated(old, updated));
        watchBudget(updated);
        return updated;
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @AuthenticationPrincipal UUID me) {
        Item item = visibleItem(id, me);
        if (Letters.KIND.equals(item.kind()) && (!item.ownerId().equals(me) || letterOpened(item))) {
            throw ApiException.forbidden(item.ownerId().equals(me)
                    ? "This letter has been opened already, so it can't be removed."
                    : "Only the person who wrote this letter can remove it.");
        }
        items.delete(id);
        hub.changed(item.spaceId(), item.kind(), item.isShared() ? null : item.ownerId()); // deleted: the app reloads
    }

    private boolean letterOpened(Item letter) {
        return !json.readTree(letter.data()).path("openedAt").asString("").isBlank();
    }

    private void later(Runnable work) {
        background.submit(() -> {
            try {
                work.run();
            } catch (RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(ItemController.class).warn("Could not send a notification", e);
            }
        });
    }

    /** Shared changes go to both of us (in this space only); private ones only to their owner's devices. */
    /** Chat messages travel inside the live update (both of us can see them), so they appear instantly. */
    private static final java.util.Set<String> LIVE_ITEMS = java.util.Set.of("chat", "chat_status");

    private void announce(Item item, boolean shared) {
        String payload = null;
        if (shared && item.isShared() && LIVE_ITEMS.contains(item.kind())) {
            try {
                payload = json.writeValueAsString(item);
            } catch (RuntimeException e) {
                payload = null; // the app just reloads the list
            }
        }
        hub.changed(item.spaceId(), item.kind(), shared ? null : item.ownerId(), payload);
    }

    /**
     * I opened a letter written to me: it's marked opened (once), so the writer can see it, and
     * they get a little "opened your letter" notification. Anyone else's, or a sealed one: nothing.
     */
    @PostMapping("/{id}/opened")
    public Item letterOpened(@PathVariable UUID id, @RequestParam(defaultValue = "false") boolean earlier,
            @AuthenticationPrincipal UUID me) {
        Item old = visibleItem(id, me);
        if (!Letters.KIND.equals(old.kind())) {
            throw ApiException.badRequest("Only letters can be opened.");
        }
        JsonNode d = json.readTree(old.data());
        if (!me.toString().equals(d.path("to").asString("")) || old.ownerId().equals(me)
                || Letters.isSealedPublic(d.path("openAt").asString("")) || !d.path("openedAt").asString("").isBlank()) {
            return Letters.sealForReader(old, me, json);
        }
        var next = (tools.jackson.databind.node.ObjectNode) d.deepCopy();
        next.put("openedAt", Times.now().toString());
        if (earlier) {
            // Read before the app kept track (only that phone knew): we don't know when, so it counts
            // as last night at 11 pm (or when it was written, if that's later).
            java.time.ZoneId kl = MemberZones.parse(items.allOfKind(old.spaceId(), "prefs").stream()
                    .filter(p -> p.ownerId().equals(me)).findFirst().map(p -> json.readTree(p.data())).orElse(null));
            OffsetDateTime lastNight = java.time.LocalDate.now(kl).minusDays(1).atTime(23, 0).atZone(kl).toOffsetDateTime();
            OffsetDateTime at = old.createdAt().isAfter(lastNight) ? old.createdAt() : lastNight;
            if (at.isAfter(Times.now())) {
                at = Times.now();
            }
            next.put("openedAt", at.withOffsetSameInstant(java.time.ZoneOffset.UTC).toInstant().toString());
            next.put("openedEarlier", true);
        }
        OffsetDateTime now = Times.now();
        items.update(id, old.visibility(), next.toString(), now);
        Item updated = new Item(id, old.kind(), old.ownerId(), old.visibility(), next.toString(), old.createdAt(), now, old.spaceId());
        announce(updated, true);
        if (!earlier) {
            later(() -> notifier.letterOpened(updated, me));
        }
        return updated;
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
