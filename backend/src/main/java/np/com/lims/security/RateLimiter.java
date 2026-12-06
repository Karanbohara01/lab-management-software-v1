package np.com.lims.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * A small in-memory fixed-window rate limiter keyed by an arbitrary string — a username, an email,
 * a client IP, anything a caller wants to throttle on.
 *
 * <p>Why one class: the backend had grown two near-identical copies of this idea
 * ({@code LoginAttemptLimiter}, {@code PasswordResetAttemptLimiter}) and the next two
 * ({@code /auth/refresh} and {@code /public/signup} per client IP) would have made four. Each copy
 * had the same shape — a {@code ConcurrentHashMap} of counters, a window, a cap — and the same
 * latent bug: nothing ever evicted a key, so a map keyed by attacker-chosen strings (usernames,
 * IPs) grew without bound. This class owns that logic once, including eviction.
 *
 * <p>Semantics: {@link #hit(String)} counts one event against the key's current window. A window
 * starts at the first hit and lasts {@code window}. When the count reaches {@code limit} the key
 * is blocked until {@code blockFor} after that moment — pass the same value as {@code window} for
 * a plain "N per period" limiter, or something longer for a lockout (login: 5 failures block for
 * 15 minutes). {@link #retryAfter(String)} tells a caller how long a blocked key must wait; a
 * caller that succeeded (a correct password) calls {@link #reset(String)} so one slow typist is
 * not locked out for yesterday's typos.
 *
 * <p>Deliberately single-node, like the two limiters it replaces: there is one backend container
 * today and a clustered deployment should move this to a shared store (Redis, or the
 * {@code scheduler_lock}-style table). Time comes from an injectable {@link Clock} so tests can
 * step it instead of sleeping.
 */
public final class RateLimiter {

    /** The outcome of a {@link #hit}: whether the event was within the limit, and if not, how long to wait. */
    public record Decision(boolean allowed, Duration retryAfter) {
    }

    private static final class Bucket {
        final Instant windowEnd;
        final AtomicInteger count = new AtomicInteger();
        volatile Instant blockedUntil;

        Bucket(Instant windowEnd) {
            this.windowEnd = windowEnd;
        }

        boolean isExpired(Instant now) {
            return !windowEnd.isAfter(now) && (blockedUntil == null || !blockedUntil.isAfter(now));
        }
    }

    /** Eviction is a full scan, so it runs every this-many hits rather than on each one. */
    private static final int EVICT_EVERY_HITS = 256;

    private final int limit;
    private final Duration window;
    private final Duration blockFor;
    private final Clock clock;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final AtomicInteger hitsSinceEviction = new AtomicInteger();

    /**
     * @param limit    hits allowed per window before the key is blocked; at least 1
     * @param window   how long a counting window lasts from its first hit
     * @param blockFor how long the key stays blocked once the limit is reached; usually equal to
     *                 {@code window}, longer for a lockout
     */
    public RateLimiter(int limit, Duration window, Duration blockFor) {
        this(limit, window, blockFor, Clock.systemUTC());
    }

    public RateLimiter(int limit, Duration window, Duration blockFor, Clock clock) {
        if (limit < 1) {
            throw new IllegalArgumentException("limit must be at least 1: " + limit);
        }
        if (window == null || window.isNegative() || window.isZero()) {
            throw new IllegalArgumentException("window must be positive: " + window);
        }
        if (blockFor == null || blockFor.isNegative() || blockFor.isZero()) {
            throw new IllegalArgumentException("blockFor must be positive: " + blockFor);
        }
        this.limit = limit;
        this.window = window;
        this.blockFor = blockFor;
        this.clock = Objects.requireNonNull(clock, "clock");
    }

    /**
     * Records one event against {@code key}. Returns {@code allowed=false} once the key is blocked;
     * hits during a block do not extend it (so a client that keeps retrying a 429 is not punished
     * further for obeying the {@code Retry-After} it was given).
     */
    public Decision hit(String key) {
        String k = normalize(key);
        Instant now = clock.instant();
        maybeEvict(now);
        Bucket bucket = buckets.compute(k, (ignored, current) ->
                current == null || current.isExpired(now) ? new Bucket(now.plus(window)) : current);
        Instant blockedUntil = bucket.blockedUntil;
        if (blockedUntil != null && blockedUntil.isAfter(now)) {
            return new Decision(false, Duration.between(now, blockedUntil));
        }
        int count = bucket.count.incrementAndGet();
        if (count >= limit) {
            // >= rather than > : the limit-th hit is still served (count == limit is "allowed");
            // what it does is start the block so the (limit+1)-th is refused. Login reads this as
            // "the 5th wrong password locks the account" — its caller asserts before counting.
            bucket.blockedUntil = now.plus(blockFor);
        }
        return count <= limit
                ? new Decision(true, Duration.ZERO)
                : new Decision(false, Duration.between(now, bucket.blockedUntil));
    }

    /** How long {@code key} must wait before a hit would be allowed again — {@link Duration#ZERO} if not blocked. */
    public Duration retryAfter(String key) {
        Bucket bucket = buckets.get(normalize(key));
        if (bucket == null || bucket.blockedUntil == null) {
            return Duration.ZERO;
        }
        Instant now = clock.instant();
        return bucket.blockedUntil.isAfter(now) ? Duration.between(now, bucket.blockedUntil) : Duration.ZERO;
    }

    /** Forgets {@code key} entirely — its count and any block. */
    public void reset(String key) {
        buckets.remove(normalize(key));
    }

    /** Number of keys currently tracked; for tests and diagnostics. */
    public int size() {
        return buckets.size();
    }

    private void maybeEvict(Instant now) {
        if (hitsSinceEviction.incrementAndGet() % EVICT_EVERY_HITS != 0) {
            return;
        }
        buckets.entrySet().removeIf(e -> e.getValue().isExpired(now));
    }

    private static String normalize(String key) {
        return key == null ? "" : key.trim().toLowerCase();
    }
}
