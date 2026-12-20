package np.com.lims.platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;

import java.util.Objects;

/**
 * One clinic's entitlement to one optional {@link ModuleName} — the row a platform super admin
 * ticks or unticks, and the source every authorization check intersects a user's role permissions
 * against. {@link ModuleName#CORE} never gets a row: it is always on and is never offered as a
 * toggle.
 *
 * <p>{@code enabled} carries the state and rows are never deleted. Row-presence as the signal
 * would make "the operator unticked everything" byte-identical to "this clinic was never
 * provisioned", and since the latter fails open — no rows at all is read as every module enabled,
 * with a WARN — a {@code CUSTOM} clinic with nothing ticked would have been granted the whole
 * product, the exact inversion of intent.
 *
 * <p><strong>This entity deliberately does NOT carry {@code @Filter(name = "tenantFilter")},
 * despite being tenant-owned.</strong> {@code TenantFilterInterceptor} enables that filter in
 * {@code preHandle}, which runs <em>after</em> {@code JwtAuthenticationFilter} has already called
 * {@code AppUserDetailsService.loadUserById} — so the authentication path, the very path that
 * reads this table on every request, would read it with no filter enabled. And {@code
 * /platform/**} skips the interceptor entirely, so the super admin console would <em>write</em>
 * these rows with no filter either, across tenants. A filter that is absent on both paths that
 * touch the table is not isolation; it is the illusion of it. Access is instead scoped explicitly
 * by {@code organization_id} in every query — see {@code OrganizationModuleRepository}.
 *
 * <p>For the same reason {@code organizationId} is a plain column rather than a
 * {@code @ManyToOne Organization}: nothing here needs to navigate to the clinic, and keeping it a
 * raw id keeps every read an explicit {@code WHERE organization_id = ?} instead of a traversal
 * that could silently load another tenant's row.
 */
@Entity
@Table(name = "organization_module")
public class OrganizationModule extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private ModuleName module;

    @Column(nullable = false)
    private boolean enabled = true;

    protected OrganizationModule() {
    }

    /**
     * A single entitlement row. Callers only ever pass an optional module: no
     * {@link OrganizationType} preset contains {@link ModuleName#CORE}, and the entitlement
     * service treats core as always enabled regardless of what rows exist, so a {@code CORE} row
     * would be dead weight rather than a way to switch core off.
     */
    public static OrganizationModule of(Long organizationId, ModuleName module, boolean enabled) {
        Objects.requireNonNull(organizationId, "organizationId");
        Objects.requireNonNull(module, "module");
        OrganizationModule m = new OrganizationModule();
        m.organizationId = organizationId;
        m.module = module;
        m.enabled = enabled;
        return m;
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public ModuleName getModule() {
        return module;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }
}
