package app.twogether.items;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * A short place name ("Mid Valley, Kuala Lumpur") for a spot, from OpenStreetMap's free lookup.
 * Only rough coordinates leave this server (rounded to about 100 m), never who it is; at most one
 * lookup a second (their rule), and a name can't be found → empty (the app shows the distance instead).
 */
@Component
public class PlaceNames {

    private static final Logger log = LoggerFactory.getLogger(PlaceNames.class);

    private final String baseUrl;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private long lastCall;

    public PlaceNames(@Value("${twogether.geocode.url:https://nominatim.openstreetmap.org}") String baseUrl, JsonMapper json) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.json = json;
    }

    /** The coordinate as sent out: 3 decimals, about 100 m. */
    static String rough(double v) {
        return String.format(Locale.ROOT, "%.3f", v);
    }

    /** "Mid Valley, Kuala Lumpur" in `lang` (en or zh), or "" if unknown. */
    public synchronized String nameOf(double lat, double lng, String lang) {
        if (baseUrl.isBlank()) {
            return "";
        }
        try {
            long wait = lastCall + 1100 - System.currentTimeMillis();
            if (wait > 0) {
                Thread.sleep(wait);
            }
            lastCall = System.currentTimeMillis();
            String language = "zh".equals(lang) ? "zh-CN,zh,en" : "en";
            URI uri = URI.create(baseUrl + "/reverse?format=jsonv2&zoom=14&lat=" + rough(lat) + "&lon=" + rough(lng)
                    + "&accept-language=" + URLEncoder.encode(language, StandardCharsets.UTF_8));
            HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(5))
                    .header("User-Agent", "TwoGether/1.0 (small couples app)").GET().build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                return "";
            }
            return shortName(json.readTree(response.body()));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "";
        } catch (Exception e) {
            log.debug("Place name lookup failed", e);
            return "";
        }
    }

    /** The nearest named area and its town: "Mid Valley, Kuala Lumpur". */
    static String shortName(JsonNode r) {
        JsonNode a = r.path("address");
        List<String> parts = new ArrayList<>();
        // Neighbourhood level only: with a rough position, a shop or road name could easily be the wrong one.
        String area = first(a, "neighbourhood", "suburb", "quarter", "village", "hamlet", "city_district");
        String town = first(a, "city", "town", "municipality", "county", "state_district", "state");
        String named = r.path("name").asString("");
        boolean isArea = "place".equals(r.path("category").asString("")) || "boundary".equals(r.path("category").asString(""));
        if (isArea && !named.isBlank() && !named.equals(area) && !named.equals(town) && named.length() <= 40) {
            parts.add(named);
        } else if (!area.isBlank()) {
            parts.add(area);
        }
        if (!town.isBlank() && !parts.contains(town)) {
            parts.add(town);
        }
        String out = String.join(", ", parts);
        return out.length() > 60 ? out.substring(0, 60) : out;
    }

    private static String first(JsonNode a, String... keys) {
        for (String k : keys) {
            String v = a.path(k).asString("");
            if (!v.isBlank()) {
                return v;
            }
        }
        return "";
    }
}
