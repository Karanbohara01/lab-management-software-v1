package np.com.lims.auth.dto;

/**
 * Body of {@code POST /auth/logout}. The refresh token is what gets revoked — the access token
 * cannot be (it is stateless and expires on its own within its 30-minute TTL), so a client that
 * omits the refresh token here is only ever "logged out" on its own side. Optional, not
 * {@code @NotBlank}: older clients post an empty body and must still get their 204.
 */
public record LogoutRequest(
        String refreshToken
) {
}
