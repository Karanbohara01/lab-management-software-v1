package np.com.lims.auth;

import np.com.lims.common.scheduling.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Nightly removal of {@code refresh_token_denylist} rows whose token has expired on its own.
 *
 * <p>Why: every refresh writes one row (the rotated-out token) and every logout another, so the
 * table grows by roughly one row per user per access-token lifetime — tens of thousands a month
 * on a busy install — while each row is useless once the token's own {@code exp} (seven days)
 * has passed, because {@code JwtService.parse} rejects the token before the denylist is even
 * consulted. The purge keeps the lookup that sits on every {@code POST /auth/refresh} small.
 *
 * <p>Deliberately NOT iterating organizations: the table is not tenant-owned (see V120 — a
 * {@code jti} is globally unique and the refresh flow runs before any tenant is resolved), so
 * there is no {@code organization_id} to scope by and setting a {@code TenantContext} would be
 * meaningless. The {@link SchedulerLock} is still required: with two backend nodes both would
 * otherwise fire the same {@code DELETE} at the same second and the loser would sit on a lock
 * wait for nothing.
 */
@Component
public class RefreshTokenDenylistPurgeJob {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenDenylistPurgeJob.class);

    static final String LOCK_NAME = "refresh-denylist-purge";
    /** A single indexed DELETE finishes in seconds; ten minutes is a crash guard, not a budget. */
    static final Duration LOCK_TTL = Duration.ofMinutes(10);

    private final RefreshTokenDenylist denylist;
    private final SchedulerLock schedulerLock;

    public RefreshTokenDenylistPurgeJob(RefreshTokenDenylist denylist, SchedulerLock schedulerLock) {
        this.denylist = denylist;
        this.schedulerLock = schedulerLock;
    }

    /** 03:15 clinic time by default — after the 02:00 backup and the 02:30 subscription billing run. */
    @Scheduled(cron = "${lims.auth.refresh-denylist-purge-cron:0 15 3 * * *}",
            zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public void purge() {
        schedulerLock.runExclusive(LOCK_NAME, LOCK_TTL, () -> {
            int removed = denylist.purgeExpired();
            if (removed > 0) {
                log.info("Refresh-token denylist purge removed {} expired row(s)", removed);
            } else {
                log.debug("Refresh-token denylist purge: nothing to remove");
            }
        });
    }
}
