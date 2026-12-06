package np.com.lims.auth;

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
        LOGOUT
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

    private final JdbcTemplate jdbc;

    public RefreshTokenDenylist(JdbcTemplate jdbc) {
        this.jdbc = Objects.requireNonNull(jdbc, "jdbc");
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

    /** Deletes rows whose token has expired on its own. Returns how many were removed. */
    @Transactional
    public int purgeExpired() {
        return jdbc.update(PURGE_EXPIRED);
    }
}
