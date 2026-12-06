package np.com.lims.platform;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.ird.entity.IrdStatus;
import np.com.lims.ird.gateway.IrdGateway;
import np.com.lims.ird.gateway.IrdProperties;
import np.com.lims.platform.PlatformIrdTxSteps.PreparedBill;
import np.com.lims.platform.PlatformIrdTxSteps.PreparedCreditNote;
import np.com.lims.platform.dto.PlatformBillingDtos.InvoiceListItem;
import np.com.lims.platform.dto.PlatformBillingDtos.IrdConfigResponse;
import np.com.lims.platform.dto.PlatformBillingDtos.IrdSubmissionDetail;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.PlatformIrdSubmission;
import np.com.lims.platform.entity.SubscriptionInvoice;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;

/**
 * Files a {@link SubscriptionInvoice} — what THIS deployment charges a clinic for its own plan —
 * with IRD/CBMS, reusing the exact same {@link IrdGateway} port that {@code IrdSubmissionService}
 * uses for a clinic's own patient invoices. The gateway is payload-driven with no knowledge of
 * which kind of invoice it's filing, so no new gateway/credential plumbing is needed here — only a
 * payload builder and a lean tracking row ({@link PlatformIrdSubmission}).
 *
 * <p>Never sets {@code TenantContext}: these are platform-admin-only operations with no
 * organization in scope, so {@code CbmsIrdGateway.resolve()} naturally falls back to this
 * deployment's own shared CBMS credentials ({@link IrdProperties}) — exactly right, since a
 * subscription invoice is this deployment's own sale, not any clinic's.
 *
 * <p>The filing methods ({@link #submit}, {@link #retry}, {@link #submitCreditNote},
 * {@link #retryCreditNote} and the sweep) are deliberately NOT {@code @Transactional}: each
 * orchestrates three steps — a committed "prepare" transaction, the CBMS HTTP call with no
 * transaction or connection held, and a committed "record" transaction — with the two database
 * halves on {@link PlatformIrdTxSteps}. See that class for why the call must not sit inside a
 * transaction. Pure reads and the no-network actions (manual filing, cancel) keep ordinary
 * transactions.
 */
@Service
public class PlatformIrdSubmissionService {

    private static final String MODULE = "PLATFORM_IRD";
    private static final Logger log = LoggerFactory.getLogger(PlatformIrdSubmissionService.class);

    /** Auto-retry sweep tuning — same shape as IrdSubmissionService's identical constants. */
    private static final int MAX_AUTO_RETRY_ATTEMPTS = 5;
    private static final Duration AUTO_RETRY_BACKOFF = Duration.ofMinutes(5);
    private static final String AUTO_RETRY_LOCK = "platform-ird-retry";
    /**
     * Shorter than the 10-minute default cron period so a crashed run can never block the next
     * tick, yet long enough for a full sweep of slow (30 s timeout) gateway calls on a few rows.
     */
    private static final Duration AUTO_RETRY_LOCK_TTL = Duration.ofMinutes(9);

    private final PlatformIrdSubmissionRepository repository;
    private final SubscriptionInvoiceRepository invoiceRepository;
    private final OrganizationRepository organizationRepository;
    private final IrdGateway gateway;
    private final PlatformIrdTxSteps txSteps;
    private final AuditService auditService;
    private final SchedulerLock schedulerLock;

    public PlatformIrdSubmissionService(PlatformIrdSubmissionRepository repository,
                                        SubscriptionInvoiceRepository invoiceRepository,
                                        OrganizationRepository organizationRepository,
                                        IrdGateway gateway,
                                        PlatformIrdTxSteps txSteps,
                                        AuditService auditService,
                                        SchedulerLock schedulerLock) {
        this.repository = repository;
        this.invoiceRepository = invoiceRepository;
        this.organizationRepository = organizationRepository;
        this.gateway = gateway;
        this.txSteps = txSteps;
        this.auditService = auditService;
        this.schedulerLock = schedulerLock;
    }

    public IrdConfigResponse config() {
        return new IrdConfigResponse(gateway.isConfigured(), gateway.environment(),
                gateway.isConfigured()
                        ? "A gateway is configured for this deployment's own CBMS account."
                        : "IRD / CBMS e-billing is not configured for this deployment. Subscription "
                        + "invoices can still be recorded as filed manually via the IRD portal.");
    }

    /** Called right after a new subscription invoice is issued — creates the tracking row only, never transmits anything. */
    @Transactional
    public void onSubscriptionInvoiceIssued(SubscriptionInvoice invoice) {
        if (repository.findBySubscriptionInvoiceId(invoice.getId()).isEmpty()) {
            repository.save(PlatformIrdSubmission.trackFor(invoice));
        }
    }

