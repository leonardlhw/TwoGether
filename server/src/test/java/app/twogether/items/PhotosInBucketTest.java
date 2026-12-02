package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** With a bucket set up, photos are kept there (not in the database), moved there, and removed with their owner. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:bucket-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class PhotosInBucketTest {

    /** A stand-in for Cloudflare R2 on this machine: keeps files in memory, insists on a signed request. */
    static final Map<String, byte[]> bucket = new ConcurrentHashMap<>();
    static final HttpServer fakeR2;

    static {
        try {
            fakeR2 = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
        fakeR2.createContext("/twogether/", ex -> {
            String auth = ex.getRequestHeaders().getFirst("Authorization");
            String key = ex.getRequestURI().getPath().substring("/twogether/".length());
            if (auth == null || !auth.startsWith("AWS4-HMAC-SHA256 Credential=test-key/")) {
                ex.sendResponseHeaders(403, -1);
            } else if (ex.getRequestMethod().equals("PUT")) {
                bucket.put(key, ex.getRequestBody().readAllBytes());
                ex.sendResponseHeaders(200, -1);
            } else if (ex.getRequestMethod().equals("GET")) {
                byte[] b = bucket.get(key);
                if (b == null) {
                    ex.sendResponseHeaders(404, -1);
                } else {
                    ex.sendResponseHeaders(200, b.length);
                    ex.getResponseBody().write(b);
                }
            } else {
                bucket.remove(key);
                ex.sendResponseHeaders(204, -1);
            }
            ex.close();
        });
        fakeR2.start();
    }

    @DynamicPropertySource
    static void bucketSettings(DynamicPropertyRegistry r) {
        r.add("twogether.files.endpoint", () -> "http://localhost:" + fakeR2.getAddress().getPort());
        r.add("twogether.files.bucket", () -> "twogether");
        r.add("twogether.files.access-key-id", () -> "test-key");
        r.add("twogether.files.secret-access-key", () -> "test-secret");
    }

    @AfterAll
    static void stop() {
        fakeR2.stop(0);
    }

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PhotoMover mover;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void photosLiveInTheBucket() throws Exception {
        String alex = token("/api/auth/setup", "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}");
        String code = call("GET", "/api/space", alex).get("inviteCode").asString();
        String sam = token("/api/auth/join",
                "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}");

        // Upload: the bytes go to the bucket, the database only keeps the details.
        byte[] jpeg = new byte[200_000];
        new java.util.Random(1).nextBytes(jpeg);
        String id = upload(alex, jpeg);
        assertThat(bucket.get("photos/" + id)).isEqualTo(jpeg);
        assertThat(jdbc.sql("select bytes is null from photos where id = ?").param(UUID.fromString(id)).query(Boolean.class).single()).isTrue();

        // Sam sees it; nobody signed out does.
        var got = http.send(HttpRequest.newBuilder(uri("/api/photos/" + id)).header("Authorization", "Bearer " + sam).build(), BodyHandlers.ofByteArray());
        assertThat(got.statusCode()).isEqualTo(200);
        assertThat(got.body()).isEqualTo(jpeg);
        assertThat(http.send(HttpRequest.newBuilder(uri("/api/photos/" + id)).build(), BodyHandlers.discarding()).statusCode()).isIn(401, 403);

        // An older photo still in the database gets moved over, and still shows.
        UUID old = UUID.randomUUID();
        UUID alexId = jdbc.sql("select id from members where username = 'alex'").query(UUID.class).single();
        jdbc.sql("insert into photos (id, owner_id, content_type, bytes, size_bytes, created_at) values (?, ?, 'image/jpeg', ?, 3, current_timestamp)")
                .params(old, alexId, new byte[] {1, 2, 3}).update();
        assertThat(mover.moveAll()).isEqualTo(1);
        assertThat(bucket.get("photos/" + old)).containsExactly(1, 2, 3);
        assertThat(jdbc.sql("select count(*) from photos where bytes is not null").query(Integer.class).single()).isZero();
        var oldGot = http.send(HttpRequest.newBuilder(uri("/api/photos/" + old)).header("Authorization", "Bearer " + sam).build(), BodyHandlers.ofByteArray());
        assertThat(oldGot.body()).containsExactly(1, 2, 3);

        // Deleting a photo removes the file too.
        assertThat(send("DELETE", "/api/photos/" + id, alex).statusCode()).isEqualTo(204);
        assertThat(bucket).doesNotContainKey("photos/" + id);

        // When Sam's account goes, Sam's photos leave the bucket too.
        String samsPhoto = upload(sam, new byte[] {9, 9});
        assertThat(bucket).containsKey("photos/" + samsPhoto);
        call("POST", "/api/me/leave-request", sam);
        assertThat(send("POST", "/api/me/leave-request/approve", alex).statusCode()).isLessThan(300);
        assertThat(bucket).doesNotContainKey("photos/" + samsPhoto);
        assertThat(bucket).containsKey("photos/" + old);
    }

    private String upload(String token, byte[] bytes) throws Exception {
        var r = http.send(HttpRequest.newBuilder(uri("/api/photos")).header("Authorization", "Bearer " + token)
                .header("Content-Type", "image/jpeg").POST(BodyPublishers.ofByteArray(bytes)).build(), BodyHandlers.ofString());
        assertThat(r.statusCode()).isEqualTo(201);
        return json.readTree(r.body()).get("id").asString();
    }

    private String token(String path, String body) throws Exception {
        var r = http.send(HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json").POST(BodyPublishers.ofString(body)).build(),
                BodyHandlers.ofString());
        return json.readTree(r.body()).get("token").asString();
    }

    private JsonNode call(String method, String path, String token) throws Exception {
        String text = send(method, path, token).body();
        return text.isEmpty() ? null : json.readTree(text);
    }

    private java.net.http.HttpResponse<String> send(String method, String path, String token) throws Exception {
        return http.send(HttpRequest.newBuilder(uri(path)).header("Authorization", "Bearer " + token)
                .method(method, BodyPublishers.noBody()).build(), BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
