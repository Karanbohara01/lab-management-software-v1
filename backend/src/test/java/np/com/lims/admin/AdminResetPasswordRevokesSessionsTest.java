package np.com.lims.admin;

import np.com.lims.admin.dto.AdminDtos.ResetPasswordRequest;
import np.com.lims.auth.RefreshTokenDenylist;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.beans.BeanUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.LinkedHashSet;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The admin half of the password-reset revocation (the emailed-link half is
 * {@code PasswordResetSessionRevocationTest}).
 *
 * <p>An admin resetting someone's password is usually doing it because the account is suspected
 * compromised or the person has left, so a reset that left the existing refresh tokens rotatable
 * for another seven days defeated the action — {@code setUserEnabled(false)} was the only control
 * that took effect immediately.
 *
 * <p>Only the four collaborators this path touches are mocked; {@code @InjectMocks} leaves the rest
 * of {@code AdminService}'s constructor null, which is honest about how narrow the path is.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AdminResetPasswordRevokesSessionsTest {

    private static final Long USER_ID = 42L;

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuditService auditService;
    @Mock private RefreshTokenDenylist refreshTokenDenylist;

    @InjectMocks private AdminService adminService;

    @AfterEach
    void clearTenant() {
        np.com.lims.common.tenant.TenantContext.clear();
    }

    @Test
    void anAdminResetRevokesEveryRefreshTokenTheAccountHeld() {
        User user = staffUser();
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("ward-nurse-7")).thenReturn("new-hash");

        adminService.resetPassword(USER_ID, new ResetPasswordRequest("ward-nurse-7"));

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        verify(refreshTokenDenylist).revokeAllForUser(USER_ID);
    }

    /** No password was changed, so nothing should be revoked either. */
    @Test
    void anUnknownUserRevokesNothing() {
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> adminService.resetPassword(USER_ID, new ResetPasswordRequest("ward-nurse-7")))
                .isInstanceOf(ApiException.class);

        verify(refreshTokenDenylist, never()).revokeAllForUser(any());
    }

    /** The tenant guard still runs first: another clinic's user is not found, and not revoked. */
    @Test
    void aUserFromAnotherClinicIsNeitherResetNorRevoked() {
        np.com.lims.common.tenant.TenantContext.set(99L);
        when(userRepository.findWithRolesById(USER_ID)).thenReturn(Optional.of(staffUser()));

        assertThatThrownBy(() -> adminService.resetPassword(USER_ID, new ResetPasswordRequest("ward-nurse-7")))
                .isInstanceOf(ApiException.class);

        verify(refreshTokenDenylist, never()).revokeAllForUser(any());
        verify(passwordEncoder, never()).encode(any());
    }

    private static User staffUser() {
        User user = User.createForOrganization(7L, "tech", "tech@clinic.np", "old-hash", "Technician", null);
        ReflectionTestUtils.setField(user, "id", USER_ID);
        Role role = BeanUtils.instantiateClass(Role.class);
        ReflectionTestUtils.setField(role, "name", RoleName.LAB_TECHNICIAN);
        role.replacePermissions(new LinkedHashSet<>());
        user.addRole(role);
        return user;
    }
}