    /**
     * Runs every 10 minutes, unattended. Only ever retries a submission whose last failure never
     * reached CBMS (a network/timeout/gateway-misconfiguration problem this server can recover
     * from on its own) — never one IRD itself rejected, which needs a human to fix data or
     * credentials. Caps total attempts and enforces a minimum backoff so a prolonged outage
     * produces occasional retries, not a tight retry storm every sweep tick.
     *
     * <p>Not transactional, on purpose: each row goes through the same prepare → gateway →
     * record flow as a manual retry, so every row commits independently and no connection is
     * held during the network call. Wrapped in {@link SchedulerLock} because the duplicates this
     * job can produce are external — a second node running the same sweep would file the same
     * subscription invoice with the tax authority twice in the same minute.
     *
     * @return how many submissions were retried; {@code 0} when another run holds the lock
     */
    @Scheduled(cron = "${lims.ird.retry-cron:0 */10 * * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public int autoRetrySweep() {
        AtomicInteger retried = new AtomicInteger();
        boolean ran = schedulerLock.runExclusive(AUTO_RETRY_LOCK, AUTO_RETRY_LOCK_TTL, () -> retried.set(runAutoRetrySweep()));
        if (!ran) {
            log.info("Platform IRD auto-retry sweep skipped: another run is in progress");
        }
        return retried.get();
    }

    private int runAutoRetrySweep() {
        if (!gateway.isConfigured()) {
            return 0;
        }
        // Snapshot ids first; the entities are NOT carried into the per-row work — each step
        // reloads its own row inside its own transaction. findAllFiltered JOIN FETCHes the
        // invoice, so reading its number here needs no open session.
        List<Candidate> candidates = new ArrayList<>();
        for (PlatformIrdSubmission submission : repository.findAllFiltered(IrdStatus.FAILED)) {
            if (submission.isAutoRetryEligible(MAX_AUTO_RETRY_ATTEMPTS, AUTO_RETRY_BACKOFF, submission.getUpdatedAt())) {
                candidates.add(new Candidate(submission.getId(), submission.getSubscriptionInvoice().invoiceNumber()));
            }
        }

        int retried = 0;
        for (Candidate candidate : candidates) {
            try {
                runBill(txSteps.prepareBill(candidate.submissionId()));
                retried++;
            } catch (RuntimeException ex) {
                log.warn("Platform IRD auto-retry errored for submission {} (invoice {}): {}",
                        candidate.submissionId(), candidate.invoiceNumber(), ex.toString());
            }
        }
        if (retried > 0) {
            log.info("Platform IRD auto-retry sweep: retried {} previously-failed submission(s)", retried);
        }
        return retried;
    }

    private record Candidate(Long submissionId, String invoiceNumber) {
    }

    // ----- queries ------------------------------------------------

    @Transactional(readOnly = true)
    public Page<InvoiceListItem> list(IrdStatus irdStatus, Long organizationId, Pageable pageable) {
        List<SubscriptionInvoice> all = organizationId != null
                ? invoiceRepository.findByOrganizationIdOrderByPeriodStartDesc(organizationId, Pageable.unpaged()).getContent()
                : invoiceRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt"));

        Map<Long, String> orgNames = organizationRepository.findAllById(
                        all.stream().map(SubscriptionInvoice::getOrganizationId).distinct().toList())
                .stream().collect(Collectors.toMap(Organization::getId, Organization::getName));
        Map<Long, PlatformIrdSubmission> submissions = repository.findAllFiltered(null).stream()
                .collect(Collectors.toMap(s -> s.getSubscriptionInvoice().getId(), s -> s));

        List<InvoiceListItem> items = all.stream()
                .map(inv -> InvoiceListItem.from(inv, orgNames.get(inv.getOrganizationId()), submissions.get(inv.getId())))
                .filter(item -> irdStatus == null || item.irdStatus() == irdStatus)
                .toList();

        int start = (int) pageable.getOffset();
        if (start >= items.size()) {
            return new PageImpl<>(List.of(), pageable, items.size());
        }
        int end = Math.min(start + pageable.getPageSize(), items.size());
        return new PageImpl<>(items.subList(start, end), pageable, items.size());
    }

    @Transactional(readOnly = true)
    public IrdSubmissionDetail get(Long id) {
        return txSteps.detailOf(load(id));
    }

    @Transactional(readOnly = true)
    public IrdSubmissionDetail getByInvoice(Long invoiceId) {
        PlatformIrdSubmission s = repository.findBySubscriptionInvoiceId(invoiceId)
                .orElseThrow(() -> ApiException.notFound("IRD submission for subscription invoice", invoiceId));
        return txSteps.detailOf(s);
    }

