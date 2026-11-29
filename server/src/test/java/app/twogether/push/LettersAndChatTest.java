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
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "spring.datasource.url=jdbc:h2:mem:letters-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class LettersAndChatTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void lettersStaySealedUntilTheirDateAndChatNotifiesThePartner() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"password123\",\"displayName\":\"Alex\"}").get("token").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null,
                "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"password123\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();

        // Sam's phone listens for notifications.
        BlockingQueue<byte[]> inbox = new LinkedBlockingQueue<>();
        HttpServer pushService = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        pushService.createContext("/p", ex -> {
            inbox.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        pushService.start();
        KeyPair phone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        call("POST", "/api/push/subscribe", sam, "{\"endpoint\":\"http://localhost:" + pushService.getAddress().getPort() + "/p\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(phone.getPublic())) + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");

        try {
            // A letter for next week: Sam sees that it exists and its title, but not what it says.
            String later = Instant.now().plus(7, ChronoUnit.DAYS).toString();
            call("POST", "/api/items", alex, "{\"kind\":\"letter\",\"data\":{\"to\":\"" + samId
                    + "\",\"title\":\"For our anniversary\",\"body\":\"I love you more every day.\",\"openAt\":\"" + later + "\",\"openOn\":\"2026-12-06\"}}");
            JsonNode samsView = call("GET", "/api/items?kind=letter", sam, null).get(0).get("data");
            assertThat(samsView.get("title").asString()).isEqualTo("For our anniversary");
            assertThat(samsView.get("body").isNull()).isTrue();
            assertThat(samsView.get("sealed").asBoolean()).isTrue();
            assertThat(call("GET", "/api/items?kind=letter&latest=5", sam, null).get(0).get("data").get("body").isNull()).isTrue();
            assertThat(call("GET", "/api/export", sam, null).toString()).doesNotContain("I love you more every day.");
            // The writer can always read it, and only the writer can change it.
            JsonNode alexView = call("GET", "/api/items?kind=letter", alex, null).get(0);
            assertThat(alexView.get("data").get("body").asString()).isEqualTo("I love you more every day.");
            assertThat(status("PUT", "/api/items/" + alexView.get("id").asString(), sam, "{\"data\":{\"body\":\"x\"}}")).isEqualTo(403);

            JsonNode letterPush = json.readTree(PushTestSupport.decrypt(inbox.poll(10, TimeUnit.SECONDS), phone, auth));
            assertThat(letterPush.get("title").asString()).isEqualTo("💌 Alex wrote you a letter");
            assertThat(letterPush.get("body").asString()).isEqualTo("It opens on 2026-12-06");

            // A letter whose date has come: readable.
            String past = Instant.now().minus(1, ChronoUnit.MINUTES).toString();
            call("POST", "/api/items", alex, "{\"kind\":\"letter\",\"data\":{\"to\":\"" + samId
                    + "\",\"title\":\"Now\",\"body\":\"Read me today\",\"openAt\":\"" + past + "\",\"openOn\":\"2026-11-29\"}}");
            assertThat(call("GET", "/api/items?kind=letter", sam, null).toString()).contains("Read me today");
            inbox.poll(10, TimeUnit.SECONDS);

            // Chat: Sam's phone gets Alex's message.
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"Dinner at 7?\"}}");
            JsonNode chatPush = json.readTree(PushTestSupport.decrypt(inbox.poll(10, TimeUnit.SECONDS), phone, auth));
            assertThat(chatPush.get("title").asString()).isEqualTo("Alex");
            assertThat(chatPush.get("body").asString()).isEqualTo("Dinner at 7?");
            assertThat(call("GET", "/api/items?kind=chat&latest=50", sam, null).get(0).get("data").get("text").asString()).isEqualTo("Dinner at 7?");

            // @ai with no API key on this test server: the bot answers once, explaining how to switch it on.
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"@ai where should we eat tonight?\"}}");
            inbox.poll(10, TimeUnit.SECONDS); // Sam's notification for Alex's message
            JsonNode botReply = null;
            for (int i = 0; i < 50 && botReply == null; i++) {
                Thread.sleep(100);
                for (JsonNode m : call("GET", "/api/items?kind=chat&latest=5", sam, null)) {
                    if (m.get("data").path("bot").asBoolean(false)) {
                        botReply = m;
                    }
                }
            }
            assertThat(botReply).isNotNull();
            assertThat(botReply.get("data").get("text").asString()).contains("ANTHROPIC_API_KEY");
            assertThat(json.readTree(PushTestSupport.decrypt(inbox.poll(10, TimeUnit.SECONDS), phone, auth)).get("title").asString())
                    .isEqualTo("🤖 TwoGether AI");

            // Voice messages upload like photos.
            var voice = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/photos"))
                    .header("Authorization", "Bearer " + alex).header("Content-Type", "audio/mp4")
                    .POST(BodyPublishers.ofByteArray(new byte[] {0, 0, 0, 24, 'f', 't', 'y', 'p'})).build(), BodyHandlers.ofString());
            assertThat(voice.statusCode()).isEqualTo(201);

            // Stickers: an emoji sticker shows the emoji; one made from a photo says so.
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"sticker\":\"e:🥰\"}}");
            assertThat(json.readTree(PushTestSupport.decrypt(inbox.poll(10, TimeUnit.SECONDS), phone, auth)).get("body").asString()).isEqualTo("🥰");
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"sticker\":\"p:3f2a91c0-1234-4abc-8def-000000000000\"}}");
            assertThat(json.readTree(PushTestSupport.decrypt(inbox.poll(10, TimeUnit.SECONDS), phone, auth)).get("body").asString()).isEqualTo("😊 Sent a sticker");
        } finally {
            pushService.stop(0);
        }
    }

    private int status(String method, String path, String token, String body) throws Exception {
        return send(method, path, token, body).statusCode();
    }

    private JsonNode call(String method, String path, String token, String body) throws Exception {
        String text = send(method, path, token, body).body();
        return text.isEmpty() ? null : json.readTree(text);
    }

    private java.net.http.HttpResponse<String> send(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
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
