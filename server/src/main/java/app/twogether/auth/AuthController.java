package app.twogether.auth;

import app.twogether.live.LiveHub;
import app.twogether.space.Member;
import app.twogether.space.SpaceService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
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

    public record StatusResponse(SpaceService.State state) {}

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

    private final SpaceService space;
    private final TokenService tokens;
    private final AttemptLimiter limiter;
    private final LiveHub hub;

    public AuthController(SpaceService space, TokenService tokens, AttemptLimiter limiter, LiveHub hub) {
        this.space = space;
        this.tokens = tokens;
        this.limiter = limiter;
        this.hub = hub;
    }

    /** Public: tells the app whether to show "Set up", "Join with a code" or "Sign in". */
    @GetMapping("/status")
    public StatusResponse status() {
        return new StatusResponse(space.state());
    }

    @PostMapping("/auth/setup")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse setUp(@Valid @RequestBody SetUpRequest r) {
        Member m = space.setUp(r.username(), r.password(), r.displayName(), r.startDate(), r.spaceName());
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
        String key = "login:" + r.username().trim().toLowerCase(Locale.ROOT) + "|" + request.getRemoteAddr();
        limiter.check(key);
        Member m;
        try {
            m = space.signIn(r.username(), r.password());
        } catch (RuntimeException e) {
            limiter.failed(key);
            throw e;
        }
        limiter.succeeded(key);
        return new TokenResponse(tokens.issue(m.id()));
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void signOut(HttpServletRequest request) {
        tokens.revoke(TokenAuthFilter.bearerToken(request));
    }
}
