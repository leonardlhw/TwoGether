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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Recurring spending and income: weekly on chosen days or monthly, each added once. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:recurring-money;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class RecurringMoneyTest {

    @Value("${local.server.port}")
    int port;

    @Autowired
    Bills bills;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void weeklyAndMonthlySpendingAndIncomeAreAddedOnce() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kuala_Lumpur"));
        int dow = today.getDayOfWeek().getValue() % 7;

        // Pocket money every day, started 3 days ago: 4 records (3 days ago … today).
        call("POST", "/api/items", alex, "{\"kind\":\"bill\",\"visibility\":\"private\",\"data\":{\"name\":\"Pocket money\",\"amount\":1000,\"category\":\"Allowance\",\"type\":\"income\",\"repeat\":\"weekly\",\"weekdays\":[0,1,2,3,4,5,6],\"start\":\""
                + today.minusDays(3) + "\",\"day\":1,\"split\":\"personal\",\"paidBy\":\"" + alexId + "\",\"active\":true,\"from\":\"\"}}");
        // Badminton on today's weekday, started a week ago: 2 records.
        call("POST", "/api/items", alex, "{\"kind\":\"bill\",\"data\":{\"name\":\"Badminton\",\"amount\":2000,\"category\":\"Sports\",\"repeat\":\"weekly\",\"weekdays\":[" + dow + "],\"start\":\""
                + today.minusDays(7) + "\",\"day\":1,\"split\":\"equal\",\"paidBy\":\"" + alexId + "\",\"active\":true,\"from\":\"\"}}");
        // Salary every month on today's date: 1 income record.
        call("POST", "/api/items", alex, "{\"kind\":\"bill\",\"visibility\":\"private\",\"data\":{\"name\":\"Salary\",\"amount\":350000,\"category\":\"Salary\",\"type\":\"income\",\"day\":"
                + today.getDayOfMonth() + ",\"split\":\"personal\",\"paidBy\":\"" + alexId + "\",\"active\":true,\"from\":\"\"}}");
        // Not started yet: nothing.
        call("POST", "/api/items", alex, "{\"kind\":\"bill\",\"data\":{\"name\":\"Later\",\"amount\":500,\"category\":\"Food\",\"repeat\":\"weekly\",\"weekdays\":[0,1,2,3,4,5,6],\"start\":\""
                + today.plusDays(1) + "\",\"day\":1,\"split\":\"equal\",\"paidBy\":\"" + alexId + "\",\"active\":true,\"from\":\"\"}}");

        bills.run(Instant.now());
        bills.run(Instant.now());
        call("POST", "/api/bills/run", alex, null);

        JsonNode incomes = call("GET", "/api/items?kind=income", alex, null);
        JsonNode expenses = call("GET", "/api/items?kind=expense", alex, null);
        assertThat(count(incomes, "Pocket money")).isEqualTo(4);
        assertThat(count(incomes, "Salary")).isEqualTo(1);
        assertThat(count(expenses, "Badminton")).isEqualTo(2);
        assertThat(count(expenses, "Later")).isZero();
        for (JsonNode i : incomes) {
            if ("Pocket money".equals(i.get("data").get("note").asString())) {
                assertThat(i.get("data").get("category").asString()).isEqualTo("Allowance");
                assertThat(i.get("visibility").asString()).isEqualTo("private");
                assertThat(i.get("data").has("paidBy")).isFalse();
            }
        }
        for (JsonNode e : expenses) {
            if ("Badminton".equals(e.get("data").get("note").asString())) {
                assertThat(e.get("data").get("category").asString()).isEqualTo("Sports");
                assertThat(e.get("data").get("split").asString()).isEqualTo("equal");
            }
        }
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
