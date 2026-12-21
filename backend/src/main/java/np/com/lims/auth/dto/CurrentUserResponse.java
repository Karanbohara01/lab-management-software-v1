package np.com.lims.auth.dto;

import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.security.AppUserDetails;
import np.com.lims.user.entity.User;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;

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
     * click 403s — the feature looks broken rather than switched off. Both sites therefore call
     * the same single method, {@link ModuleEntitlement#effectivePermissions(User, ModuleEntitlement)}
     * — the filtering predicate and the platform-operator bypass together — rather than either one
     * re-deriving the rule.
     *
     * @param entitlement the clinic's enabled modules; the user's role permissions are intersected
     *                    with it. Never null — {@link ModuleEntitlement#ALL} is the "everything
     *                    on" value. There is deliberately no one-argument form: a caller that
     *                    could skip the entitlement would silently ship an unfiltered array.
     */
    public static CurrentUserResponse from(User user, ModuleEntitlement entitlement) {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(entitlement, "entitlement");

        // Roles are never filtered: a user keeps their role identity for the dashboard's role
        // dispatch, only their reach narrows.
        Set<String> roles = new TreeSet<>();
        user.getRoles().forEach(role -> roles.add(role.getName().name()));

        // The filter and the platform-operator bypass both live in effectivePermissions, shared
        // with AppUserDetails, so neither site can drift from the other on the rule.
        Set<String> permissions = new TreeSet<>();
        ModuleEntitlement.effectivePermissions(user, entitlement).map(PermissionName::name).forEach(permissions::add);

        return new CurrentUserResponse(
                user.getId(), user.getUsername(), user.getEmail(), user.getFullName(),
                List.copyOf(roles), List.copyOf(permissions),
                user.getHomeBranch() == null ? null : user.getHomeBranch().getId(),
                user.getHomeBranch() == null ? null : user.getHomeBranch().getName());
    }
}
