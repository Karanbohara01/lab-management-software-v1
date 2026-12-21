package np.com.lims.auth;

import np.com.lims.auth.dto.CurrentUserResponse;
import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeanUtils;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The second of the two permission-assembly sites — the one the browser reads. Spring Security's
 * authority set ({@code AppUserDetailsEntitlementTest}) binds {@code @PreAuthorize}; this payload
 * is what {@code Sidebar.tsx}, {@code CommandSearch.tsx} and {@code useModuleAccess.ts} build the
 * navigation from, so an unfiltered array here renders modules whose every click would 403.
 *
 * <p>Pure unit tests — no Spring context, no database. {@link User}, {@link Role} and
 * {@link Permission} are plain JPA entities whose identity fields are package-private to their
 * own packages, so the fixtures below build them in memory via reflection rather than
 * persisting anything.
 */
class CurrentUserResponseEntitlementTest {

    @Test
    void omitsPermissionsWhoseModuleIsDisabled() {
        var res = CurrentUserResponse.from(userWith(PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ),
                                           new ModuleEntitlement(Set.of()));
        assertThat(res.permissions()).contains("PATIENT_READ").doesNotContain("PHARMACY_READ");
    }

    @Test
    void stillListsEveryRole() {
        assertThat(CurrentUserResponse.from(userWithRole(RoleName.LAB_ADMINISTRATOR), new ModuleEntitlement(Set.of()))
                .roles()).contains("LAB_ADMINISTRATOR");
    }

    /**
     * Same bypass as {@code AppUserDetails}: a platform operator administers other people's
     * clinics, so their own clinic's switched-off modules must not strip the console's navigation.
     */
    @Test
    void keepsEverythingForAPlatformOperator() {
        var res = CurrentUserResponse.from(userWith(PermissionName.PLATFORM_MANAGE, PermissionName.PHARMACY_READ),
                                           new ModuleEntitlement(Set.of()));
        assertThat(res.permissions()).contains("PHARMACY_READ");
    }

    /** An enabled module lets its permission through — the other half of the intersection. */
    @Test
    void keepsAPermissionWhoseModuleIsEnabled() {
        var res = CurrentUserResponse.from(userWith(PermissionName.PHARMACY_READ),
                                           new ModuleEntitlement(Set.of(ModuleName.PHARMACY)));
        assertThat(res.permissions()).contains("PHARMACY_READ");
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
                .map(CurrentUserResponseEntitlementTest::permission)
                .collect(Collectors.toCollection(LinkedHashSet::new)));
        return role;
    }

    private static Permission permission(PermissionName name) {
        Permission permission = BeanUtils.instantiateClass(Permission.class);
        ReflectionTestUtils.setField(permission, "name", name);
        return permission;
    }
}
