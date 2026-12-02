package app.twogether.items;

import app.twogether.common.ApiException;
import app.twogether.common.Times;
import app.twogether.live.LiveHub;
import app.twogether.space.MemberRepository;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * "Where I am now", shared only with my partner, and only while I've turned it on: the phone sends
 * it when the app is open. One record per person (kind `location`), kept up to date; turning
 * sharing off deletes it. The place name is looked up again only after moving about 300 m.
 */
@RestController
@RequestMapping("/api/location")
public class LocationController {

    public record Spot(double lat, double lng, Double accuracy, String lang) {}

    static final String KIND = "location";
    private static final double RENAME_AFTER_M = 300;

    private final ItemRepository items;
    private final MemberRepository members;
    private final LiveHub hub;
    private final PlaceNames places;
    private final JsonMapper json;
    private final app.twogether.auth.AttemptLimiter limiter;

    public LocationController(ItemRepository items, MemberRepository members, LiveHub hub, PlaceNames places, JsonMapper json,
            app.twogether.auth.AttemptLimiter limiter) {
        this.items = items;
        this.members = members;
        this.hub = hub;
        this.places = places;
        this.json = json;
        this.limiter = limiter;
    }

    @PutMapping
    public Item save(@RequestBody Spot s, @AuthenticationPrincipal UUID me) {
        if (!(s.lat() >= -90 && s.lat() <= 90 && s.lng() >= -180 && s.lng() <= 180) || (s.lat() == 0 && s.lng() == 0)) {
            throw ApiException.badRequest("That doesn't look like a real place.");
        }
        limiter.take("location:" + me, 60, Duration.ofHours(1), "Location is updating too often. Try again later.");
        UUID space = members.spaceOf(me);
        List<Item> mine = items.allOfKind(space, KIND).stream().filter(i -> i.ownerId().equals(me)).toList();
        Item old = mine.isEmpty() ? null : mine.get(mine.size() - 1);
        String lang = "zh".equals(s.lang()) ? "zh" : "en";
        String place = "";
        if (old != null) {
            JsonNode d = json.readTree(old.data());
            boolean near = metres(d.path("lat").asDouble(), d.path("lng").asDouble(), s.lat(), s.lng()) < RENAME_AFTER_M;
            if (near && lang.equals(d.path("lang").asString("")) && !d.path("place").asString("").isBlank()) {
                place = d.path("place").asString("");
            }
        }
        if (place.isBlank()) {
            place = places.nameOf(s.lat(), s.lng(), lang);
        }
        OffsetDateTime now = Times.now();
        ObjectNode data = json.createObjectNode();
        data.put("lat", s.lat());
        data.put("lng", s.lng());
        if (s.accuracy() != null) {
            data.put("accuracy", Math.round(s.accuracy()));
        }
        data.put("at", now.toInstant().toString());
        data.put("place", place);
        data.put("lang", lang);
        Item saved;
        if (old == null) {
            saved = new Item(UUID.randomUUID(), KIND, me, Item.SHARED, data.toString(), now, now, space);
            items.insert(saved);
        } else {
            items.update(old.id(), Item.SHARED, data.toString(), now);
            saved = new Item(old.id(), KIND, me, Item.SHARED, data.toString(), old.createdAt(), now, space);
            // Only ever one: tidy any extras left from before.
            mine.stream().filter(i -> !i.id().equals(old.id())).forEach(i -> items.delete(i.id()));
        }
        hub.changed(space, KIND);
        return saved;
    }

    /** Stop sharing: my location is removed straight away. */
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void stop(@AuthenticationPrincipal UUID me) {
        UUID space = members.spaceOf(me);
        items.allOfKind(space, KIND).stream().filter(i -> i.ownerId().equals(me)).forEach(i -> items.delete(i.id()));
        hub.changed(space, KIND);
    }

    /** Distance in metres between two points (haversine). */
    static double metres(double lat1, double lng1, double lat2, double lng2) {
        double r = 6_371_000;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * r * Math.asin(Math.sqrt(a));
    }
}
