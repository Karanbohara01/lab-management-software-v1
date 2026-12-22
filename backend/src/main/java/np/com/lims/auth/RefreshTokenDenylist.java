package np.com.lims.auth;

import np.com.lims.security.JwtProperties;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Objects;

/**
 * The set of refresh-token ids ({@code jti} claims) that must no longer be honoured — the
 * {@code refresh_token_denylist} table from migration V120.
 *
 * <p>The table holds two shapes of row. Most are one revoked token: a real {@code jti}, written by
 * {@link #revoke} and read by {@link #isRevoked}. The other is one per-user cutoff row written by
 * {@link #revokeAllForUser} when a password changes, under a synthetic key
 * ({@link #allTokensKey}) and read by {@link #isRevokedForUser} — the only way to revoke tokens
 * whose ids were never presented to us. Neither query can see the other's rows: a real
 * {@code jti} is a UUID and the synthetic key is not, and {@link #isRevokedForUser} additionally
 * requires {@code reason = 'PASSWORD_CHANGE'}.
 *
 * <p>Why a denylist and not a sessions table: an access token on an ordinary request stays a pure
 * signature check with no database round trip; only {@code POST /auth/refresh} and
 * {@code POST /auth/logout} ever consult or write this table. A row is only useful until the
 * token's own {@code exp} would have rejected it anyway, so each row carries that instant and
 * {@link RefreshTokenDenylistPurgeJob} deletes rows past it.
 *
 * <p>Plain {@link JdbcTemplate} rather than a JPA entity for the same reason
 * {@code SchedulerLock} is: this is a lookup set keyed by a client-supplied id, not a tenant-owned
 * business record — there is no {@code organization_id} (the refresh flow runs before any tenant
 * is resolved) so the Hibernate tenant filter has nothing to apply, and an entity would only add
 * a persistence-context round trip to what is one {@code SELECT} or one {@code INSERT}.
 *
 * <p>Times are written as UTC wall-clock {@link LocalDateTime}s and compared in SQL against
 * {@code UTC_TIMESTAMP(6)}. Connector/J maps {@code LocalDateTime} to {@code DATETIME} without
 * any zone conversion (unlike {@code java.sql.Timestamp}, whose meaning depends on the session
 * time zone), so a container on UTC and a laptop on Asia/Kathmandu agree on what "expired" means.
 */
@Component
public class RefreshTokenDenylist {

    /** Why a token was revoked; stored in the {@code reason} column and read back by {@link #isRevoked}. */
    public enum Reason {
        /** Superseded by the new pair a successful {@code POST /auth/refresh} issued. */
        ROTATION,
        /** The user signed out ({@code POST /auth/logout}). Never honoured again. */
        LOGOUT,
        /**
         * The user's password changed, so every refresh token issued before that moment is dead.
         * Unlike the other two this does not denylist one {@code jti} — see
         * {@link #revokeAllForUser}.
         */
        PASSWORD_CHANGE
    }

    /**
     * How long a ROTATION row is still honoured after it was written. Two browser tabs share one
     * localStorage, so their access tokens expire at the same moment and both tabs refresh with
     * the same refresh token within milliseconds of each other. With strict one-use rotation the
     * second refresh fails, the client treats that as "session expired", clears the shared
     * storage and signs BOTH tabs out — seen as "the lab keeps logging me out" the moment anyone
     * works with two worklists open. Thirty seconds covers that race (and a slow mobile link)
     * while keeping the exposure of a leaked token to a refresh or two, not a week. LOGOUT rows
     * get no grace: the person asked for the session to end.
     */
    static final Duration ROTATION_GRACE = Duration.ofSeconds(30);

    private static final String IS_REVOKED = """
            SELECT COUNT(*) FROM refresh_token_denylist
            WHERE jti = ?
              AND (reason <> 'ROTATION' OR revoked_at < TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP(6)))
            """;

    /**
     * {@code INSERT IGNORE}: revoking a token that is already on the list (a double-click on
     * "sign out", two tabs refreshing at once) is not an error — the outcome the caller wants,
     * "this jti is no longer usable", already holds. A LOGOUT after a ROTATION of the same token
     * is the one case where the first row should NOT win, so that is a separate UPDATE.
     */
    private static final String REVOKE = """
            INSERT IGNORE INTO refresh_token_denylist (jti, user_id, reason, expires_at, revoked_at)
            VALUES (?, ?, ?, ?, UTC_TIMESTAMP(6))
            """;

    private static final String ESCALATE_TO_LOGOUT = """
            UPDATE refresh_token_denylist SET reason = 'LOGOUT', revoked_at = UTC_TIMESTAMP(6)
            WHERE jti = ? AND reason <> 'LOGOUT'
            """;

    private static final String PURGE_EXPIRED = "DELETE FROM refresh_token_denylist WHERE expires_at < UTC_TIMESTAMP(6)";

    /**
     * The revoke-all marker: one row per user whose {@code revoked_at} is the cutoff every refresh
     * token issued earlier falls behind. {@code ON DUPLICATE KEY UPDATE} rather than
     * {@code INSERT IGNORE} because a second password change must move the cutoff forward, not be
     * ignored as "already revoked".
     */
    private static final String REVOKE_ALL_FOR_USER = """
            INSERT INTO refresh_token_denylist (jti, user_id, reason, expires_at, revoked_at)
            VALUES (?, ?, 'PASSWORD_CHANGE', ?, UTC_TIMESTAMP(6))
            ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at), revoked_at = UTC_TIMESTAMP(6)
            """;

    private static final String IS_REVOKED_FOR_USER = """
            SELECT COUNT(*) FROM refresh_token_denylist
            WHERE jti = ? AND reason = 'PASSWORD_CHANGE' AND revoked_at > ?
            """;

