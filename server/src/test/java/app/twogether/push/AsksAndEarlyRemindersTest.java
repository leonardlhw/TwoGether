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
            "spring.datasource.url=jdbc:h2:mem:asks-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class AsksAndEarlyRemindersTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @org.springframework.beans.factory.annotation.Autowired
    Reminders reminders;

    record Phone(KeyPair keys, byte[] auth, BlockingQueue<byte[]> inbox) {}

    private Phone phone(HttpServer server, String path, String token) throws Exception {
        BlockingQueue<byte[]> inbox = new LinkedBlockingQueue<>();
        server.createContext(path, ex -> {
            inbox.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        KeyPair keys = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        call("POST", "/api/push/subscribe", token, "{\"endpoint\":\"http://localhost:" + server.getAddress().getPort() + path + "\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(keys.getPublic())) + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");
        return new Phone(keys, auth, inbox);
    }

    @Test
    void askAnswerBegAutoYesAndEarlyReminders() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();
        HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.start();
        Phone alexPhone = phone(server, "/a", alex);
        Phone samPhone = phone(server, "/s", sam);
        try {
            String ask = "{\"title\":\"Nasi lemak for dinner?\",\"emoji\":\"🍛\",\"to\":\"" + samId + "\"";
            String id = call("POST", "/api/items", alex, "{\"kind\":\"ask\",\"data\":" + ask + ",\"answer\":null,\"begs\":0}}").get("id").asString();
            assertThat(titles(samPhone.inbox(), samPhone.keys(), samPhone.auth())).contains("🙋 Alex asks: 🍛 Nasi lemak for dinner?");

            call("PUT", "/api/items/" + id, sam, "{\"data\":" + ask + ",\"answer\":\"no\",\"reason\":\"We had it yesterday\",\"begs\":0}}");
            assertThat(titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth())).contains("🙅 Sam said NOOOOOO");

            call("PUT", "/api/items/" + id, alex, "{\"data\":" + ask + ",\"answer\":null,\"begs\":1}}");
            assertThat(titles(samPhone.inbox(), samPhone.keys(), samPhone.auth())).contains("🥺 Alex is begging");

            call("PUT", "/api/items/" + id, sam, "{\"data\":" + ask + ",\"answer\":\"yes\",\"begs\":1}}");
            assertThat(titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth())).contains("🥳 Sam said LET'S GO!");

            // Silence means yes: not answered in time, so the server says YES for Sam, once.
            String quiet = "{\"title\":\"Bubble tea?\",\"emoji\":\"🧋\",\"to\":\"" + samId + "\",\"answer\":null,\"silenceYesAt\":\"" + java.time.Instant.now().minusSeconds(60) + "\"}";
            String quietId = call("POST", "/api/items", alex, "{\"kind\":\"ask\",\"data\":" + quiet + "}").get("id").asString();
            titles(samPhone.inbox(), samPhone.keys(), samPhone.auth());
            reminders.run(java.time.Instant.now());
            reminders.run(java.time.Instant.now());
            JsonNode after = call("GET", "/api/items?kind=ask", alex, null);
            JsonNode q = null;
            for (JsonNode a : after) if (a.get("id").asString().equals(quietId)) q = a.get("data");
            assertThat(q.get("answer").asString()).isEqualTo("yes");
            assertThat(q.get("auto").asBoolean()).isTrue();
            assertThat(titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth()).stream().filter(x -> x.startsWith("🤭"))).containsExactly("🤭 Silence means YES!");
            assertThat(titles(samPhone.inbox(), samPhone.keys(), samPhone.auth()).stream().filter(x -> x.startsWith("🤭"))).containsExactly("🤭 Too late, it's a YES");

            // A to-do at 10:00 tomorrow with "30 min before": reminded at 9:30, once, and again at 10:00.
            java.time.ZoneId kl = java.time.ZoneId.of("Asia/Kuala_Lumpur");
            LocalDate tomorrow = LocalDate.now(kl).plusDays(1);
            call("POST", "/api/items", alex, "{\"kind\":\"todo\",\"data\":{\"text\":\"Dentist\",\"done\":false,\"assignee\":\"" + alexId
                    + "\",\"dueDate\":\"" + tomorrow + "\",\"dueTime\":\"10:00\",\"remindBefore\":[30,5]}}");
            titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth());
            java.time.Instant nine29 = tomorrow.atTime(9, 29).atZone(kl).toInstant();
            reminders.run(nine29);
            assertThat(titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth()).stream().filter(x -> x.contains("Dentist"))).isEmpty();
            reminders.run(nine29.plusSeconds(120));
            reminders.run(nine29.plusSeconds(180));
            assertThat(titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth()).stream().filter(x -> x.contains("Dentist"))).containsExactly("⏰ In 30 min: Dentist");
            reminders.run(tomorrow.atTime(9, 56).atZone(kl).toInstant());
            reminders.run(tomorrow.atTime(10, 1).atZone(kl).toInstant());
            assertThat(titles(alexPhone.inbox(), alexPhone.keys(), alexPhone.auth()).stream().filter(x -> x.contains("Dentist"))).containsExactly("⏰ In 5 min: Dentist", "⏰ Dentist");
        } finally {
            server.stop(0);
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
