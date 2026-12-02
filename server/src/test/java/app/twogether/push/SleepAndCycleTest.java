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
            "spring.datasource.url=jdbc:h2:mem:sleep-cycle-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class SleepAndCycleTest {

    @Value("${local.server.port}")
    int port;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @org.springframework.beans.factory.annotation.Autowired
    Reminders reminders;

    @Test
    void bedtimeReminderAndPeriodHeadsUp() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex Tan\"}").get("token").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();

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
        call("POST", "/api/push/subscribe", sam, "{\"endpoint\":\"http://localhost:" + pushService.getAddress().getPort() + "/p\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(phone.getPublic())) + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");
        java.time.ZoneId kl = java.time.ZoneId.of("Asia/Kuala_Lumpur");
        LocalDate today = LocalDate.now(kl);
        try {
            // Alex's periods, 28 days apart, shared: the next is likely tomorrow.
            call("POST", "/api/items", alex, "{\"kind\":\"period\",\"data\":{\"start\":\"" + today.minusDays(55) + "\",\"end\":null}}");
            call("POST", "/api/items", alex, "{\"kind\":\"period\",\"data\":{\"start\":\"" + today.minusDays(27) + "\",\"end\":null}}");
            titles(inbox, phone, auth); // whatever those posts said
            java.time.Instant morning = today.atTime(10, 0).atZone(kl).toInstant();
            reminders.run(morning);
            reminders.run(morning.plusSeconds(1800));
            assertThat(titles(inbox, phone, auth).stream().filter(x -> x.startsWith("🌸"))).containsExactly("🌸 Alex's period may start tomorrow");

            // Sam's bedtime is 23:00: reminded once in the hour after, not before, and not after good night.
            call("POST", "/api/items", sam, "{\"kind\":\"body_goal\",\"data\":{\"waterMl\":2000,\"glassMl\":250,\"poops\":1,\"bedtime\":\"23:00\"}}");
            java.time.Instant night = today.atTime(22, 50).atZone(kl).toInstant();
            reminders.run(night);
            assertThat(titles(inbox, phone, auth).stream().filter(x -> x.equals("🌙 Time for bed"))).isEmpty();
            reminders.run(night.plusSeconds(20 * 60));
            reminders.run(night.plusSeconds(35 * 60));
            assertThat(titles(inbox, phone, auth).stream().filter(x -> x.equals("🌙 Time for bed"))).containsExactly("🌙 Time for bed");
        } finally {
            pushService.stop(0);
        }
    }

    @Test
    void periodCareGoesToTheRightPhone() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex2\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null, "{\"inviteCode\":\"" + code + "\",\"username\":\"sam2\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();
        String samId = call("GET", "/api/space", sam, null).get("me").asString();

        BlockingQueue<byte[]> alexInbox = new LinkedBlockingQueue<>();
        BlockingQueue<byte[]> samInbox = new LinkedBlockingQueue<>();
        HttpServer pushService = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        pushService.createContext("/a", ex -> {
            alexInbox.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        pushService.createContext("/s", ex -> {
            samInbox.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        pushService.start();
        KeyPair alexPhone = WebPushCrypto.newKeyPair();
        KeyPair samPhone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        for (var p : List.of(java.util.Map.entry(alex, java.util.Map.entry("/a", alexPhone)), java.util.Map.entry(sam, java.util.Map.entry("/s", samPhone)))) {
            call("POST", "/api/push/subscribe", p.getKey(), "{\"endpoint\":\"http://localhost:" + pushService.getAddress().getPort() + p.getValue().getKey()
                    + "\",\"keys\":{\"p256dh\":\"" + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(p.getValue().getValue().getPublic()))
                    + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");
        }
        String today = LocalDate.now().toString();
        try {
            // Alex notes Sam's period started: Sam hears he noticed; Alex isn't told about himself.
            call("POST", "/api/items", alex, "{\"kind\":\"period\",\"data\":{\"start\":\"" + today + "\",\"end\":null,\"who\":\"" + samId + "\"}}");
            assertThat(titles(samInbox, samPhone, auth)).contains("🌸 Alex noted your period started");
            assertThat(titles(alexInbox, alexPhone, auth)).noneMatch(x -> x.startsWith("🌸"));

            // Sam asks for a hot water bottle; Alex is on the way, then done; Sam says thank you.
            JsonNode ask = call("POST", "/api/items", sam, "{\"kind\":\"care_ask\",\"data\":{\"need\":\"hotwater\",\"date\":\"" + today + "\",\"answer\":null}}");
            assertThat(titles(alexInbox, alexPhone, auth)).containsExactly("🔥 Sam needs a hot water bottle");
            String askPath = "/api/items/" + ask.get("id").asString();
            call("PUT", askPath, alex, "{\"data\":{\"need\":\"hotwater\",\"date\":\"" + today + "\",\"answer\":\"coming\"}}");
            assertThat(titles(samInbox, samPhone, auth)).containsExactly("🏃 Alex is on the way");
            call("PUT", askPath, alex, "{\"data\":{\"need\":\"hotwater\",\"date\":\"" + today + "\",\"answer\":\"done\"}}");
            assertThat(titles(samInbox, samPhone, auth)).containsExactly("💗 Alex took care of it");
            call("PUT", askPath, sam, "{\"data\":{\"need\":\"hotwater\",\"date\":\"" + today + "\",\"answer\":\"done\",\"thanks\":true}}");
            assertThat(titles(alexInbox, alexPhone, auth)).containsExactly("💗 Sam says thank you");

            // Alex sends care; Sam thanks it.
            JsonNode care = call("POST", "/api/items", alex, "{\"kind\":\"care\",\"data\":{\"action\":\"drink\",\"to\":\"" + samId + "\",\"date\":\"" + today + "\"}}");
            assertThat(titles(samInbox, samPhone, auth)).containsExactly("🫖 Alex is bringing you a warm drink");
            call("PUT", "/api/items/" + care.get("id").asString(), sam, "{\"data\":{\"action\":\"drink\",\"to\":\"" + samId + "\",\"date\":\"" + today + "\",\"thanks\":true}}");
            assertThat(titles(alexInbox, alexPhone, auth)).containsExactly("💗 Sam says thank you");
        } finally {
            pushService.stop(0);
        }
    }

    @Test
    void plannedMealsAreRemindedBeforeTheMeal() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex4\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        BlockingQueue<byte[]> inbox = new LinkedBlockingQueue<>();
        HttpServer pushService = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        pushService.createContext("/f", ex -> {
            inbox.add(ex.getRequestBody().readAllBytes());
            ex.sendResponseHeaders(201, -1);
            ex.close();
        });
        pushService.start();
        KeyPair phone = WebPushCrypto.newKeyPair();
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        call("POST", "/api/push/subscribe", alex, "{\"endpoint\":\"http://localhost:" + pushService.getAddress().getPort() + "/f\",\"keys\":{\"p256dh\":\""
                + WebPushCrypto.toBase64Url(WebPushCrypto.rawPublicKey(phone.getPublic())) + "\",\"auth\":\"" + WebPushCrypto.toBase64Url(auth) + "\"}}");
        java.time.ZoneId kl = java.time.ZoneId.of("Asia/Kuala_Lumpur");
        LocalDate tomorrow = LocalDate.now(kl).plusDays(1);
        try {
            call("POST", "/api/items", alex, "{\"kind\":\"food_plan\",\"data\":{\"what\":\"Nasi lemak\",\"where\":\"Village Park\",\"when\":\"tomorrow\",\"day\":\"" + tomorrow + "\",\"slot\":\"dinner\",\"done\":false}}");
            call("POST", "/api/items", alex, "{\"kind\":\"food_plan\",\"data\":{\"what\":\"Sushi\",\"where\":\"\",\"when\":\"tomorrow\",\"day\":\"" + tomorrow + "\",\"slot\":\"lunch\",\"done\":true}}");
            titles(inbox, phone, auth);
            java.time.Instant beforeIt = tomorrow.atTime(17, 20).atZone(kl).toInstant();
            reminders.run(beforeIt);
            assertThat(titles(inbox, phone, auth)).noneMatch(x -> x.contains("plan:"));
            reminders.run(beforeIt.plusSeconds(20 * 60));
            reminders.run(beforeIt.plusSeconds(30 * 60));
            // Once, for the dinner; the lunch we already ate isn't reminded.
            assertThat(titles(inbox, phone, auth).stream().filter(x -> x.contains("plan:"))).containsExactly("🍲 Dinner plan: Nasi lemak");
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
