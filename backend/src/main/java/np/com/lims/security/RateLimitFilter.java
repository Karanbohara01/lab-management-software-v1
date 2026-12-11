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
 * Per-client-IP throttles for the two unauthenticated endpoints that do expensive or
 * side-effecting work for anyone who asks:
 * <ul>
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

    private final ObjectMapper objectMapper;
    private final List<Rule> rules;

    public RateLimitFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.rules = List.of(
                new Rule(HttpMethod.POST, "/auth/refresh", false,
                        new RateLimiter(30, Duration.ofMinutes(5), Duration.ofMinutes(5)),
                        "Too many session refreshes from this address. Try again shortly."),
                new Rule(HttpMethod.POST, "/public/signup", false,
                        new RateLimiter(5, Duration.ofHours(1), Duration.ofHours(1)),
                        "Too many signup attempts from this address. Try again in an hour."),
                new Rule(HttpMethod.GET, "/public/pathology-cases/", true,
                        new RateLimiter(30, Duration.ofMinutes(5), Duration.ofMinutes(5)),
                        "Too many case-verification lookups from this address. Try again shortly."),
                new Rule(null, "/partner-portal/", true,
                        new RateLimiter(20, Duration.ofMinutes(5), Duration.ofMinutes(10)),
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
