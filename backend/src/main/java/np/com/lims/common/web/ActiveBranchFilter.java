package np.com.lims.common.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Reads the {@link ActiveBranch#HEADER} header into {@link ActiveBranch} for the life of a request.
 *
 * <p>Runs after authentication, because whether the header is honoured depends on who is asking:
 * a user confined to a home branch has their selection ignored entirely (see
 * {@link ActiveBranch#current()}), so this filter stores it without judging it and the decision
 * stays in one place.
 *
 * <p>A malformed header is treated as absent rather than rejected. The value is a convenience from
 * a client the user controls, and failing a whole request because a stale browser tab sent
 * nonsense would be a worse outcome than falling back to "every branch they may see" — which is
 * the same scope they had before selecting anything.
 *
 * <p>The clear in the finally block is not optional: request threads are pooled, and a leaked
 * value would silently scope the next request on that thread to the previous user's branch.
 */
@Component
public class ActiveBranchFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        try {
            ActiveBranch.set(parse(request.getHeader(ActiveBranch.HEADER)));
            chain.doFilter(request, response);
        } finally {
            ActiveBranch.clear();
        }
    }

    private static Long parse(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            long value = Long.parseLong(raw.trim());
            return value > 0 ? value : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
