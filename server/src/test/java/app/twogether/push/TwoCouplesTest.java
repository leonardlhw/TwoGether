package app.twogether.push;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.net.http.WebSocket;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Two couples on one server: each sees, hears and is told only about their own space.
 * Alex & Sam, and Eve & Finn.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "spring.datasource.url=jdbc:h2:mem:two-couples;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class TwoCouplesTest {

    @Value("${local.server.port}")
    int port;

    @Autowired
    Reminders reminders;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    record Res(int status, JsonNode body) {}

    @Test
    void eachCoupleOnlySeesTheirOwnSpace() throws Exception {
        // Two couples sign up, each with their own invite code.
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").body().get("token").asString();
        String alexCode = call("GET", "/api/space", alex, null).body().get("inviteCode").asString();
        String eve = call("POST", "/api/auth/setup", null, "{\"username\":\"eve\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Eve\"}").body().get("token").asString();
        String eveCode = call("GET", "/api/space", eve, null).body().get("inviteCode").asString();
        assertThat(eveCode).isNotEqualTo(alexCode);
        String sam = join(alexCode, "sam", "Sam");
        String finn = join(eveCode, "finn", "Finn");
        // A third person can't squeeze into either space.
        assertThat(call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + alexCode + "\",\"username\":\"mallory\",\"password\":\"blue-teapot-sings\",\"displayName\":\"M\"}").status()).isEqualTo(400);

        // Each space lists only its own two members.
        assertThat(names(call("GET", "/api/space", alex, null).body())).containsExactlyInAnyOrder("Alex", "Sam");
        assertThat(names(call("GET", "/api/space", finn, null).body())).containsExactlyInAnyOrder("Eve", "Finn");
        String samId = call("GET", "/api/space", sam, null).body().get("me").asString();

        // Eve and Finn have the app open; Finn's phone also takes notifications.
        BlockingQueue<String> eveLive = new LinkedBlockingQueue<>();
        WebSocket eveSocket = socket(eveLive);
        eveSocket.sendText("AUTH " + eve, true).get(5, TimeUnit.SECONDS);
        assertThat(eveLive.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"ready\"}");
        assertThat(eveLive.poll(5, TimeUnit.SECONDS)).startsWith("{\"type\":\"presence\"");
        BlockingQueue<byte[]> finnPhone = new LinkedBlockingQueue<>();
        HttpServer pushService = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        pushService.createContext("/p", ex -> {
            finnPhone.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        pushService.start();
        KeyPair phone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        call("POST", "/api/push/subscribe", finn, "{\"endpoint\":\"http://localhost:" + pushService.getAddress().getPort() + "/p\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(phone.getPublic())) + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");

        try {
            // Alex & Sam come online, type, chat, share a mood, a photo and a dated to-do for both.
            BlockingQueue<String> alexLive = new LinkedBlockingQueue<>();
            WebSocket alexSocket = socket(alexLive);
            alexSocket.sendText("AUTH " + alex, true).get(5, TimeUnit.SECONDS);
            alexSocket.sendText("TYPING", true).get(5, TimeUnit.SECONDS);
            alexSocket.sendText("RELAY {\"kind\":\"touch\",\"on\":true}", true).get(5, TimeUnit.SECONDS);
            String chatId = call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"Dinner?\"}}").body().get("id").asString();
            String moodId = call("POST", "/api/items", sam, "{\"kind\":\"mood\",\"data\":{\"level\":2,\"note\":\"sad\"}}").body().get("id").asString();
            call("POST", "/api/items", alex, "{\"kind\":\"nudge\",\"data\":{\"text\":\"Hi\",\"to\":\"" + samId + "\"}}");
            call("POST", "/api/items", alex, "{\"kind\":\"todo\",\"data\":{\"text\":\"Book the cinema\",\"done\":false,\"assignee\":\"both\",\"dueDate\":\""
                    + LocalDate.now(ZoneOffset.UTC) + "\",\"dueTime\":\"15:30\"}}");
            String photoId = upload(alex);

            // Eve's open app hears nothing about any of it: no presence, typing, touch or changes.
            assertThat(eveLive.poll(1500, TimeUnit.MILLISECONDS)).isNull();
            // Finn's phone gets no notifications, now or from the timed reminders.
            reminders.run(LocalDate.now(ZoneOffset.UTC).atTime(16, 0).toInstant(ZoneOffset.UTC));
            List<String> finnHeard = new ArrayList<>();
            for (byte[] b; (b = finnPhone.poll(2, TimeUnit.SECONDS)) != null; ) {
                finnHeard.add(json.readTree(PushTestSupport.decrypt(b, phone, auth)).get("title").asString());
            }
            assertThat(finnHeard).allMatch(t -> !t.contains("Alex") && !t.contains("Sam") && !t.contains("cinema"));

            // Eve and Finn can't list, open, change or delete Alex & Sam's things.
            for (String kind : List.of("chat", "mood", "nudge", "todo")) {
                assertThat(call("GET", "/api/items?kind=" + kind, eve, null).body().size()).as(kind).isZero();
                assertThat(call("GET", "/api/items?kind=" + kind + "&latest=50", finn, null).body().size()).as(kind).isZero();
            }
            assertThat(call("PUT", "/api/items/" + chatId, eve, "{\"data\":{\"text\":\"hacked\"}}").status()).isEqualTo(404);
            assertThat(call("DELETE", "/api/items/" + moodId, finn, null).status()).isEqualTo(404);
            assertThat(call("GET", "/api/photos/" + photoId, eve, null).status()).isEqualTo(404);
            call("DELETE", "/api/photos/" + photoId, eve, null);
            assertThat(call("GET", "/api/photos/" + photoId, sam, null).status()).isEqualTo(200);
            assertThat(call("GET", "/api/export", eve, null).body().get("items").size()).isZero();
            // While Alex & Sam still see all of theirs.
            assertThat(call("GET", "/api/items?kind=chat", sam, null).body().size()).isEqualTo(1);
            assertThat(call("GET", "/api/items?kind=mood", alex, null).body().size()).isEqualTo(1);

            // And the other way round: Finn's message reaches Eve (and her app), never Alex.
            alexLive.clear();
            call("POST", "/api/items", finn, "{\"kind\":\"chat\",\"data\":{\"text\":\"Hello Eve\"}}");
            // The live update carries the message itself, so it shows at once.
            String live = eveLive.poll(5, TimeUnit.SECONDS);
            assertThat(live).startsWith("{\"type\":\"changed\",\"topic\":\"chat\",\"item\":").contains("Hello Eve");
            assertThat(alexLive.poll(1000, TimeUnit.MILLISECONDS)).isNull();
            assertThat(call("GET", "/api/items?kind=chat", alex, null).body().size()).isEqualTo(1);

            // Renaming a space or leaving only touches that couple.
            call("PUT", "/api/space", eve, "{\"name\":\"Eve & Finn\",\"startDate\":null}");
            assertThat(call("GET", "/api/space", alex, null).body().get("name").asString()).isEqualTo("Us");
            call("POST", "/api/me/leave-request", finn, null);
            assertThat(call("GET", "/api/space", alex, null).body().get("leaveRequest").isNull()).isTrue();
            assertThat(call("POST", "/api/me/leave-request/approve", alex, null).status()).isEqualTo(404);
            assertThat(call("POST", "/api/me/leave-request/approve", eve, null).status()).isEqualTo(204);
            assertThat(names(call("GET", "/api/space", alex, null).body())).containsExactlyInAnyOrder("Alex", "Sam");
            assertThat(names(call("GET", "/api/space", eve, null).body())).containsExactly("Eve");
        } finally {
            pushService.stop(0);
        }
    }

    private String join(String code, String username, String name) throws Exception {
        Res r = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"" + username + "\",\"password\":\"blue-teapot-sings\",\"displayName\":\"" + name + "\"}");
        assertThat(r.status()).isEqualTo(201);
        return r.body().get("token").asString();
    }

    private static List<String> names(JsonNode space) {
        List<String> out = new ArrayList<>();
        space.get("members").forEach(m -> out.add(m.get("displayName").asString()));
        return out;
    }

    private String upload(String token) throws Exception {
        byte[] png = java.util.Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");
        HttpRequest r = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/photos"))
                .header("Authorization", "Bearer " + token)
                .header("Content-Type", "image/png")
                .POST(BodyPublishers.ofByteArray(png))
                .build();
        return json.readTree(http.send(r, BodyHandlers.ofString()).body()).get("id").asString();
    }

    private Res call(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            b.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
        } else {
            b.method(method, BodyPublishers.noBody());
        }
        var response = http.send(b.build(), BodyHandlers.ofString());
        String text = response.body();
        JsonNode parsed = null;
        try {
            parsed = text == null || text.isEmpty() ? null : json.readTree(text);
        } catch (RuntimeException notJson) {
            // a photo
        }
        return new Res(response.statusCode(), parsed);
    }

    private WebSocket socket(BlockingQueue<String> inbox) throws Exception {
        return http.newWebSocketBuilder()
                .buildAsync(URI.create("ws://localhost:" + port + "/ws"), new WebSocket.Listener() {
                    final StringBuilder buffer = new StringBuilder();

                    @Override
                    public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
                        buffer.append(data);
                        if (last) {
                            inbox.add(buffer.toString());
                            buffer.setLength(0);
                        }
                        ws.request(1);
                        return null;
                    }
                })
                .get(5, TimeUnit.SECONDS);
    }
}
