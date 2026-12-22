package np.com.lims.notification;

import jakarta.persistence.EntityManager;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantFilterSession;
import np.com.lims.common.time.AppClock;
import np.com.lims.inventory.InventoryItemService;
import np.com.lims.inventory.dto.InventoryDtos.ItemListItem;
import np.com.lims.notification.entity.Notification;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.TestResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;

/**
 * Periodically raises notifications for standing conditions (low/expiring stock, verification
 * backlog, breached turnaround time) that no single user action would surface. Dedup in
 * {@link NotificationService#publish} keeps re-runs quiet.
 *
 * <h2>Runs across every organization — TenantContext set explicitly per one</h2>
 * There's no HTTP request here to resolve a tenant from (same situation as
 * {@code IrdSubmissionService#autoRetrySweep}), so each sweep method below is called once per
 * active organization with {@link TenantContext} set for its duration. This is a correctness fix,
 * not just style: without it, every read here runs with the Hibernate tenant filter disabled (so
 * "results awaiting verification" would silently count every organization's backlog as one number)
 * and every {@code notificationService.publish(...)} call would throw {@code IllegalStateException}
 * the moment {@link Notification}'s {@code @PrePersist} hit {@code TenantContext.require()} with
 * nothing set — meaning, before this fix, the sweep never actually wrote a single notification row
 * once more than one organization existed; it only ever looked like it worked.
 *
 * <h2>One node at a time</h2>
 * The whole sweep runs under {@link SchedulerLock} ("notification-sweep"): dedup in
 * {@link NotificationService#publish} is a read-then-insert with no unique key behind it, so two
 * backend instances sweeping in the same minute would each pass the "already raised?" check and
 * double every alert. The daily dedup keys below use {@link AppClock#today()} rather than
 * {@code LocalDate.now()} so a TAT breach is re-raised once per Nepali calendar day, not once per
 * UTC day (the container's JVM default), which rolled over at 05:45 local.
 */
@Component
public class NotificationSweeper {

    private static final Logger log = LoggerFactory.getLogger(NotificationSweeper.class);
    private static final long BACKLOG_ALERT_THRESHOLD = 10;

    private final NotificationService notificationService;
    private final InventoryItemService inventoryItemService;
    private final TestResultRepository resultRepository;
    private final OrganizationRepository organizationRepository;
    private final SchedulerLock schedulerLock;
    private final AppClock appClock;
    private final EntityManager entityManager;
    private final NotificationSweeper self;

    public NotificationSweeper(NotificationService notificationService,
                               InventoryItemService inventoryItemService,
                               TestResultRepository resultRepository,
                               OrganizationRepository organizationRepository,
                               SchedulerLock schedulerLock,
                               AppClock appClock,
                               EntityManager entityManager,
                               @Lazy NotificationSweeper self) {
        this.notificationService = notificationService;
        this.inventoryItemService = inventoryItemService;
        this.resultRepository = resultRepository;
        this.organizationRepository = organizationRepository;
        this.schedulerLock = schedulerLock;
        this.appClock = appClock;
        this.entityManager = entityManager;
        this.self = self;
    }

    @Scheduled(cron = "${lims.notifications.sweep-cron:0 0 */2 * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public void sweep() {
        schedulerLock.runExclusive("notification-sweep", Duration.ofHours(1), this::sweepAllOrganizations);
    }

    private void sweepAllOrganizations() {
        log.debug("Running notification sweep");
        for (Long orgId : organizationRepository.findActiveIds()) {
            TenantContext.set(orgId);
            try {
                // Called through the injected proxy (`self`), not directly, and in its OWN fresh
                // transaction (REQUIRES_NEW) — deliberately, not REQUIRED (the default). One shared
                // transaction across every organization was tried first and found broken live: any
                // RuntimeException escaping a nested @Transactional call (notificationService.publish
                // is itself @Transactional) marks the WHOLE physical transaction rollback-only, even
                // once the exception is caught here — so one organization's failure (confirmed live:
                // an organization with no laboratory profile yet throws from sweepInventory) silently
                // discarded every OTHER organization's notifications too, via UnexpectedRollbackException
                // at commit. REQUIRES_NEW gives each organization its own independent transaction, so
                // a failure in one can never touch another's.
                self.sweepOrg(orgId);
            } catch (RuntimeException ex) {
                log.warn("Notification sweep failed for organization {}: {}", orgId, ex.toString());
            } finally {
                TenantContext.clear();
            }
        }
    }

