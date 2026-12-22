package np.com.lims.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import np.com.lims.common.api.ApiError;
import np.com.lims.common.exception.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.List;

/**
 * Per-client-IP throttles for the unauthenticated endpoints that do expensive or side-effecting
 * work for anyone who asks:
 * <ul>
 *   <li>{@code POST /auth/login} — {@value #LOGIN_LIMIT} per {@value #LOGIN_WINDOW_MINUTES}
 *       minutes. Until this rule existed, login was the one unauthenticated endpoint with no
 *       per-address limit at all: {@code LoginAttemptLimiter} keys on the <em>username</em>
 *       (5 failures / 15 minutes), which stops vertical brute force against one account and does
 *       nothing against one password tried across every username from a single address. It is also
 *       the most expensive endpoint we serve — {@code AuthService.login} bcrypts up to
 *       {@code MAX_LOGIN_CANDIDATES} (5) candidates at ~250 ms each, so every unthrottled request
 *       could burn over a second of CPU on a request thread. See {@link #LOGIN_LIMIT} for why this
 *       particular number.</li>
 *   <li>{@code POST /auth/refresh} — 30 per 5 minutes. A refresh is a signature check plus a
 *       user load plus a denylist write; an attacker replaying stolen or guessed tokens gets a
 *       bounded number of tries per address, and a misbehaving client stuck in a refresh loop
 *       (seen once: a tab that kept refreshing a disabled account's token) stops hammering the
 *       database.</li>
 *   <li>{@code POST /public/signup} — 5 per hour. Each one creates an organization, a user, a
 *       subscription and an audit row and, when mail is configured, sends email. Five is plenty
 *       for a clinic owner correcting a typo; a script creating junk tenants is the real
 *       traffic this stops.</li>
 * </ul>
 *
 * <p>Plus one throttle that is <b>not</b> keyed by IP: failed partner-portal PIN attempts, keyed by
 * the portal token in the URL — see {@link #PARTNER_PIN_MAX_FAILURES}.
 *
 * <p>Implemented as a servlet filter rather than in the controllers because the response has to
 * be a 429 and {@code ErrorCode} has no {@code TOO_MANY_REQUESTS} entry for {@code ApiException}
 * to carry (login lockouts reuse {@code INVALID_CREDENTIALS}, a 401). Writing the
 * {@link ApiError} directly here — the same technique {@link RestAuthEntryPoints} uses for 401/403
 * — keeps the client-facing contract identical: same JSON shape, a stable {@code code}, plus a
 * standard {@code Retry-After} header the frontend can read.
 *
 * <p>Runs ahead of {@link JwtAuthenticationFilter} in the security chain (see
 * {@code SecurityConfig}) so a throttled request costs no token parsing or user load. Matching is
 * on the path relative to the servlet context ({@code /api} in every profile), so the rules read
 * the same as {@code SecurityConfig.PUBLIC_ENDPOINTS}.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

    /** The error code clients see — {@link ErrorCode#RATE_LIMITED}, so the filter and any service-layer throttle agree. */
    static final String ERROR_CODE = ErrorCode.RATE_LIMITED.name();

    /** {@code method == null} matches any HTTP method — used for multi-verb endpoint groups like the partner portal. */
    private record Rule(HttpMethod method, String path, boolean prefix, RateLimiter limiter, String message) {
        boolean matches(String requestMethod, String requestPath) {
            if (method != null && !method.matches(requestMethod)) return false;
            return prefix ? requestPath.startsWith(path) : path.equals(requestPath);
        }
    }

    /**
     * Logins allowed per address per {@value #LOGIN_WINDOW_MINUTES} minutes before the address is
     * blocked for the same period.
     *
     * <p>Chosen so it cannot lock out a busy clinic behind one NAT: reception staff share an
     * address, and a dozen people signing in within a few minutes at shift change is normal
     * traffic, not an attack. Thirty in five minutes leaves clear headroom over that — it is the
     * same allowance {@code /auth/refresh} already gets from one address, and a successful sign-in
     * is followed by a week of refreshes rather than more logins. What it removes is the
     * <em>unbounded</em> case: a sprayer who could previously try one password against thousands of
     * usernames a minute from one address is cut to 360 an hour, and the CPU one address can spend
     * on bcrypt (up to 5 hashes x ~250 ms per attempt) is capped at a few percent of one core.
     *
     * <p>Deliberately not lower: the filter cannot tell a successful login from a failed one (it
     * runs before the request is served), so this budget has to cover every legitimate sign-in too.
     * Per-account guessing is {@code LoginAttemptLimiter}'s job and stays at 5 failures / 15
     * minutes; this rule only bounds the address.
     */
    static final int LOGIN_LIMIT = 30;

    static final int LOGIN_WINDOW_MINUTES = 5;

    /**
     * Failed partner-portal PIN attempts allowed per portal token before that token is locked for
     * {@value #PARTNER_PIN_LOCK_MINUTES} minutes.
     *
     * <p>Mirrors {@code LoginAttemptLimiter}'s shape (a per-identity lockout with a 15-minute
     * block), with a looser count because one partner token is shared by everyone at the partner
     * clinic, so several people fumbling the same PIN is ordinary. Before this existed the only
     * limit on PIN guessing was the 300/minute per-IP rule below, which exhausts the whole 4-digit
     * space in under an hour; ten tries per quarter-hour makes that about ten days, and the attempt
     * is visible in the log while it happens.
     *
     * <p>The PIN itself remains optional on a partner — whether it should be is a decision for the
     * partner-portal service, not this filter — so this limit protects the partners who set one and
     * changes nothing for a token that has none.
     */
    static final int PARTNER_PIN_MAX_FAILURES = 10;

    static final int PARTNER_PIN_LOCK_MINUTES = 15;

    /** Where the portal PIN arrives; see {@code PartnerPortalController}. */
    static final String PARTNER_PIN_HEADER = "X-Partner-Pin";

    private static final String PARTNER_PORTAL_PREFIX = "/partner-portal/";

    /**
     * Partner-portal sub-paths that do NOT enforce the PIN, and whose success therefore must not
     * clear a token's failure count. {@code GET /{token}/access} answers with the lab's name, logo
     * and whether a PIN is set to anyone holding the link — without this exclusion an attacker
     * could clear the lockout between guesses by calling it. Any future route that does not pass
     * {@code enforcePin = true} belongs here.
     */
    private static final List<String> PIN_EXEMPT_SUFFIXES = List.of("/access");

    private static final String PARTNER_PIN_LOCK_MESSAGE =
            "Too many incorrect PIN attempts for this partner portal link. Try again in about "
                    + PARTNER_PIN_LOCK_MINUTES + " minutes.";

    private final ObjectMapper objectMapper;
    private final List<Rule> rules;

    /**
     * Keyed by portal token rather than client IP, and counted <em>after</em> the request is served
     * (see {@link #recordPinAttempt}) because only the service layer knows whether the PIN matched.
     * A 401 from a partner-portal route carrying a PIN header is a wrong PIN: those routes are
     * public, so no other authentication can produce that status there, and a missing PIN is
     * answered with 403 {@code PIN_REQUIRED} rather than 401.
     */
    private final RateLimiter partnerPinLimiter = new RateLimiter(PARTNER_PIN_MAX_FAILURES,
            Duration.ofMinutes(PARTNER_PIN_LOCK_MINUTES), Duration.ofMinutes(PARTNER_PIN_LOCK_MINUTES));

    public RateLimitFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.rules = List.of(
                new Rule(HttpMethod.POST, "/auth/login", false,
                        new RateLimiter(LOGIN_LIMIT, Duration.ofMinutes(LOGIN_WINDOW_MINUTES),
                                Duration.ofMinutes(LOGIN_WINDOW_MINUTES)),
                        "Too many sign-in attempts from this address. Try again in a few minutes."),
                new Rule(HttpMethod.POST, "/auth/refresh", false,
                        new RateLimiter(30, Duration.ofMinutes(5), Duration.ofMinutes(5)),
                        "Too many session refreshes from this address. Try again shortly."),
                // Authenticated, but a wrong currentPassword is still an online guessing oracle:
                // someone holding a stolen token can test passwords to learn one worth reusing
                // elsewhere. Generous because the key is the client IP and a whole clinic sits
                // behind one NAT address — the same reason LOGIN_LIMIT is what it is — while a
                // brute force needs thousands of tries, not twenty.
                new Rule(HttpMethod.POST, "/auth/change-password", false,
                        new RateLimiter(20, Duration.ofMinutes(15), Duration.ofMinutes(15)),
                        "Too many password-change attempts from this address. Try again shortly."),
                new Rule(HttpMethod.POST, "/public/signup", false,
                        new RateLimiter(5, Duration.ofHours(1), Duration.ofHours(1)),
                        "Too many signup attempts from this address. Try again in an hour."),
                new Rule(HttpMethod.GET, "/public/pathology-cases/", true,
                        new RateLimiter(30, Duration.ofMinutes(5), Duration.ofMinutes(5)),
                        "Too many case-verification lookups from this address. Try again shortly."),
                new Rule(null, "/partner-portal/", true,
                        new RateLimiter(300, Duration.ofMinutes(1), Duration.ofMinutes(1)),
                        "Too many partner portal requests from this address. Try again shortly."),
                new Rule(null, "/lis/", true,
                        new RateLimiter(120, Duration.ofMinutes(1), Duration.ofMinutes(5)),
                        "Too many analyzer requests from this address. Try again shortly."));
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {
        String path = pathWithinContext(request);

        // Checked before the IP rules so a locked-out token costs no bcrypt and no database read.
        String partnerToken = partnerPortalToken(path);
        if (partnerToken != null) {
            Duration lockedFor = partnerPinLimiter.retryAfter(partnerToken);
            if (!lockedFor.isZero()) {
                log.warn("Partner portal PIN lockout: {} {} from {} (retry after {}s)", request.getMethod(), path,
                        ClientIp.resolve(request), lockedFor.toSeconds());
                reject(request, response, PARTNER_PIN_LOCK_MESSAGE, lockedFor);
                return;
            }
        }

        for (Rule rule : rules) {
            if (!rule.matches(request.getMethod(), path)) {
                continue;
            }
            String ip = ClientIp.resolve(request);
            RateLimiter.Decision decision = rule.limiter().hit(ip);
            if (!decision.allowed()) {
                log.warn("Rate limit hit: {} {} from {} (retry after {}s)", request.getMethod(), path, ip,
                        decision.retryAfter().toSeconds());
                reject(request, response, rule.message(), decision.retryAfter());
                return;
            }
            break;
        }
        filterChain.doFilter(request, response);

        if (partnerToken != null) {
            recordPinAttempt(partnerToken, path, request, response);
        }
    }

    /**
     * Counts the PIN outcome of a partner-portal request that has just been served. Only requests
     * that actually carried a PIN count: one without the header was answered with
     * {@code PIN_REQUIRED} (403) or needed no PIN at all, and neither is a guess.
     */
    private void recordPinAttempt(String partnerToken, String path, HttpServletRequest request,
                                  HttpServletResponse response) {
        String submittedPin = request.getHeader(PARTNER_PIN_HEADER);
        if (submittedPin == null || submittedPin.isBlank()) {
            return;
        }
        int status = response.getStatus();
        if (status == HttpStatus.UNAUTHORIZED.value()) {
            partnerPinLimiter.hit(partnerToken);
            if (!partnerPinLimiter.retryAfter(partnerToken).isZero()) {
                log.warn("Partner portal PIN locked after {} failed attempts on token ...{} (last from {})",
                        PARTNER_PIN_MAX_FAILURES, tokenTail(partnerToken), ClientIp.resolve(request));
            }
        } else if (status >= 200 && status < 300 && !isPinExempt(path)) {
            // The right PIN clears earlier fumbles, exactly as a correct password does for login.
            partnerPinLimiter.reset(partnerToken);
        }
    }

    /**
     * The portal token of a {@code /partner-portal/{token}/...} request, or {@code null} for
     * anything else. The token is the one secret the whole portal authenticates on, so it is the
     * right lockout key: rotating it (an admin action) issues a fresh budget, which is the intended
     * remedy once a link has been abused.
     */
    private static String partnerPortalToken(String path) {
        if (!path.startsWith(PARTNER_PORTAL_PREFIX)) {
            return null;
        }
        String rest = path.substring(PARTNER_PORTAL_PREFIX.length());
        int slash = rest.indexOf('/');
        String token = slash < 0 ? rest : rest.substring(0, slash);
        return token.isBlank() ? null : token;
    }

    private static boolean isPinExempt(String path) {
        return PIN_EXEMPT_SUFFIXES.stream().anyMatch(path::endsWith);
    }

    /** Last few characters only - a portal token is a credential and does not belong in a log line. */
    private static String tokenTail(String token) {
        return token.length() <= 6 ? "****" : token.substring(token.length() - 4);
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, String message,
                        Duration retryAfter) throws IOException {
        HttpStatus status = HttpStatus.TOO_MANY_REQUESTS;
        response.setStatus(status.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, retryAfter.toSeconds())));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiError body = ApiError.of(ERROR_CODE, message, status.value(), request.getRequestURI());
        objectMapper.writeValue(response.getOutputStream(), body);
    }

    private static String pathWithinContext(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String context = request.getContextPath();
        if (context != null && !context.isEmpty() && uri.startsWith(context)) {
            uri = uri.substring(context.length());
        }
        // Tolerate a trailing slash so /auth/refresh/ cannot sidestep the rule.
        return uri.length() > 1 && uri.endsWith("/") ? uri.substring(0, uri.length() - 1) : uri;
    }
}