    private final JdbcTemplate jdbc;
    private final Duration refreshTokenTtl;

    public RefreshTokenDenylist(JdbcTemplate jdbc, JwtProperties jwtProperties) {
        this.jdbc = Objects.requireNonNull(jdbc, "jdbc");
        this.refreshTokenTtl = Objects.requireNonNull(jwtProperties, "jwtProperties").refreshTokenTtl();
    }

    /**
     * Whether {@code jti} may no longer be exchanged for a new token pair: it was revoked by a
     * logout, or by a rotation more than {@link #ROTATION_GRACE} ago. A {@code null} id (a refresh
     * token minted before V120 added the claim) is never on the list — such tokens cannot be
     * individually revoked and are simply accepted until they expire, seven days at most.
     */
    @Transactional(readOnly = true)
    public boolean isRevoked(String jti) {
        if (jti == null || jti.isBlank()) {
            return false;
        }
        Integer count = jdbc.queryForObject(IS_REVOKED, Integer.class, jti, -ROTATION_GRACE.toSeconds());
        return count != null && count > 0;
    }

    /**
     * Puts {@code jti} on the list. Idempotent; a LOGOUT upgrades an existing ROTATION row so the
     * grace period ends at once.
     *
     * @param jti       the token's id claim; ignored when {@code null} (pre-V120 token, nothing to revoke)
     * @param userId    the token's subject, kept so an operator can find or bulk-revoke one user's rows
     * @param reason    why — decides whether the short rotation grace applies
     * @param expiresAt the token's {@code exp}; the row is purged once this has passed
     */
    @Transactional
    public void revoke(String jti, Long userId, Reason reason, Instant expiresAt) {
        if (jti == null || jti.isBlank()) {
            return;
        }
        Objects.requireNonNull(userId, "userId");
        Objects.requireNonNull(reason, "reason");
        Objects.requireNonNull(expiresAt, "expiresAt");
        int inserted = jdbc.update(REVOKE, jti, userId, reason.name(), LocalDateTime.ofInstant(expiresAt, ZoneOffset.UTC));
        if (inserted == 0 && reason == Reason.LOGOUT) {
            jdbc.update(ESCALATE_TO_LOGOUT, jti);
        }
    }

    /**
     * Revokes every refresh token {@code userId} currently holds, by recording a cutoff instant
     * rather than a {@code jti}.
     *
     * <p>Why a cutoff and not a list: this is a deny<em>list</em>, not a sessions table — a live
     * refresh token's {@code jti} is known only to its holder until they present it, so
     * "revoke everything outstanding" cannot be written as rows per token. The marker row is keyed
     * by {@link #allTokensKey(Long)} (a synthetic {@code jti} that can never collide with a real
     * UUID), and {@link #isRevokedForUser} rejects any token whose {@code iat} predates it. That
     * keeps the ordinary request path exactly as it was — one more cheap indexed read on
     * {@code /auth/refresh} only, nothing on an access token.
     *
     * <p>The row's {@code expires_at} is the refresh-token TTL from now, so
     * {@link RefreshTokenDenylistPurgeJob} removes it at precisely the moment the last token it
     * could have been shadowing would have expired by itself.
     *
     * <p>Called by both password-reset paths ({@code AuthService.resetPassword} for the emailed
     * link, {@code AdminService.resetPassword} for an admin resetting someone's password).
     * Without it a reset left every refresh token issued beforehand valid for its full seven days
     * and rotatable indefinitely — which is to say the one remedy offered for "my account was
     * compromised" did not evict the attacker.
     */
    @Transactional
    public void revokeAllForUser(Long userId) {
        Objects.requireNonNull(userId, "userId");
        LocalDateTime expiresAt = LocalDateTime.ofInstant(Instant.now().plus(refreshTokenTtl), ZoneOffset.UTC);
        jdbc.update(REVOKE_ALL_FOR_USER, allTokensKey(userId), userId, expiresAt);
    }

    /**
     * Whether a refresh token issued at {@code issuedAt} falls behind {@code userId}'s revoke-all
     * cutoff. A {@code null} {@code issuedAt} (a token carrying no {@code iat}, which nothing we
     * mint does) counts as older than any cutoff: refusing it is the safe direction, and its holder
     * can simply log in again.
     *
     * <p>{@code iat} has second precision while the cutoff has microsecond, so a token issued in
     * the same second as the reset is treated as pre-reset. Erring that way costs one extra login
     * in a sub-second race and never leaves a pre-reset token alive.
     */
    @Transactional(readOnly = true)
    public boolean isRevokedForUser(Long userId, Instant issuedAt) {
        if (userId == null) {
            return false;
        }
        Instant effective = issuedAt == null ? Instant.EPOCH : issuedAt;
        Integer count = jdbc.queryForObject(IS_REVOKED_FOR_USER, Integer.class, allTokensKey(userId),
                LocalDateTime.ofInstant(effective, ZoneOffset.UTC));
        return count != null && count > 0;
    }

    /**
     * The synthetic {@code jti} of a user's revoke-all marker. Deliberately not UUID-shaped — a
     * real {@code jti} is a 36-character UUID, so no minted token can ever hash to this key, and
     * the {@code CHAR(36)} primary key gives the upsert its uniqueness for free without a schema
     * change.
     */
    static String allTokensKey(Long userId) {
        return "all-before:" + userId;
    }

    /** Deletes rows whose token has expired on its own. Returns how many were removed. */
    @Transactional
    public int purgeExpired() {
        return jdbc.update(PURGE_EXPIRED);
    }
}
