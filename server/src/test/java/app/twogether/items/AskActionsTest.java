package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** "Can I?" with "add to Plan to eat": a YES adds the plan for the asker, once; no tick, nothing added. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:ask-actions;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class AskActionsTest {

    @Value("${local.server.port}")
    int port;
    @Autowired
    app.twogether.push.Reminders reminders;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void approvedRequestsAddTheirPlan() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();
        String then = "\"then\":{\"kind\":\"food_plan\",\"data\":{\"what\":\"Nasi lemak\",\"where\":\"Village Park\",\"when\":\"tomorrow\",\"slot\":\"breakfast\"}}";

        // Asked with the tick: nothing yet; "no" adds nothing; a YES adds it for Alex, once.
        JsonNode ask = call("POST", "/api/items", alex, "{\"kind\":\"ask\",\"data\":{\"title\":\"Nasi lemak tomorrow?\",\"emoji\":\"🍛\",\"to\":\"" + samId + "\",\"answer\":null," + then + "}}");
        String path = "/api/items/" + ask.get("id").asString();
        assertThat(plans(alex).size()).isZero();
        call("PUT", path, sam, "{\"data\":{\"title\":\"Nasi lemak tomorrow?\",\"emoji\":\"🍛\",\"to\":\"" + samId + "\",\"answer\":\"no\"," + then + "}}");
        Thread.sleep(300);
        assertThat(plans(alex).size()).isZero();
        call("PUT", path, sam, "{\"data\":{\"title\":\"Nasi lemak tomorrow?\",\"emoji\":\"🍛\",\"to\":\"" + samId + "\",\"answer\":\"yes\"," + then + "}}");
        JsonNode list = waitForPlans(alex, 1);
        assertThat(list.size()).isEqualTo(1);
        JsonNode plan = list.get(0);
        assertThat(plan.get("owner").asString()).isEqualTo(alexId);
        assertThat(plan.get("data").get("what").asString()).isEqualTo("Nasi lemak");
        assertThat(plan.get("data").get("where").asString()).isEqualTo("Village Park");
        assertThat(plan.get("data").get("slot").asString()).isEqualTo("breakfast");
        assertThat(plan.get("data").get("day").asString()).isEqualTo(LocalDate.now(java.time.ZoneId.of("Asia/Kuala_Lumpur")).plusDays(1).toString());
        assertThat(plan.get("data").get("fromAsk").asString()).isEqualTo(ask.get("id").asString());
        // The request remembers it, so answering YES again doesn't add another.
        JsonNode saved = call("GET", "/api/items?kind=ask", alex, null).get(0).get("data");
        assertThat(saved.get("thenItemId").asString()).isEqualTo(plan.get("id").asString());
        call("PUT", path, sam, "{\"data\":" + saved.toString().replace("\"answer\":\"yes\"", "\"answer\":null") + "}");
        call("PUT", path, sam, "{\"data\":" + saved + "}");
        Thread.sleep(300);
        assertThat(plans(alex).size()).isEqualTo(1);

        // Without the tick: a YES adds nothing.
        JsonNode plain = call("POST", "/api/items", alex, "{\"kind\":\"ask\",\"data\":{\"title\":\"Bubble tea?\",\"emoji\":\"🧋\",\"to\":\"" + samId + "\",\"answer\":null}}");
        call("PUT", "/api/items/" + plain.get("id").asString(), sam, "{\"data\":{\"title\":\"Bubble tea?\",\"emoji\":\"🧋\",\"to\":\"" + samId + "\",\"answer\":\"yes\"}}");
        Thread.sleep(300);
        assertThat(plans(alex).size()).isEqualTo(1);

        // "Silence means yes" approves it too, and adds the plan.
        call("POST", "/api/items", alex, "{\"kind\":\"ask\",\"data\":{\"title\":\"Pizza tonight?\",\"emoji\":\"🍕\",\"to\":\"" + samId
                + "\",\"answer\":null,\"silenceYesAt\":\"2026-01-01T00:00:00Z\",\"then\":{\"kind\":\"food_plan\",\"data\":{\"what\":\"Pizza\",\"where\":\"\",\"when\":\"today\",\"slot\":\"dinner\"}}}}");
        reminders.run(Instant.now());
        assertThat(waitForPlans(alex, 2).size()).isEqualTo(2);
    }

    private JsonNode plans(String token) throws Exception {
        return call("GET", "/api/items?kind=food_plan", token, null);
    }

    private JsonNode waitForPlans(String token, int n) throws Exception {
        JsonNode list = null;
        for (int i = 0; i < 30; i++) {
            list = plans(token);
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
