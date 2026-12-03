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
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "spring.datasource.url=jdbc:h2:mem:reminders-test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
            "twogether.push.allow-http-endpoints=true"
        })
class RemindersAndReactionsTest {

    @Value("${local.server.port}")
    int port;

    @Autowired
    Reminders reminders;

    @Autowired
    app.twogether.items.Bills bills;

    final HttpClient http = HttpClient.newHttpClient();
    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void reactionsCheckInsFullJarsAndTimedReminders() throws Exception {
        String alex = call("POST", "/api/auth/setup", null, "{\"username\":\"alex\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Alex\"}").get("token").asString();
        String alexId = call("GET", "/api/space", alex, null).get("me").asString();
        String code = call("GET", "/api/space", alex, null).get("inviteCode").asString();
        String sam = call("POST", "/api/auth/join", null,
                "{\"inviteCode\":\"" + code + "\",\"username\":\"sam\",\"password\":\"blue-teapot-sings\",\"displayName\":\"Sam\"}").get("token").asString();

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

        try {
            // Alex reacts to Sam's message: Sam hears about it, once (changing nothing else is quiet).
            JsonNode msg = call("POST", "/api/items", sam, "{\"kind\":\"chat\",\"data\":{\"text\":\"Dinner at 7?\"}}");
            String msgId = msg.get("id").asString();
            call("PUT", "/api/items/" + msgId, alex, "{\"data\":{\"text\":\"Dinner at 7?\",\"reactions\":{\"" + alexId + "\":\"❤️\"}}}");
            JsonNode reaction = next(inbox, phone, auth);
            assertThat(reaction.get("title").asString()).isEqualTo("Alex reacted ❤️");
            assertThat(reaction.get("body").asString()).isEqualTo("to “Dinner at 7?”");

            // A chat from Alex carries Sam's unread count for the app icon badge.
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"text\":\"On my way\"}}");
            JsonNode chat = next(inbox, phone, auth);
            assertThat(chat.get("title").asString()).isEqualTo("Alex");
            assertThat(chat.get("badge").asInt()).isEqualTo(1);

            // Alex is home safe.
            call("POST", "/api/items", alex, "{\"kind\":\"checkin\",\"data\":{\"type\":\"home\"}}");
            assertThat(next(inbox, phone, auth).get("title").asString()).isEqualTo("🏠 Alex is home safe");

            // The daily love check-in.
            call("POST", "/api/items", alex, "{\"kind\":\"love_tap\",\"data\":{\"day\":\"2026-11-29\"}}");
            assertThat(next(inbox, phone, auth).get("title").asString()).isEqualTo("❤️ Alex sent you love today");

            // A moment, a make-up talk, a message in it, and Alex being ready to make up.
            call("POST", "/api/items", alex, "{\"kind\":\"moment\",\"data\":{\"photoId\":null,\"text\":\"Coffee time\",\"bg\":\"rose\",\"caption\":\"\"}}");
            assertThat(next(inbox, phone, auth).get("title").asString()).isEqualTo("📸 Alex shared a moment");
            String talk = "{\"topic\":\"Last night\",\"feelings\":{},\"needs\":{},\"status\":\"open\",\"ready\":[%s],\"pauseUntil\":null,\"agreement\":\"\",\"resolvedAt\":null}";
            String talkId = call("POST", "/api/items", alex, "{\"kind\":\"makeup\",\"data\":" + talk.formatted("") + "}").get("id").asString();
            JsonNode talkPush = next(inbox, phone, auth);
            assertThat(talkPush.get("title").asString()).isEqualTo("🚨 Alex wants to talk things through");
            assertThat(talkPush.get("body").asString()).isEqualTo("Last night");
            call("POST", "/api/items", alex, "{\"kind\":\"makeup_msg\",\"data\":{\"talkId\":\"" + talkId + "\",\"text\":\"I feel hurt\",\"style\":\"feel\"}}");
            assertThat(next(inbox, phone, auth).get("body").asString()).isEqualTo("I feel hurt");
            call("PUT", "/api/items/" + talkId, alex, "{\"data\":" + talk.formatted("\"" + alexId + "\"") + "}");
            assertThat(next(inbox, phone, auth).get("title").asString()).isEqualTo("💋 Alex is ready to make up");

            // Alex's jar holds 2 coins: the first is a normal coin, the second fills it.
            String longAgo = Instant.now().minus(10, ChronoUnit.DAYS).toString();
            String habitId = call("POST", "/api/items", sam, "{\"kind\":\"habit\",\"data\":{\"title\":\"Procrastinating\",\"who\":\"" + alexId
                    + "\",\"limit\":2,\"punishment\":\"Dishes\",\"reward\":\"Movie\",\"rewardDays\":7,\"resetAt\":\"" + longAgo + "\",\"rewardFrom\":\"" + longAgo + "\"}}").get("id").asString();
            String slip = "{\"kind\":\"habit_slip\",\"data\":{\"habitId\":\"" + habitId + "\",\"habitTitle\":\"Procrastinating\",\"note\":\"\"}}";
            call("POST", "/api/items", alex, slip);
            assertThat(next(inbox, phone, auth).get("title").asString()).isEqualTo("🫙 Alex dropped a coin in the jar");
            call("POST", "/api/items", alex, slip);
            JsonNode full = next(inbox, phone, auth);
            assertThat(full.get("title").asString()).isEqualTo("🫙 Alex's jar is full!");
            assertThat(full.get("body").asString()).contains("Dishes");

            // Timed reminders. Sam drinks a little and lives on UTC; at 4 pm the water nudge comes, once.
            call("POST", "/api/items", sam, "{\"kind\":\"prefs\",\"visibility\":\"private\",\"data\":{\"tz\":\"UTC\"}}");
            call("POST", "/api/items", sam, "{\"kind\":\"water\",\"data\":{\"ml\":250}}");
            // A second jar that has stayed clean for 10 days earns its reward.
            call("POST", "/api/items", sam, "{\"kind\":\"habit\",\"data\":{\"title\":\"Phone in bed\",\"who\":\"" + alexId
                    + "\",\"limit\":3,\"punishment\":\"Massage\",\"reward\":\"Breakfast in bed\",\"rewardDays\":7,\"resetAt\":\"" + longAgo + "\",\"rewardFrom\":\"" + longAgo + "\"}}");
            // A to-do for both of us due at 3:30 pm today: Sam (on UTC) is reminded at 4 pm, once.
            call("POST", "/api/items", alex, "{\"kind\":\"todo\",\"data\":{\"text\":\"Book the cinema\",\"done\":false,\"assignee\":\"both\",\"dueDate\":\""
                    + LocalDate.now(ZoneOffset.UTC) + "\",\"dueTime\":\"15:30\"}}");
            // Only whoever a to-do is for hears about it: Alex's own to-do stays quiet for Sam; one for Sam reaches Sam.
            call("POST", "/api/items", alex, "{\"kind\":\"todo\",\"data\":{\"text\":\"Dentist\",\"done\":false,\"assignee\":\"" + alexId + "\",\"dueDate\":\""
                    + LocalDate.now(ZoneOffset.UTC) + "\",\"dueTime\":\"15:30\"}}");
            String samId = call("GET", "/api/space", sam, null).get("me").asString();
            call("POST", "/api/items", alex, "{\"kind\":\"todo\",\"data\":{\"text\":\"Buy flowers\",\"done\":false,\"assignee\":\"" + samId + "\",\"dueDate\":\""
                    + LocalDate.now(ZoneOffset.UTC) + "\",\"dueTime\":\"15:30\"}}");
            // Money Sam expects to collect today (a guess): reminded once on the day; Alex's own stays with Alex.
            call("POST", "/api/items", sam, "{\"kind\":\"money_plan\",\"data\":{\"type\":\"in\",\"amount\":5000,\"approx\":true,\"note\":\"Ali pays back\",\"category\":\"Other\",\"due\":\""
                    + LocalDate.now(ZoneOffset.UTC) + "\"}}");
            call("POST", "/api/items", alex, "{\"kind\":\"money_plan\",\"data\":{\"type\":\"out\",\"amount\":null,\"note\":\"Car service\",\"category\":\"Other\",\"due\":\""
                    + LocalDate.now(ZoneOffset.UTC) + "\"}}");
            Instant fourPm = LocalDate.now(ZoneOffset.UTC).atTime(16, 0).toInstant(ZoneOffset.UTC);
            reminders.run(fourPm);
            reminders.run(fourPm.plusSeconds(600)); // nothing twice
            List<String> titles = new ArrayList<>();
            for (JsonNode n; (n = nextOrNull(inbox, phone, auth)) != null; ) {
                String title = n.get("title").asString();
                if (!title.startsWith("🎁")) titles.add(title); // the monthly recap, if this runs on the 1st to 3rd
            }
            assertThat(titles).containsExactlyInAnyOrder("📝 Alex added a to-do for us", "📝 Alex added a to-do for you", "💧 Time for some water", "🎉 Alex earned a reward!", "⏰ Book the cinema", "⏰ Buy flowers", "📥 To collect today: Ali pays back · ~50.00");

            // Monthly bills: one due on the 1st is added once, however often it's checked;
            // one due tomorrow reminds its owner (Sam, who lives on UTC).
            call("POST", "/api/items", alex, "{\"kind\":\"bill\",\"data\":{\"name\":\"Rent\",\"amount\":120000,\"category\":\"Home\",\"day\":1,\"split\":\"equal\",\"paidBy\":\"" + alexId + "\",\"active\":true}}");
            int tomorrow = LocalDate.now(ZoneOffset.UTC).plusDays(1).getDayOfMonth();
            call("POST", "/api/items", sam, "{\"kind\":\"bill\",\"data\":{\"name\":\"Netflix\",\"amount\":5500,\"category\":\"Other\",\"day\":" + tomorrow + ",\"split\":\"personal\",\"active\":true}}");
            bills.run(Instant.now());
            bills.run(Instant.now());
            call("POST", "/api/bills/run", alex, null);
            JsonNode expenses = call("GET", "/api/items?kind=expense", alex, null);
            long rents = 0;
            for (JsonNode e : expenses) {
                if ("Rent".equals(e.get("data").get("note").asString())) rents++;
            }
            assertThat(rents).isEqualTo(1);
            // The shared Rent added today tells both of us; Netflix (Sam's own) reminds Sam the day before.
            List<String> billPushes = new ArrayList<>();
            for (JsonNode n; (n = nextOrNull(inbox, phone, auth)) != null; ) {
                billPushes.add(n.get("title").asString());
            }
            assertThat(billPushes).contains("🔁 Netflix is due tomorrow");
            assertThat(billPushes).anyMatch(title -> title.startsWith("🔁 Rent "));

            // Early next month at 10 am: "last month's recap is ready", once.
            java.time.YearMonth thisMonth = java.time.YearMonth.now(ZoneOffset.UTC);
            Instant nextMonth = thisMonth.plusMonths(1).atDay(1).atTime(10, 0).toInstant(ZoneOffset.UTC);
            reminders.run(nextMonth);
            reminders.run(nextMonth.plusSeconds(3600));
            List<String> recaps = new ArrayList<>();
            for (JsonNode n; (n = nextOrNull(inbox, phone, auth)) != null; ) {
                recaps.add(n.get("title").asString());
            }
            String monthName = thisMonth.getMonth().getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.ENGLISH);
            assertThat(recaps).containsExactlyInAnyOrder("🎁 Our " + monthName + " together is ready", "☀️ Morning check-in is open", "☀️ Last call: morning check-in");

