-- ---------------------------------------------------------------------------
-- V120  Refresh-token denylist.
--
--      Until now a refresh token was valid for its full seven days no matter
--      what: POST /auth/logout was a no-op, and a stolen or leaked refresh token
--      (a shared clinic PC, a copied localStorage) could mint new access tokens
--      for a week with nothing an admin or the user could do about it short of
--      rotating the JWT secret for every clinic at once. Refresh tokens now
--      carry a jti claim (JwtService.issueRefreshToken); this table lists the
--      ones that must no longer be honoured. AuthService.refresh rejects a
--      denylisted jti, and writes the presented token's jti here before issuing
--      a new pair (rotation: each refresh token is good for exactly one
--      refresh), and POST /auth/logout writes the client's refresh token here.
--
--      A denylist rather than an allowlist (a sessions table) so the common
--      path — an access token on an ordinary request — stays a pure signature
--      check with no database round trip; only /auth/refresh and /auth/logout
--      touch this table. Rows are only useful until the token would have
--      expired on its own, so expires_at is copied from the token's exp claim
--      and RefreshTokenDenylistPurgeJob deletes past rows nightly; the index
--      on expires_at is for that purge.
--
--      reason records WHY the row exists — ROTATION (superseded by a refresh)
--      or LOGOUT (the user signed out). The refresh flow honours a rotated
--      token for a few more seconds after rotation (RefreshTokenDenylist
--      .ROTATION_GRACE): two browser tabs sharing one localStorage whose access
--      tokens expire together both refresh with the same token within
--      milliseconds, and without the grace the loser would clear the shared
--      storage and sign BOTH tabs out. A LOGOUT row is never honoured again.
--
--      Not tenant-owned: a jti is globally unique and the refresh flow runs
--      before any tenant is resolved, so there is no organization_id and the
--      Hibernate tenantFilter does not apply. user_id is kept for operators
--      ("revoke everything this user holds" is a WHERE on it) and for audit;
--      no foreign key, so deleting a user never fails on its revocation rows.
--      Written through JdbcTemplate (RefreshTokenDenylist), not a JPA entity,
--      for the same reason scheduler_lock is: it is a lookup set, not a record.
--      Times are stored as UTC wall-clock values and compared against
--      UTC_TIMESTAMP(6), so the result does not depend on the MySQL session or
--      container time zone.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS refresh_token_denylist (
    jti        CHAR(36)    NOT NULL,
    user_id    BIGINT      NOT NULL,
    reason     VARCHAR(16) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    revoked_at DATETIME(6) NOT NULL,
    PRIMARY KEY (jti),
    INDEX idx_refresh_token_denylist_expires (expires_at)
) ENGINE = InnoDB;
