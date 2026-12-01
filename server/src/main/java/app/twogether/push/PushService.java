package app.twogether.push;

import app.twogether.common.Times;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/** Saves which phones want notifications, and sends them (in the background, never slowing a request). */
@Service
public class PushService {

    private static final Logger log = LoggerFactory.getLogger(PushService.class);

    public record Subscription(String endpoint, UUID memberId, String p256dh, String auth, String lang, String origin) {}

    /** What to show, in English and Chinese; the phone's chosen language picks one. */
    /** `badge`: the number to show on the app icon (unread chats), or null to leave it alone. */
    public record Message(String titleEn, String bodyEn, String titleZh, String bodyZh, String tag, Integer badge) {
        public Message(String titleEn, String bodyEn, String titleZh, String bodyZh, String tag) {
            this(titleEn, bodyEn, titleZh, bodyZh, tag, null);
        }
    }

    private final JdbcClient jdbc;
    private final JsonMapper json;
    private final boolean allowHttp;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ExecutorService background = Executors.newVirtualThreadPerTaskExecutor();
    private volatile KeyPair vapid;

    private final app.twogether.live.LiveHub hub;

    public PushService(JdbcClient jdbc, JsonMapper json,
            @Value("${twogether.push.allow-http-endpoints:false}") boolean allowHttp,
            @org.springframework.context.annotation.Lazy app.twogether.live.LiveHub hub) {
        this.hub = hub;
        this.jdbc = jdbc;
        this.json = json;
        this.allowHttp = allowHttp;
    }

