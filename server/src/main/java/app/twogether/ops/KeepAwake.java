package app.twogether.ops;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Render's free plan puts the server to sleep after 15 minutes without visits, and waking it takes up
 * to a minute. Once awake, the server visits its own public address every 10 minutes (through Render,
 * so it counts as a visit), and stays awake. Render sets RENDER_EXTERNAL_URL by itself; elsewhere this does nothing.
 */
@Component
public class KeepAwake {

    private static final Logger log = LoggerFactory.getLogger(KeepAwake.class);

    private final String url;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public KeepAwake(@Value("${RENDER_EXTERNAL_URL:}") String baseUrl, @Value("${KEEP_AWAKE:true}") boolean enabled) {
        this.url = enabled && !baseUrl.isBlank() ? baseUrl.replaceAll("/+$", "") + "/api/status" : null;
    }

    /** The last self-visit (when, and what came back), shown in /api/status to check it works. */
    private static volatile String last = "none yet";

    public static String lastVisit() {
        return last;
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 600_000)
    public void visit() {
        if (url == null) {
            last = "off (not on Render)";
            return;
        }
        try {
            int status = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).GET().build(),
                    HttpResponse.BodyHandlers.discarding()).statusCode();
            last = java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS) + " " + status;
        } catch (Exception e) {
            last = java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS) + " failed: " + e.getClass().getSimpleName();
            log.info("Keep-awake visit failed (tries again in 10 minutes): {}", e.toString());
        }
    }

    /** For tests: where it visits, or null when switched off or not on Render. */
    String target() {
        return url;
    }
}
