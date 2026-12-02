package app.twogether;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Walks through the whole two-person journey against a real running server. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TwoPartnersFlowTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    record Res(int status, JsonNode body) {}

    @Test
    void twoPartnersShareOneSpace() throws Exception {
        // Any number of couples can use the server: the sign-in screen is always open.
        assertThat(call("GET", "/api/status", null, null).body().get("state").asString()).isEqualTo("OPEN");

        // Alex sets up the space.
        Res setUp = call("POST", "/api/auth/setup", null, """
                {"username":"Alex","password":"correct horse","displayName":"Alex","startDate":"2023-02-14"}""");
        assertThat(setUp.status()).isEqualTo(201);
        String alex = setUp.body().get("token").asString();
        Res space = call("GET", "/api/space", alex, null);
        assertThat(space.status()).isEqualTo(200);
        assertThat(space.body().get("startDate").asString()).isEqualTo("2023-02-14");
        assertThat(space.body().get("members").size()).isEqualTo(1);
        String code = space.body().get("inviteCode").asString();
        assertThat(code).hasSize(8);

        // Alex waits with the app open, listening for live updates.
        BlockingQueue<String> alexInbox = new LinkedBlockingQueue<>();
        WebSocket alexSocket = connect(alexInbox, new CompletableFuture<>());
        alexSocket.sendText("AUTH " + alex, true).get(5, TimeUnit.SECONDS);
        assertThat(alexInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"ready\"}");
        assertThat(alexInbox.poll(5, TimeUnit.SECONDS)).startsWith("{\"type\":\"presence\",\"online\":[\"");

        // A username can only be used once, across every couple.
        assertThat(call("POST", "/api/auth/setup", null, """
                {"username":"alex","password":"blue-teapot-sings","displayName":"Another Alex"}""").status()).isEqualTo(409);

        // Sam joins with the invite code, typed in lowercase with a dash.
        assertThat(call("POST", "/api/auth/join", null, """
                {"inviteCode":"WRONG-123","username":"sam","password":"blue-teapot-sings","displayName":"Sam"}""").status())
                .isEqualTo(400);
        String typedCode = (code.substring(0, 4) + "-" + code.substring(4)).toLowerCase();
        Res join = call("POST", "/api/auth/join", null, """
                {"inviteCode":"%s","username":"sam","password":"blue-teapot-sings","displayName":"Sam"}""".formatted(typedCode));
        assertThat(join.status()).isEqualTo(201);
        String sam = join.body().get("token").asString();
        // Alex's open app hears about it straight away.
        assertThat(alexInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"changed\",\"topic\":\"space\"}");
        alexInbox.clear();

        // The space is now locked: no invite code, and nobody else can join.
        Res full = call("GET", "/api/space", sam, null);
        assertThat(full.body().get("members").size()).isEqualTo(2);
        assertThat(full.body().get("inviteCode").isNull()).isTrue();
        assertThat(call("POST", "/api/auth/join", null, """
                {"inviteCode":"%s","username":"eve","password":"blue-teapot-sings","displayName":"Eve"}""".formatted(code))
                .status()).isEqualTo(400);

        // Signing in.
        assertThat(call("POST", "/api/auth/login", null, """
                {"username":"alex","password":"wrong password"}""").status()).isEqualTo(401);
        assertThat(call("POST", "/api/auth/login", null, """
                {"username":" ALEX ","password":"correct horse"}""").status()).isEqualTo(200);
        assertThat(call("GET", "/api/space", null, null).status()).isEqualTo(401);
        assertThat(call("GET", "/api/space", "not-a-token", null).status()).isEqualTo(401);

        // Sam listens for live updates.
        BlockingQueue<String> samInbox = new LinkedBlockingQueue<>();
        WebSocket samSocket = connect(samInbox, new CompletableFuture<>());
        samSocket.sendText("AUTH " + sam, true).get(5, TimeUnit.SECONDS);
        assertThat(samInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"ready\"}");
        // Both are online now: everyone gets the list.
        String presence = samInbox.poll(5, TimeUnit.SECONDS);
        assertThat(presence).startsWith("{\"type\":\"presence\"").contains(full.body().get("me").asString());
        assertThat(alexInbox.poll(5, TimeUnit.SECONDS)).startsWith("{\"type\":\"presence\"");
        samSocket.sendText("PING", true).get(5, TimeUnit.SECONDS);
        assertThat(samInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("PONG");
        // Typing reaches the partner only.
        samSocket.sendText("TYPING", true).get(5, TimeUnit.SECONDS);
        assertThat(alexInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"typing\",\"from\":\"" + full.body().get("me").asString() + "\"}");
        assertThat(samInbox.poll(500, TimeUnit.MILLISECONDS)).isNull();
        // Live touch / drawing: a relayed event reaches the partner as is; junk is dropped.
        samSocket.sendText("RELAY {\"kind\":\"touch\",\"on\":true}", true).get(5, TimeUnit.SECONDS);
        assertThat(alexInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"relay\",\"from\":\"" + full.body().get("me").asString() + "\",\"data\":{\"kind\":\"touch\",\"on\":true}}");
        samSocket.sendText("RELAY not json", true).get(5, TimeUnit.SECONDS);
        assertThat(alexInbox.poll(500, TimeUnit.MILLISECONDS)).isNull();
        assertThat(samInbox.poll(200, TimeUnit.MILLISECONDS)).isNull();

        // Sam leaves the app: Alex sees Sam as away, with when Sam was last active; back again, online.
        String samId = full.body().get("me").asString();
        samSocket.sendText("HIDDEN", true).get(5, TimeUnit.SECONDS);
        JsonNode away = json.readTree(alexInbox.poll(5, TimeUnit.SECONDS));
        assertThat(away.get("online").toString()).doesNotContain(samId);
        java.time.Instant samLast = java.time.Instant.parse(away.get("lastActive").get(samId).asString());
        assertThat(samLast).isBetween(java.time.Instant.now().minusSeconds(10), java.time.Instant.now().plusSeconds(1));
        samSocket.sendText("VISIBLE", true).get(5, TimeUnit.SECONDS);
        assertThat(json.readTree(alexInbox.poll(5, TimeUnit.SECONDS)).get("online").toString()).contains(samId);
        Thread.sleep(300);
        samInbox.clear();
        alexInbox.clear();

        // Alex logs a private mood: Sam cannot see it and is not told about it.
        Res privateMood = call("POST", "/api/items", alex, """
                {"kind":"mood","visibility":"private","data":{"level":2,"note":"tired"}}""");
        assertThat(privateMood.status()).isEqualTo(201);
        String privateId = privateMood.body().get("id").asString();
        assertThat(call("GET", "/api/items?kind=mood", sam, null).body().size()).isZero();
        assertThat(call("GET", "/api/items?kind=mood", alex, null).body().size()).isEqualTo(1);
        assertThat(call("DELETE", "/api/items/" + privateId, sam, null).status()).isEqualTo(404);

        // Alex logs a shared mood: Sam sees it and hears about it live (and heard nothing before).
        Res sharedMood = call("POST", "/api/items", alex, """
                {"kind":"mood","data":{"level":4,"note":"good day"}}""");
        assertThat(samInbox.poll(5, TimeUnit.SECONDS)).isEqualTo("{\"type\":\"changed\",\"topic\":\"mood\"}");
        String sharedId = sharedMood.body().get("id").asString();
        Res samMoods = call("GET", "/api/items?kind=mood&latest=5", sam, null);
        assertThat(samMoods.body().size()).isEqualTo(1);
        assertThat(samMoods.body().get(0).get("data").get("note").asString()).isEqualTo("good day");
        assertThat(samMoods.body().get(0).get("visibility").asString()).isEqualTo("shared");

        // Both can edit a shared item, but only its owner can make it private.
        assertThat(call("PUT", "/api/items/" + sharedId, sam, """
                {"data":{"level":5,"note":"great day"}}""").status()).isEqualTo(200);
        assertThat(call("PUT", "/api/items/" + sharedId, sam, """
                {"data":{"level":5},"visibility":"private"}""").status()).isEqualTo(403);

        // Bad input is refused with a readable message.
        Res badKind = call("POST", "/api/items", alex, """
                {"kind":"Mood!","data":{}}""");
        assertThat(badKind.status()).isEqualTo(400);
        assertThat(badKind.body().get("error").asString()).contains("kind");
        assertThat(call("POST", "/api/items", alex, """
                {"kind":"mood","data":[1,2]}""").status()).isEqualTo(400);

        // A socket with a bad token is closed.
        CompletableFuture<Integer> closed = new CompletableFuture<>();
        WebSocket intruder = connect(new LinkedBlockingQueue<>(), closed);
        intruder.sendText("AUTH not-a-token", true).get(5, TimeUnit.SECONDS);
        assertThat(closed.get(5, TimeUnit.SECONDS)).isEqualTo(1008);

        // Each of us sees our own username in Settings, and never the other's.
        assertThat(call("GET", "/api/space", alex, null).body().get("myUsername").asString()).isEqualTo("alex");
        assertThat(call("GET", "/api/space", sam, null).body().toString()).doesNotContain("\"alex\"");

        // Sam can't just leave: Alex has to approve. Sam can call it off, and Alex can say no.
        samInbox.clear();
        Res refused = call("DELETE", "/api/me", sam, null);
        assertThat(refused.status()).isEqualTo(403);
        assertThat(refused.body().get("error").asString()).contains("approve");
        assertThat(call("POST", "/api/me/leave-request", sam, null).body().get("leaveRequest").get("by").asString())
                .isEqualTo(call("GET", "/api/space", sam, null).body().get("me").asString());
        assertThat(call("POST", "/api/me/leave-request/approve", sam, null).status()).isEqualTo(403); // not your own
        assertThat(call("POST", "/api/me/leave-request", alex, null).status()).isEqualTo(409); // one request at a time
        assertThat(call("DELETE", "/api/me/leave-request", alex, null).body().get("leaveRequest").isNull()).isTrue(); // Alex says no
        assertThat(call("GET", "/api/space", sam, null).body().get("members").size()).isEqualTo(2);

        // Asked again, and this time Alex approves: Sam's sign-in stops working and the space reopens.
        call("POST", "/api/me/leave-request", sam, null);
        assertThat(call("POST", "/api/me/leave-request/approve", alex, null).status()).isEqualTo(204);
        assertThat(call("GET", "/api/space", sam, null).status()).isEqualTo(401);
        Res afterLeave = call("GET", "/api/space", alex, null);
        assertThat(afterLeave.body().get("members").size()).isEqualTo(1);
        assertThat(afterLeave.body().get("inviteCode").asString()).hasSize(8).isNotEqualTo(code);

        // Full name and a short display name: the short one is shown, the full one kept for when it matters.
        assertThat(call("PUT", "/api/me", alex, """
                {"fullName":"Alex Tan Wei Ming","nickname":"Lexie","birthday":null}""").status()).isEqualTo(200);
        JsonNode me = memberNamed(call("GET", "/api/space", alex, null).body(), "Alex Tan Wei Ming");
        assertThat(me.get("displayName").asString()).isEqualTo("Lexie");
        assertThat(me.get("nickname").asString()).isEqualTo("Lexie");
        // Older app versions send just "displayName" (the full name): the display name stays.
        call("PUT", "/api/me", alex, """
                {"displayName":"Alex Tan","birthday":null}""");
        assertThat(memberNamed(call("GET", "/api/space", alex, null).body(), "Alex Tan").get("displayName").asString()).isEqualTo("Lexie");
        // Clearing it falls back to the first name.
        call("PUT", "/api/me", alex, """
                {"fullName":"Alex Tan","nickname":"","birthday":null}""");
        assertThat(memberNamed(call("GET", "/api/space", alex, null).body(), "Alex Tan").get("displayName").asString()).isEqualTo("Alex");
        // Gender is optional; only known values are kept.
        assertThat(call("PUT", "/api/me", alex, """
                {"fullName":"Alex Tan","gender":"male","birthday":null}""").status()).isEqualTo(200);
        assertThat(memberNamed(call("GET", "/api/space", alex, null).body(), "Alex Tan").get("gender").asString()).isEqualTo("male");
        assertThat(call("PUT", "/api/me", alex, """
                {"fullName":"Alex Tan","gender":"robot","birthday":null}""").status()).isEqualTo(400);

        // Signing out ends that token.

        assertThat(call("POST", "/api/auth/logout", alex, null).status()).isEqualTo(204);
        assertThat(call("GET", "/api/space", alex, null).status()).isEqualTo(401);
    }

    private static JsonNode memberNamed(JsonNode space, String fullName) {
        for (JsonNode m : space.get("members")) {
            if (fullName.equals(m.get("fullName").asString())) return m;
        }
        throw new AssertionError("No member called " + fullName);
    }

    private Res call(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .timeout(Duration.ofSeconds(10));
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            request.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
        } else {
            request.method(method, BodyPublishers.noBody());
        }
        var response = http.send(request.build(), BodyHandlers.ofString());
        String text = response.body();
        return new Res(response.statusCode(), text == null || text.isEmpty() ? null : json.readTree(text));
    }

    private WebSocket connect(BlockingQueue<String> inbox, CompletableFuture<Integer> closeCode) throws Exception {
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

                    @Override
                    public CompletionStage<?> onClose(WebSocket ws, int statusCode, String reason) {
                        closeCode.complete(statusCode);
                        return null;
                    }
                })
                .get(5, TimeUnit.SECONDS);
    }
}
