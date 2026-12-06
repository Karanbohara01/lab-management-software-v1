package np.com.lims.common.tenant;

import jakarta.persistence.EntityManager;
import org.hibernate.Session;

/**
 * Enables the Hibernate {@code tenantFilter} on the <em>current transaction's</em> session, for
 * code that runs outside an HTTP request or in a transaction the request did not open.
 *
 * <p>Why this exists: {@code TenantFilterInterceptor} enables the filter on the request-bound
 * session, and nowhere else. Two kinds of code never see that session:
 * <ol>
 *   <li>scheduled jobs, which run on the scheduler thread with no request at all — setting
 *       {@link TenantContext} there stamps NEW rows correctly (the entities' {@code @PrePersist}
 *       hooks read it) but does nothing for READS, so a derived finder such as
 *       {@code findByStatusAndDueDate...} returned every organization's rows inside a loop that
 *       believed it was looking at one organization's;</li>
 *   <li>{@code REQUIRES_NEW} methods: Spring suspends the request's {@code EntityManager} and
 *       opens a fresh one for the new transaction, so even inside a request such a method's
 *       queries ran unfiltered (one clinic's SMS do-not-contact list silently blocked another
 *       clinic's messages, before the Communication Hub adopted this).</li>
 * </ol>
 * Calling {@link #enable} at the top of such a transactional method closes both gaps with the
 * same mechanism the interceptor uses. It is a no-op when there is no tenant (platform-admin
 * paths), and idempotent when the filter is already on. Must be called inside a transaction —
 * outside one the shared {@code EntityManager} proxy has no session to unwrap.
 *
 * <p>Started life package-private in {@code np.com.lims.communication}; promoted here so the
 * other schedulers and {@code REQUIRES_NEW} services share one implementation.
 */
public final class TenantFilterSession {

    public static final String FILTER_NAME = "tenantFilter";
    public static final String TENANT_PARAM = "tenantId";

    private TenantFilterSession() {
    }

    /** Enables the tenant filter for {@link TenantContext#get()} on the session behind {@code entityManager}. */
    public static void enable(EntityManager entityManager) {
        Long tenantId = TenantContext.get();
        if (tenantId == null) {
            return;
        }
        Session session = entityManager.unwrap(Session.class);
        session.enableFilter(FILTER_NAME).setParameter(TENANT_PARAM, tenantId);
    }
}
