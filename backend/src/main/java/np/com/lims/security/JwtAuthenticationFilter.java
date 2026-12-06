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

/**
 * Resolves the caller from a JWT. Two transports, deliberately NOT interchangeable:
 * <ul>
 *   <li>{@code Authorization: Bearer <token>} — must be an {@link TokenType#ACCESS} token. The
 *       normal path for every API call.</li>
 *   <li>{@code ?token=<token>} — must be a {@link TokenType#DOWNLOAD} token, and the request must
 *       be a GET. Exists only for the places a browser cannot set a header: opening a document in
 *       a new tab, {@code <img src>}, {@code <a href download>}. An earlier version accepted the
 *       ACCESS token here too, which put a 30-minute session credential into every reverse-proxy
 *       access log, browser history entry and {@code Referer} header the download produced; a
 *       DOWNLOAD token is minted per click at {@code POST /auth/download-token}, lives two
 *       minutes, and is useless for anything but a GET.</li>
 * </ul>
 * A REFRESH token is never accepted on either transport — it is only ever exchanged at
 * {@code POST /auth/refresh}.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String HEADER = "Authorization";
    private static final String PREFIX = "Bearer ";
    private static final String QUERY_PARAM = "token";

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
        } else if (HttpMethod.GET.matches(request.getMethod())) {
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
            Long userId = Long.valueOf(jwtService.parseSubject(token, expectedType));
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
}
