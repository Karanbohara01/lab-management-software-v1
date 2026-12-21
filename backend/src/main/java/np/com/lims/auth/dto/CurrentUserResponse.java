package np.com.lims.auth.dto;

import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.security.AppUserDetails;
import np.com.lims.user.entity.User;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Stream;

public record CurrentUserResponse(
        Long id,
        String username,
        String email,
        String fullName,
        List<String> roles,
        List<String> permissions,
        /** Null = access to every branch (HQ / roaming staff). */
        Long homeBranchId,
        String homeBranchName
) {
    /**
     * Assembles the payload the SPA builds its navigation from — and is the <strong>second of
     * exactly two</strong> places a user's effective permissions are assembled. The other is
     * {@link AppUserDetails}, which assembles the {@link org.springframework.security.core.GrantedAuthority}
     * set behind every {@code @PreAuthorize}. The two must stay in step: this one is read by
     * {@code Sidebar.tsx}, {@code CommandSearch.tsx} and {@code useModuleAccess.ts}, so a
     * permission filtered out of the authority set but left in here renders a module whose every
     * click 403s — the feature looks broken rather than switched off. Both sites therefore ask
     * the same single predicate, {@link ModuleEntitlement#allows}, and apply the same
     * platform-operator bypass; neither re-derives the rule.
     *
     * @param entitlement the clinic's enabled modules; the user's role permissions are intersected
     *                    with it. Never null — {@link ModuleEntitlement#ALL} is the "everything
     *                    on" value. There is deliberately no one-argument form: a caller that
     *                    could skip the entitlement would silently ship an unfiltered array.
     */
    public static CurrentUserResponse from(User user, ModuleEntitlement entitlement) {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(entitlement, "entitlement");

        // Identical to AppUserDetails': a platform operator administers *other people's* clinics,
        // so filtering them by their own organization's modules would strip the console they need
        // in order to fix it. Keyed on the user's own role permissions — the unfiltered source.
        boolean platformOperator = rolePermissions(user).anyMatch(p -> p == PermissionName.PLATFORM_MANAGE);
        ModuleEntitlement effective = platformOperator ? ModuleEntitlement.ALL : entitlement;

        // Roles are never filtered: a user keeps their role identity for the dashboard's role
        // dispatch, only their reach narrows.
        Set<String> roles = new TreeSet<>();
        user.getRoles().forEach(role -> roles.add(role.getName().name()));

        Set<String> permissions = new TreeSet<>();
        rolePermissions(user).filter(effective::allows).map(PermissionName::name).forEach(permissions::add);

        return new CurrentUserResponse(
                user.getId(), user.getUsername(), user.getEmail(), user.getFullName(),
                List.copyOf(roles), List.copyOf(permissions),
                user.getHomeBranch() == null ? null : user.getHomeBranch().getId(),
                user.getHomeBranch() == null ? null : user.getHomeBranch().getName());
    }

    /** The user's permissions exactly as their roles grant them, before any module filtering. */
    private static Stream<PermissionName> rolePermissions(User user) {
        return user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(Permission::getName);
    }
}
