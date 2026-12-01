package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Long chats load in pages, going back: each page is the messages just older than the last one. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:chat-paging;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class ChatPagingTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void olderPagesFollowOnWithoutGapsOrRepeats() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        for (int i = 1; i <= 50; i++) {
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"m" + i + "\"}}");
        }
        java.util.List<String> seen = new java.util.ArrayList<>();
        JsonNode page = call("GET", "/api/items?kind=chat&latest=20", alex, null);
        while (page.size() > 0) {
            for (JsonNode m : page) seen.add(m.get("data").get("text").asString());
            JsonNode last = page.get(page.size() - 1);
            page = call("GET", "/api/items?kind=chat&latest=20&beforeAt=" + java.net.URLEncoder.encode(last.get("createdAt").asString(), java.nio.charset.StandardCharsets.UTF_8)
                    + "&beforeId=" + last.get("id").asString(), alex, null);
        }
        java.util.List<String> expected = new java.util.ArrayList<>();
        for (int i = 50; i >= 1; i--) expected.add("m" + i);
        // Every message exactly once (two sent in the same millisecond may swap places).
        assertThat(seen).hasSize(50).containsExactlyInAnyOrderElementsOf(expected);
    }

    static long count(JsonNode list, String note) {
        long n = 0;
        for (JsonNode x : list) {
            if (note.equals(x.get("data").get("note").asString())) n++;
        }
        return n;
    }

    JsonNode call(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body));
        if (token != null) req.header("Authorization", "Bearer " + token);
        String text = http.send(req.build(), BodyHandlers.ofString()).body();
        return text.isBlank() ? null : json.readTree(text);
    }
}
