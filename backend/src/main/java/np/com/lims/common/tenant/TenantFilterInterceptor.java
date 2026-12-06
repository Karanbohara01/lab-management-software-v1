package np.com.lims.common.tenant;

import jakarta.persistence.EntityManager;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.platform.entity.OrganizationStatus;
import np.com.lims.security.AppUserDetails;
import org.hibernate.Session;
import org.springframework.lang.NonNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Resolves the authenticated user's organization and enables the Hibernate {@code tenantFilter}
 * for the request — the single place every tenant-scoped query gets its
 * {@code WHERE organization_id = ?} added, rather than relying on every repository method to add
 * it correctly by hand. Runs as an MVC {@code HandlerInterceptor} (not a servlet {@code Filter})
 * deliberately: by the time {@code preHandle} runs, both Spring Security (authentication) and
 * {@code OpenEntityManagerInViewFilter} (the request-bound {@link EntityManager}) have already
 * done their work, so the Hibernate {@link Session} obtained here is the same one every
 * repository call in this request will use.
 *
 * <p>Unauthenticated requests (login, public landing/verify endpoints) and platform-admin-only
 * endpoints under {@code /platform/**} are left with no tenant filter enabled — the platform
 * registry (Organization/Plan/Subscription) is deliberately NOT tenant-owned data.
 *
 * <p>Also the single enforcement point for {@link OrganizationStatus#SUSPENDED} (non-payment —
 * see {@code np.com.lims.platform.SubscriptionBillingService}): every request for a suspended
 * organization is rejected except its own {@code /billing/subscription/**} (so it can see and pay
 * its own bill) and {@code /auth/**} (so login/logout/refresh/"who am I" keep working — a
 * suspended clinic's admin must still be able to LOG IN to pay their way back in; blocking login
 * entirely, as an earlier version of this did, is a dead end). Checked per-request rather than
 * only at login specifically so it takes effect immediately, not after an already-issued access
 * token's own TTL expires.
 */
@Component
public class TenantFilterInterceptor implements HandlerInterceptor {

    private final EntityManager entityManager;
    private final OrganizationRepository organizationRepository;

    public TenantFilterInterceptor(EntityManager entityManager, OrganizationRepository organizationRepository) {
        this.entityManager = entityManager;
        this.organizationRepository = organizationRepository;
    }

    @Override
    public boolean preHandle(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response, @NonNull Object handler) {
        String path = pathWithinApplication(request);
        if (isPlatformPath(path)) {
            return true;
        }
        Long organizationId = currentOrganizationId();
        if (organizationId != null) {
            assertNotSuspended(organizationId, path);
            TenantContext.set(organizationId);
            Session session = entityManager.unwrap(Session.class);
            session.enableFilter("tenantFilter").setParameter("tenantId", organizationId);
        }
        return true;
    }

    /**
     * The request path relative to the servlet context ({@code /api} in every profile — see
     * {@code server.servlet.context-path}), so the checks below see exactly what the controllers'
     * {@code @RequestMapping}s see. Derived from the raw URI minus the context path rather than
     * {@code getServletPath()}, which is empty for a dispatcher mapped at {@code /}.
     */
    private static String pathWithinApplication(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            return uri.substring(contextPath.length());
        }
        return uri;
    }

    /**
     * Only the platform-admin controllers mounted at {@code /platform} and {@code /platform/**}
     * skip tenant scoping. A substring test was used here before and matched any URL that merely
     * mentioned the word — a tenant path such as {@code /patients/by-platform-id} or a crafted
     * {@code /reports/x/platform} — leaving the whole request with no tenant filter at all.
     */
    static boolean isPlatformPath(String path) {
        return path.equals("/platform") || path.startsWith("/platform/");
    }

    /** Same prefix discipline as {@link #isPlatformPath}: the two carve-outs are real mount points, not keywords. */
    static boolean isSuspensionExempt(String path) {
        return path.equals("/billing/subscription") || path.startsWith("/billing/subscription/")
                || path.equals("/auth") || path.startsWith("/auth/");
    }

    private void assertNotSuspended(Long organizationId, String path) {
        if (isSuspensionExempt(path)) {
            return;
        }
        organizationRepository.findById(organizationId).ifPresent(org -> {
            if (org.getStatus() == OrganizationStatus.SUSPENDED) {
                throw new ApiException(ErrorCode.SUBSCRIPTION_SUSPENDED,
                        "This clinic's account is suspended for non-payment. Pay the outstanding subscription "
                                + "invoice from Settings → Subscription & billing to reactivate.");
            }
        });
    }

    @Override
    public void afterCompletion(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                @NonNull Object handler, Exception ex) {
        TenantContext.clear();
    }

    private Long currentOrganizationId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AppUserDetails principal)) {
            return null;
        }
        return principal.getOrganizationId();
    }
}
