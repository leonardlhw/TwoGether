package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Sharing where I am: my partner sees it with a place name; only rough coordinates go out; stopping deletes it. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:location-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class LocationTest {

    /** A stand-in for OpenStreetMap: remembers what it was asked, answers "Mid Valley, Kuala Lumpur". */
    static final List<String> asked = new CopyOnWriteArrayList<>();
    static final HttpServer fakeOsm;

    static {
        try {
            fakeOsm = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
        fakeOsm.createContext("/reverse", ex -> {
            asked.add(ex.getRequestURI().getQuery());
            byte[] body = "{\"name\":\"\",\"address\":{\"suburb\":\"Mid Valley\",\"city\":\"Kuala Lumpur\",\"country\":\"Malaysia\"}}".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        fakeOsm.start();
    }

    @DynamicPropertySource
    static void osm(DynamicPropertyRegistry r) {
        r.add("twogether.geocode.url", () -> "http://localhost:" + fakeOsm.getAddress().getPort());
    }

    @AfterAll
    static void stop() {
        fakeOsm.stop(0);
    }

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void partnerSeesWhereIAmUntilIStop() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();

        JsonNode saved = call("PUT", "/api/location", alex, "{\"lat\":3.117812,\"lng\":101.677312,\"accuracy\":25,\"lang\":\"en\"}");
        assertThat(saved.get("data").get("place").asString()).isEqualTo("Mid Valley, Kuala Lumpur");
        // Only rough coordinates (3 decimals) ever left the server.
        assertThat(asked).hasSize(1);
        assertThat(asked.get(0)).contains("lat=3.118").contains("lon=101.677").doesNotContain("3.117812");

        // Sam sees it.
        JsonNode seen = call("GET", "/api/items?kind=location", sam, null);
        assertThat(seen.size()).isEqualTo(1);
        assertThat(seen.get(0).get("data").get("place").asString()).isEqualTo("Mid Valley, Kuala Lumpur");

        // A few metres later: same record, no new lookup.
        call("PUT", "/api/location", alex, "{\"lat\":3.1179,\"lng\":101.6774,\"lang\":\"en\"}");
        assertThat(asked).hasSize(1);
        assertThat(call("GET", "/api/items?kind=location", sam, null).size()).isEqualTo(1);

        // Nonsense is refused; stopping removes it for both.
        assertThat(send("PUT", "/api/location", alex, "{\"lat\":200,\"lng\":0}")).isEqualTo(400);
        assertThat(send("DELETE", "/api/location", alex, null)).isEqualTo(204);
        assertThat(call("GET", "/api/items?kind=location", sam, null).size()).isZero();
    }

    private int send(String method, String path, String token, String body) throws Exception {
        return request(method, path, token, body).statusCode();
    }

    private JsonNode call(String method, String path, String token, String body) throws Exception {
        String text = request(method, path, token, body).body();
        return text.isEmpty() ? null : json.readTree(text);
    }

    private java.net.http.HttpResponse<String> request(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            b.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
        } else {
            b.method(method, BodyPublishers.noBody());
        }
        return http.send(b.build(), BodyHandlers.ofString());
    }
}
