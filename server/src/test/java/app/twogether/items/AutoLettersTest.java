package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:auto-letters;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class AutoLettersTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void aPresetLetterGoesOutWhenThePartnerThinksOfYouOnce() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();

        call("POST", "/api/items", alex, "{\"kind\":\"letter_auto\",\"visibility\":\"private\",\"data\":{\"to\":\"" + samId
                + "\",\"title\":\"Me too\",\"body\":\"I was thinking of you as well\",\"trigger\":\"thinking\",\"once\":true}}");
        // Sam can't see it, or read it early.
        assertThat(call("GET", "/api/items?kind=letter_auto", sam, null).size()).isZero();
        assertThat(call("GET", "/api/items?kind=letter", sam, null).size()).isZero();

        // Another kind of moment doesn't send it; "Thinking of you" does.
        call("POST", "/api/items", sam, "{\"kind\":\"love_tap\",\"data\":{\"day\":\"2026-12-01\"}}");
        call("POST", "/api/items", sam, "{\"kind\":\"nudge\",\"data\":{\"text\":\"💭 Thinking of you\",\"to\":\"" + alexId + "\",\"thinking\":true}}");
        JsonNode letters = waitForLetters(sam, 1);
        assertThat(letters.size()).isEqualTo(1);
        JsonNode l = letters.get(0);
        assertThat(l.get("owner").asString()).isEqualTo(alexId);
        assertThat(l.get("data").get("body").asString()).isEqualTo("I was thinking of you as well");
        assertThat(l.get("data").get("to").asString()).isEqualTo(samId);

        // Once only.
        call("POST", "/api/items", sam, "{\"kind\":\"nudge\",\"data\":{\"text\":\"💭 Thinking of you\",\"to\":\"" + alexId + "\",\"thinking\":true}}");
        Thread.sleep(1500);
        assertThat(call("GET", "/api/items?kind=letter", sam, null).size()).isEqualTo(1);
        assertThat(call("GET", "/api/items?kind=letter_auto", alex, null).get(0).get("data").get("sentCount").asInt()).isEqualTo(1);
    }

    private JsonNode waitForLetters(String token, int n) throws Exception {
        JsonNode list = null;
        for (int i = 0; i < 30; i++) {
            list = call("GET", "/api/items?kind=letter", token, null);
            if (list.size() >= n) {
                return list;
            }
            Thread.sleep(100);
        }
        return list;
    }

    private JsonNode call(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            b.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
        } else {
            b.method(method, BodyPublishers.noBody());
        }
        String text = http.send(b.build(), BodyHandlers.ofString()).body();
        return text.isEmpty() ? null : json.readTree(text);
    }
}
