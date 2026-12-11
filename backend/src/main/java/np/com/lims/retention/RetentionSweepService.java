package np.com.lims.retention;

import np.com.lims.common.audit.AuditLogRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.time.AppClock;
import np.com.lims.communication.SmsMessageRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.temporal.ChronoUnit;

/**
 * Two of this system's tables grow forever with no cleanup: every state change anywhere in the
 * app writes an {@code audit_log} row, and every SMS send/attempt writes an {@code sms_message}
 * row, and nothing ever deleted either. On a system that has been live a while, that is an
 * unbounded table on a disk this app already shares with its own database backups (see
 * {@code DatabaseBackupService}) — the retention gap the 2026-12 audit flagged.
 *
 * <p>Both windows default generously long — {@code audit_log} especially, since it is the record
 * relied on to answer "who changed this and when" — and either can be set to 0 or less to disable
 * pruning for that table entirely. Runs under the same {@link SchedulerLock} convention as the
 * other nightly jobs so a second node never prunes twice in the same window (harmless here, but
 * free to guarantee anyway), and the deleted count from each table is audited so the sweep itself
 * leaves a trail.
 */
@Service
public class RetentionSweepService {

    private static final Logger log = LoggerFactory.getLogger(RetentionSweepService.class);
    private static final String MODULE = "RETENTION";
    private static final String LOCK_NAME = "retention-sweep";
    private static final Duration LOCK_TTL = Duration.ofMinutes(30);

    private final AuditLogRepository auditLogRepository;
    private final SmsMessageRepository smsMessageRepository;
    private final SchedulerLock schedulerLock;
    private final AuditService auditService;
    private final AppClock appClock;
    private final int auditLogRetentionDays;
    private final int smsMessageRetentionDays;

    public RetentionSweepService(
            AuditLogRepository auditLogRepository,
            SmsMessageRepository smsMessageRepository,
            SchedulerLock schedulerLock,
            AuditService auditService,
            AppClock appClock,
            @Value("${lims.retention.audit-log-days:730}") int auditLogRetentionDays,
            @Value("${lims.retention.sms-message-days:180}") int smsMessageRetentionDays) {
        this.auditLogRepository = auditLogRepository;
        this.smsMessageRepository = smsMessageRepository;
        this.schedulerLock = schedulerLock;
        this.auditService = auditService;
        this.appClock = appClock;
        this.auditLogRetentionDays = auditLogRetentionDays;
        this.smsMessageRetentionDays = smsMessageRetentionDays;
    }

    @Scheduled(cron = "${lims.retention.cron:0 30 2 * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public void scheduledSweep() {
        boolean ran = schedulerLock.runExclusive(LOCK_NAME, LOCK_TTL, this::sweep);
        if (!ran) {
            log.info("Retention sweep skipped: lock held elsewhere");
        }
    }

    @Transactional
    void sweep() {
        if (auditLogRetentionDays > 0) {
            var cutoff = appClock.instant().minus(auditLogRetentionDays, ChronoUnit.DAYS);
            int deleted = auditLogRepository.deleteByCreatedAtBefore(cutoff);
            if (deleted > 0) {
                log.info("Retention sweep: deleted {} audit_log row(s) older than {} days", deleted, auditLogRetentionDays);
                auditService.record(MODULE, "SWEEP_AUDIT_LOG", "AuditLog", null,
                        "Deleted " + deleted + " audit_log row(s) older than " + auditLogRetentionDays + " days",
                        null, null);
            }
        }
        if (smsMessageRetentionDays > 0) {
            var cutoff = appClock.instant().minus(smsMessageRetentionDays, ChronoUnit.DAYS);
            int deleted = smsMessageRepository.deleteByCreatedAtBefore(cutoff);
            if (deleted > 0) {
                log.info("Retention sweep: deleted {} sms_message row(s) older than {} days", deleted, smsMessageRetentionDays);
                auditService.record(MODULE, "SWEEP_SMS_MESSAGE", "SmsMessage", null,
                        "Deleted " + deleted + " sms_message row(s) older than " + smsMessageRetentionDays + " days",
                        null, null);
            }
        }
    }
}
