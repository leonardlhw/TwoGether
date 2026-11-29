package app.twogether.auth;

import app.twogether.common.Times;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Sign-in tokens: 256 random bits handed to the app once, kept on the phone, and sent as
 * "Authorization: Bearer ..." with every request. The database only stores their SHA-256 hash.
 */
@Service
public class TokenService {

    private final SecureRandom random = new SecureRandom();
    private final TokenRepository tokens;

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
        Optional<UUID> member = tokens.findMember(hash);
        member.ifPresent(id -> tokens.touch(hash, Times.now()));
        return member;
    }

    public void revoke(String token) {
        if (token != null && !token.isBlank()) {
            tokens.delete(hash(token));
        }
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
