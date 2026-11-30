package app.twogether.space;

import app.twogether.common.ApiException;
import java.util.Locale;
import java.util.Set;

/**
 * Password rules: at least 8 characters, and not one of the passwords attackers try first
 * (the most common ones, keyboard runs, one repeated character, or the username itself).
 */
final class Passwords {

    private static final Set<String> COMMON = Set.of(
            "password", "passw0rd", "p@ssword", "p@ssw0rd", "password1", "password12", "password123", "password1234",
            "12345678", "123456789", "1234567890", "0123456789", "87654321", "987654321", "11111111", "00000000",
            "12341234", "11223344", "123123123", "123456123", "12344321", "88888888", "66666666", "99999999",
            "qwertyui", "qwertyuiop", "qwerty123", "qwerty1234", "1qaz2wsx", "1q2w3e4r", "1q2w3e4r5t", "zaq12wsx",
            "asdfghjk", "asdfghjkl", "zxcvbnm1", "zxcvbnm123", "q1w2e3r4", "qazwsxedc", "1qazxsw2", "!qaz2wsx",
            "iloveyou", "iloveyou1", "iloveyou2", "loveyou1", "woaini520", "woaini1314", "5201314520", "52013145",
            "1314520520", "woaini123", "woaiwojia", "aini1314", "abcd1234", "abc12345", "abcdefgh", "abcdefg1",
            "aa123456", "a1234567", "a12345678", "qq123456", "qq1234567", "123qwe123", "123456aa", "123456abc",
            "sunshine", "princess", "football", "baseball", "superman", "starwars", "whatever", "trustno1",
            "letmein1", "welcome1", "welcome123", "computer", "michelle", "jennifer", "dragon12", "monkey12",
            "shadow12", "master12", "jordan23", "babygirl", "lovelove", "loveyou520", "mylove520", "forever1",
            "together", "twogether", "sweetheart", "sweetie1", "honey123", "baby1234", "mybaby123", "imissyou",
            "changeme", "admin123", "administrator", "default1", "secret12", "test1234", "testtest", "11112222",
            "a1b2c3d4", "aaaaaaaa", "q1q1q1q1", "qwer1234", "asdf1234", "zxcv1234", "1234qwer", "1234asdf",
            "pass1234", "passport", "internet", "samsung1", "iphone12", "google123", "facebook", "liverpool",
            "chelsea1", "arsenal1", "pokemon1", "naruto12", "hello123", "hellokitty", "helloworld", "goodluck");

    private static final String[] RUNS = {"0123456789", "9876543210", "qwertyuiop", "asdfghjkl", "zxcvbnm", "abcdefghijklmnopqrstuvwxyz"};

    private Passwords() {}

    static void check(String password, String username) {
        if (password == null || password.length() < 8) {
            throw ApiException.badRequest("Passwords need at least 8 characters.");
        }
        String p = password.toLowerCase(Locale.ROOT);
        String core = p.replaceAll("[0-9!@#$%^&*.?_-]+$", ""); // "sunshine2024!" is still "sunshine"
        if (COMMON.contains(p) || (core.length() >= 6 && COMMON.contains(core)) || p.chars().distinct().count() <= 2
                || isRun(p) || (username != null && username.length() >= 3 && p.contains(username.toLowerCase(Locale.ROOT)))) {
            throw ApiException.badRequest("That password is too easy to guess. Try a few words together, like a short sentence.");
        }
    }

    /** Part of a keyboard row, the alphabet or counting, like "23456789" or "qwertyui". */
    private static boolean isRun(String p) {
        for (String run : RUNS) {
            if (run.contains(p)) {
                return true;
            }
        }
        return false;
    }
}