            // Everyday news about Alex reaches Sam: a meal, a finished poop.
            call("POST", "/api/items", alex, "{\"kind\":\"meal_log\",\"data\":{\"date\":\"2026-11-29\",\"slot\":\"lunch\",\"text\":\"Laksa\",\"who\":\"" + alexId + "\",\"place\":\"Kopitiam\",\"photoId\":null,\"rating\":3}}");
            JsonNode meal = next(inbox, phone, auth);
            assertThat(meal.get("title").asString()).isEqualTo("🍱 Alex had lunch");
            assertThat(meal.get("body").asString()).isEqualTo("Laksa 📍 Kopitiam");
            String poopId = call("POST", "/api/items", alex, "{\"kind\":\"poop\",\"data\":{\"startAt\":\"2026-11-29T10:00:00Z\",\"endAt\":null}}").get("id").asString();
            assertThat(nextOrNull(inbox, phone, auth)).isNull(); // only when done
            call("PUT", "/api/items/" + poopId, alex, "{\"data\":{\"startAt\":\"2026-11-29T10:00:00Z\",\"endAt\":\"2026-11-29T10:06:00Z\"}}");
            JsonNode poop = next(inbox, phone, auth);
            assertThat(poop.get("title").asString()).isEqualTo("💩 Alex just pooped");
            assertThat(poop.get("body").asString()).isEqualTo("Took 6 min ✨");
            // Sam turns these off: no more meal news.
            call("POST", "/api/items", sam, "{\"kind\":\"prefs\",\"visibility\":\"private\",\"data\":{\"tz\":\"UTC\",\"partnerActivity\":false}}");
            call("POST", "/api/items", alex, "{\"kind\":\"meal_log\",\"data\":{\"date\":\"2026-11-29\",\"slot\":\"dinner\",\"text\":\"Rice\",\"who\":\"both\",\"place\":\"\",\"photoId\":null,\"rating\":0}}");
            assertThat(nextOrNull(inbox, phone, auth)).isNull();

