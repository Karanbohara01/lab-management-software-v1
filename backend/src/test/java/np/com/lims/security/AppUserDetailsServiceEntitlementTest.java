package np.com.lims.security;

import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeanUtils;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The {@code @PreAuthorize} half of rule 5, at the level that actually wires it up.
 *
 * <p>{@code AppUserDetailsEntitlementTest} pins the intersection inside {@link AppUserDetails}, and
 * {@code AuthServicePermissionPayloadTest} pins the SPA payload's entry points — but nothing pinned
 * the one line that connects the authority path to a real clinic:
 * {@code AppUserDetailsService.principalFor}'s {@code moduleEntitlementService.resolve(...)}.
 * Replacing that whole call with {@code new AppUserDetails(user, ModuleEntitlement.ALL)} passed
 * every backend test, so the entire server-side gate could have been switched off — on both of the
 * two call sites at once, {@code loadUserById} (every authenticated request, via
 * {@code JwtAuthenticationFilter}) and {@code loadUserByUsername} — with a green build.
 *
 * <p>Pure unit test — no Spring context, no database; the repository and the entitlement service
 * are Mockito mocks and the {@link User} is built in memory.
 */
class AppUserDetailsServiceEntitlementTest {

    private static final Long ORG_ID = 7L;
    private static final Long USER_ID = 42L;

    private UserRepository userRepository;
    private ModuleEntitlementService moduleEntitlementService;
    private AppUserDetailsService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        moduleEntitlementService = mock(ModuleEntitlementService.class);
        service = new AppUserDetailsService(userRepository, moduleEntitlementService);
    }

    /**
     * The per-request path. {@code PHARMACY} off for this clinic, so {@code PERM_PHARMACY_READ}
     * must not become a {@link GrantedAuthority}, while the core {@code PERM_PATIENT_READ} does.
     */
    @Test
    void loadUserByIdIntersectsWithTheCallersOwnClinicEntitlement() {
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user()));
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(new ModuleEntitlement(Set.of(ModuleName.PATHOLOGY)));

        UserDetails details = service.loadUserById(USER_ID);

        assertThat(authorities(details)).contains("PERM_PATIENT_READ").doesNotContain("PERM_PHARMACY_READ");
        // Resolved for THIS user's clinic, not a hard-coded or default organization.
        verify(moduleEntitlementService).resolve(ORG_ID);
    }

    /** The {@code DaoAuthenticationProvider} path goes through the same single assembly point. */
    @Test
    void loadUserByUsernameIntersectsWithTheCallersOwnClinicEntitlement() {
        when(userRepository.findByUsernameIgnoreCase("clinician")).thenReturn(Optional.of(user()));
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(new ModuleEntitlement(Set.of(ModuleName.PATHOLOGY)));

        UserDetails details = service.loadUserByUsername("clinician");

        assertThat(authorities(details)).contains("PERM_PATIENT_READ").doesNotContain("PERM_PHARMACY_READ");
        verify(moduleEntitlementService).resolve(ORG_ID);
    }

    /** With the module on, the same user keeps the permission — the other half of the intersection. */
    @Test
    void loadUserByIdKeepsAPermissionWhoseModuleIsOn() {
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user()));
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(new ModuleEntitlement(Set.of(ModuleName.PHARMACY)));

        assertThat(authorities(service.loadUserById(USER_ID))).contains("PERM_PHARMACY_READ");
    }

    // --- fixtures ------------------------------------------------------------------------

    private static User user() {
        User user = User.createForOrganization(ORG_ID, "clinician", "clinician@example.np", "hash", "Clinician", null);
        user.addRole(role(RoleName.LAB_TECHNICIAN, PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ));
        return user;
    }

    private static Role role(RoleName name, PermissionName... permissions) {
        Role role = BeanUtils.instantiateClass(Role.class);
        ReflectionTestUtils.setField(role, "name", name);
        role.replacePermissions(Arrays.stream(permissions)
                .map(AppUserDetailsServiceEntitlementTest::permission)
                .collect(Collectors.toCollection(LinkedHashSet::new)));
        return role;
    }

    private static Permission permission(PermissionName name) {
        Permission permission = BeanUtils.instantiateClass(Permission.class);
        ReflectionTestUtils.setField(permission, "name", name);
        return permission;
    }

    private static Set<String> authorities(UserDetails details) {
        return details.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
    }
}
