package app.twogether.space;

import app.twogether.common.Times;
import app.twogether.items.Item;
import app.twogether.items.ItemRepository;
import app.twogether.items.Letters;
import tools.jackson.databind.json.JsonMapper;
import app.twogether.live.LiveHub;
import app.twogether.push.PushService;
import app.twogether.common.ApiException;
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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class SpaceController {

    public record SpaceUpdate(@NotBlank @Size(max = 60) String name, LocalDate startDate) {}

    /**
     * My full name, short display name and birthday. `fullName` is the new field; older app versions
     * send it as `displayName`. Leave `nickname` out to keep it, or send "" to clear it.
     */
    public record ProfileUpdate(@Size(max = 40) String fullName, @Size(max = 40) String displayName, @Size(max = 20) String nickname, LocalDate birthday, @Size(max = 10) String gender) {}

    public record Export(OffsetDateTime exportedAt, SpaceView space, List<Item> items) {}

    private final SpaceService space;
    private final ItemRepository items;
    private final LiveHub hub;
    private final JsonMapper json;
    private final PushService push;
    private final MemberRepository members;
    private final app.twogether.auth.TokenService tokens;

    private final app.twogether.items.AutoLetters autoLetters;

    public SpaceController(SpaceService space, ItemRepository items, LiveHub hub, JsonMapper json, PushService push, MemberRepository members,
            app.twogether.auth.TokenService tokens, app.twogether.items.AutoLetters autoLetters) {
        this.autoLetters = autoLetters;
        this.tokens = tokens;
        this.space = space;
        this.items = items;
        this.hub = hub;
        this.json = json;
        this.push = push;
        this.members = members;
    }

    @GetMapping("/space")
    public SpaceView get(@AuthenticationPrincipal UUID me) {
        SpaceView view = space.view(me);
        // Opening the app: back after 3+ days away? Then the partner's "welcome back" letters go out.
        UUID mySpace = space.spaceOf(me);
        java.util.concurrent.CompletableFuture.runAsync(() -> {
            try {
                autoLetters.seen(me, mySpace, java.time.Instant.now());
            } catch (RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(SpaceController.class).warn("Welcome-back letters failed: {}", e.toString());
            }
        });
        return view;
    }

    /** Replaces our space's name and start date (send both). */
    @PutMapping("/space")
    public SpaceView update(@Valid @RequestBody SpaceUpdate r, @AuthenticationPrincipal UUID me) {
        space.updateSpace(me, r.name(), r.startDate());
        hub.changed(space.spaceOf(me), "space");
        return space.view(me);
    }

    /** Replaces my full name and birthday (send both), and my display name if given. */
    @PutMapping("/me")
    public SpaceView updateMe(@Valid @RequestBody ProfileUpdate r, @AuthenticationPrincipal UUID me) {
        space.updateProfile(me, r.fullName() != null ? r.fullName() : r.displayName(), r.nickname(), r.birthday(), r.gender());
        hub.changed(space.spaceOf(me), "space");
        return space.view(me);
    }

    /**
     * Leaves our space: deletes my account and everything I added. Only allowed straight away when
     * I'm the only one here; with a partner, ask with /me/leave-request and they approve.
     */
    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@AuthenticationPrincipal UUID me) {
        if (!space.alone(me)) {
            throw ApiException.forbidden("Your partner needs to approve before you can leave.");
        }
        space.leave(me);
        tokens.forget(me);
        hub.disconnect(me);
    }

    /** A fresh invite code while I wait for my partner (the old one stops working). */
    @PostMapping("/space/invite")
    public SpaceView newInviteCode(@AuthenticationPrincipal UUID me) {
        space.newInviteCode(me);
        hub.changed(space.spaceOf(me), "space");
        return space.view(me);
    }

    /** I'd like to leave: my partner gets asked. */
    @PostMapping("/me/leave-request")
    public SpaceView requestLeave(@AuthenticationPrincipal UUID me) {
        space.requestLeave(me);
        hub.changed(space.spaceOf(me), "space");
        String name = nameOf(me);
        partnersOf(me).forEach(id -> push.notify(id, new PushService.Message(
                "🥺 " + name + " asked to leave TwoGether", "Open Settings to answer.",
                "🥺 " + name + " 想离开 TwoGether", "打开设置来回应。", "leave")));
        return space.view(me);
    }

    /** My partner asked to leave and I agree: their account is removed. */
    @PostMapping("/me/leave-request/approve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void approveLeave(@AuthenticationPrincipal UUID me) {
        UUID spaceId = space.spaceOf(me);
        UUID gone = space.approveLeave(me);
        tokens.forget(gone);
        hub.disconnect(gone);
        hub.changed(spaceId, "space");
    }

    /** Called off: the one who asked changed their mind, or the other said no. */
    @DeleteMapping("/me/leave-request")
    public SpaceView cancelLeave(@AuthenticationPrincipal UUID me) {
        space.cancelLeave(me).ifPresent(by -> {
            String name = nameOf(me);
            PushService.Message message = by.equals(me)
                    ? new PushService.Message("💕 " + name + " is staying", "They called off leaving.", "💕 " + name + " 决定留下", "TA 取消了离开。", "leave")
                    : new PushService.Message("💕 " + name + " wants you to stay", "Your request to leave was declined.", "💕 " + name + " 希望你留下", "你的离开请求被拒绝了。", "leave");
            partnersOf(me).forEach(id -> push.notify(id, message));
        });
        hub.changed(space.spaceOf(me), "space");
        return space.view(me);
    }

    private String nameOf(UUID id) {
        return members.findById(id).map(Member::displayName).orElse("");
    }

    private List<UUID> partnersOf(UUID me) {
        return members.partnersOf(me).stream().map(Member::id).toList();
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
