package app.twogether.push;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "spring.datasource.url=jdbc:h2:mem:push-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class NotificationsAndPhotosTest {

    record Received(Map<String, String> headers, byte[] body) {}

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();
    HttpServer fakePushService;

    @AfterEach
    void stop() {
        if (fakePushService != null) {
            fakePushService.stop(0);
        }
    }

    @Test
    void partnerGetsAnEncryptedNotificationForASharedMoodOnly() throws Exception {
        String alex = token("/api/auth/setup", "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}");
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = token("/api/auth/join",
                "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}");

        // A stand-in for Apple's or Google's push service, listening on this machine.
        BlockingQueue<Received> inbox = new LinkedBlockingQueue<>();
        fakePushService = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        fakePushService.createContext("/push/sam-phone", exchange -> {
            inbox.add(new Received(Map.of(
                    "encoding", exchange.getRequestHeaders().getFirst("Content-Encoding"),
                    "authorization", exchange.getRequestHeaders().getFirst("Authorization"),
                    "ttl", exchange.getRequestHeaders().getFirst("TTL")), exchange.getRequestBody().readAllBytes()));
            exchange.sendResponseHeaders(201, -1);
            exchange.close();
        });
        fakePushService.start();

        // Sam's phone subscribes.
        KeyPair phone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        String serverKey = call("GET", "/api/push/key", sam, null).get("publicKey").asString();
        assertThat(WebPushCrypto.fromBase64Url(serverKey)).hasSize(65);
        String endpoint = "http://localhost:" + fakePushService.getAddress().getPort() + "/push/sam-phone";
        assertThat(status("POST", "/api/push/subscribe", sam, "{\"endpoint\":\"" + endpoint + "\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(phone.getPublic())) + "\",\"auth\":\""
                + WebPushCrypto.toBase64Url(auth) + "\"},\"lang\":\"en\"}")).isEqualTo(204);

        // A private mood from Alex: Sam's phone hears nothing.
        call("POST", "/api/items", alex, "{\"kind\":\"mood\",\"visibility\":\"private\",\"data\":{\"level\":2}}");
        assertThat(inbox.poll(1, TimeUnit.SECONDS)).isNull();

        // A shared mood from Alex: Sam's phone gets an encrypted, signed notification.
        call("POST", "/api/items", alex, "{\"kind\":\"mood\",\"data\":{\"level\":5,\"note\":\"Passed my exam!\"}}");
        Received got = inbox.poll(10, TimeUnit.SECONDS);
        assertThat(got).isNotNull();
        assertThat(got.headers()).containsEntry("encoding", "aes128gcm").containsEntry("ttl", "86400");
        assertThat(got.headers().get("authorization")).startsWith("vapid t=").endsWith("k=" + serverKey);
        JsonNode payload = json.readTree(PushTestSupport.decrypt(got.body(), phone, auth));
        assertThat(payload.get("title").asString()).isEqualTo("Alex is feeling 😄 Great");
        assertThat(payload.get("body").asString()).isEqualTo("Passed my exam!");

        // A quick reply to Sam notifies Sam; the same signing key is reused.
        String samId = call("GET", "/api/space", sam, null).get("me").asString();
        call("POST", "/api/items", alex, "{\"kind\":\"nudge\",\"data\":{\"text\":\"Sending a hug\",\"to\":\"" + samId + "\"}}");
        Received hug = inbox.poll(10, TimeUnit.SECONDS);
        assertThat(json.readTree(PushTestSupport.decrypt(hug.body(), phone, auth)).get("body").asString()).isEqualTo("Sending a hug");
        assertThat(call("GET", "/api/push/key", alex, null).get("publicKey").asString()).isEqualTo(serverKey);

        // Alex's own mood never notifies Alex, and the test button reports Sam's one phone.
        assertThat(call("POST", "/api/push/test", sam, null).get("phones").asInt()).isEqualTo(1);
        assertThat(inbox.poll(10, TimeUnit.SECONDS)).isNotNull();

        // https is required outside tests.
        assertThat(status("POST", "/api/push/subscribe", sam, "{\"endpoint\":\"ftp://x\",\"keys\":{\"p256dh\":\"AA\",\"auth\":\"AA\"}}"))
                .isEqualTo(400);

        // Photos: upload as Alex, view as Sam, nobody signed out can see it.
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 1, 2, 3};
        var upload = http.send(HttpRequest.newBuilder(uri("/api/photos")).header("Authorization", "Bearer " + alex)
                .header("Content-Type", "image/png").POST(BodyPublishers.ofByteArray(png)).build(), BodyHandlers.ofString());
        assertThat(upload.statusCode()).isEqualTo(201);
        String photoId = json.readTree(upload.body()).get("id").asString();
        var download = http.send(HttpRequest.newBuilder(uri("/api/photos/" + photoId)).header("Authorization", "Bearer " + sam).build(),
                BodyHandlers.ofByteArray());
        assertThat(download.statusCode()).isEqualTo(200);
        assertThat(download.body()).isEqualTo(png);
        assertThat(download.headers().firstValue("Content-Type")).hasValue("image/png");
        assertThat(http.send(HttpRequest.newBuilder(uri("/api/photos/" + photoId)).build(), BodyHandlers.discarding()).statusCode())
                .isEqualTo(401);
        var wrongType = http.send(HttpRequest.newBuilder(uri("/api/photos")).header("Authorization", "Bearer " + alex)
                .header("Content-Type", "text/plain").POST(BodyPublishers.ofString("hi")).build(), BodyHandlers.discarding());
        assertThat(wrongType.statusCode()).isIn(400, 415);
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private String token(String path, String body) throws Exception {
        return call("POST", path, null, body).get("token").asString();
    }

    private int status(String method, String path, String token, String body) throws Exception {
        return send(method, path, token, body).statusCode();
    }

    private JsonNode call(String method, String path, String token, String body) throws Exception {
        String text = send(method, path, token, body).body();
        return text.isEmpty() ? null : json.readTree(text);
    }

    private java.net.http.HttpResponse<String> send(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(uri(path));
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            b.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
        } else {
            b.method(method, BodyPublishers.noBody());
        }
        return http.send(b.build(), BodyHandlers.ofString());
    }
}
