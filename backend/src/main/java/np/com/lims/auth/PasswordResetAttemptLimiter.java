package np.com.lims.auth;

import np.com.lims.security.RateLimiter;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Throttle for {@code POST /auth/forgot-password}, keyed by the submitted email — separate from
 * {@link LoginAttemptLimiter} because the failure mode here is different: every request
 * potentially sends a real email, so the risk is spam/cost abuse against one address rather than
 * credential guessing. Silently caps at {@link #MAX_REQUESTS} per {@link #WINDOW} rather than
 * throwing — the endpoint's response is identical either way (see
 * {@code AuthService.forgotPassword}'s javadoc on why it never reveals whether an account exists),
 * so a distinguishable "too many requests" error would itself leak information.
 *
 * <p>Built on the shared {@link RateLimiter}; see {@link LoginAttemptLimiter} for why the facade
 * classes are kept. Single-node by design.
 */
@Component
public class PasswordResetAttemptLimiter {

    static final int MAX_REQUESTS = 3;
    static final Duration WINDOW = Duration.ofMinutes(15);

    private final RateLimiter limiter = new RateLimiter(MAX_REQUESTS, WINDOW, WINDOW);

    /** True if another reset email may be sent for this address right now. */
    public boolean tryAcquire(String email) {
        return limiter.hit(email).allowed();
    }
}
