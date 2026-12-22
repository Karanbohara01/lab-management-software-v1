package np.com.lims.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.io.IOException;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Covers the two throttles added for the authentication audit:
 * <ul>
 *   <li>a per-client-IP rule on {@code POST /auth/login}, which had none — the only login throttle
 *       was {@code LoginAttemptLimiter}, keyed by username, which does nothing against one password
 *       sprayed across every username from one address;</li>
 *   <li>a per-portal-token lockout on failed partner-portal PIN attempts, which had none — the only
 *       limit was 300/minute per IP, enough to exhaust a 4-digit PIN in under an hour.</li>
 * </ul>
 *
 * <p>Plain servlet mocks, no Spring context and no database: the filter is a plain object and
 * {@link MockHttpServletRequest} / {@link MockHttpServletResponse} are the same doubles
 * {@code OncePerRequestFilter} sees in production.
 */
class RateLimitFilterTest {

    private static final String PARTNER_TOKEN = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

    private RateLimitFilter filter;
    private AtomicInteger chainInvocations;

    @BeforeEach
    void setUp() {
        filter = new RateLimitFilter(new ObjectMapper().registerModule(new JavaTimeModule()));
        chainInvocations = new AtomicInteger();
    }

    // --- POST /auth/login, per client IP -------------------------------------------------

    @Test
    void loginIsAllowedUpToTheLimitThenRejectedFromTheSameAddress() throws Exception {
        for (int attempt = 1; attempt <= RateLimitFilter.LOGIN_LIMIT; attempt++) {
            MockHttpServletResponse response = run(login("203.0.113.9"));
            assertThat(response.getStatus())
                    .as("attempt %s of %s must be served", attempt, RateLimitFilter.LOGIN_LIMIT)
                    .isEqualTo(HttpStatus.OK.value());
        }

        MockHttpServletResponse blocked = run(login("203.0.113.9"));

        assertThat(blocked.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value());
        assertThat(blocked.getHeader(HttpHeaders.RETRY_AFTER)).isNotNull();
        assertThat(blocked.getContentAsString()).contains(RateLimitFilter.ERROR_CODE);
        // The throttled request must not reach AuthService.login, which is what costs the bcrypts.
        assertThat(chainInvocations).hasValue(RateLimitFilter.LOGIN_LIMIT);
    }

    /** A clinic behind one NAT must not take its neighbours down with it. */
    @Test
    void oneAddressBeingBlockedDoesNotBlockAnother() throws Exception {
        for (int attempt = 0; attempt <= RateLimitFilter.LOGIN_LIMIT; attempt++) {
            run(login("203.0.113.9"));
        }

        assertThat(run(login("198.51.100.4")).getStatus()).isEqualTo(HttpStatus.OK.value());
    }

    /** The rule is on the login POST, not on everything under /auth. */
    @Test
    void otherAuthEndpointsKeepTheirOwnBudget() throws Exception {
        for (int attempt = 0; attempt <= RateLimitFilter.LOGIN_LIMIT; attempt++) {
            run(login("203.0.113.9"));
        }

        MockHttpServletRequest currentUser = request("GET", "/api/auth/me", "203.0.113.9");
        assertThat(run(currentUser).getStatus()).isEqualTo(HttpStatus.OK.value());
    }

    /** {@code pathWithinContext} tolerates a trailing slash, so /auth/login/ cannot sidestep it. */
    @Test
    void aTrailingSlashDoesNotSidestepTheLoginRule() throws Exception {
        for (int attempt = 0; attempt < RateLimitFilter.LOGIN_LIMIT; attempt++) {
            run(login("203.0.113.9"));
        }

        MockHttpServletRequest withSlash = request("POST", "/api/auth/login/", "203.0.113.9");
        assertThat(run(withSlash).getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value());
    }

    // --- partner portal PIN, per portal token --------------------------------------------

    @Test
    void repeatedWrongPinsLockThePortalTokenAndStopReachingTheService() throws Exception {
        for (int attempt = 1; attempt <= RateLimitFilter.PARTNER_PIN_MAX_FAILURES; attempt++) {
            MockHttpServletResponse response = run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED);
            assertThat(response.getStatus())
                    .as("guess %s must still be answered by the service", attempt)
                    .isEqualTo(HttpStatus.UNAUTHORIZED.value());
        }
        int servedGuesses = chainInvocations.get();

