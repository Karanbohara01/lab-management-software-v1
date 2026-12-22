package np.com.lims.auth;

import np.com.lims.auth.dto.ResetPasswordRequest;
import np.com.lims.auth.entity.PasswordResetToken;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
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
import org.springframework.beans.BeanUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * A password reset must end the sessions the old password could still be driving.
 *
 * <p>Before this, {@code resetPassword} wrote a new hash and nothing else: every refresh token
 * issued beforehand stayed valid for its remaining seven days and could be rotated indefinitely, so
 * the one remedy offered for "my account was compromised" left the attacker signed in. Covers both
 * halves of the fix — the reset records the revocation, and {@code refresh} honours it.
 *
 * <p>Pure unit test over Mockito collaborators, like {@code AuthServicePermissionPayloadTest}; no
 * Spring context and no database.
 */
@ExtendWith(MockitoExtension.class)
class PasswordResetSessionRevocationTest {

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

    @BeforeEach
    void setUp() {
        authService = new AuthService(jwtService, userRepository, passwordEncoder, loginAttemptLimiter,
                resetTokenRepository, resetAttemptLimiter, refreshTokenDenylist, emailGateway, auditService,
                moduleEntitlementService, "http://localhost:5173");
        lenient().when(jwtService.issueAccessToken(any())).thenReturn("access-token");
        lenient().when(jwtService.issueRefreshToken(any())).thenReturn("refresh-token");
        lenient().when(jwtService.accessTokenTtlSeconds()).thenReturn(1800L);
    }

    // --- the reset records the revocation ------------------------------------------------

    @Test
    void redeemingAResetLinkRevokesEveryRefreshTokenTheAccountHeld() {
        User user = enabledUser();
        PasswordResetToken token = PasswordResetToken.issueFor(user, "token-hash", Instant.now().plusSeconds(600));
        when(resetTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token));
        when(resetTokenRepository.findByUserIdAndUsedAtIsNull(USER_ID)).thenReturn(List.of());
        when(passwordEncoder.encode("ward-nurse-7")).thenReturn("new-hash");

        authService.resetPassword(new ResetPasswordRequest("raw-reset-token", "ward-nurse-7"));

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        verify(refreshTokenDenylist).revokeAllForUser(USER_ID);
    }

    /** An unusable link changes nothing, so it must not revoke anything either. */
    @Test
    void anExpiredOrUnknownResetLinkRevokesNothing() {
        when(resetTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.resetPassword(new ResetPasswordRequest("stale", "ward-nurse-7")))
                .isInstanceOf(ApiException.class);

        verify(refreshTokenDenylist, org.mockito.Mockito.never()).revokeAllForUser(any());
    }

    // --- refresh honours it --------------------------------------------------------------

    /** The half that actually evicts the attacker: a token minted before the reset stops working. */
    @Test
    void refreshRejectsATokenIssuedBeforeThePasswordChanged() {
        Instant issued = Instant.now().minusSeconds(3600);
        when(jwtService.parse("stolen-refresh-token", TokenType.REFRESH)).thenReturn(
                new JwtService.ParsedToken(String.valueOf(USER_ID), "jti-old", issued, issued.plusSeconds(604800)));
        when(refreshTokenDenylist.isRevoked("jti-old")).thenReturn(false);
        when(refreshTokenDenylist.isRevokedForUser(USER_ID, issued)).thenReturn(true);

        assertThatThrownBy(() -> authService.refresh("stolen-refresh-token"))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.TOKEN_INVALID);

        // Rejected before the user is even loaded, let alone a new pair issued.
        verify(userRepository, org.mockito.Mockito.never()).findWithRolesById(any());
    }

    /** And the person who just reset their password can still use the session they signed into. */
    @Test
    void refreshStillWorksForATokenIssuedAfterThePasswordChanged() {
        Instant issued = Instant.now();
        when(jwtService.parse("fresh-refresh-token", TokenType.REFRESH)).thenReturn(
                new JwtService.ParsedToken(String.valueOf(USER_ID), "jti-new", issued, issued.plusSeconds(604800)));
        when(refreshTokenDenylist.isRevoked("jti-new")).thenReturn(false);
        when(refreshTokenDenylist.isRevokedForUser(USER_ID, issued)).thenReturn(false);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(enabledUser()));
        when(moduleEntitlementService.resolve(ORG_ID)).thenReturn(new ModuleEntitlement(Set.of()));

        assertThat(authService.refresh("fresh-refresh-token").accessToken()).isEqualTo("access-token");
    }

    // --- fixtures ------------------------------------------------------------------------

    private static User enabledUser() {
        User user = User.createForOrganization(ORG_ID, "clinician", "clinician@example.np",
                "old-hash", "Clinician", null);
        ReflectionTestUtils.setField(user, "id", USER_ID);
        user.addRole(role(RoleName.LAB_TECHNICIAN, PermissionName.PATIENT_READ));
        return user;
    }

    private static Role role(RoleName name, PermissionName... permissions) {
        Role role = BeanUtils.instantiateClass(Role.class);
        ReflectionTestUtils.setField(role, "name", name);
        LinkedHashSet<Permission> permissionSet = new LinkedHashSet<>();
        for (PermissionName permissionName : permissions) {
            Permission permission = BeanUtils.instantiateClass(Permission.class);
            ReflectionTestUtils.setField(permission, "name", permissionName);
            permissionSet.add(permission);
        }
        role.replacePermissions(permissionSet);
        return role;
    }
}
