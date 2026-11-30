package app.twogether.push;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "spring.datasource.url=jdbc:h2:mem:budget-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class BudgetAlertTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void warnsAtEightyPercentAndWhenOverOncePerMonth() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}");

        BlockingQueue<byte[]> inbox = new LinkedBlockingQueue<>();
        HttpServer pushService = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        pushService.createContext("/p", ex -> {
            inbox.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        pushService.start();
        KeyPair phone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        // Alex's own phone: the budget alert goes to both of us (Alex's own expenses are otherwise quiet for Alex).
        call("POST", "/api/push/subscribe", alex, "{\"endpoint\":\"http://localhost:" + pushService.getAddress().getPort() + "/p\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(phone.getPublic())) + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");
        String day = LocalDate.now().toString();
        try {
            call("POST", "/api/items", alex, "{\"kind\":\"budget\",\"data\":{\"monthly\":10000,\"currency\":\"RM\"}}");
            String expense = "{\"kind\":\"expense\",\"data\":{\"amount\":%d,\"note\":\"x\",\"category\":\"Food\",\"paidBy\":\"" + alexId + "\",\"split\":\"%s\",\"date\":\"" + day + "\"}}";
            call("POST", "/api/items", alex, expense.formatted(5000, "equal"));
            call("POST", "/api/items", alex, expense.formatted(90000, "personal")); // not shared spending
            assertThat(titles(inbox, phone, auth)).isEmpty();

            call("POST", "/api/items", alex, expense.formatted(3500, "equal")); // 85%
            assertThat(titles(inbox, phone, auth)).containsExactly("⚠️ 85% of our budget used");
            call("POST", "/api/items", alex, expense.formatted(500, "equal")); // 90%: already told
            assertThat(titles(inbox, phone, auth)).isEmpty();
            call("POST", "/api/items", alex, expense.formatted(2000, "other")); // 110%
            assertThat(titles(inbox, phone, auth)).containsExactly("🚨 Over our budget");
            call("POST", "/api/items", alex, expense.formatted(2000, "equal"));
            assertThat(titles(inbox, phone, auth)).isEmpty();
        } finally {
            pushService.stop(0);
        }
    }

    private List<String> titles(BlockingQueue<byte[]> inbox, KeyPair phone, byte[] auth) throws Exception {
        List<String> out = new ArrayList<>();
        byte[] body;
        while ((body = inbox.poll(2, TimeUnit.SECONDS)) != null) {
            out.add(json.readTree(PushTestSupport.decrypt(body, phone, auth)).get("title").asString());
        }
        return out;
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