        MockHttpServletResponse locked = run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED);

        assertThat(locked.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value());
        assertThat(locked.getHeader(HttpHeaders.RETRY_AFTER)).isNotNull();
        assertThat(locked.getContentAsString()).contains(RateLimitFilter.ERROR_CODE);
        assertThat(chainInvocations)
                .as("a locked token must not reach the service, so it costs no bcrypt")
                .hasValue(servedGuesses);
    }

    /** The lockout is per link: one partner's abused token must not shut another partner out. */
    @Test
    void lockingOneTokenLeavesAnotherPartnerWorking() throws Exception {
        for (int attempt = 0; attempt <= RateLimitFilter.PARTNER_PIN_MAX_FAILURES; attempt++) {
            run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED);
        }

        MockHttpServletResponse other = run(portal("ffffffffffffffffffffffffffffffff", "1234"), HttpStatus.OK);
        assertThat(other.getStatus()).isEqualTo(HttpStatus.OK.value());
    }

    /** A correct PIN clears the count, so a partner's staff are not locked out by their own typos. */
    @Test
    void aCorrectPinClearsEarlierFailures() throws Exception {
        for (int attempt = 0; attempt < RateLimitFilter.PARTNER_PIN_MAX_FAILURES - 1; attempt++) {
            run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED);
        }

        assertThat(run(portal(PARTNER_TOKEN, "4321"), HttpStatus.OK).getStatus()).isEqualTo(HttpStatus.OK.value());

        // Budget restored: another full run of wrong guesses is served rather than pre-rejected.
        for (int attempt = 0; attempt < RateLimitFilter.PARTNER_PIN_MAX_FAILURES - 1; attempt++) {
            assertThat(run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED).getStatus())
                    .isEqualTo(HttpStatus.UNAUTHORIZED.value());
        }
    }

    /**
     * The hole this would otherwise have: {@code GET /{token}/access} succeeds for anyone holding
     * the link, PIN or not. If its 200 cleared the count, an attacker could call it between guesses
     * and never be locked out.
     */
    @Test
    void theUnauthenticatedAccessProbeDoesNotClearTheLockout() throws Exception {
        for (int attempt = 0; attempt < RateLimitFilter.PARTNER_PIN_MAX_FAILURES; attempt++) {
            run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED);
            MockHttpServletRequest probe = request("GET", "/api/partner-portal/" + PARTNER_TOKEN + "/access", "203.0.113.9");
            probe.addHeader(RateLimitFilter.PARTNER_PIN_HEADER, "0000");
            run(probe, HttpStatus.OK);
        }

        assertThat(run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED).getStatus())
                .isEqualTo(HttpStatus.TOO_MANY_REQUESTS.value());
    }

    /**
     * A request with no PIN header is answered with 403 {@code PIN_REQUIRED}; that is a client that
     * has not been asked for the PIN yet, not a guess, and must not consume the budget.
     */
    @Test
    void requestsWithoutAPinDoNotConsumeTheLockoutBudget() throws Exception {
        for (int attempt = 0; attempt < RateLimitFilter.PARTNER_PIN_MAX_FAILURES * 2; attempt++) {
            MockHttpServletRequest noPin = request("GET", "/api/partner-portal/" + PARTNER_TOKEN, "203.0.113.9");
            run(noPin, HttpStatus.FORBIDDEN);
        }

        assertThat(run(portal(PARTNER_TOKEN, "0000"), HttpStatus.UNAUTHORIZED).getStatus())
                .as("the budget should be untouched, so this first real guess is served")
                .isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    // --- helpers -------------------------------------------------------------------------

    private MockHttpServletRequest login(String ip) {
        return request("POST", "/api/auth/login", ip);
    }

    private MockHttpServletRequest portal(String token, String pin) {
        MockHttpServletRequest request = request("GET", "/api/partner-portal/" + token, "203.0.113.9");
        request.addHeader(RateLimitFilter.PARTNER_PIN_HEADER, pin);
        return request;
    }

    private static MockHttpServletRequest request(String method, String uri, String ip) {
        MockHttpServletRequest request = new MockHttpServletRequest(method, uri);
        request.setContextPath("/api");
        request.setRequestURI(uri);
        request.setRemoteAddr(ip);
        return request;
    }

    private MockHttpServletResponse run(MockHttpServletRequest request) throws ServletException, IOException {
        return run(request, HttpStatus.OK);
    }

    /** Runs one request through the filter; the chain stands in for the service's answer. */
    private MockHttpServletResponse run(MockHttpServletRequest request, HttpStatus serviceAnswer)
            throws ServletException, IOException {
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            chainInvocations.incrementAndGet();
            ((HttpServletResponse) res).setStatus(serviceAnswer.value());
        };
        filter.doFilter(request, response, chain);
        return response;
    }
}
