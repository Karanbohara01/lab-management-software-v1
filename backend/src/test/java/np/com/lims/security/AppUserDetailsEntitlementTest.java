package np.com.lims.security;

import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeanUtils;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The enforcement point: a user's {@code PERM_*} authorities are their role permissions
 * <em>intersected</em> with their clinic's module entitlement, so every {@code @PreAuthorize}
 * in the application is bound at once without any endpoint opting in.
 *
 * <p>Pure unit tests — no Spring context, no database. {@link User}, {@link Role} and
 * {@link Permission} are plain JPA entities whose identity fields are package-private to their
 * own packages, so the fixtures below build them in memory via reflection rather than
 * persisting anything.
 */
class AppUserDetailsEntitlementTest {

    @Test
    void dropsAPermissionWhoseModuleIsDisabled() {
        var details = new AppUserDetails(userWith(PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ),
                                         new ModuleEntitlement(Set.of()));
        assertThat(authorities(details)).contains("PERM_PATIENT_READ").doesNotContain("PERM_PHARMACY_READ");
    }

    @Test
    void keepsEverythingForAPlatformOperator() {   // Review Focus #1
        var details = new AppUserDetails(userWith(PermissionName.PLATFORM_MANAGE, PermissionName.PHARMACY_READ),
                                         new ModuleEntitlement(Set.of()));
        assertThat(authorities(details)).contains("PERM_PHARMACY_READ");
    }

    @Test
    void neverFiltersRoleAuthorities() {
        var details = new AppUserDetails(userWithRole(RoleName.LAB_ADMINISTRATOR), new ModuleEntitlement(Set.of()));
        assertThat(authorities(details)).contains("ROLE_LAB_ADMINISTRATOR");
    }

    /** An enabled module lets its permission through — the other half of the intersection. */
    @Test
    void keepsAPermissionWhoseModuleIsEnabled() {
        var details = new AppUserDetails(userWith(PermissionName.PHARMACY_READ),
                                         new ModuleEntitlement(Set.of(ModuleName.PHARMACY)));
        assertThat(authorities(details)).contains("PERM_PHARMACY_READ");
    }

    /**
     * Entitlement narrows reach, it never widens it: a module being on does not hand the user a
     * permission their roles never carried.
     */
    @Test
    void neverGrantsAPermissionTheRolesDoNotHold() {
        var details = new AppUserDetails(userWith(PermissionName.PHARMACY_READ), ModuleEntitlement.ALL);
        assertThat(authorities(details)).doesNotContain("PERM_PHARMACY_DISPENSE");
    }

    // --- fixtures ------------------------------------------------------------------------

    /** A user holding exactly {@code permissions}, via one unnamed-for-the-test role. */
    private static User userWith(PermissionName... permissions) {
        User user = User.create("u", "u@example.np", "hash", "U", null);
        user.addRole(role(RoleName.LAB_TECHNICIAN, permissions));
        return user;
    }

    /** A user holding {@code roleName} and no permissions at all. */
    private static User userWithRole(RoleName roleName) {
        User user = User.create("u", "u@example.np", "hash", "U", null);
        user.addRole(role(roleName));
        return user;
    }

    private static Role role(RoleName name, PermissionName... permissions) {
        Role role = BeanUtils.instantiateClass(Role.class);
        ReflectionTestUtils.setField(role, "name", name);
        role.replacePermissions(Arrays.stream(permissions)
                .map(AppUserDetailsEntitlementTest::permission)
                .collect(Collectors.toCollection(LinkedHashSet::new)));
        return role;
    }

    private static Permission permission(PermissionName name) {
        Permission permission = BeanUtils.instantiateClass(Permission.class);
        ReflectionTestUtils.setField(permission, "name", name);
        return permission;
    }

    private static Set<String> authorities(AppUserDetails details) {
        return details.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
    }
}
