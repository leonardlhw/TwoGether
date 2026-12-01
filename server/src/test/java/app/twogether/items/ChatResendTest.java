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
        properties = "spring.datasource.url=jdbc:h2:mem:resend-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class ChatResendTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void aResentMessageIsSavedOnce() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String body = "{\"kind\":\"chat\",\"data\":{\"text\":\"On my way\",\"cid\":\"out-1764550000000-ab12c\"}}";
        String first = call("POST", "/api/items", alex, body).get("id").asString();
        String again = call("POST", "/api/items", alex, body).get("id").asString();
        assertThat(again).isEqualTo(first);
        assertThat(call("GET", "/api/items?kind=chat", alex, null).size()).isEqualTo(1);
        // A different message, or a made-up tag, is saved normally (a bad tag is dropped).
        call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"Hi\",\"cid\":\"out-1764550000001-zz9\"}}");
        JsonNode odd = call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"x\",\"cid\":\"%' or 1=1\"}}");
        assertThat(odd.get("data").has("cid")).isFalse();
        assertThat(call("GET", "/api/items?kind=chat", alex, null).size()).isEqualTo(3);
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
