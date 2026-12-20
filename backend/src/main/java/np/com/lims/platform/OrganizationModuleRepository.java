package np.com.lims.platform;

import np.com.lims.platform.entity.OrganizationModule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/**
 * Entitlement rows, always addressed by organization.
 *
 * <p>{@link OrganizationModule} carries no {@code tenantFilter} (see its javadoc for why the
 * filter would be absent on both paths that touch the table), so there is no implicit
 * {@code WHERE organization_id = ?} here. Every method on this repository must therefore take the
 * organization id explicitly; do not add a finder that returns rows across organizations.
 */
public interface OrganizationModuleRepository extends JpaRepository<OrganizationModule, Long> {

    /**
     * Every entitlement row for one clinic — enabled and disabled alike. The caller needs both:
     * an empty result means "never provisioned" (fails open to all modules, with a WARN), which is
     * a different state from rows that exist with {@code enabled = false}.
     */
    List<OrganizationModule> findByOrganizationId(Long organizationId);

    /**
     * Drops one clinic's rows. The normal edit path flips {@code enabled} rather than deleting —
     * rows are never removed in the course of toggling a module — so this exists for the
     * re-provisioning case (and for test cleanup), where a clean set is rewritten in the same
     * transaction. Requires an active transaction, as a derived delete always does.
     */
    void deleteByOrganizationId(Long organizationId);
}
