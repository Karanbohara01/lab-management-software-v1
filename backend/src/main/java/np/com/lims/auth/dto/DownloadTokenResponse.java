package np.com.lims.auth.dto;

import java.time.Instant;

/**
 * Result of {@code POST /auth/download-token}: a two-minute {@code TokenType.DOWNLOAD} JWT the
 * client appends as {@code ?token=} to exactly one GET it cannot send with an Authorization
 * header (open-in-new-tab, {@code <img src>}). {@code expiresAt} lets the client decide whether a
 * token it already holds is still worth reusing rather than minting again.
 */
public record DownloadTokenResponse(
        String token,
        Instant expiresAt
) {
}
