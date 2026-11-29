package app.twogether.live;

import app.twogether.auth.TokenService;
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

    private record Client(WebSocketSession session, UUID memberId) {}

    private final Map<String, Client> clients = new ConcurrentHashMap<>();
    private final TokenService tokens;
    private final tools.jackson.databind.json.JsonMapper json;

    public LiveHub(TokenService tokens, tools.jackson.databind.json.JsonMapper json) {
        this.tokens = tokens;
        this.json = json;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        // The decorator makes sends thread-safe: two changes can be announced at the same moment.
        clients.put(session.getId(), new Client(new ConcurrentWebSocketSessionDecorator(session, 5_000, 64 * 1024), null));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws IOException {
        Client client = clients.get(session.getId());
        if (client == null) {
            return;
        }
        String text = message.getPayload();
        if (client.memberId() == null) {
            Optional<UUID> member = text.startsWith("AUTH ") ? tokens.resolve(text.substring(5).trim()) : Optional.empty();
            if (member.isEmpty()) {
                session.close(CloseStatus.POLICY_VIOLATION.withReason("Please sign in again"));
                return;
            }
            Client signedIn = new Client(client.session(), member.get());
            clients.put(session.getId(), signedIn);
            send(signedIn, "{\"type\":\"ready\"}");
            broadcastPresence();
        } else if ("PING".equals(text)) {
            send(client, "PONG");
        } else if (text.startsWith("RELAY ")) {
            relay(client, text.substring(6));
        } else if ("TYPING".equals(text)) {
            String event = "{\"type\":\"typing\",\"from\":\"" + client.memberId() + "\"}";
            for (Client other : clients.values()) {
                if (other.memberId() != null && !other.memberId().equals(client.memberId())) {
                    send(other, event);
                }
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
        for (Client other : clients.values()) {
            if (other.memberId() != null && !other.memberId().equals(client.memberId())) {
                send(other, event);
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Client gone = clients.remove(session.getId());
        if (gone != null && gone.memberId() != null) {
            broadcastPresence();
        }
    }

    /** Tells everyone which members have the app open right now. */
    private void broadcastPresence() {
        String online = clients.values().stream()
                .map(Client::memberId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .map(id -> "\"" + id + "\"")
                .collect(java.util.stream.Collectors.joining(","));
        String event = "{\"type\":\"presence\",\"online\":[" + online + "]}";
        for (Client c : clients.values()) {
            if (c.memberId() != null) {
                send(c, event);
            }
        }
    }

    /** Tells both of us that something under `topic` changed. */
    public void changed(String topic) {
        changed(topic, null);
    }

    /** Tells `onlyFor` (or everyone, if null) that something under `topic` changed. */
    public void changed(String topic, UUID onlyFor) {
        if (!TOPIC.matcher(topic).matches()) {
            throw new IllegalArgumentException("Bad topic: " + topic);
        }
        String message = "{\"type\":\"changed\",\"topic\":\"" + topic + "\"}";
        for (Client client : clients.values()) {
            if (client.memberId() != null && (onlyFor == null || onlyFor.equals(client.memberId()))) {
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
