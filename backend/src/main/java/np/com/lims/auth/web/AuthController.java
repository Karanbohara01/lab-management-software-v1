package np.com.lims.auth.web;

import jakarta.validation.Valid;
import np.com.lims.auth.AuthService;
import np.com.lims.auth.dto.ChangePasswordRequest;
import np.com.lims.auth.dto.CurrentUserResponse;
import np.com.lims.auth.dto.DownloadTokenResponse;
import np.com.lims.auth.dto.ForgotPasswordRequest;
import np.com.lims.auth.dto.LoginRequest;
import np.com.lims.auth.dto.LogoutRequest;
import np.com.lims.auth.dto.RefreshRequest;
import np.com.lims.auth.dto.ResetPasswordRequest;
import np.com.lims.auth.dto.TokenResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import np.com.lims.security.AppUserDetails;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    /**
     * Public/unauthenticated and rate limited per client IP ({@code RateLimitFilter}). Rotates:
     * the presented refresh token is revoked and a fresh pair returned, so the client must store
     * BOTH tokens from the response.
     */
    @PostMapping("/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request.refreshToken());
    }

    @GetMapping("/me")
    public CurrentUserResponse me(@AuthenticationPrincipal AppUserDetails principal) {
        return authService.currentUser(principal.getUserId());
    }

    /**
     * Revokes the refresh token in the body so it can never be exchanged again; the access token
     * simply runs out within its TTL. Public ({@code SecurityConfig.PUBLIC_ENDPOINTS}) on purpose:
     * a client whose access token has already expired must still be able to end its session, and
     * the refresh token itself — signed by us, verified before anything is written — is the proof
     * of possession. The body is optional so older clients that post nothing still get their 204
     * (they are then only logged out on their own side).
     */
    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@RequestBody(required = false) LogoutRequest request) {
        authService.logout(request);
    }

    /**
     * Mints a two-minute {@code TokenType.DOWNLOAD} token for the caller — the ONLY credential
     * {@code JwtAuthenticationFilter} accepts as a {@code ?token=} query parameter (GET only).
     * Clients call this right before opening a file URL in a new tab or an {@code <img src>},
     * where no Authorization header can be set. See {@code TokenType.DOWNLOAD} for why the access
     * token is no longer accepted there.
     */
    @PostMapping("/download-token")
    public DownloadTokenResponse downloadToken(@AuthenticationPrincipal AppUserDetails principal) {
        return authService.downloadToken(principal.getUserId());
    }

    /**
     * Changes the caller's own password. Authenticated, unlike {@code forgot-password} and
     * {@code reset-password} — the account is identified by the token's subject, never by anything
     * in the body, so this cannot be pointed at another user. Returns 204; the body carries the
     * current password as proof of knowledge, see {@code AuthService.changePassword}.
     *
     * <p>Every refresh token for the account is revoked, the caller's included, so clients must
     * treat a 204 here as the end of their refresh chain.
     */
    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@AuthenticationPrincipal AppUserDetails principal,
                               @Valid @RequestBody ChangePasswordRequest request) {
        authService.changePassword(principal.getUserId(), request);
    }

    /**
     * Public/unauthenticated — see {@code SecurityConfig.PUBLIC_ENDPOINTS}. Always 204 regardless
     * of whether the email matches an account; see {@code AuthService.forgotPassword}'s javadoc.
     */
    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request);
    }

    /** Public/unauthenticated — see {@code SecurityConfig.PUBLIC_ENDPOINTS}. */
    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
    }
}
