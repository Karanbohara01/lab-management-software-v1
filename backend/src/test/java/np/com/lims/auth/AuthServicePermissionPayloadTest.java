package np.com.lims.auth;

import np.com.lims.auth.dto.CurrentUserResponse;
import np.com.lims.auth.dto.LoginRequest;
import np.com.lims.auth.dto.TokenResponse;
import np.com.lims.common.audit.AuditService;
import np.com.lims.messaging.gateway.EmailGateway;
import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.security.JwtService;
import np.com.lims.security.TokenType;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/**
 * Pins rule 5 of the organization-module-entitlement work directly on {@link AuthService}: all
 * three payload entry points — {@link AuthService#currentUser}, {@link AuthService#login} and
 * {@link AuthService#refresh} — must route through {@code payloadFor}, which resolves the
 * clinic's {@link ModuleEntitlement} and hands it to {@link CurrentUserResponse#from}. Without a
 * test at this level, nothing fails if a later edit made one of the three pass
 * {@link ModuleEntitlement#ALL} instead of the resolved entitlement (the refresh path in
 * particular was, until this test existed, guarded only by a javadoc comment on
 * {@code issueTokens}).
 *
 * <p>Pure unit test — no Spring context, no database. {@code AuthService} is a plain class
 * constructed here with Mockito mocks for every collaborator; {@link User}, {@link Role} and
 * {@link Permission} are real JPA entities built in memory the same way
 * {@code CurrentUserResponseEntitlementTest} and {@code AppUserDetailsEntitlementTest} do.
 */
@ExtendWith(MockitoExtension.class)
class AuthServicePermissionPayloadTest {

    private static final Long ORG_ID = 7L;
    private static final Long USER_ID = 42L;

    @Mock private JwtService jwtService;
    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private LoginAttemptLimiter loginAttemptLimiter;
    @Mock private PasswordResetTokenRepository resetTokenRepository;
    @Mock private PasswordResetAttemptLimiter resetAttemptLimiter;
    @Mock private RefreshTokenDenylist refreshTokenDenylist;
    @Mock private EmailGateway emailGateway;
    @Mock private AuditService auditService;
    @Mock private ModuleEntitlementService moduleEntitlementService;

    private AuthService authService;

    /** Pharmacy switched off; core modules (PATIENT_*) remain allowed via {@code allows}. */
    private static final ModuleEntitlement PHARMACY_DISABLED = new ModuleEntitlement(Set.of());

    @BeforeEach
    void setUp() {
        authService = new AuthService(jwtService, userRepository, passwordEncoder, loginAttemptLimiter,
                resetTokenRepository, resetAttemptLimiter, refreshTokenDenylist, emailGateway, auditService,
                moduleEntitlementService, "http://localhost:5173");

        // Shared across every test here: a fresh pair of tokens whenever issueTokens runs.
        lenient().when(jwtService.issueAccessToken(any())).thenReturn("access-token");
        lenient().when(jwtService.issueRefreshToken(any())).thenReturn("refresh-token");
        lenient().when(jwtService.accessTokenTtlSeconds()).thenReturn(900L);
    }

    @Test
    void currentUserFiltersPermissionsByTheClinicsEntitlement() {
        User user = userIn(ORG_ID, PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(PHARMACY_DISABLED);

        CurrentUserResponse response = authService.currentUser(USER_ID);

        assertThat(response.permissions()).contains("PATIENT_READ").doesNotContain("PHARMACY_READ");
    }

    @Test
    void loginFiltersPermissionsByTheClinicsEntitlement() {
        User user = userIn(ORG_ID, PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ);
        when(userRepository.findAllByUsernameIgnoreCase("clinician")).thenReturn(List.of(user));
        when(passwordEncoder.matches("correct-password", user.getPasswordHash())).thenReturn(true);
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(PHARMACY_DISABLED);

        TokenResponse response = authService.login(new LoginRequest("clinician", "correct-password"));

        assertThat(response.user().permissions()).contains("PATIENT_READ").doesNotContain("PHARMACY_READ");
    }

    /**
     * The path the review flagged as covered only by a javadoc: nothing previously would have
     * failed if {@code refresh} started handing the SPA an unfiltered (or {@link ModuleEntitlement#ALL})
     * permission set on token rotation.
     */
    @Test
    void refreshFiltersPermissionsByTheClinicsEntitlement() {
        User user = userIn(ORG_ID, PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ);
        JwtService.ParsedToken parsed = new JwtService.ParsedToken(
                String.valueOf(USER_ID), "jti-123", Instant.now(), Instant.now().plusSeconds(600));
        when(jwtService.parse("presented-refresh-token", TokenType.REFRESH)).thenReturn(parsed);
        when(refreshTokenDenylist.isRevoked("jti-123")).thenReturn(false);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(PHARMACY_DISABLED);

        TokenResponse response = authService.refresh("presented-refresh-token");

        assertThat(response.user().permissions()).contains("PATIENT_READ").doesNotContain("PHARMACY_READ");
    }

    // --- fixtures ------------------------------------------------------------------------

    private static User userIn(Long organizationId, PermissionName... permissions) {
        User user = User.createForOrganization(organizationId, "clinician", "clinician@example.np",
                "hash", "Clinician", null);
        user.addRole(role(RoleName.LAB_TECHNICIAN, permissions));
        return user;
    }

    private static Role role(RoleName name, PermissionName... permissions) {
        Role role = org.springframework.beans.BeanUtils.instantiateClass(Role.class);
        ReflectionTestUtils.setField(role, "name", name);
        role.replacePermissions(Arrays.stream(permissions)
                .map(AuthServicePermissionPayloadTest::permission)
                .collect(Collectors.toCollection(LinkedHashSet::new)));
        return role;
    }

    private static Permission permission(PermissionName name) {
        Permission permission = org.springframework.beans.BeanUtils.instantiateClass(Permission.class);
        ReflectionTestUtils.setField(permission, "name", name);
        return permission;
    }
}
