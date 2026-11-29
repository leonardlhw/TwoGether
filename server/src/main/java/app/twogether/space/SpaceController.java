package app.twogether.space;

import app.twogether.common.Times;
import app.twogether.items.Item;
import app.twogether.items.ItemRepository;
import app.twogether.items.Letters;
import tools.jackson.databind.json.JsonMapper;
import app.twogether.live.LiveHub;
import app.twogether.space.SpaceService.SpaceView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class SpaceController {

    public record SpaceUpdate(@NotBlank @Size(max = 60) String name, LocalDate startDate) {}

    public record ProfileUpdate(@NotBlank @Size(max = 40) String displayName, LocalDate birthday) {}

    public record Export(OffsetDateTime exportedAt, SpaceView space, List<Item> items) {}

    private final SpaceService space;
    private final ItemRepository items;
    private final LiveHub hub;
    private final JsonMapper json;

    public SpaceController(SpaceService space, ItemRepository items, LiveHub hub, JsonMapper json) {
        this.space = space;
        this.items = items;
        this.hub = hub;
        this.json = json;
    }

    @GetMapping("/space")
    public SpaceView get(@AuthenticationPrincipal UUID me) {
        return space.view(me);
    }

    /** Replaces our space's name and start date (send both). */
    @PutMapping("/space")
    public SpaceView update(@Valid @RequestBody SpaceUpdate r, @AuthenticationPrincipal UUID me) {
        space.updateSpace(r.name(), r.startDate());
        hub.changed("space");
        return space.view(me);
    }

    /** Replaces my display name and birthday (send both). */
    @PutMapping("/me")
    public SpaceView updateMe(@Valid @RequestBody ProfileUpdate r, @AuthenticationPrincipal UUID me) {
        space.updateProfile(me, r.displayName(), r.birthday());
        hub.changed("space");
        return space.view(me);
    }

    /** Leaves our space: deletes my account and everything I added. */
    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@AuthenticationPrincipal UUID me) {
        space.leave(me);
        hub.disconnect(me);
        hub.changed("space");
    }

    /** Everything I can see, as one JSON file to keep as a backup. */
    @GetMapping("/export")
    public ResponseEntity<Export> export(@AuthenticationPrincipal UUID me) {
        Export export = new Export(Times.now(), space.view(me), Letters.sealForReader(items.allVisible(me), me, json));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"twogether-export.json\"")
                .body(export);
    }
}
