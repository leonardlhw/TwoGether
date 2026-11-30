package app.twogether.space;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;

/** Invite codes like "K7QM-2XPA": 8 characters with no look-alikes (no 0/O, 1/I/L). */
final class InviteCodes {

    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private InviteCodes() {}

    static String generate() {
        StringBuilder code = new StringBuilder(8);
        for (int i = 0; i < 8; i++) {
            code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return code.toString();
    }

    /** What someone typed, as stored: capitals only, without spaces or dashes. */
    static String normalize(String typed) {
        return typed == null ? "" : typed.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    /** Ignores case, spaces and dashes; compares in constant time. */
    static boolean matches(String expected, String typed) {
        if (expected == null || typed == null) {
            return false;
        }
        String cleaned = typed.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.US_ASCII), cleaned.getBytes(StandardCharsets.US_ASCII));
    }
}
