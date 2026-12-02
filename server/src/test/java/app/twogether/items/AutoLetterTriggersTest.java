package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:auto-letter-triggers;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class AutoLetterTriggersTest {

    @Value("${local.server.port}")
    int port;

    @Autowired
    AutoLetters autoLetters;

    @Autowired
    app.twogether.space.MemberRepository members;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void kissYesChoreBedtimeAndComingBackEachSendTheirLetter() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();
        for (String trigger : new String[] {"kiss", "yes", "chore", "bedtime", "back", "period"}) {
            call("POST", "/api/items", alex, "{\"kind\":\"letter_auto\",\"visibility\":\"private\",\"data\":{\"to\":\"" + samId
                    + "\",\"title\":\"" + trigger + "\",\"body\":\"For " + trigger + "\",\"trigger\":\"" + trigger + "\",\"once\":true}}");
        }

        // Sam sends a kiss in chat.
        call("POST", "/api/items", sam, "{\"kind\":\"chat\",\"data\":{\"avatar\":{\"action\":\"kiss\"}}}");
        // Sam says LET'S GO to Alex's "Can I?".
        JsonNode ask = call("POST", "/api/items", alex, "{\"kind\":\"ask\",\"data\":{\"title\":\"Game night?\",\"emoji\":\"🎮\",\"to\":\"" + samId + "\",\"answer\":null}}");
        call("PUT", "/api/items/" + ask.get("id").asString(), sam, "{\"data\":{\"title\":\"Game night?\",\"emoji\":\"🎮\",\"to\":\"" + samId + "\",\"answer\":\"yes\",\"auto\":false}}");
        // Alex ticks "Sam did it" for a chore: it counts for Sam.
        call("POST", "/api/items", alex, "{\"kind\":\"chore_done\",\"data\":{\"choreId\":\"x\",\"title\":\"Cook dinner\",\"points\":3,\"by\":\"" + samId + "\"}}");
        // Sam goes to bed.
        call("POST", "/api/items", sam, "{\"kind\":\"sleep\",\"data\":{\"start\":\"2026-12-01T15:00:00Z\",\"end\":null}}");
        // Alex notes that Sam's period started (logged for Sam): Sam's comfort letter arrives.
        call("POST", "/api/items", alex, "{\"kind\":\"period\",\"data\":{\"start\":\"" + java.time.LocalDate.now() + "\",\"end\":null,\"who\":\"" + samId + "\"}}");
        // An old period added afterwards doesn't count.
        call("POST", "/api/items", sam, "{\"kind\":\"period\",\"data\":{\"start\":\"2026-01-01\",\"end\":null}}");
        // Sam opens the app, then again 4 days later.
        java.util.UUID sid = java.util.UUID.fromString(samId);
        java.time.Instant later = java.time.Instant.now().plus(java.time.Duration.ofDays(1));
        autoLetters.seen(sid, members.spaceOf(sid), later);
        autoLetters.seen(sid, members.spaceOf(sid), later.plus(java.time.Duration.ofDays(4)));

        JsonNode letters = waitForLetters(sam, 6);
        java.util.Set<String> autos = new java.util.TreeSet<>();
        for (JsonNode l : letters) {
            autos.add(l.get("data").get("auto").asString());
            assertThat(l.get("owner").asString()).isEqualTo(alexId);
            assertThat(l.get("data").get("fromAuto").asString()).isNotBlank();
        }
        assertThat(autos).containsExactlyInAnyOrder("kiss", "yes", "chore", "bedtime", "back", "period");
        assertThat(letters.size()).isEqualTo(6);
    }

    @Test
    void onceADayLetterComesBackTheNextDay() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex5\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam5\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();
        JsonNode auto = call("POST", "/api/items", alex, "{\"kind\":\"letter_auto\",\"visibility\":\"private\",\"data\":{\"to\":\"" + samId
                + "\",\"title\":\"Love\",\"body\":\"Back at you\",\"trigger\":\"love\",\"once\":false,\"repeat\":\"daily\"}}");
        // Twice today: one letter.
        call("POST", "/api/items", sam, "{\"kind\":\"love_tap\",\"data\":{\"day\":\"2026-12-02\"}}");
        waitForLetters(sam, 1);
        call("POST", "/api/items", sam, "{\"kind\":\"love_tap\",\"data\":{\"day\":\"2026-12-02\"}}");
        Thread.sleep(500);
        assertThat(call("GET", "/api/items?kind=letter", sam, null).size()).isEqualTo(1);
        // As if the last one was yesterday: today's tap sends it again.
        JsonNode saved = call("GET", "/api/items?kind=letter_auto", alex, null).get(0).get("data");
        String yesterday = java.time.Instant.now().minus(java.time.Duration.ofDays(1)).toString();
        call("PUT", "/api/items/" + auto.get("id").asString(), alex, "{\"data\":" + saved.toString().replaceAll("\"lastSentAt\":\"[^\"]*\"", "\"lastSentAt\":\"" + yesterday + "\"") + "}");
        call("POST", "/api/items", sam, "{\"kind\":\"love_tap\",\"data\":{\"day\":\"2026-12-02\"}}");
        assertThat(waitForLetters(sam, 2).size()).isEqualTo(2);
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
