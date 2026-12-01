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
        properties = "spring.datasource.url=jdbc:h2:mem:letter-opened;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class LetterOpenedTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void theWriterSeesWhenTheLetterWasOpenedAndOnlyTheReaderCanOpenIt() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();
        JsonNode letter = call("POST", "/api/items", alex, "{\"kind\":\"letter\",\"data\":{\"to\":\"" + samId + "\",\"title\":\"Hi\",\"body\":\"Love you\",\"openOn\":\"2026-01-01\",\"openAt\":\"\"}}");
        String id = letter.get("id").asString();

        // The writer can't mark it opened themselves.
        call("POST", "/api/items/" + id + "/opened", alex, null);
        assertThat(call("GET", "/api/items?kind=letter", alex, null).get(0).get("data").has("openedAt")).isFalse();

        // Before it's opened, Alex can still change it.
        String data = "{\"data\":{\"to\":\"" + samId + "\",\"title\":\"Hi again\",\"body\":\"Love you lots\",\"openOn\":\"2026-01-01\",\"openAt\":\"\"}}";
        assertThat(status("PUT", "/api/items/" + id, alex, data)).isEqualTo(200);
        assertThat(status("DELETE", "/api/items/" + id, sam, null)).isEqualTo(403);

        // Sam opens it: Alex sees when; opening again keeps the first time.
        String first = call("POST", "/api/items/" + id + "/opened", sam, null).get("data").get("openedAt").asString();
        assertThat(first).isNotBlank();
        call("POST", "/api/items/" + id + "/opened", sam, null);
        assertThat(call("GET", "/api/items?kind=letter", alex, null).get(0).get("data").get("openedAt").asString()).isEqualTo(first);

        // Opened: it can't be changed or removed any more.
        assertThat(status("PUT", "/api/items/" + id, alex, data)).isEqualTo(403);
        assertThat(status("DELETE", "/api/items/" + id, alex, null)).isEqualTo(403);
        assertThat(call("GET", "/api/items?kind=letter", alex, null).get(0).get("data").get("title").asString()).isEqualTo("Hi again");

        // A letter read before the app kept track: Sam's phone reports it, marked "earlier".
        JsonNode old = call("POST", "/api/items", alex, "{\"kind\":\"letter\",\"data\":{\"to\":\"" + samId + "\",\"title\":\"Old one\",\"body\":\"x\",\"openOn\":\"2026-01-01\",\"openAt\":\"\"}}");
        JsonNode reported = call("POST", "/api/items/" + old.get("id").asString() + "/opened?earlier=true", sam, null);
        assertThat(reported.get("data").get("openedEarlier").asBoolean()).isTrue();
        assertThat(reported.get("data").get("openedAt").asString()).isNotBlank();
    }

    private int status(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Authorization", "Bearer " + token);
        if (body != null) {
            b.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
        } else {
            b.method(method, BodyPublishers.noBody());
        }
        return http.send(b.build(), BodyHandlers.ofString()).statusCode();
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