            // Getting closer: Alex checks in this morning; Sam hears how far is left.
            call("POST", "/api/items", alex, "{\"kind\":\"daily_check\",\"data\":{\"day\":\"2026-11-30\",\"slot\":\"morning\"}}");
            JsonNode closer = next(inbox, phone, auth);
            assertThat(closer.get("title").asString()).isEqualTo("☀️ Alex checked in this morning");
            assertThat(closer.get("body").asString()).isEqualTo("16,670 km to go. Check in too 💕");

            // Our avatars: a hug from Alex arrives as "🤗 sent you a hug" (chat isn't muted with activity).
            call("POST", "/api/items", alex, "{\"kind\":\"chat\",\"data\":{\"avatar\":{\"action\":\"hug\"}}}");
            assertThat(next(inbox, phone, auth).get("body").asString()).isEqualTo("🤗 sent you a hug");
        } finally {
            pushService.stop(0);
        }
    }

    private JsonNode next(BlockingQueue<byte[]> inbox, KeyPair phone, byte[] auth) throws Exception {
        byte[] body = inbox.poll(10, TimeUnit.SECONDS);
        assertThat(body).as("a notification").isNotNull();
        return json.readTree(PushTestSupport.decrypt(body, phone, auth));
    }

    private JsonNode nextOrNull(BlockingQueue<byte[]> inbox, KeyPair phone, byte[] auth) throws Exception {
        byte[] body = inbox.poll(3, TimeUnit.SECONDS);
        return body == null ? null : json.readTree(PushTestSupport.decrypt(body, phone, auth));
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
