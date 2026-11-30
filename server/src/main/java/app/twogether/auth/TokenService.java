package app.twogether.auth;

import app.twogether.common.Times;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Sign-in tokens: 256 random bits handed to the app once, kept on the phone, and sent as
 * "Authorization: Bearer ..." with every request. The database only stores their SHA-256 hash.
 *
 * <p>A sign-in nobody uses for 90 days expires. Recently checked tokens are remembered for a minute,
 * so most requests skip the database lookup; signing out forgets them straight away.
 */
@Service
public class TokenService {

    static final Duration EXPIRES_AFTER_UNUSED = Duration.ofDays(90);
    private static final Duration REMEMBER = Duration.ofSeconds(60);

    private record Known(UUID memberId, long checkedAt) {}

    private final SecureRandom random = new SecureRandom();
    private final TokenRepository tokens;
    /** token hash -> member, for tokens checked in the last minute. */
    private final Map<String, Known> recent = new ConcurrentHashMap<>();

    public TokenService(TokenRepository tokens) {
        this.tokens = tokens;
    }

    public String issue(UUID memberId) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.insert(hash(token), memberId, Times.now());
        return token;
    }

    public Optional<UUID> resolve(String token) {
        if (token == null || token.isBlank() || token.length() > 100) {
            return Optional.empty();
        }
        String hash = hash(token);
        long now = System.nanoTime();
        Known known = recent.get(hash);
        if (known != null && now - known.checkedAt() < REMEMBER.toNanos()) {
            return Optional.of(known.memberId());
        }
        var time = Times.now();
        Optional<UUID> member = tokens.findMember(hash, time.minus(EXPIRES_AFTER_UNUSED));
        member.ifPresentOrElse(id -> {
            tokens.touch(hash, time);
            if (recent.size() > 10_000) {
                recent.clear();
            }
            recent.put(hash, new Known(id, now));
        }, () -> recent.remove(hash));
        return member;
    }

    public void revoke(String token) {
        if (token != null && !token.isBlank()) {
            String hash = hash(token);
            recent.remove(hash);
            tokens.delete(hash);
        }
    }

    /** Signs a member out everywhere, except (if given) on the phone that asked. */
    public void revokeAll(UUID memberId, String keepToken) {
        String keep = keepToken == null ? null : hash(keepToken);
        recent.entrySet().removeIf(e -> e.getValue().memberId().equals(memberId) && !e.getKey().equals(keep));
        tokens.deleteAllOf(memberId, keep);
    }

    /** After a member leaves (their tokens are deleted with them). */
    public void forget(UUID memberId) {
        recent.values().removeIf(k -> k.memberId().equals(memberId));
    }

    /** Clears out expired sign-ins once a day. */
    @Scheduled(initialDelay = 120_000, fixedDelay = 86_400_000)
    public void deleteExpired() {
        tokens.deleteUnusedSince(Times.now().minus(EXPIRES_AFTER_UNUSED));
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is always available", e);
        }
    }
}
