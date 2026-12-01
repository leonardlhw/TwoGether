package app.twogether.push;

import app.twogether.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/push")
public class PushController {

    public record Keys(@NotBlank @Size(max = 200) String p256dh, @NotBlank @Size(max = 100) String auth) {}

    public record SubscribeRequest(@NotBlank @Size(max = 1000) String endpoint, @NotNull @Valid Keys keys, String lang) {}

    public record EndpointRequest(@NotBlank String endpoint) {}

    private final PushService push;

    public PushController(PushService push) {
        this.push = push;
    }

    /** The server's public key, which the phone needs to subscribe. */
    @GetMapping("/key")
    public Map<String, String> key() {
        return Map.of("publicKey", push.publicKey());
    }

    @PostMapping("/subscribe")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void subscribe(@Valid @RequestBody SubscribeRequest r, @AuthenticationPrincipal UUID me, HttpServletRequest request) {
        String lang = "zh".equals(r.lang()) ? "zh" : "en";
        String origin = request.getScheme() + "://" + request.getServerName()
                + (request.getServerPort() == 80 || request.getServerPort() == 443 ? "" : ":" + request.getServerPort());
        try {
            push.subscribe(new PushService.Subscription(r.endpoint(), me, r.keys().p256dh(), r.keys().auth(), lang, origin));
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("This phone's notification address is not valid.");
        }
    }

    @PostMapping("/unsubscribe")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unsubscribe(@Valid @RequestBody EndpointRequest r, @AuthenticationPrincipal UUID me) {
        push.unsubscribe(me, r.endpoint());
    }

    /** Sends a test notification to my own phones. */
    @PostMapping("/test")
    public Map<String, Integer> test(@AuthenticationPrincipal UUID me) {
        push.notify(me, new PushService.Message("🔔 Notifications are on", "You’ll hear from your partner here 🎉", "🔔 通知已开启", "另一半的消息会在这里提醒你 🎉", "test"));
        return Map.of("phones", push.countFor(me));
    }
}
