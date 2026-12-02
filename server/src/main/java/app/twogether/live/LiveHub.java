package app.twogether.live;

import app.twogether.auth.TokenService;
import app.twogether.space.MemberRepository;
import java.io.IOException;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Live updates over a WebSocket at /ws.
 *
 * <p>The app connects and sends "AUTH <token>" as its first message; the server answers
 * {"type":"ready"}. From then on, whenever something changes the server sends
 * {"type":"changed","topic":"mood"} and the app reloads that part. No data travels over the
 * socket, so visibility rules are only ever applied in one place: the REST API.
 *
 * <p>The app sends "PING" every 25 seconds and gets "PONG", which keeps hosting proxies from
 * closing a quiet connection.
 *
 * <p>"RELAY {json}" passes a live, unsaved event (live touch, drawing strokes) to the partner.
 *
 * <p>Chat extras: the app sends "TYPING" while someone types; the partner gets
 * {"type":"typing","from":"<member id>"}. Whenever someone connects or disconnects, both get
 * {"type":"presence","online":["<member id>", ...]}.
 */
@Component
public class LiveHub extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(LiveHub.class);
    private static final Pattern TOPIC = Pattern.compile("[a-z_]{1,32}");

    /** A phone must sign in this soon after connecting, or it is disconnected. */
    private static final long SIGN_IN_WITHIN_MS = 10_000;
    /** Open apps per person (phone, iPad, laptop...); the oldest goes when there are more. */
    private static final int MAX_CONNECTIONS_PER_MEMBER = 5;
    /** Messages per connection per second; extra ones are dropped. Drawing sends the most. */
    private static final int MAX_MESSAGES_PER_SECOND = 60;

    /**
     * Our own close codes. Not 1008 (POLICY_VIOLATION): the app takes that to mean "your sign-in is no
     * longer valid" and signs out, which these are not.
     */
    private static final CloseStatus TOO_MANY_APPS = new CloseStatus(4001, "Too many open apps");
    private static final CloseStatus NO_SIGN_IN = new CloseStatus(4002, "Sign in first");

    /** How many messages a connection sent in the current second. */
    private static final class Rate {
        long second;
        int count;
        long lastTyping;

        synchronized boolean allow() {
            long now = System.currentTimeMillis() / 1000;
            if (now != second) {
                second = now;
                count = 0;
            }
            return ++count <= MAX_MESSAGES_PER_SECOND;
        }

        /** "Typing…" at most once a second is plenty. */
        synchronized boolean allowTyping() {
            long now = System.currentTimeMillis();
            if (now - lastTyping < 1000) {
                return false;
            }
            lastTyping = now;
            return true;
        }
    }

    private record Client(WebSocketSession session, UUID memberId, UUID spaceId, long connectedAt, Rate rate) {

        /** Signed in, and in this space. */
        boolean in(UUID space) {
            return memberId != null && space != null && space.equals(spaceId);
        }
    }

    private final Map<String, Client> clients = new ConcurrentHashMap<>();
    /** Phones whose app is in the background (it says "HIDDEN"/"VISIBLE" as it changes). */
    private final java.util.Set<String> hidden = ConcurrentHashMap.newKeySet();
    /** When each phone last said anything (it pings every 25 s while the app is open). */
    private final Map<String, Long> lastHeard = new ConcurrentHashMap<>();
    /** When each member's "last active" was last saved: at most once a minute while they use the app. */
    private final Map<UUID, Long> activeSaved = new ConcurrentHashMap<>();
    static final long SAVE_ACTIVE_EVERY_MS = 60_000;
    /** Quiet this long and the app is probably closed or asleep: notifications go to the phone again. */
    static final long IN_USE_WITHIN_MS = 45_000;
    private final TokenService tokens;
    private final tools.jackson.databind.json.JsonMapper json;
    private final MemberRepository members;

    public LiveHub(TokenService tokens, tools.jackson.databind.json.JsonMapper json, MemberRepository members) {
        this.tokens = tokens;
        this.json = json;
        this.members = members;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        // The decorator makes sends thread-safe: two changes can be announced at the same moment.
        clients.put(session.getId(), new Client(new ConcurrentWebSocketSessionDecorator(session, 5_000, 64 * 1024), null, null,
                System.currentTimeMillis(), new Rate()));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws IOException {
        Client client = clients.get(session.getId());
        if (client == null) {
            return;
        }
        if (!client.rate().allow()) {
            return;
        }
        String text = message.getPayload();
        lastHeard.put(session.getId(), System.currentTimeMillis());
        if ("HIDDEN".equals(text)) {
            // Just left the app: that's the moment the partner sees as "last active".
            if (hidden.add(session.getId()) && client.memberId() != null) {
                saveActive(client.memberId(), true);
                broadcastPresence(client.spaceId());
            }
            return;
        }
        if ("VISIBLE".equals(text)) {
            if (hidden.remove(session.getId()) && client.memberId() != null) {
                saveActive(client.memberId(), true);
                broadcastPresence(client.spaceId());
            }
            return;
        }
        if (client.memberId() != null && !hidden.contains(session.getId())) {
            saveActive(client.memberId(), false);
        }
        if (client.memberId() == null) {
            Optional<UUID> member = text.startsWith("AUTH ") ? tokens.resolve(text.substring(5).trim()) : Optional.empty();
            UUID space = member.map(members::spaceOf).orElse(null);
            if (member.isEmpty() || space == null) {
                session.close(CloseStatus.POLICY_VIOLATION.withReason("Please sign in again"));
                return;
            }
            Client signedIn = new Client(client.session(), member.get(), space, client.connectedAt(), client.rate());
            clients.put(session.getId(), signedIn);
            closeExtraConnections(member.get());
            send(signedIn, "{\"type\":\"ready\"}");
            if (!hidden.contains(session.getId())) {
                saveActive(member.get(), true);
            }
            broadcastPresence(space);
        } else if ("PING".equals(text)) {
            send(client, "PONG");
        } else if (text.startsWith("RELAY ")) {
            relay(client, text.substring(6));
        } else if ("TYPING".equals(text) && client.rate().allowTyping()) {
            String event = "{\"type\":\"typing\",\"from\":\"" + client.memberId() + "\"}";
            toPartner(client, event);
        }
    }

    /** Keeps the newest few connections of a member, closing older ones. */
    private void closeExtraConnections(UUID memberId) {
        var mine = clients.values().stream()
                .filter(c -> memberId.equals(c.memberId()))
                .sorted(java.util.Comparator.comparingLong(Client::connectedAt).reversed())
                .toList();
        for (Client old : mine.subList(Math.min(MAX_CONNECTIONS_PER_MEMBER, mine.size()), mine.size())) {
            close(old, TOO_MANY_APPS);
        }
    }

    /** Disconnects phones that connected but never signed in. */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 5_000)
    public void dropSilent() {
        long cutoff = System.currentTimeMillis() - SIGN_IN_WITHIN_MS;
        for (Client c : clients.values()) {
            if (c.memberId() == null && c.connectedAt() < cutoff) {
                close(c, NO_SIGN_IN);
                clients.remove(c.session().getId());
            }
        }
    }

    private void close(Client client, CloseStatus status) {
        try {
            client.session().close(status);
        } catch (IOException | IllegalStateException e) {
            log.debug("Could not close a live connection", e);
        }
    }

    /** To my partner's open apps (same space, not me). */
    private void toPartner(Client from, String event) {
        for (Client other : clients.values()) {
            if (other.in(from.spaceId()) && !other.memberId().equals(from.memberId())) {
                send(other, event);
            }
        }
    }

    /**
     * Live moments that aren't saved: a held heart ("live touch") or strokes on the shared
     * drawing. Passed straight to the partner as {"type":"relay","from":…,"data":{…}}.
     */
    private void relay(Client client, String payload) {
        if (payload.length() > 16_000) {
            return;
        }
        try {
            if (!json.readTree(payload).isObject()) {
                return;
            }
        } catch (RuntimeException e) {
            return;
        }
        String event = "{\"type\":\"relay\",\"from\":\"" + client.memberId() + "\",\"data\":" + payload + "}";
        toPartner(client, event);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Client gone = clients.remove(session.getId());
        boolean wasOnScreen = !hidden.remove(session.getId());
        lastHeard.remove(session.getId());
        if (gone != null && gone.memberId() != null) {
            if (wasOnScreen) {
                saveActive(gone.memberId(), true);
            }
            broadcastPresence(gone.spaceId());
        }
    }

    /** Is `member` looking at the app right now (open, on screen, and heard from in the last 45 s)? */
    public boolean usingApp(UUID member) {
        long now = System.currentTimeMillis();
        return clients.entrySet().stream().anyMatch(e -> member.equals(e.getValue().memberId())
                && !hidden.contains(e.getKey())
                && now - lastHeard.getOrDefault(e.getKey(), e.getValue().connectedAt()) < IN_USE_WITHIN_MS);
    }

    /** Shows a notification inside the open app instead of on the phone (`json` is the whole event). */
    public void notice(UUID member, String event) {
        for (Client c : clients.values()) {
            if (member.equals(c.memberId())) {
                send(c, event);
            }
        }
    }

    /** Saves "last active: now" for `member` (only once a minute unless `now` says it matters right away). */
    private void saveActive(UUID member, boolean now) {
        long t = System.currentTimeMillis();
        Long saved = activeSaved.get(member);
        if (!now && saved != null && t - saved < SAVE_ACTIVE_EVERY_MS) {
            return;
        }
        activeSaved.put(member, t);
        try {
            members.touchActive(member, app.twogether.common.Times.now());
        } catch (RuntimeException e) {
            log.debug("Could not save last active", e);
        }
    }

    /** Tells a couple which of them have the app open on screen right now, and when each was last active. */
    private void broadcastPresence(UUID space) {
        String online = clients.entrySet().stream()
                .filter(e -> e.getValue().in(space) && !hidden.contains(e.getKey()))
                .map(e -> e.getValue().memberId())
                .filter(java.util.Objects::nonNull)
                .distinct()
                .map(id -> "\"" + id + "\"")
                .collect(java.util.stream.Collectors.joining(","));
        String lastActive;
        try {
            lastActive = members.lastActive(space).entrySet().stream()
                    .filter(e -> e.getValue() != null)
                    .map(e -> "\"" + e.getKey() + "\":\"" + e.getValue().toInstant() + "\"")
                    .collect(java.util.stream.Collectors.joining(","));
        } catch (RuntimeException e) {
            lastActive = "";
        }
        String event = "{\"type\":\"presence\",\"online\":[" + online + "],\"lastActive\":{" + lastActive + "}}";
        for (Client c : clients.values()) {
            if (c.in(space)) {
                send(c, event);
            }
        }
    }

    /** Tells both of us (in this space) that something under `topic` changed. */
    public void changed(UUID space, String topic) {
        changed(space, topic, null);
    }

    /** Tells `onlyFor` (or both of us in this space, if null) that something under `topic` changed. */
    public void changed(UUID space, String topic, UUID onlyFor) {
        changed(space, topic, onlyFor, null);
    }

    /**
     * Same, carrying the changed item itself (already serialised JSON) so the app can show it at once
     * instead of asking for the list again. Only for items both of us may see.
     */
    public void changed(UUID space, String topic, UUID onlyFor, String itemJson) {
        if (!TOPIC.matcher(topic).matches()) {
            throw new IllegalArgumentException("Bad topic: " + topic);
        }
        String message = itemJson == null
                ? "{\"type\":\"changed\",\"topic\":\"" + topic + "\"}"
                : "{\"type\":\"changed\",\"topic\":\"" + topic + "\",\"item\":" + itemJson + "}";
        for (Client client : clients.values()) {
            if (client.in(space) && (onlyFor == null || onlyFor.equals(client.memberId()))) {
                send(client, message);
            }
        }
    }

    /** Closes a member's live connections, after they sign out or leave. */
    public void disconnect(UUID memberId) {
        for (Client client : clients.values()) {
            if (memberId.equals(client.memberId())) {
                try {
                    client.session().close(CloseStatus.NORMAL);
                } catch (IOException e) {
                    log.debug("Could not close a live connection", e);
                }
            }
        }
    }

    private void send(Client client, String text) {
        try {
            if (client.session().isOpen()) {
                client.session().sendMessage(new TextMessage(text));
            }
        } catch (IOException | IllegalStateException e) {
            log.debug("Could not send a live update; the app reconnects and reloads", e);
        }
    }
}
