package app.twogether.auth;

import app.twogether.live.LiveHub;
import app.twogether.space.Member;
import app.twogether.space.SpaceService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PutMapping;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {

    public record StatusResponse(SpaceService.State state, String upSince, String lastSelfVisit, String memory) {}

    public record SetUpRequest(
            @NotBlank @Size(max = 40) String username,
            @NotBlank @Size(max = 100) String password,
            @NotBlank @Size(max = 40) String displayName,
            LocalDate startDate,
            @Size(max = 60) String spaceName) {}

    public record JoinRequest(
            @NotBlank @Size(max = 20) String inviteCode,
            @NotBlank @Size(max = 40) String username,
            @NotBlank @Size(max = 100) String password,
            @NotBlank @Size(max = 40) String displayName) {}

    public record SignInRequest(@NotBlank @Size(max = 40) String username, @NotBlank @Size(max = 100) String password) {}

    public record TokenResponse(String token) {}

    public record PasswordChange(@NotBlank @Size(max = 100) String currentPassword, @NotBlank @Size(max = 100) String newPassword) {}

    /** Wrong passwords for one username, from anywhere: an attacker changing address doesn't get more tries. */
    private static final int USERNAME_FAILURES = 20;
    private static final Duration USERNAME_WINDOW = Duration.ofHours(1);
    /** New spaces from one address a day, and on the whole server a day (stops mass sign-ups filling the free database). */
    private final int spacesPerAddress;
    private final int spacesPerDay;

    private final SpaceService space;
    private final TokenService tokens;
    private final AttemptLimiter limiter;
    private final LiveHub hub;

    public AuthController(SpaceService space, TokenService tokens, AttemptLimiter limiter, LiveHub hub,
            @Value("${twogether.new-spaces-per-day:20}") int spacesPerDay,
            @Value("${twogether.new-spaces-per-address:3}") int spacesPerAddress) {
        this.spacesPerAddress = spacesPerAddress;
        this.spacesPerDay = spacesPerDay;
        this.space = space;
        this.tokens = tokens;
        this.limiter = limiter;
        this.hub = hub;
    }

    /** Public: tells the app whether to show "Set up", "Join with a code" or "Sign in". */
    /** When this server process started (to see that the keep-awake works: it stays the same while awake). */
    private static final java.time.Instant STARTED = java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);

    @GetMapping("/status")
    public StatusResponse status() {
        Runtime rt = Runtime.getRuntime();
        String memory = (rt.totalMemory() - rt.freeMemory()) / 1_048_576 + " / " + rt.maxMemory() / 1_048_576 + " MB";
        return new StatusResponse(space.state(), STARTED.toString(), app.twogether.ops.KeepAwake.lastVisit(), memory);
    }

    @PostMapping("/auth/setup")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse setUp(@Valid @RequestBody SetUpRequest r, HttpServletRequest request) {
        String busy = "Lots of new spaces were made today. Please try again tomorrow.";
        limiter.check("setup-all", spacesPerDay, Duration.ofDays(1), busy);
        String address = "setup:" + request.getRemoteAddr();
        limiter.check(address, spacesPerAddress, Duration.ofDays(1), busy);
        Member m = space.setUp(r.username(), r.password(), r.displayName(), r.startDate(), r.spaceName());
        // Counted only once it worked, so a taken username or a weak password doesn't use up a try.
        limiter.failed("setup-all");
        limiter.failed(address);
        return new TokenResponse(tokens.issue(m.id()));
    }

    @PostMapping("/auth/join")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse join(@Valid @RequestBody JoinRequest r, HttpServletRequest request) {
        String key = "join:" + request.getRemoteAddr();
        limiter.check(key);
        Member m;
        try {
            m = space.join(r.inviteCode(), r.username(), r.password(), r.displayName());
        } catch (RuntimeException e) {
            limiter.failed(key);
            throw e;
        }
        limiter.succeeded(key);
        hub.changed(space.spaceOf(m.id()), "space"); // the partner who is waiting sees us arrive straight away
        return new TokenResponse(tokens.issue(m.id()));
    }

    @PostMapping("/auth/login")
    public TokenResponse signIn(@Valid @RequestBody SignInRequest r, HttpServletRequest request) {
        String username = r.username().trim().toLowerCase(Locale.ROOT);
        String key = "login:" + username + "|" + request.getRemoteAddr();
        String userKey = "login-user:" + username;
        limiter.check(key);
        limiter.check(userKey, USERNAME_FAILURES, USERNAME_WINDOW, "Too many wrong passwords for this account. Wait a while and try again.");
        Member m;
        try {
            m = space.signIn(r.username(), r.password());
        } catch (RuntimeException e) {
            limiter.failed(key);
            limiter.failed(userKey);
            throw e;
        }
        limiter.succeeded(key);
        limiter.succeeded(userKey);
        return new TokenResponse(tokens.issue(m.id()));
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void signOut(HttpServletRequest request) {
        tokens.revoke(TokenAuthFilter.bearerToken(request));
    }

    /** Signs me out on every other phone and browser (this one stays signed in). */
    @PostMapping("/auth/logout-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void signOutEverywhere(@AuthenticationPrincipal UUID me, HttpServletRequest request) {
        tokens.revokeAll(me, TokenAuthFilter.bearerToken(request));
        hub.disconnect(me); // this phone's live connection simply reconnects
    }

    /** A new password; every other sign-in ends, in case someone else knew the old one. */
    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody PasswordChange r, @AuthenticationPrincipal UUID me, HttpServletRequest request) {
        String key = "password:" + me;
        limiter.check(key);
        try {
            space.changePassword(me, r.currentPassword(), r.newPassword());
        } catch (RuntimeException e) {
            limiter.failed(key);
            throw e;
        }
        limiter.succeeded(key);
        tokens.revokeAll(me, TokenAuthFilter.bearerToken(request));
        hub.disconnect(me);
    }
}
