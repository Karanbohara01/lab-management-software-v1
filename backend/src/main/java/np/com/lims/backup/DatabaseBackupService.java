package np.com.lims.backup;

import jakarta.annotation.PreDestroy;
import np.com.lims.backup.entity.BackupRun;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.time.AppClock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.GZIPOutputStream;

/**
 * Backs up the whole database as a portable, human-inspectable gzipped SQL dump — every table's
 * rows as {@code INSERT} statements — via plain JDBC introspection, deliberately NOT shelling
 * out to {@code mysqldump}: this backend can run on a host with no MySQL client tools installed
 * (this dev environment's host has none), and a JDBC-based dump works identically regardless.
 *
 * <p>Satisfies the e-invoice procedure's mandatory backup requirement (दफा ६(ढ) / ८(घ)): every
 * fiscal year's database and log must be backed up, kept for as long as the transaction records
 * must be retained.
 *
 * <h2>Retention — this service DOES delete old dump files</h2>
 * Earlier versions never deleted anything and left retention to whoever administers the disk;
 * on the 2 GB single-disk host this runs on, that meant a nightly dump filling the volume until
 * MySQL itself ran out of space. After every successful run {@link #prune} removes files named
 * {@code lims-backup-*.sql.gz} in the backup directory that are BOTH older than
 * {@code lims.backup.retention-days} (default 45) AND not among the newest
 * {@code lims.backup.keep-minimum} (default 7) — so a long outage of the job can never leave the
 * directory empty, and a short retention can never delete the only recent copy. Every deletion
 * is logged and audited ({@code BACKUP_PRUNE}). Setting {@code retention-days} to 0 or less
 * disables pruning entirely. Pruning only ever touches this service's own file pattern and only
 * runs after a dump has just succeeded, so a failing backup never deletes anything. Note that
 * the statutory retention period for a fiscal year's records is longer than 45 days: copying
 * dumps off this host (the runbook's off-site step) is still the operator's responsibility —
 * this retention is about keeping the live disk healthy, not about being the archive.
 *
 * <h2>Threads and exclusion</h2>
 * The nightly dump runs on this service's own single-thread executor, not on Spring's shared
 * scheduler thread: that thread also drives subscription billing, the IRD retry sweeps, the SMS
 * sweeps and the import worker, and a multi-minute dump on it delayed every one of them (the
 * import worker's 5-second tick most visibly). The {@link SchedulerLock} ("db-backup", 3 h ttl)
 * is taken on the executor thread, so a second node — or a manual "run now" that arrives while
 * the nightly run is still dumping — is refused rather than producing two dumps at once.
 *
 * <h2>This is a DATA-ONLY dump — restore requires the schema to already exist</h2>
 * The dump contains {@code INSERT} statements only, no {@code CREATE TABLE}s: this app's schema
 * is entirely managed by Flyway migrations (version-controlled in {@code db/migration}), so a
 * restore is: (1) point a fresh/empty MySQL database at this app and let Flyway run its
 * migrations to (re)create the schema, (2) then load this gzipped dump into it. Verified live
 * end-to-end on 2026-09-10: schema recreated via {@code mysqldump --no-data} of the live schema,
 * then this service's data dump loaded on top — every table's row count matched the source.
 * Loading this file into a truly empty database with no tables will fail outright; that failure
 * is expected, not a bug in the dump.
 */
@Service
public class DatabaseBackupService {

    private static final Logger log = LoggerFactory.getLogger(DatabaseBackupService.class);
    private static final String MODULE = "BACKUP";
    private static final String LOCK_NAME = "db-backup";
    /** Comfortably longer than any healthy dump; a crashed node's lock must still expire before the next night. */
    private static final Duration LOCK_TTL = Duration.ofHours(3);
    private static final String FILE_PREFIX = "lims-backup-";
    private static final String FILE_SUFFIX = ".sql.gz";
    private static final DateTimeFormatter FILENAME_TS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH-mm-ss")
            .withZone(java.time.ZoneOffset.UTC);
    private static final int BATCH_SIZE = 500;

    private final DataSource dataSource;
    private final BackupRunRepository repository;
    private final AuditService auditService;
    private final SchedulerLock schedulerLock;
    private final AppClock appClock;
    private final String backupDirectory;
    private final int retentionDays;
    private final int keepMinimum;
    /** Single thread so dumps serialise among themselves and never share the scheduler thread. */
    private final ExecutorService dumpExecutor;
    /**
     * Whether a scheduled run is already queued or running on {@link #dumpExecutor}. The lock
     * alone cannot express "do not even queue": a cron tick that arrives while the executor is
     * still busy would otherwise sit in its queue and run a second full dump the moment the
     * first finished.
     */
    private final AtomicBoolean scheduledRunPending = new AtomicBoolean(false);