    /**
     * <h2>The tenant filter has to be turned on by hand here</h2>
     * {@code REQUIRES_NEW} makes Spring suspend whatever {@code EntityManager} is around and open a
     * fresh one, and {@code TenantFilterInterceptor} only ever enables {@code tenantFilter} on the
     * request-bound session — so every read inside this transaction ran unfiltered even though
     * {@link TenantContext} was set correctly by the caller. The fix is one line, exactly as
     * {@code SmsBalanceSweep#sweepOrg} already does it.
     *
     * <p>What that cost, concretely: {@link NotificationService#publish} dedups with
     * {@code existsByTypeAndReferenceAndCreatedAtAfter(...)}, which carries no organization
     * predicate of its own and relied entirely on the filter. {@link #sweepResultBacklog}'s dedup
     * reference is {@code "backlog:" + today} — byte-identical across every organization. So the
     * first organization in iteration order got its "results awaiting verification" alert each day
     * and every other clinic's was read as "already raised" and silently dropped. Same shape for
     * {@link #sweepInventory} and {@link #sweepTatBreaches}, which only escaped because their
     * references embed a row id: ids are per-tenant, so a collision there needs two clinics to
     * share one, which the unfiltered {@code exists} would then have mistaken for a duplicate too.
     * With the filter on, the dedup query sees only this organization's notifications and each
     * clinic gets its own alert.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void sweepOrg(Long orgId) {
        TenantFilterSession.enable(entityManager);
        sweepInventory(orgId);
        sweepResultBacklog(orgId);
        sweepTatBreaches(orgId);
    }

    private void sweepInventory(Long orgId) {
        for (ItemListItem item : inventoryItemService.summaryForOrg(orgId).alerts()) {
            Notification.Type type = switch (item.status()) {
                case EXPIRED -> Notification.Type.EXPIRED_STOCK;
                case EXPIRING_SOON -> Notification.Type.EXPIRING_STOCK;
                default -> Notification.Type.LOW_STOCK;
            };
            Notification.Severity severity = item.status() == np.com.lims.inventory.entity.StockStatus.EXPIRED
                    ? Notification.Severity.CRITICAL : Notification.Severity.WARNING;
            notificationService.publish(type, severity,
                    switch (item.status()) {
                        case EXPIRED -> "Expired stock: " + item.name();
                        case EXPIRING_SOON -> "Stock expiring soon: " + item.name();
                        case OUT_OF_STOCK -> "Out of stock: " + item.name();
                        default -> "Low stock: " + item.name();
                    },
                    item.code() + " — " + item.quantityOnHand() + " " + item.unit() + " on hand",
                    "/inventory/" + item.id(), "INVENTORY_READ",
                    "inventory:" + item.id() + ":" + item.status());
        }
    }

    private void sweepResultBacklog(Long orgId) {
        long pending = resultRepository.countByStatusAndOrganizationId(ResultStatus.ENTERED, orgId);
        if (pending >= BACKLOG_ALERT_THRESHOLD) {
            notificationService.publish(Notification.Type.RESULT_BACKLOG, Notification.Severity.WARNING,
                    "Results awaiting verification",
                    pending + " results are entered and waiting to be verified",
                    "/results", "RESULT_VERIFY",
                    "backlog:" + appClock.today());
        }
    }

    /**
     * Push alerting for TAT breaches (dashboard visibility already existed via
     * {@code TestResultRepository#countOverdue}/{@code overdueOnly} — this is the missing
     * proactive half). One notification per still-breached result, re-raised daily via the date in
     * its dedup key (not just once ever) so a result stuck for days keeps surfacing, not just on
     * the day it first crossed its due time. Routed to whichever role's queue the result is
     * actually sitting in (RESULT_VERIFY for an ENTERED result awaiting verification, RESULT_APPROVE
     * for a VERIFIED one awaiting approval) rather than a single generic audience.
     */
    private void sweepTatBreaches(Long orgId) {
        for (TestResult r : resultRepository.findOverdueUnresolved(orgId)) {
            String targetPermission = switch (r.getStatus()) {
                case VERIFIED -> "RESULT_APPROVE";
                case ENTERED -> "RESULT_VERIFY";
                default -> "RESULT_ENTER";
            };
            notificationService.publish(Notification.Type.TAT_BREACH, Notification.Severity.WARNING,
                    "TAT breached: " + r.getTestName(),
                    r.getPatient().getFullName() + " (" + r.getPatient().getMrn() + ") — "
                            + r.getTestCode() + " was due " + r.getDueAt() + ", still " + r.getStatus(),
                    "/results/" + r.getId(), targetPermission,
                    "tat:" + r.getId() + ":" + appClock.today());
        }
    }
}
