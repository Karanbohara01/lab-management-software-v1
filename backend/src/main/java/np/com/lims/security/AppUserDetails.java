package np.com.lims.security;

import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.user.entity.User;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Spring Security principal backed by a persistent {@link User}.
 *
 * <p>This is the single place {@link GrantedAuthority} values are assembled from a user's roles
 * and permissions, which is why the clinic's {@link ModuleEntitlement} is intersected here: doing
 * it once binds every {@code @PreAuthorize} in the application at the same time, with no endpoint
 * having to opt in. There is deliberately no one-argument constructor — a caller that could skip
 * the entitlement would silently hand out an unfiltered principal.
 */
public class AppUserDetails implements UserDetails {

    private final Long userId;
    private final String username;
    private final String passwordHash;
    private final boolean enabled;
    private final Long branchId;
    private final Long doctorId;
    private final Long organizationId;
    private final Set<GrantedAuthority> authorities;

    /**
     * @param entitlement the clinic's enabled modules; the user's role permissions are intersected
     *                    with it, so a permission whose module is off never becomes an authority.
     *                    Never null — {@link ModuleEntitlement#ALL} is the "everything on" value.
     */
    public AppUserDetails(User user, ModuleEntitlement entitlement) {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(entitlement, "entitlement");
        this.userId = user.getId();
        this.username = user.getUsername();
        this.passwordHash = user.getPasswordHash();
        this.enabled = user.isEnabled();
        this.branchId = user.getHomeBranch() == null ? null : user.getHomeBranch().getId();
        this.doctorId = user.getDoctor() == null ? null : user.getDoctor().getId();
        this.organizationId = user.getOrganizationId();

        // The one exception to the intersection. A platform operator administers *other people's*
        // clinics, so filtering them by their own organization's modules would lock them out of
        // the console they need in order to fix it. Keyed on the user's own role permissions —
        // the unfiltered source — never on the filtered result, which would be circular.
        boolean platformOperator = rolePermissions(user).anyMatch(p -> p == PermissionName.PLATFORM_MANAGE);
        ModuleEntitlement effective = platformOperator ? ModuleEntitlement.ALL : entitlement;

        this.authorities = Stream.concat(
                // Role authorities are never filtered: a user keeps their role identity for
                // hasRole checks and the dashboard's role dispatch, only their reach narrows.
                user.getRoles().stream().map(r -> r.getName().authority()),
                rolePermissions(user).filter(effective::allows).map(PermissionName::authority)
        ).distinct().map(SimpleGrantedAuthority::new).collect(Collectors.toUnmodifiableSet());
    }

    /** The user's permissions exactly as their roles grant them, before any module filtering. */
    private static Stream<PermissionName> rolePermissions(User user) {
        return user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(Permission::getName);
    }

    public Long getUserId() {
        return userId;
    }

    /** Null = access to all branches; non-null = restricted to that branch's operational data. */
    public Long getBranchId() {
        return branchId;
    }

    /** Null for staff. Non-null for a DOCTOR-role login — restricted to that doctor's own referrals. */
    public Long getDoctorId() {
        return doctorId;
    }

    /** The clinic (tenant) this user belongs to — every tenant-owned query is scoped to this. */
    public Long getOrganizationId() {
        return organizationId;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }
}