    public DatabaseBackupService(DataSource dataSource,
                                 BackupRunRepository repository,
                                 AuditService auditService,
                                 SchedulerLock schedulerLock,
                                 AppClock appClock,
                                 @Value("${lims.backup.directory:./backups}") String backupDirectory,
                                 @Value("${lims.backup.retention-days:45}") int retentionDays,
                                 @Value("${lims.backup.keep-minimum:7}") int keepMinimum) {
        this.dataSource = dataSource;
        this.repository = repository;
        this.auditService = auditService;
        this.schedulerLock = schedulerLock;
        this.appClock = appClock;
        this.backupDirectory = backupDirectory;
        this.retentionDays = retentionDays;
        this.keepMinimum = Math.max(0, keepMinimum);
        this.dumpExecutor = Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "lims-db-backup");
            // Daemon so a dump in flight can never keep the JVM alive past shutdown; the run row
            // is then left RUNNING, which is the honest state for an interrupted backup.
            thread.setDaemon(true);
            return thread;
        });
    }

    @PreDestroy
    void shutdownExecutor() {
        dumpExecutor.shutdown();
        try {
            if (!dumpExecutor.awaitTermination(30, TimeUnit.SECONDS)) {
                dumpExecutor.shutdownNow();
            }
        } catch (InterruptedException e) {
            dumpExecutor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Hands the nightly run to the dedicated executor and returns at once so the shared
     * scheduler thread is free for the other jobs. The lock is taken on the executor thread,
     * inside {@link #runExclusively}.
     */
    @Scheduled(cron = "${lims.backup.cron:0 0 2 * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public void scheduledBackup() {
        if (!scheduledRunPending.compareAndSet(false, true)) {
            log.info("Scheduled database backup skipped: the previous scheduled run has not finished");
            return;
        }
        dumpExecutor.execute(() -> {
            try {
                log.info("Running scheduled database backup");
                if (!runExclusively(null)) {
                    log.info("Scheduled database backup skipped: another backup is in progress");
                }
            } catch (RuntimeException ex) {
                // Nothing above us on this thread would log it.
                log.error("Scheduled database backup failed outside the tracked run", ex);
            } finally {
                scheduledRunPending.set(false);
            }
        });
    }

    /**
     * Runs a backup synchronously on the caller's thread (the manual "run now" button) and
     * returns once it has fully succeeded or failed. Refused with 409 while another backup —
     * the nightly one or another admin's — is in progress, because two concurrent full dumps
     * double the load on a small host for no extra safety.
     */
    public BackupRun run(String triggeredBy) {
        BackupRun[] outcome = new BackupRun[1];
        boolean ran = schedulerLock.runExclusive(LOCK_NAME, LOCK_TTL, () -> outcome[0] = runTracked(triggeredBy));
        if (!ran) {
            throw ApiException.conflict("A database backup is already in progress — wait for it to finish, then try again.");
        }
        return outcome[0];
    }

    /** Scheduled path: same tracked run under the same lock, but a held lock is a skip, not an error. */
    private boolean runExclusively(String triggeredBy) {
        return schedulerLock.runExclusive(LOCK_NAME, LOCK_TTL, () -> runTracked(triggeredBy));
    }

    private BackupRun runTracked(String triggeredBy) {
        BackupRun tracking = beginTracking(triggeredBy);
        try {
            Path dir = Path.of(backupDirectory);
            Files.createDirectories(dir);
            Path file = dir.resolve(FILE_PREFIX + FILENAME_TS.format(appClock.instant()) + FILE_SUFFIX);

            DumpResult result = dump(file);

            finishSuccess(tracking.getId(), file.toAbsolutePath().toString(),
                    Files.size(file), result.tableCount(), result.rowCount());
            log.info("Backup completed: {} tables, {} rows, {} bytes -> {}",
                    result.tableCount(), result.rowCount(), Files.size(file), file);
            prune(tracking.getId(), dir, file);
        } catch (Exception ex) {
            log.error("Backup failed", ex);
            finishFailure(tracking.getId(), ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
        }
        return repository.findById(tracking.getId()).orElseThrow();
    }

    @Transactional
    protected BackupRun beginTracking(String triggeredBy) {
        BackupRun run = repository.save(BackupRun.start(triggeredBy));
        auditService.record(MODULE, "START", "BackupRun", run.getId(),
                "Started database backup" + (triggeredBy == null ? " (scheduled)" : " (triggered by " + triggeredBy + ")"),
                null, null);
        return run;
    }

    @Transactional
    protected void finishSuccess(Long id, String filePath, long fileSizeBytes, int tableCount, long rowCount) {
        BackupRun run = repository.findById(id).orElseThrow();
        run.succeed(filePath, fileSizeBytes, tableCount, rowCount);
        // `run` is called via `this.` from runTracked() (self-invocation), which bypasses the
        // @Transactional AOP proxy — so the usual "dirty-check on commit" auto-persist does NOT
        // apply here (confirmed live: the update was silently lost without this explicit save).
        repository.save(run);
        auditService.record(MODULE, "SUCCEED", "BackupRun", id,
                "Backup succeeded: " + tableCount + " tables, " + rowCount + " rows, " + fileSizeBytes + " bytes",
                null, null);
    }

    @Transactional
    protected void finishFailure(Long id, String errorMessage) {
        BackupRun run = repository.findById(id).orElseThrow();
        run.fail(errorMessage);
        repository.save(run);
        auditService.record(MODULE, "FAIL", "BackupRun", id, "Backup failed: " + errorMessage, null, null);
    }

    // ----- retention ------------------------------------------------------------------

    /**
     * See the class javadoc for the policy. Runs only after a successful dump and never throws:
     * a prune problem (a file held open, a permissions change) is logged and audited but must
     * not turn a backup that already succeeded into a reported failure.
     *
     * @param justWritten the dump this run produced — always kept, whatever its timestamp says
     */
    private void prune(Long runId, Path dir, Path justWritten) {
        if (retentionDays <= 0) {
            return;
        }
        try {
            List<Path> dumps = listDumpsNewestFirst(dir);
            Instant cutoff = appClock.instant().minus(retentionDays, ChronoUnit.DAYS);
            List<String> deleted = new ArrayList<>();
            List<String> failed = new ArrayList<>();
            for (int i = 0; i < dumps.size(); i++) {
                Path candidate = dumps.get(i);
                if (i < keepMinimum || candidate.equals(justWritten)) {
                    continue;
                }
                if (!Files.getLastModifiedTime(candidate).toInstant().isBefore(cutoff)) {
                    continue;
                }
                try {
                    long size = Files.size(candidate);
                    Files.delete(candidate);
                    deleted.add(candidate.getFileName().toString());
                    log.info("Backup retention: deleted {} ({} bytes, older than {} days)",
                            candidate.getFileName(), size, retentionDays);
                } catch (IOException ex) {
                    failed.add(candidate.getFileName() + ": " + ex.getMessage());
                    log.warn("Backup retention: could not delete {}: {}", candidate.getFileName(), ex.getMessage());
                }
            }
            if (!deleted.isEmpty() || !failed.isEmpty()) {
                auditService.record(MODULE, "BACKUP_PRUNE", "BackupRun", runId,
                        "Pruned " + deleted.size() + " backup file(s) older than " + retentionDays
                                + " days (keeping the newest " + keepMinimum + ")"
                                + (failed.isEmpty() ? "" : "; " + failed.size() + " could not be deleted"),
                        null, Map.of("deleted", deleted, "failed", failed,
                                "retentionDays", retentionDays, "keepMinimum", keepMinimum));
            }
        } catch (IOException | RuntimeException ex) {
            log.warn("Backup retention pass failed; no files were deleted beyond those already logged", ex);
        }
    }

    /** Only this service's own files, by last-modified time (newest first) — the filename stamp is not trusted for ordering. */
    private List<Path> listDumpsNewestFirst(Path dir) throws IOException {
        List<Path> dumps = new ArrayList<>();
        try (DirectoryStream<Path> stream = Files.newDirectoryStream(dir, FILE_PREFIX + "*" + FILE_SUFFIX)) {
            for (Path p : stream) {
                if (Files.isRegularFile(p)) {
                    dumps.add(p);
                }
            }
        }
        dumps.sort(Comparator.comparing((Path p) -> {
            try {
                return Files.getLastModifiedTime(p);
            } catch (IOException e) {
                return FileTime.fromMillis(0);
            }
        }).reversed());
        return dumps;
    }

    // ----- queries -------------------------------------------------------------------

    @Transactional(readOnly = true, propagation = Propagation.SUPPORTS)
    public Page<BackupRun> list(Pageable pageable) {
        return repository.findAllByOrderByStartedAtDesc(pageable);
    }

    @Transactional(readOnly = true, propagation = Propagation.SUPPORTS)
    public BackupRun get(Long id) {
        return repository.findById(id).orElseThrow(() -> ApiException.notFound("Backup run", id));
    }

    // ----- the dump itself -----------------------------------------------------------

    private record DumpResult(int tableCount, long rowCount) {
    }

    private DumpResult dump(Path file) throws SQLException, IOException {
        int tableCount = 0;
        long rowCount = 0;
        try (Connection conn = dataSource.getConnection();
             Writer out = new OutputStreamWriter(
                     new GZIPOutputStream(new BufferedOutputStream(Files.newOutputStream(file))), StandardCharsets.UTF_8)) {

            out.write("-- LabOS database backup — " + appClock.instant() + "\n");
            out.write("SET FOREIGN_KEY_CHECKS=0;\n\n");

            for (String table : listTables(conn)) {
                out.write("-- Table: " + table + "\n");
                rowCount += dumpTable(conn, table, out);
                out.write("\n");
                tableCount++;
            }

            out.write("SET FOREIGN_KEY_CHECKS=1;\n");
        }
        return new DumpResult(tableCount, rowCount);
    }

    private List<String> listTables(Connection conn) throws SQLException {
        List<String> tables = new ArrayList<>();
        DatabaseMetaData meta = conn.getMetaData();
        try (ResultSet rs = meta.getTables(conn.getCatalog(), null, "%", new String[]{"TABLE"})) {
            while (rs.next()) {
                tables.add(rs.getString("TABLE_NAME"));
            }
        }
        return tables;
    }

    private long dumpTable(Connection conn, String table, Writer out) throws SQLException, IOException {
        long rows = 0;
        try (PreparedStatement stmt = conn.prepareStatement("SELECT * FROM `" + table + "`");
             ResultSet rs = stmt.executeQuery()) {
            ResultSetMetaData meta = rs.getMetaData();
            int columnCount = meta.getColumnCount();
            String[] columnNames = new String[columnCount];
            for (int i = 1; i <= columnCount; i++) {
                columnNames[i - 1] = meta.getColumnName(i);
            }
            String columnList = String.join(", ", quoteIdentifiers(columnNames));

            int inBatch = 0;
            while (rs.next()) {
                if (inBatch == 0) {
                    out.write("INSERT INTO `" + table + "` (" + columnList + ") VALUES\n");
                } else {
                    out.write(",\n");
                }
                out.write(rowLiteral(rs, meta, columnCount));
                inBatch++;
                rows++;
                if (inBatch >= BATCH_SIZE) {
                    out.write(";\n");
                    inBatch = 0;
                }
            }
            if (inBatch > 0) {
                out.write(";\n");
            }
        }
        return rows;
    }

    private String[] quoteIdentifiers(String[] names) {
        String[] quoted = new String[names.length];
        for (int i = 0; i < names.length; i++) {
            quoted[i] = "`" + names[i] + "`";
        }
        return quoted;
    }

    private String rowLiteral(ResultSet rs, ResultSetMetaData meta, int columnCount) throws SQLException {
        StringBuilder sb = new StringBuilder("(");
        for (int i = 1; i <= columnCount; i++) {
            if (i > 1) {
                sb.append(", ");
            }
            sb.append(valueLiteral(rs, meta, i));
        }
        return sb.append(")").toString();
    }

    private String valueLiteral(ResultSet rs, ResultSetMetaData meta, int col) throws SQLException {
        int type = meta.getColumnType(col);
        switch (type) {
            case Types.INTEGER, Types.BIGINT, Types.SMALLINT, Types.TINYINT, Types.FLOAT, Types.DOUBLE,
                 Types.DECIMAL, Types.NUMERIC, Types.REAL, Types.BOOLEAN, Types.BIT -> {
                String v = rs.getString(col);
                return rs.wasNull() || v == null ? "NULL" : v;
            }
            case Types.BLOB, Types.BINARY, Types.VARBINARY, Types.LONGVARBINARY -> {
                byte[] bytes = rs.getBytes(col);
                if (bytes == null) {
                    return "NULL";
                }
                StringBuilder hex = new StringBuilder("X'");
                for (byte b : bytes) {
                    hex.append(String.format("%02x", b));
                }
                return hex.append("'").toString();
            }
            default -> {
                String v = rs.getString(col);
                if (v == null) {
                    return "NULL";
                }
                return "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'";
            }
        }
    }
}
