package app.twogether.live;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final LiveHub hub;

    public WebSocketConfig(LiveHub hub) {
        this.hub = hub;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        // Any origin is fine: a connection is useless until it sends a valid sign-in token,
        // and no cookies are involved, so another website cannot borrow a session.
        registry.addHandler(hub, "/ws").setAllowedOriginPatterns("*");
    }
    // Message size: the server's default limit (8 KB per message) already refuses anything big.
}
