package np.com.lims.user.repository;

import np.com.lims.user.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    /**
     * Returns rows from EVERY organization — but not for the reason an earlier version of this
     * javadoc gave. The Hibernate {@code tenantFilter} on {@link User} is only ever
     * <em>enabled</em> inside an authenticated, non-{@code /platform/**} MVC request:
     * {@code TenantFilterInterceptor.preHandle} is the single place that turns it on. This
     * method's only caller, {@code AppUserDetailsService}, runs during authentication — before any
     * interceptor has run — so the filter is simply off, and a filter that is off adds no
     * predicate.
     *
     * <p>It is NOT a quirk of how Spring Data builds derived queries. A derived query, a
     * {@code @Query} and a Criteria query are all equally filtered when the filter is on, and all
     * equally unfiltered when it is off. The one genuine query-shape exception is a primary-key
     * load ({@code findById}, {@code getReference}), which Hibernate may serve straight from the
     * persistence context and never filters even when the filter IS enabled — that is what
     * {@code TenantGuard.owned} exists for, and it is a different problem from this one.
     *
     * <p>The invariant worth holding onto is therefore about the <strong>caller, not the
     * query</strong>: anything running outside a tenant-scoped request — authentication, a
     * {@code @Scheduled} job, a {@code REQUIRES_NEW} transaction (hence
     * {@code TenantFilterSession.enable}) — sees every tenant's rows from <em>any</em> query it
     * runs, org-scoped method names included. Getting this backwards is the dangerous direction:
     * it invites the conclusion that {@link #search} is inherently safe because it is a
     * {@code @Query}, when in fact {@code search} carries no {@code organization_id} predicate of
     * its own and is correctly scoped only because its one caller runs inside a request where the
     * filter is enabled.
     *
     * <p>{@code UnscopedUserLookupTest} pins which callers may use this and the other unscoped
     * lookups here; every other call site must use an org-scoped variant.
     */
    @EntityGraph(attributePaths = {"roles", "roles.permissions"})
    Optional<User> findByUsernameIgnoreCase(String username);

    /**
     * Every account (across every organization) whose username matches, case-insensitively.
     * Usernames are only unique WITHIN an organization ({@code UNIQUE (organization_id, username)}
     * — by design, so each clinic can have its own "admin"), so a global, case-insensitive lookup
     * can legitimately return more than one row once two different clinics pick overlapping
     * usernames. {@code AuthService.login} is the only caller that should ever need this — it must
     * expect and handle more than one result, by testing the submitted password against each
     * candidate.
     */
    @EntityGraph(attributePaths = {"roles", "roles.permissions"})
    List<User> findAllByUsernameIgnoreCase(String username);

    @EntityGraph(attributePaths = {"roles"})
    Optional<User> findWithRolesById(Long id);

    /**
     * Unfiltered, because its callers run with no tenant context — see
     * {@link #findByUsernameIgnoreCase}'s javadoc. Safe here because,
     * unlike username, email is globally unique ({@code UNIQUE (email)}, no per-org qualifier), so
     * this can never return more than one row. Used only by the unauthenticated forgot-password
     * flow, which by definition has no tenant context to filter by yet.
     */
    Optional<User> findByEmailIgnoreCase(String email);

    /** Unfiltered outside a tenant-scoped request — see {@link #findByUsernameIgnoreCase}. Use the org-scoped overload below. */
    boolean existsByUsernameIgnoreCase(String username);

    /** Unfiltered outside a tenant-scoped request — see {@link #findByUsernameIgnoreCase}. Use the org-scoped overload below. */
    boolean existsByEmailIgnoreCase(String email);

    /** The org-scoped username-uniqueness check every call site except {@code AuthService.login} should use. */
    boolean existsByUsernameIgnoreCaseAndOrganizationId(String username, Long organizationId);

    /** The org-scoped username lookup (safe inside or outside tenant-filtered requests). */
    Optional<User> findByUsernameIgnoreCaseAndOrganizationId(String username, Long organizationId);

    /** The org-scoped email-uniqueness check every call site except {@code AuthService.login} should use. */
    boolean existsByEmailIgnoreCaseAndOrganizationId(String email, Long organizationId);

    long countByEnabledTrue();

    @Query("""
            SELECT u FROM User u
            WHERE (:q IS NULL
                   OR LOWER(u.username) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(u.email) LIKE LOWER(CONCAT('%', :q, '%')))
              AND (:enabledOnly = FALSE OR u.enabled = TRUE)
              AND (:branchId IS NULL OR u.homeBranch.id = :branchId)
            """)
    @EntityGraph(attributePaths = {"roles"})
    Page<User> search(@Param("q") String query,
                      @Param("enabledOnly") boolean enabledOnly,
                      @Param("branchId") Long branchId,
                      Pageable pageable);
}
