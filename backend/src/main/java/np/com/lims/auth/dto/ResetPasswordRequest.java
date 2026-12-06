package np.com.lims.auth.dto;

import jakarta.validation.constraints.NotBlank;
import np.com.lims.security.StrongPassword;

public record ResetPasswordRequest(
        @NotBlank String token,
        /** Same policy and message as signup — see {@link StrongPassword}. */
        @StrongPassword String newPassword
) {
}
