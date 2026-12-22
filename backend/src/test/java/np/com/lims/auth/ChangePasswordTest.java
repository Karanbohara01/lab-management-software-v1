package np.com.lims.auth;

import np.com.lims.auth.dto.ChangePasswordRequest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.messaging.gateway.EmailGateway;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.security.JwtService;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * A signed-in user had no way to change their own password. The only routes were
 * {@code forgot-password}, which depends on outbound email reaching them, and asking an
 * administrator — so "I think someone saw my password" meant waiting on SMTP or telling a
 * colleague, and every account an operator created sat on the initial password that operator
 * chose with no way for its owner to replace it.
 *
 * <p>Uses a real {@link BCryptPasswordEncoder} rather than a mocked one: the point of the current
 * password check is that it compares against the stored <em>hash</em>, and a stubbed
 * {@code matches} would pass whether or not the production code ever consulted the hash.
 *
 * <p>Pure unit test over Mockito collaborators, like {@code PasswordResetSessionRevocationTest};
 * no Spring context and no database.
 */
@ExtendWith(MockitoExtension.class)
class ChangePasswordTest {

    private static final Long ORG_ID = 7L;
    private static final Long USER_ID = 42L;
    private static final String CURRENT = "Current-Passw0rd!";
    private static final String REPLACEMENT = "Replacement-Passw0rd!";

    @Mock private JwtService jwtService;
    @Mock private UserRepository userRepository;
    @Mock private LoginAttemptLimiter loginAttemptLimiter;
    @Mock private PasswordResetTokenRepository resetTokenRepository;
    @Mock private PasswordResetAttemptLimiter resetAttemptLimiter;
    @Mock private RefreshTokenDenylist refreshTokenDenylist;
    @Mock private EmailGateway emailGateway;
    @Mock private AuditService auditService;
    @Mock private ModuleEntitlementService moduleEntitlementService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(jwtService, userRepository, passwordEncoder, loginAttemptLimiter,
                resetTokenRepository, resetAttemptLimiter, refreshTokenDenylist, emailGateway, auditService,
                moduleEntitlementService, "http://localhost:5173");
    }

    @Test
    void theNewPasswordReplacesTheStoredHash() {
        User user = userWithPassword(CURRENT);
        String before = user.getPasswordHash();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        authService.changePassword(USER_ID, new ChangePasswordRequest(CURRENT, REPLACEMENT));

        assertThat(user.getPasswordHash())
                .as("the stored hash must change")
                .isNotEqualTo(before);
        assertThat(passwordEncoder.matches(REPLACEMENT, user.getPasswordHash()))
                .as("the new password must verify against the new hash")
                .isTrue();
        assertThat(passwordEncoder.matches(CURRENT, user.getPasswordHash()))
                .as("the old password must stop working")
                .isFalse();
    }

    /**
     * The same revocation {@code resetPassword} performs, for the same reason: a password change is
     * the remedy for a suspected compromise, so it has to end the other party's session rather than
     * merely stop them starting a new one.
     */
    @Test
    void everyRefreshTokenTheAccountHoldsIsRevoked() {
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(userWithPassword(CURRENT)));

        authService.changePassword(USER_ID, new ChangePasswordRequest(CURRENT, REPLACEMENT));

        verify(refreshTokenDenylist).revokeAllForUser(USER_ID);
    }

    /**
     * The access token proves the request came from a live session, not that the sender knows the
     * password. Without this check, anyone holding a token — an unlocked laptop, a leaked URL —
     * could lock the real owner out by setting a password of their own.
     */
    @Test
    void aWrongCurrentPasswordIsRejectedAndChangesNothing() {
        User user = userWithPassword(CURRENT);
        String before = user.getPasswordHash();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.changePassword(USER_ID,
                new ChangePasswordRequest("not-the-current-password", REPLACEMENT)))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.INVALID_CREDENTIALS);

        assertThat(user.getPasswordHash()).isEqualTo(before);
        verify(refreshTokenDenylist, never()).revokeAllForUser(USER_ID);
    }

    /**
     * Re-submitting the same password would otherwise report success, revoke the user's sessions
     * and change nothing — the appearance of having rotated a credential that is still the old one.
     */
    @Test
    void reusingTheCurrentPasswordIsRejected() {
        User user = userWithPassword(CURRENT);
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.changePassword(USER_ID,
                new ChangePasswordRequest(CURRENT, CURRENT)))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);

        verify(refreshTokenDenylist, never()).revokeAllForUser(USER_ID);
    }

    @Test
    void anAccountThatNoLongerExistsIsNotAuthenticated() {
        when(userRepository.findById(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.changePassword(USER_ID,
                new ChangePasswordRequest(CURRENT, REPLACEMENT)))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.AUTHENTICATION_REQUIRED);
    }

    private User userWithPassword(String rawPassword) {
        User user = User.createForOrganization(ORG_ID, "clinician", "clinician@example.np",
                passwordEncoder.encode(rawPassword), "Clinician", null);
        ReflectionTestUtils.setField(user, "id", USER_ID);
        return user;
    }
}
