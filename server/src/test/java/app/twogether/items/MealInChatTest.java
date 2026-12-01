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

/** A meal logged in Food also shows up in our chat. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:meal-in-chat;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class MealInChatTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void aSharedMealShowsUpInChatButAPrivateOneDoesNot() throws Exception {
        String sam = call("POST", "/api/auth/setup", null, "{\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        call("POST", "/api/items", sam, "{\"kind\":\"meal_log\",\"data\":{\"date\":\"2026-12-01\",\"slot\":\"dinner\",\"text\":\"Ramen\",\"who\":\"both\",\"place\":\"Ichiran\",\"photoId\":null,\"rating\":3}}");
        call("POST", "/api/items", sam, "{\"kind\":\"meal_log\",\"visibility\":\"private\",\"data\":{\"date\":\"2026-12-01\",\"slot\":\"snack\",\"text\":\"Secret cake\",\"who\":\"both\",\"place\":\"\",\"photoId\":null,\"rating\":0}}");
        // "Also share in chat" unticked: stays out of the chat.
        call("POST", "/api/items", sam, "{\"kind\":\"meal_log\",\"data\":{\"date\":\"2026-12-01\",\"slot\":\"lunch\",\"text\":\"Quiet salad\",\"who\":\"both\",\"place\":\"\",\"photoId\":null,\"rating\":0,\"chat\":false}}");
        JsonNode chat = call("GET", "/api/items?kind=chat", sam, null);
        java.util.List<String> meals = new java.util.ArrayList<>();
        for (JsonNode m : chat) if (m.get("data").has("meal")) meals.add(m.get("data").get("meal").get("text").asString() + "@" + m.get("data").get("meal").get("place").asString());
        assertThat(meals).containsExactly("Ramen@Ichiran");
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
