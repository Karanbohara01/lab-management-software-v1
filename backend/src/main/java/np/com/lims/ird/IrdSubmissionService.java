package np.com.lims.ird;

import np.com.lims.billing.entity.Invoice;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.ird.IrdSubmissionTxSteps.PreparedBill;
import np.com.lims.ird.IrdSubmissionTxSteps.PreparedCreditNote;
import np.com.lims.ird.dto.IrdDtos.ConfigResponse;
import np.com.lims.ird.dto.IrdDtos.Detail;
import np.com.lims.ird.dto.IrdDtos.ListItem;
import np.com.lims.ird.dto.IrdDtos.Summary;
import np.com.lims.ird.entity.IrdStatus;
import np.com.lims.ird.entity.IrdSubmission;
import np.com.lims.ird.entity.IrdSubmissionAttempt;
import np.com.lims.ird.gateway.IrdGateway;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * IRD/CBMS e-billing: tracks one submission per issued invoice and drives the explicit,
 * staff-triggered (or scheduled) filings.
 *
 * <p>The filing methods here ({@link #submitByInvoice}, {@link #retry}, {@link #submitCreditNote},
 * {@link #retryCreditNote} and the sweep) are deliberately NOT {@code @Transactional}: each is an
 * orchestrator of three steps — a committed "prepare" transaction, the CBMS HTTP call with no
 * transaction or database connection held, and a committed "record" transaction — with the two
 * database halves living on {@link IrdSubmissionTxSteps}. See that class for why the call must
 * not sit inside a transaction. Pure reads and the no-network actions (manual filing, cancel)
 * keep ordinary transactions.
 */
@Service
public class IrdSubmissionService {

    private static final String MODULE = "IRD";
    private static final Logger log = LoggerFactory.getLogger(IrdSubmissionService.class);

    /** Auto-retry sweep tuning — see {@link #autoRetrySweep()}. */
    private static final int MAX_AUTO_RETRY_ATTEMPTS = 5;
    private static final Duration AUTO_RETRY_BACKOFF = Duration.ofMinutes(5);
    private static final String AUTO_RETRY_LOCK = "ird-auto-retry";
    /**
     * Shorter than the 10-minute default cron period so a crashed run can never block the next
     * tick, yet long enough for a full sweep of slow (30 s timeout) gateway calls on a few rows.
     */
    private static final Duration AUTO_RETRY_LOCK_TTL = Duration.ofMinutes(9);

    private final IrdSubmissionRepository repository;
    private final IrdGateway gateway;
    private final IrdSubmissionTxSteps txSteps;
    private final AuditService auditService;
    private final SchedulerLock schedulerLock;

    public IrdSubmissionService(IrdSubmissionRepository repository,
                                IrdGateway gateway,
                                IrdSubmissionTxSteps txSteps,
                                AuditService auditService,
                                SchedulerLock schedulerLock) {
        this.repository = repository;
        this.gateway = gateway;
        this.txSteps = txSteps;
        this.auditService = auditService;
        this.schedulerLock = schedulerLock;
    }

    public ConfigResponse config() {
        return new ConfigResponse(
                gateway.isConfigured(),
                gateway.environment(),
                false,
                gateway.isConfigured()
                        ? "A gateway is configured. This does not by itself constitute official IRD registration."
                        : "IRD / CBMS e-billing is not configured. This system is not IRD-registered and transmits "
                        + "nothing. Bills can still be recorded as filed manually via the IRD portal.");
    }

    // ----- lifecycle hooks from billing ----------------------------

    @Transactional
    public void onInvoiceIssued(Invoice invoice) {
        if (!repository.existsByInvoiceId(invoice.getId())) {
            repository.save(IrdSubmission.trackFor(invoice));
        }
    }

    @Transactional
    public void onInvoiceCancelled(Invoice invoice) {
        // submission.cancel() itself decides what happens: a bill never successfully filed with
        // IRD is simply marked CANCELLED here; one that WAS filed (ACCEPTED/DUPLICATE) is instead
        // flagged CreditNoteStatus.NEEDED — filing the actual credit note is a separate, explicit
        // staff action (submitCreditNote/retryCreditNote below), never an automatic side effect
        // of cancelling an invoice, so a slow/failing IRD call can never block billing.
        repository.findByInvoiceId(invoice.getId())
                .ifPresent(submission -> submission.cancel("system", "Invoice was cancelled"));
    }

    /**
     * Unattended retry for bills whose last IRD submission failed purely because the gateway was
     * unreachable (no internet / CBMS down) — never for a bill IRD itself rejected, which needs a
     * human to fix data or credentials. Runs across every organization (there is no HTTP request
     * here to resolve a tenant from), so {@link TenantContext} is set explicitly per row before
     * acting on it — required both for {@link IrdSubmissionTxSteps}' tenant guard on the rows it
     * loads and for {@link np.com.lims.ird.gateway.CbmsIrdGateway} to resolve THAT organization's
     * own CBMS credentials rather than falling back to this deployment's shared ones.
     *
     * <p>Not transactional, on purpose: each row goes through the same prepare → gateway → record
     * flow as a manual retry, so every row commits independently, no connection is held during the
     * network call, and one row's failure (or one organization's missing credentials) cannot roll
     * back or abort the others. Wrapped in {@link SchedulerLock} because the duplicates this job
     * can produce are external — a second node running the same sweep would file the same bill
     * with the tax authority twice in the same minute.
     *
     * @return how many submissions were retried; {@code 0} when another run holds the lock
     */
    @Scheduled(cron = "${lims.ird.retry-cron:0 */10 * * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public int autoRetrySweep() {
        AtomicInteger retried = new AtomicInteger();
        boolean ran = schedulerLock.runExclusive(AUTO_RETRY_LOCK, AUTO_RETRY_LOCK_TTL, () -> retried.set(runAutoRetrySweep()));
        if (!ran) {
            log.info("IRD auto-retry sweep skipped: another run is in progress");
        }
        return retried.get();
    }

    private int runAutoRetrySweep() {
        // Snapshot ids first (one read-only query); the entities themselves are NOT carried into
        // the per-row work — each step reloads its own row inside its own transaction.
        List<Candidate> candidates = new ArrayList<>();
        for (IrdSubmission submission : repository.findByStatus(IrdStatus.FAILED)) {
            if (submission.isAutoRetryEligible(MAX_AUTO_RETRY_ATTEMPTS, AUTO_RETRY_BACKOFF)) {
                candidates.add(new Candidate(submission.getId(), submission.getOrganizationId(),
                        submission.getInvoice().getInvoiceNumber()));
            }
        }

        // The manual trigger (POST /ird/submissions/auto-retry-sweep) arrives on a request thread
        // that already has a tenant; put it back afterwards so the rest of that request is unaffected.
        Long previousTenant = TenantContext.get();
        int retried = 0;
        for (Candidate candidate : candidates) {
            TenantContext.set(candidate.organizationId());
            try {
                if (!gateway.isConfigured()) {
                    continue;
                }
                runBill(txSteps.prepareBill(candidate.submissionId(), IrdSubmissionAttempt.Action.RETRY));
                retried++;
            } catch (RuntimeException ex) {
                log.warn("IRD auto-retry errored for submission {} (invoice {}): {}",
                        candidate.submissionId(), candidate.invoiceNumber(), ex.toString());
            } finally {
                if (previousTenant != null) {
                    TenantContext.set(previousTenant);
                } else {
                    TenantContext.clear();
                }
            }
        }
        if (retried > 0) {
            log.info("IRD auto-retry sweep: retried {} previously-failed submission(s)", retried);
        }
        return retried;
    }

    private record Candidate(Long submissionId, Long organizationId, String invoiceNumber) {
    }

    // ----- queries ------------------------------------------------

    @Transactional(readOnly = true)
    public Page<ListItem> search(IrdStatus status, String query, Pageable pageable) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return repository.search(status, effectiveBranchId, normalized, pageable).map(ListItem::from);
    }

    @Transactional(readOnly = true)
    public Detail get(Long id) {
        return Detail.from(load(id));
    }

    @Transactional(readOnly = true)
    public Detail getByInvoice(Long invoiceId) {
        IrdSubmission submission = repository.findByInvoiceId(invoiceId)
                .orElseThrow(() -> ApiException.notFound("IRD submission for invoice", invoiceId));
        assertVisible(submission);
        return Detail.from(submission);
    }

    @Transactional(readOnly = true)
    public Summary summary() {
        Map<String, Long> counts = new TreeMap<>();
        for (IrdStatus status : IrdStatus.values()) {
            counts.put(status.name(), 0L);
        }
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        repository.countByStatus(effectiveBranchId).forEach(row -> counts.put(row.getStatus().name(), row.getCount()));
        return new Summary(counts);
    }

    // ----- actions ----------------------------------------------

    /** Not transactional — see class javadoc. */
    public Detail submitByInvoice(Long invoiceId) {
        return runBill(txSteps.prepareBillByInvoice(invoiceId, IrdSubmissionAttempt.Action.SUBMIT));
    }

    /** Not transactional — see class javadoc. */
    public Detail retry(Long id) {
        return runBill(txSteps.prepareBill(id, IrdSubmissionAttempt.Action.RETRY));
    }

    @Transactional
    public Detail markManual(Long id, String reference, String note) {
        IrdSubmission submission = load(id);
        submission.recordManual(CurrentUser.username(), reference.trim(), trimToNull(note));
        auditService.record(MODULE, "MANUAL", "IrdSubmission", id,
                "Recorded manual IRD filing for invoice " + submission.getInvoice().getInvoiceNumber()
                        + " (ref " + reference + ")", null, Detail.from(submission));
        return Detail.from(submission);
    }

    @Transactional
    public Detail cancel(Long id, String reason) {
        IrdSubmission submission = load(id);
        submission.cancel(CurrentUser.username(), reason.trim());
        auditService.record(MODULE, "CANCEL", "IrdSubmission", id,
                "Cancelled IRD submission for invoice " + submission.getInvoice().getInvoiceNumber(),
                null, Detail.from(submission));
        return Detail.from(submission);
    }

    /** Not transactional — see class javadoc. */
    public Detail submitCreditNote(Long id) {
        return runCreditNote(txSteps.prepareCreditNote(id, IrdSubmissionAttempt.Action.CREDIT_NOTE));
    }

    /** Not transactional — see class javadoc. */
    public Detail retryCreditNote(Long id) {
        return runCreditNote(txSteps.prepareCreditNote(id, IrdSubmissionAttempt.Action.CREDIT_NOTE_RETRY));
    }

    // ----- core: the non-transactional middle step ------------------

    /**
     * Step (b) + (c) for a bill: the gateway call with no transaction open, then the committed
     * record. A gateway that throws (DNS, TLS, timeout — anything but a well-formed reply) is
     * turned into a {@code TRANSPORT_ERROR} result rather than propagated, so the attempt row
     * opened in step (a) always gets closed out and the row lands in FAILED where the sweep can
     * pick it up, instead of staying PENDING with an orphaned PREPARED attempt.
     */
    private Detail runBill(PreparedBill prepared) {
        IrdGateway.Result result;
        try {
            result = gateway.submit(prepared.payload());
        } catch (RuntimeException ex) {
            log.error("IRD gateway threw while submitting invoice {}", prepared.invoiceNumber(), ex);
            result = IrdGateway.Result.transportError("GATEWAY_EXCEPTION", ex.getMessage());
        }
        return txSteps.recordBillResult(prepared, result);
    }

    private Detail runCreditNote(PreparedCreditNote prepared) {
        IrdGateway.Result result;
        try {
            result = gateway.submitCreditNote(prepared.payload());
        } catch (RuntimeException ex) {
            log.error("IRD gateway threw while filing credit note for invoice {}", prepared.invoiceNumber(), ex);
            result = IrdGateway.Result.transportError("GATEWAY_EXCEPTION", ex.getMessage());
        }
        return txSteps.recordCreditNoteResult(prepared, result);
    }

    private IrdSubmission load(Long id) {
        IrdSubmission loaded = repository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("IRD submission", id));
        assertVisible(loaded);
        return loaded;
    }

    private static void assertVisible(IrdSubmission submission) {
        Invoice inv = submission.getInvoice();
        np.com.lims.common.web.BranchScope.assertVisible(
                inv == null || inv.getOrder() == null || inv.getOrder().getBranch() == null
                        ? null : inv.getOrder().getBranch().getId(),
                "IRD submission", submission.getId());
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
