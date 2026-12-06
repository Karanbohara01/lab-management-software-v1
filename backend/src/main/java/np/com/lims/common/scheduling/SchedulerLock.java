package np.com.lims.common.scheduling;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Database-backed mutual exclusion for {@code @Scheduled} jobs, so a job body runs on at most
 * one node (and at most once at a time on that node) no matter how many backend instances are
 * up.
 *
 * <p>Why: the system runs as a single container today, which is the only reason its eleven
 * scheduled jobs — nine of them with no lock of any kind — have never collided. Subscription
 * billing issues platform invoices, the SMS sweeps send real messages, the IRD submitter files
 * tax invoices with CBMS, the backup job dumps the database: the moment a second instance starts
 * (a blue/green deploy, a scale-out, even an operator running the jar locally against production
 * for a quick check) every one of those runs twice in the same minute and the duplicates are
 * external — invoices with two numbers, patients texted twice, filings rejected or doubled at
 * the tax authority. The two workers that already lease work rows ({@code PatientImportWorker},
 * {@code SmsCampaignWorker}) are safe; this gives the remaining jobs the same guarantee without
 * each inventing its own claim column.
 *
 * <p>How: one row per job name in {@code scheduler_lock} (migration V117). Acquisition is a
 * single {@code INSERT ... ON DUPLICATE KEY UPDATE} that takes the row when it is free, expired
 * or already ours, and leaves it untouched otherwise — atomic on MySQL without a
 * {@code SELECT FOR UPDATE} dance — followed by a read of {@code locked_by} to confirm who
 * actually won. All time comparisons use the database's {@code NOW(6)}, never the JVM clock, so
 * two nodes with drifting clocks (or a container on UTC next to a laptop on Asia/Kathmandu)
 * still agree on what "expired" means. The lock is held for {@code ttl} as a crash guard: a node
 * killed mid-run cannot release, and the job must be able to resume elsewhere once the ttl
 * passes, so callers pick a ttl comfortably longer than a healthy run. A normal completion
 * releases immediately ({@code locked_until = NOW(6)}) in {@code finally}, so the next schedule
 * is not delayed by the ttl.
 *
 * <p>Acquire and release each run in their own {@code REQUIRES_NEW} transaction and commit at
 * once — the lock would be worthless if it only became visible when the job's own (possibly
 * long) transaction committed.
 *
 * <p>Usage, inside the scheduled method:
 * <pre>{@code
 * @Scheduled(cron = "${lims.backup.cron:0 0 2 * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
 * public void nightly() {
 *     schedulerLock.runExclusive("backup-nightly", Duration.ofHours(2), this::runBackup);
 * }
 * }</pre>
 */
@Component
public class SchedulerLock {

    private static final Logger log = LoggerFactory.getLogger(SchedulerLock.class);

    private final LockStore store;
    private final String owner;
    /**
     * Names this process currently holds. The database row happily re-grants a lock to its
     * current owner (so a release lost to a DB hiccup does not strand the job for a whole ttl),
     * which means the row alone cannot stop the SAME process overlapping with itself — e.g. a
     * manual "run backup now" arriving while the nightly cron run is still going. This set does.
     */
    private final Set<String> heldHere = ConcurrentHashMap.newKeySet();

    @Autowired
    public SchedulerLock(JdbcTemplate jdbc, PlatformTransactionManager transactionManager) {
        this(new JdbcLockStore(jdbc, transactionManager), workerName());
    }

    /** For tests and for wiring an alternative store; {@code owner} is what lands in {@code locked_by}. */
    SchedulerLock(LockStore store, String owner) {
        this.store = Objects.requireNonNull(store, "store");
        this.owner = Objects.requireNonNull(owner, "owner");
    }

    /**
     * Runs {@code task} if, and only if, this node can take the named lock right now.
     *
     * @param name lock name, at most 100 characters — by convention the job's kebab-case name
     * @param ttl  how long the lock survives a crash before another node may take it over; must
     *             exceed the longest healthy run of the task
     * @param task the job body; any exception it throws is propagated after the lock is released
     * @return {@code true} if the task ran, {@code false} if another node (or an earlier run on
     *         this node) holds the lock and the task was skipped
     */
    public boolean runExclusive(String name, Duration ttl, Runnable task) {
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(task, "task");
        if (name.isBlank() || name.length() > 100) {
            throw new IllegalArgumentException("Scheduler lock name must be 1-100 characters: '" + name + "'");
        }
        if (ttl == null || ttl.isNegative() || ttl.isZero()) {
            throw new IllegalArgumentException("Scheduler lock ttl must be positive: " + ttl);
        }
        if (!heldHere.add(name)) {
            log.info("Scheduled job '{}' skipped: a previous run on this node ({}) is still in progress", name, owner);
            return false;
        }
        try {
            if (!store.tryAcquire(name, ttl, owner)) {
                log.info("Scheduled job '{}' skipped: lock held by another node (this node is {})", name, owner);
                return false;
            }
            try {
                task.run();
            } finally {
                release(name);
            }
            return true;
        } finally {
            heldHere.remove(name);
        }
    }

    private void release(String name) {
        try {
            store.release(name, owner);
        } catch (RuntimeException e) {
            // Never let a failed release mask the task's own outcome. The row expires on its own
            // once the ttl passes, and this owner can re-take it before then regardless.
            log.warn("Could not release scheduler lock '{}' held by {}: {}", name, owner, e.getMessage());
        }
    }

    /** Same identity scheme as {@code SmsCampaignWorker}/{@code PatientImportWorker}: hostname:pid. */
    static String workerName() {
        try {
            return java.net.InetAddress.getLocalHost().getHostName() + ":" + ProcessHandle.current().pid();
        } catch (Exception e) {
            return "worker:" + ProcessHandle.current().pid();
        }
    }

    /**
     * The persistence behind the lock, separated so the exclusion logic above can be unit-tested
     * against an in-memory implementation without a database, Spring context or mocking library
     * (Mockito does not run on the JDK this project is developed on).
     */
    interface LockStore {

        /**
         * Atomically takes {@code name} for {@code owner} if it is free, expired or already held
         * by {@code owner}; extends it to now + {@code ttl} in that case.
         *
         * @return whether {@code owner} holds the lock after this call
         */
        boolean tryAcquire(String name, Duration ttl, String owner);

        /** Expires {@code name} immediately, but only if {@code owner} still holds it. */
        void release(String name, String owner);
    }

    /**
     * MySQL 8 implementation (dev and prod both run {@code mysql:8.4}). Uses the
     * {@code INSERT ... AS new ON DUPLICATE KEY UPDATE} row alias (8.0.19+) rather than the
     * deprecated {@code VALUES()} function. Assignments in the UPDATE clause are evaluated left
     * to right and each sees the result of the previous one, which the statement relies on:
     * {@code locked_by} is decided first, then {@code locked_until} is extended only when the
     * (possibly just reassigned) owner is us.
     */
    static final class JdbcLockStore implements LockStore {

        private static final String ACQUIRE = """
                INSERT INTO scheduler_lock (name, locked_until, locked_by)
                VALUES (?, DATE_ADD(NOW(6), INTERVAL ? SECOND), ?) AS new
                ON DUPLICATE KEY UPDATE
                    locked_by    = IF(scheduler_lock.locked_until < NOW(6) OR scheduler_lock.locked_by = new.locked_by, new.locked_by, scheduler_lock.locked_by),
                    locked_until = IF(scheduler_lock.locked_by = new.locked_by, new.locked_until, scheduler_lock.locked_until)
                """;
        private static final String CONFIRM = "SELECT locked_by FROM scheduler_lock WHERE name = ?";
        private static final String RELEASE =
                "UPDATE scheduler_lock SET locked_until = NOW(6) WHERE name = ? AND locked_by = ?";

        private final JdbcTemplate jdbc;
        private final TransactionTemplate transaction;

        JdbcLockStore(JdbcTemplate jdbc, PlatformTransactionManager transactionManager) {
            this.jdbc = jdbc;
            this.transaction = new TransactionTemplate(transactionManager);
            this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        }

        @Override
        public boolean tryAcquire(String name, Duration ttl, String owner) {
            long ttlSeconds = Math.max(1, ttl.toSeconds());
            Boolean held = transaction.execute(status -> {
                jdbc.update(ACQUIRE, name, ttlSeconds, owner);
                String lockedBy = jdbc.queryForObject(CONFIRM, String.class, name);
                return owner.equals(lockedBy);
            });
            return Boolean.TRUE.equals(held);
        }

        @Override
        public void release(String name, String owner) {
            transaction.executeWithoutResult(status -> jdbc.update(RELEASE, name, owner));
        }
    }
}
