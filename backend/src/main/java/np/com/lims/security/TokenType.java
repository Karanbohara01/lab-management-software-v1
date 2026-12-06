package np.com.lims.security;

/**
 * The {@code typ} claim every JWT this service mints carries, so a token issued for one purpose
 * can never be presented for another: {@code JwtService.parse} rejects a token whose type is not
 * the one the caller expects.
 */
public enum TokenType {
    /** Short-lived bearer token sent in the {@code Authorization} header on every API call. */
    ACCESS,
    /** Long-lived token exchanged at {@code POST /auth/refresh} for a new pair; revocable via the denylist. */
    REFRESH,
    /**
     * Two-minute token minted at {@code POST /auth/download-token} and accepted ONLY as a
     * {@code ?token=} query parameter on GET requests — the one place a browser cannot set a
     * header (opening a file in a new tab, {@code <img src>}). Kept separate from ACCESS so a
     * 30-minute session token never lands in server access logs, proxy logs or browser history.
     */
    DOWNLOAD
}