    public String publicKey() {
        return WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(vapid().getPublic()));
    }

    public void subscribe(Subscription s) {
        URI uri = URI.create(s.endpoint());
        if (!"https".equals(uri.getScheme()) && !(allowHttp && "http".equals(uri.getScheme()))) {
            throw new IllegalArgumentException("Push endpoints must use https");
        }
        WebPushCrypto.fromBase64Url(s.p256dh()); // must be valid base64
        WebPushCrypto.fromBase64Url(s.auth());
        jdbc.sql("delete from push_subscriptions where endpoint = ?").param(s.endpoint()).update();
        jdbc.sql("insert into push_subscriptions (endpoint, member_id, p256dh, auth, lang, origin, created_at) values (?, ?, ?, ?, ?, ?, ?)")
                .params(s.endpoint(), s.memberId(), s.p256dh(), s.auth(), s.lang(), s.origin(), Times.now())
                .update();
    }

    public void unsubscribe(UUID memberId, String endpoint) {
        jdbc.sql("delete from push_subscriptions where endpoint = ? and member_id = ?").params(endpoint, memberId).update();
    }

    public int countFor(UUID memberId) {
        return jdbc.sql("select count(*) from push_subscriptions where member_id = ?").param(memberId).query(Integer.class).single();
    }

    /**
     * Sends `message` to every phone of `memberId`, in the background. If they're using the app right
     * now, it shows inside the app instead (no buzz on the phone for something they can already see).
     */
    public void notify(UUID memberId, Message message) {
        notify(memberId, message, false);
    }

    /** Like notify, but some news (my letter was opened) goes to the phone even while I'm in the app. */
    public void notifyEverywhere(UUID memberId, Message message) {
        notify(memberId, message, true);
    }

    private void notify(UUID memberId, Message message, boolean alsoPhone) {
        if (hub != null && hub.usingApp(memberId)) {
            Map<String, Object> event = new java.util.LinkedHashMap<>();
            event.put("type", "notice");
            event.put("titleEn", message.titleEn());
            event.put("bodyEn", message.bodyEn());
            event.put("titleZh", message.titleZh());
            event.put("bodyZh", message.bodyZh());
            event.put("tag", message.tag());
            hub.notice(memberId, json.writeValueAsString(event));
            if (!alsoPhone) {
                return;
            }
        }
        List<Subscription> subs = jdbc.sql("select endpoint, member_id, p256dh, auth, lang, origin from push_subscriptions where member_id = ?")
                .param(memberId)
                .query((rs, row) -> new Subscription(rs.getString(1), rs.getObject(2, UUID.class), rs.getString(3),
                        rs.getString(4), rs.getString(5), rs.getString(6)))
                .list();
        for (Subscription s : subs) {
            background.submit(() -> send(s, message));
        }
    }

    void send(Subscription s, Message m) {
        try {
            boolean zh = "zh".equals(s.lang());
            Map<String, Object> fields = new java.util.LinkedHashMap<>();
            fields.put("title", zh ? m.titleZh() : m.titleEn());
            fields.put("body", zh ? m.bodyZh() : m.bodyEn());
            fields.put("tag", m.tag());
            fields.put("url", "/");
            if (m.badge() != null) {
                fields.put("badge", m.badge());
            }
            byte[] payload = json.writeValueAsString(fields).getBytes(StandardCharsets.UTF_8);
            byte[] body = WebPushCrypto.encrypt(payload, WebPushCrypto.fromBase64Url(s.p256dh()), WebPushCrypto.fromBase64Url(s.auth()));
            URI endpoint = URI.create(s.endpoint());
            String audience = endpoint.getScheme() + "://" + endpoint.getRawAuthority();
            KeyPair keys = vapid();
            String authorization = WebPushCrypto.vapidHeader(audience, s.origin(), keys.getPrivate(),
                    WebPushCrypto.rawPublicKey(keys.getPublic()), System.currentTimeMillis() / 1000);
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", authorization)
                    .header("Content-Encoding", "aes128gcm")
                    .header("Content-Type", "application/octet-stream")
                    .header("TTL", "86400")
                    .header("Urgency", "high")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            if (status == 404 || status == 410) {
                // The phone unsubscribed or the app was removed: forget it.
                jdbc.sql("delete from push_subscriptions where endpoint = ?").param(s.endpoint()).update();
            } else if (status >= 300) {
                log.warn("Push service answered {}: {}", status, response.body());
            }
        } catch (Exception e) {
            log.warn("Could not send a notification", e);
        }
    }

    /** The server's signing keys: made once, then kept in app_settings so phones stay subscribed across restarts. */
    private KeyPair vapid() {
        KeyPair keys = vapid;
        if (keys != null) {
            return keys;
        }
        synchronized (this) {
            if (vapid == null) {
                vapid = loadKeys();
                if (vapid == null) {
                    KeyPair fresh = WebPushCrypto.newKeyPair();
                    try {
                        jdbc.sql("insert into app_settings (setting_name, setting_value) values ('vapid_private', ?)")
                                .param(Base64.getEncoder().encodeToString(fresh.getPrivate().getEncoded()))
                                .update();
                        jdbc.sql("insert into app_settings (setting_name, setting_value) values ('vapid_public', ?)")
                                .param(WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(fresh.getPublic())))
                                .update();
                    } catch (DuplicateKeyException e) {
                        // another server instance made them first; use those
                    }
                    vapid = loadKeys();
                }
            }
            return vapid;
        }
    }

    private KeyPair loadKeys() {
        var priv = jdbc.sql("select setting_value from app_settings where setting_name = 'vapid_private'").query(String.class).optional();
        var pub = jdbc.sql("select setting_value from app_settings where setting_name = 'vapid_public'").query(String.class).optional();
        if (priv.isEmpty() || pub.isEmpty()) {
            return null;
        }
        try {
            PrivateKey privateKey = KeyFactory.getInstance("EC")
                    .generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(priv.get())));
            var curve = ((java.security.interfaces.ECPrivateKey) privateKey).getParams();
            return new KeyPair(WebPushCrypto.publicKeyFromRaw(WebPushCrypto.fromBase64Url(pub.get()), curve), privateKey);
        } catch (Exception e) {
            throw new IllegalStateException("Stored notification keys are damaged", e);
        }
    }
}
