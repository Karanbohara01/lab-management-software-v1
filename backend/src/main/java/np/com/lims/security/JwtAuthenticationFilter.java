package np.com.lims.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import np.com.lims.common.exception.ApiException;
import org.springframework.http.HttpMethod;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Resolves the caller from a JWT. Two transports, deliberately NOT interchangeable:
 * <ul>
 *   <li>{@code Authorization: Bearer <token>} — must be an {@link TokenType#ACCESS} token. The
 *       normal path for every API call.</li>
 *   <li>{@code ?token=<token>} — must be a {@link TokenType#DOWNLOAD} token, the request must be a
 *       GET, <strong>and the path must be one of {@link #DOWNLOAD_PATHS}</strong>. Exists only for
 *       the places a browser cannot set a header: opening a document in a new tab,
 *       {@code <img src>}, {@code <a href download>}. An earlier version accepted the ACCESS token
 *       here too, which put a 30-minute session credential into every reverse-proxy access log,
 *       browser history entry and {@code Referer} header the download produced; a DOWNLOAD token
 *       is minted per click at {@code POST /auth/download-token} and lives two minutes.</li>
 * </ul>
 * A REFRESH token is never accepted on either transport — it is only ever exchanged at
 * {@code POST /auth/refresh}.
 *
 * <h2>Why the GET restriction was not enough on its own</h2>
 * The threat this transport accepts is that the URL, token and all, is written down somewhere the
 * user does not control. The DOWNLOAD type and its two-minute TTL bound <em>how long</em> that
 * leaked value is useful; neither bounds <em>what it reaches</em>. "Useless for anything but a GET"
 * sounds like a tight limit and is not one: essentially every read in this product is a GET, so a
 * token recovered from a proxy log within its TTL could be replayed against {@code /patients},
 * {@code /reports}, {@code /users} — the caller's entire read surface, since the filter grants the
 * token holder that user's full authorities.
 *
 * <p>The token is minted without a target ({@code POST /auth/download-token} takes no argument), so
 * it cannot be bound to one document. What it can be bound to is the handful of paths that actually
 * need header-less auth — one, today. That keeps a leaked token worth no more than the single
 * document the user had already opened, which is the most the transport was ever meant to risk.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String HEADER = "Authorization";
    private static final String PREFIX = "Bearer ";
    private static final String QUERY_PARAM = "token";

    /**
     * The only paths a {@link TokenType#DOWNLOAD} token authenticates. Anchored patterns, not
     * prefixes or {@code contains} tests — {@code TenantFilterInterceptor.isPlatformPath} carries
     * the scar from getting that wrong, where a substring match let {@code /patients/by-platform-id}
     * through a check meant for {@code /platform/**}. A path is matched after the context path is
     * stripped, so these read exactly as the controllers' {@code @RequestMapping}s do.
     *
     * <p>Adding an entry widens what a leaked download URL can reach. The bar is that a browser
     * genuinely cannot send a header for it — a new tab, {@code <img src>}, {@code <a href
     * download>} — and not merely that passing a query parameter is more convenient.
     */
    private static final List<Pattern> DOWNLOAD_PATHS = List.of(
            // PatientDocumentController.download — opened in a new tab or an <img src>.
            Pattern.compile("/patients/\\d+/documents/\\d+/download"));

    private final JwtService jwtService;
    private final AppUserDetailsService userDetailsService;

    public JwtAuthenticationFilter(JwtService jwtService, AppUserDetailsService userDetailsService) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {
        String token = null;
        TokenType expectedType = null;
        String header = request.getHeader(HEADER);
        if (header != null && header.startsWith(PREFIX)) {
            token = header.substring(PREFIX.length()).trim();
            expectedType = TokenType.ACCESS;
        } else if (HttpMethod.GET.matches(request.getMethod()) && isDownloadPath(request)) {
            String paramToken = request.getParameter(QUERY_PARAM);
            if (paramToken != null && !paramToken.isBlank()) {
                token = paramToken.trim();
                expectedType = TokenType.DOWNLOAD;
            }
        }

        if (token == null || token.isEmpty()) {
            filterChain.doFilter(request, response);
            return;
        }
        try {
            // The subject is the user's numeric id (not username) — see AuthService.issueTokens
            // and AppUserDetailsService.loadUserById's javadoc for why: usernames are only unique
            // WITHIN an organization, so an id is the only value guaranteed to resolve to exactly
            // one account on every request.
            String subject;
            boolean readOnlySession = false;
            if (expectedType == TokenType.ACCESS) {
                JwtService.AccessTokenInfo info = jwtService.parseAccess(token);
                subject = info.subject();
                readOnlySession = info.readOnly();
            } else {
                subject = jwtService.parseSubject(token, expectedType);
            }

            if (readOnlySession && !isReadOnlyMethod(request.getMethod())) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setContentType("application/json");
                response.getWriter().write("{\"code\":\"FORBIDDEN\",\"message\":\"Read-only support session: write operations are disabled.\"}");
                return;
            }

            Long userId = Long.valueOf(subject);
            if (SecurityContextHolder.getContext().getAuthentication() == null) {
                UserDetails user = userDetailsService.loadUserById(userId);
                if (user.isEnabled()) {
                    var authentication = new UsernamePasswordAuthenticationToken(
                            user, null, user.getAuthorities());
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        } catch (ApiException | NumberFormatException ex) {
            // Invalid/expired token, a token of the wrong type for its transport, or a stale
            // pre-existing token whose subject is still a username rather than a numeric id (from
            // before this filter switched to id-based resolution — forces a clean re-login rather
            // than a 500): leave the context unauthenticated; the entry point handles the 401.
            SecurityContextHolder.clearContext();
        }

        filterChain.doFilter(request, response);
    }

    private static boolean isReadOnlyMethod(String method) {
        return HttpMethod.GET.matches(method)
                || HttpMethod.HEAD.matches(method)
                || HttpMethod.OPTIONS.matches(method);
    }

    /** Whether {@code ?token=} is honoured for this request's path at all. */
    static boolean isDownloadPath(HttpServletRequest request) {
        String path = pathWithinApplication(request);
        return DOWNLOAD_PATHS.stream().anyMatch(p -> p.matcher(path).matches());
    }

    /**
     * The request path relative to the servlet context ({@code /api} in every profile — see
     * {@code server.servlet.context-path}), mirroring
     * {@code TenantFilterInterceptor.pathWithinApplication}. Taken from the raw URI minus the
     * context path rather than {@code getServletPath()}, which is empty for a dispatcher mapped
     * at {@code /}.
     */
    private static String pathWithinApplication(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            return uri.substring(contextPath.length());
        }
        return uri;
    }
}