    // ----- actions ------------------------------------------------

    /** Not transactional — see class javadoc. */
    public IrdSubmissionDetail submit(Long id) {
        return runBill(txSteps.prepareBill(id));
    }

    /** Not transactional — see class javadoc. */
    public IrdSubmissionDetail retry(Long id) {
        return runBill(txSteps.prepareBill(id));
    }

    @Transactional
    public IrdSubmissionDetail markManual(Long id, String reference, String note) {
        PlatformIrdSubmission submission = load(id);
        submission.recordManual(CurrentUser.username(), reference.trim(), trimToNull(note));
        auditService.record(MODULE, "MANUAL", "PlatformIrdSubmission", id,
                "Recorded manual IRD filing for subscription invoice "
                        + submission.getSubscriptionInvoice().invoiceNumber() + " (ref " + reference + ")",
                null, txSteps.detailOf(submission));
        return txSteps.detailOf(submission);
    }

    /**
     * Cancel a not-yet-paid subscription invoice — e.g. issued in error, or a negotiated waiver.
     * If it was never filed with IRD, the tracking row is simply marked cancelled; if it WAS
     * filed (ACCEPTED/DUPLICATE), a credit note is flagged as needed instead — filing it is a
     * separate, explicit action ({@link #submitCreditNote}), never automatic here.
     */
    @Transactional
    public IrdSubmissionDetail cancelInvoice(Long invoiceId, String reason) {
        SubscriptionInvoice invoice = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> ApiException.notFound("Subscription invoice", invoiceId));
        invoice.assertCanCancel();
        invoice.cancel(reason.trim());
        invoiceRepository.save(invoice);

        PlatformIrdSubmission submission = repository.findBySubscriptionInvoiceId(invoiceId)
                .orElseThrow(() -> ApiException.notFound("IRD submission for subscription invoice", invoiceId));
        submission.cancel();

        auditService.record(MODULE, "CANCEL_INVOICE", "SubscriptionInvoice", invoiceId,
                "Cancelled subscription invoice " + invoice.invoiceNumber() + " — " + reason
                        + (submission.getCreditNoteStatus().name().equals("NEEDED") ? " (credit note now needed)" : ""),
                null, txSteps.detailOf(submission));
        return txSteps.detailOf(submission);
    }

    /** Not transactional — see class javadoc. */
    public IrdSubmissionDetail submitCreditNote(Long id) {
        return runCreditNote(txSteps.prepareCreditNote(id));
    }

    /** Not transactional — see class javadoc. */
    public IrdSubmissionDetail retryCreditNote(Long id) {
        return runCreditNote(txSteps.prepareCreditNote(id));
    }

    @Transactional
    public IrdSubmissionDetail markCreditNoteManual(Long id, String reference, String note) {
        PlatformIrdSubmission submission = load(id);
        submission.recordCreditNoteManual(reference.trim(), trimToNull(note));
        auditService.record(MODULE, "CREDIT_NOTE_MANUAL", "PlatformIrdSubmission", id,
                "Recorded manual credit note filing for subscription invoice "
                        + submission.getSubscriptionInvoice().invoiceNumber() + " (ref " + reference + ")",
                null, txSteps.detailOf(submission));
        return txSteps.detailOf(submission);
    }

    // ----- the three-step orchestration ----------------------------

    /** Step (b): the network call, with no transaction and no pooled connection held. */
    private IrdSubmissionDetail runBill(PreparedBill prepared) {
        IrdGateway.Result result;
        try {
            result = gateway.submit(prepared.payload());
        } catch (RuntimeException ex) {
            log.error("IRD gateway threw while submitting subscription invoice {}", prepared.invoiceNumber(), ex);
            result = IrdGateway.Result.transportError("GATEWAY_EXCEPTION", ex.getMessage());
        }
        return txSteps.recordBillResult(prepared, result);
    }

    private IrdSubmissionDetail runCreditNote(PreparedCreditNote prepared) {
        IrdGateway.Result result;
        try {
            result = gateway.submitCreditNote(prepared.payload());
        } catch (RuntimeException ex) {
            log.error("IRD gateway threw while filing credit note for subscription invoice {}", prepared.invoiceNumber(), ex);
            result = IrdGateway.Result.transportError("GATEWAY_EXCEPTION", ex.getMessage());
        }
        return txSteps.recordCreditNoteResult(prepared, result);
    }

    private PlatformIrdSubmission load(Long id) {
        return repository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("IRD submission", id));
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
