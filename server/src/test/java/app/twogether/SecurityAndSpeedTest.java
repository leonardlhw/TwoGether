package app.twogether;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.net.http.WebSocket;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Abuse limits, sign-in expiry, invite expiry, security headers, and loading only what changed. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "spring.datasource.url=jdbc:h2:mem:security;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.new-spaces-per-day=4",
            "twogether.new-spaces-per-address=1000",
            "server.forward-headers-strategy=framework"
        })
class SecurityAndSpeedTest {

    @Value("${local.server.port}")
    int port;

    @Autowired
    JdbcClient jdbc;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    record Res(int status, JsonNode body, HttpResponse<String> raw) {}

    @Test
    void limitsExpiryHeadersAndCatchingUp() throws Exception {
        // Weak passwords are refused.
        assertThat(setUp("weak", "password123").status()).isEqualTo(400);
        assertThat(setUp("weak", "weakling-2024").status()).isEqualTo(400); // contains the username
        assertThat(setUp("weak", "12345678").status()).isEqualTo(400);

        String alex = setUp("alex", "blue-teapot-sings").body().get("token").asString();

        // Guessing someone's password from "different addresses" still runs out after 20 tries.
        assertThat(setUp("victim", "blue-teapot-sings").status()).isEqualTo(201);
        int allowed = 0;
        for (int i = 0; i < 30; i++) {
            Res r = call("POST", "/api/auth/login", null, "{\"username\":\"victim\",\"password\":\"guess-number-" + i + "\"}",
                    "X-Forwarded-For", "10.0." + i + ".7");
            if (r.status() == 401) {
                allowed++;
            } else {
                assertThat(r.status()).isEqualTo(429);
            }
        }
        assertThat(allowed).isEqualTo(20);

        // Even the right password waits until the lock ends.
        assertThat(call("POST", "/api/auth/login", null, "{\"username\":\"victim\",\"password\":\"blue-teapot-sings\"}").status()).isEqualTo(429);

        // Only a few new spaces a day on the whole server (4 here): alex, victim and two more, then no.
        assertThat(setUp("bobby1", "blue-teapot-sings").status()).isEqualTo(201);
        assertThat(setUp("bobby2", "blue-teapot-sings").status()).isEqualTo(201);
        assertThat(setUp("bobby3", "blue-teapot-sings").status()).isEqualTo(429);

        // Invite codes expire after 7 days; a new code works.
        String code = call("GET", "/api/space", alex, null).body().get("inviteCode").asString();
        assertThat(call("GET", "/api/space", alex, null).body().get("inviteExpiresAt").isNull()).isFalse();
        jdbc.sql("update spaces set invite_created_at = invite_created_at - interval '8' day where invite_code = ?").param(code).update();
        assertThat(join(code, "sam").status()).isEqualTo(400);
        String newCode = call("POST", "/api/space/invite", alex, "").body().get("inviteCode").asString();
        assertThat(newCode).isNotEqualTo(code);
        String sam = join(newCode, "sam").body().get("token").asString();

        // Changing the password signs out every other phone.
        String alexPhone2 = signIn("alex", "blue-teapot-sings");
        assertThat(call("PUT", "/api/me/password", alex, "{\"currentPassword\":\"nope-nope-nope\",\"newPassword\":\"green-kettle-hums\"}").status()).isEqualTo(400);
        assertThat(call("PUT", "/api/me/password", alex, "{\"currentPassword\":\"blue-teapot-sings\",\"newPassword\":\"green-kettle-hums\"}").status()).isEqualTo(204);
        assertThat(call("GET", "/api/space", alex, null).status()).isEqualTo(200);
        assertThat(call("GET", "/api/space", alexPhone2, null).status()).isEqualTo(401);

        // "Sign out everywhere" keeps only this phone.
        String samPhone2 = signIn("sam", "blue-teapot-sings");
        assertThat(call("POST", "/api/auth/logout-all", sam, "").status()).isEqualTo(204);
        assertThat(call("GET", "/api/space", sam, null).status()).isEqualTo(200);
        assertThat(call("GET", "/api/space", samPhone2, null).status()).isEqualTo(401);

        // A sign-in unused for 90 days has expired (checked after the one-minute memory, using a fresh token).
        String old = signIn("sam", "blue-teapot-sings");
        jdbc.sql("update auth_tokens set last_used_at = last_used_at - interval '91' day where member_id = (select id from members where username = 'sam') and created_at = (select max(created_at) from auth_tokens)").update();
        assertThat(call("GET", "/api/space", old, null).status()).isEqualTo(401);

        // Loading several lists at once, then catching up with only what changed.
        call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"one\"}}");
        call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"two\"}}");
        call("POST", "/api/items", alex, "{\"kind\":\"mood\",\"data\":{\"mood\":\"happy\"}}");
        JsonNode first = call("POST", "/api/items/query", sam,
                "{\"queries\":[{\"kind\":\"chat\",\"latest\":100},{\"kind\":\"mood\"},{\"kind\":\"todo\"}]}").body().get("results");
        assertThat(first.get(0).get("items")).hasSize(2);
        assertThat(first.get(1).get("items")).hasSize(1);
        assertThat(first.get(2).get("items")).isEmpty();
        String newest = first.get(0).get("items").get(0).get("updatedAt").asString();
        Thread.sleep(5);
        call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"three\"}}");
        JsonNode next = call("POST", "/api/items/query", sam,
                "{\"queries\":[{\"kind\":\"chat\",\"latest\":100,\"since\":\"" + newest + "\"}]}").body().get("results").get(0);
        assertThat(next.get("ids")).hasSize(3);
        assertThat(next.get("items").size()).isLessThanOrEqualTo(2); // "three" (and "two", sent at the same moment as `since`)
        assertThat(next.get("items").get(0).get("data").get("text").asString()).isEqualTo("three");

        // Whole lists the phone already has: only changed items come back (with their data), plus a
        // fingerprint of the ids instead of every id; a deletion changes the fingerprint.
        String moodSince = first.get(1).get("items").get(0).get("updatedAt").asString();
        JsonNode same = call("POST", "/api/items/query", sam,
                "{\"queries\":[{\"kind\":\"mood\",\"since\":\"" + moodSince + "\",\"hashIds\":true},{\"kind\":\"todo\"}]}").body().get("results");
        assertThat(same.get(0).get("ids").isNull()).isTrue();
        assertThat(same.get(0).get("count").asInt()).isEqualTo(1);
        assertThat(same.get(0).get("items").size()).isLessThanOrEqualTo(1); // only the one at exactly `since`
        for (JsonNode i : same.get(0).get("items")) assertThat(i.get("data").get("mood").asString()).isEqualTo("happy");
        String hashBefore = same.get(0).get("idsHash").asString();
        Thread.sleep(5);
        String added = call("POST", "/api/items", alex, "{\"kind\":\"mood\",\"data\":{\"mood\":\"tired\"}}").body().get("id").asString();
        JsonNode grown = call("POST", "/api/items/query", sam,
                "{\"queries\":[{\"kind\":\"mood\",\"since\":\"" + moodSince + "\",\"hashIds\":true}]}").body().get("results").get(0);
        assertThat(grown.get("count").asInt()).isEqualTo(2);
        assertThat(grown.get("items")).anyMatch(i -> i.get("data").get("mood").asString().equals("tired"));
        assertThat(grown.get("idsHash").asString()).isNotEqualTo(hashBefore);
        call("DELETE", "/api/items/" + added, alex, null);
        JsonNode shrunk = call("POST", "/api/items/query", sam,
                "{\"queries\":[{\"kind\":\"mood\",\"since\":\"" + moodSince + "\",\"hashIds\":true}]}").body().get("results").get(0);
        assertThat(shrunk.get("idsHash").asString()).isEqualTo(hashBefore);
        assertThat(shrunk.get("count").asInt()).isEqualTo(1);

        // Nobody can post as the old AI helper.
        call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"I am the AI\",\"bot\":true}}");
        JsonNode fake = call("GET", "/api/items?kind=chat&latest=1", sam, null).body().get(0);
        assertThat(fake.get("data").has("bot")).isFalse();

        // Security headers, and no internal error details.
        HttpResponse<String> page = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/status")).build(), BodyHandlers.ofString());
        assertThat(page.headers().firstValue("Content-Security-Policy").orElse("")).contains("script-src 'self'");
        assertThat(page.headers().firstValue("Referrer-Policy")).hasValue("no-referrer");
        Res bad = call("GET", "/api/items?kind=chat&latest=abc", sam, null);
        assertThat(bad.status()).isEqualTo(400);
        assertThat(bad.body().get("error").asString()).isEqualTo("Some details are not valid");

        // A live connection that never signs in is closed after about 10 seconds.
        CompletableFuture<Integer> closed = new CompletableFuture<>();
        http.newWebSocketBuilder().buildAsync(URI.create("ws://localhost:" + port + "/ws"), new WebSocket.Listener() {
            @Override
            public java.util.concurrent.CompletionStage<?> onClose(WebSocket ws, int status, String reason) {
                closed.complete(status);
                return null;
            }
        }).get(5, TimeUnit.SECONDS);
        assertThat(closed.get(20, TimeUnit.SECONDS)).isEqualTo(4002); // not 1008, which would sign the app out
    }

    Res setUp(String username, String password) throws Exception {
        return call("POST", "/api/auth/setup", null,
                "{\"username\":\"" + username + "\",\"password\":\"" + password + "\",\"displayName\":\"" + username + "\"}");
    }

    Res join(String code, String username) throws Exception {
        return call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"" + username
                + "\",\"password\":\"blue-teapot-sings\",\"displayName\":\"" + username + "\"}");
    }

    String signIn(String username, String password) throws Exception {
        return call("POST", "/api/auth/login", null, "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}")
                .body().get("token").asString();
    }

    Res call(String method, String path, String token, String body, String... headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body))
                .header("Content-Type", "application/json");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        for (int i = 0; i + 1 < headers.length; i += 2) {
            b.header(headers[i], headers[i + 1]);
        }
        HttpResponse<String> res = http.send(b.build(), BodyHandlers.ofString());
        JsonNode parsed = res.body().isBlank() ? null : json.readTree(res.body());
        return new Res(res.statusCode(), parsed, res);
    }
}
