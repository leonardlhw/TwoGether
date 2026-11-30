package app.twogether.auth;

import app.twogether.common.ApiException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Counts things per key over a sliding window and says no when there are too many: wrong passwords,
 * wrong invite codes, new spaces, uploads. Keys are kept in memory (one server), and forgotten after a day.
 */
@Component
public class AttemptLimiter {

    private static final int MAX_FAILURES = 5;
    private static final Duration WINDOW = Duration.ofMinutes(5);
    /** The longest window anyone uses; older entries are thrown away. */
    private static final Duration KEEP = Duration.ofDays(1);
    private static final String TOO_MANY = "Too many tries. Wait a few minutes and try again.";

    private final Map<String, Deque<Instant>> events = new ConcurrentHashMap<>();

    /** Wrong guesses: 5 within 5 minutes locks that key. */
    public void check(String key) {
        check(key, MAX_FAILURES, WINDOW, TOO_MANY);
    }

    /** Says no if `key` already has `max` entries within `window`. */
    public void check(String key, int max, Duration window, String message) {
        Deque<Instant> recent = events.get(key);
        if (recent == null) {
            return;
        }
        synchronized (recent) {
            if (count(recent, window) >= max) {
                throw ApiException.tooManyRequests(message);
            }
        }
    }

    /** Checks, then counts one more: for things that are limited even when they succeed (sign-ups, uploads). */
    public void take(String key, int max, Duration window, String message) {
        Deque<Instant> recent = events.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (recent) {
            if (count(recent, window) >= max) {
                throw ApiException.tooManyRequests(message);
            }
            recent.addLast(Instant.now());
        }
    }

    public void failed(String key) {
        Deque<Instant> recent = events.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (recent) {
            recent.addLast(Instant.now());
        }
    }

    public void succeeded(String key) {
        events.remove(key);
    }

    private static int count(Deque<Instant> recent, Duration window) {
        Instant cutoff = Instant.now().minus(window);
        int n = 0;
        for (var it = recent.descendingIterator(); it.hasNext() && !it.next().isBefore(cutoff); ) {
            n++;
        }
        return n;
    }

    /** Forgets old entries, so made-up usernames and addresses can't slowly fill the memory. */
    @Scheduled(fixedDelay = 600_000)
    public void forgetOld() {
        Instant cutoff = Instant.now().minus(KEEP);
        events.entrySet().removeIf(e -> {
            Deque<Instant> recent = e.getValue();
            synchronized (recent) {
                while (!recent.isEmpty() && recent.peekFirst().isBefore(cutoff)) {
                    recent.pollFirst();
                }
                return recent.isEmpty();
            }
        });
    }

    int size() {
        return events.size();
    }
}
