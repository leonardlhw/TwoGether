package app.twogether.items;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:preview-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
class LinkPreviewTest {

    @Value("${local.server.port}")
    int port;

    @Test
    void readsTheShopPicture() {
        String html = "<html><head><title>Fallback</title><meta property=\"og:title\" content=\"Cosy Headphones &amp; Case\">"
                + "<meta content='/img/p.jpg?a=1&amp;b=2' property='og:image'></head></html>";
        LinkPreview.Preview p = LinkPreview.parse(html, URI.create("https://shop.example.com/item/1"));
        assertThat(p.title()).isEqualTo("Cosy Headphones & Case");
        assertThat(p.image()).isEqualTo("https://shop.example.com/img/p.jpg?a=1&b=2");
        assertThat(LinkPreview.parse("<meta property=\"og:image\" content=\"http://x.com/a.jpg\">", URI.create("http://x.com")).image()).isEmpty();
    }

    @Test
    void neverFetchesPrivateAddresses() throws Exception {
        for (String ip : new String[] {"127.0.0.1", "10.1.2.3", "192.168.0.5", "172.16.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1"}) {
            assertThat(LinkPreview.isPrivate(InetAddress.getByName(ip))).as(ip).isTrue();
        }
        assertThat(LinkPreview.isPrivate(InetAddress.getByName("93.184.216.34"))).isFalse();

        HttpClient http = HttpClient.newHttpClient();
        String token = JsonMapper.builder().build().readTree(http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/auth/setup"))
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}")).build(),
                BodyHandlers.ofString()).body()).get("token").asString();
        for (String bad : new String[] {"http://localhost:" + port + "/api/status", "http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "http://127.0.0.1:22"}) {
            int status = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/link-preview?url=" + java.net.URLEncoder.encode(bad, java.nio.charset.StandardCharsets.UTF_8)))
                    .header("Authorization", "Bearer " + token).GET().build(), BodyHandlers.ofString()).statusCode();
            assertThat(status).as(bad).isEqualTo(400);
        }
        int anonymous = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/link-preview?url=https%3A%2F%2Fexample.com")).GET().build(),
                BodyHandlers.ofString()).statusCode();
        assertThat(anonymous).isEqualTo(401);
    }
}
