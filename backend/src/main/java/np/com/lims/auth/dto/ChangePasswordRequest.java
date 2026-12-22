package np.com.lims.auth.dto;

import jakarta.validation.constraints.NotBlank;
import np.com.lims.security.StrongPassword;

/**
 * Body of {@code POST /auth/change-password}. The current password is required even though the
 * caller is already authenticated: the access token proves the request came from a live session,
 * not that the person sending it knows the password, which is the whole question when a laptop is
 * left unlocked or a token has leaked.
 */
public record ChangePasswordRequest(
        /** Not {@link StrongPassword} — it is checked against the stored hash, not re-validated. */
        @NotBlank String currentPassword,
        /** Same policy and message as signup and reset — see {@link StrongPassword}. */
        @StrongPassword String newPassword
) {
}
