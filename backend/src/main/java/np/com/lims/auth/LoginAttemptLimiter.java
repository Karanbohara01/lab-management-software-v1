package np.com.lims.auth;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.security.RateLimiter;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Throttle for failed logins, keyed by the submitted username. After {@link #MAX_FAILURES}
 * failures within {@link #LOCK_DURATION} the name is refused for {@link #LOCK_DURATION}; a
 * successful login clears the count.
 *
 * <p>A thin facade over the shared {@link RateLimiter} — this class keeps its name and its
 * three-method contract ({@code assertNotLocked} / {@code recordFailure} / {@code recordSuccess})
 * because {@code AuthService} and its tests are written against them, while the counting,
 * windowing and eviction live in one place with the other per-key throttles. Single-node by
 * design, like the limiter it wraps; a clustered deployment should move the store out of process.
 *
 * <p>The lockout surfaces as {@link ErrorCode#INVALID_CREDENTIALS} (a 401), not a 429, on purpose:
 * the login form already shows that error, and a distinct status would tell a credential-stuffing
 * script exactly when to rotate to the next username.
 */
@Component
public class LoginAttemptLimiter {

    static final int MAX_FAILURES = 5;
    static final Duration LOCK_DURATION = Duration.ofMinutes(15);

    private final RateLimiter limiter = new RateLimiter(MAX_FAILURES, LOCK_DURATION, LOCK_DURATION);

    public void assertNotLocked(String username) {
        Duration retryAfter = limiter.retryAfter(username);
        if (!retryAfter.isZero()) {
            long minutes = Math.max(1, retryAfter.toMinutes());
            throw new ApiException(ErrorCode.INVALID_CREDENTIALS,
                    "Too many failed attempts. Try again in about " + minutes + " minute(s).");
        }
    }

    /** Counts one wrong password; the {@link #MAX_FAILURES}-th starts the lock. */
    public void recordFailure(String username) {
        limiter.hit(username);
    }

    /** A correct password forgets the earlier typos so one slow typist is not locked out later. */
    public void recordSuccess(String username) {
        limiter.reset(username);
    }
}
