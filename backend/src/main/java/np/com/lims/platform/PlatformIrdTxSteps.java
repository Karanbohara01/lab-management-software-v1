package np.com.lims.platform;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.time.AppClock;
import np.com.lims.ird.gateway.IrdBillPayload;
import np.com.lims.ird.gateway.IrdCreditNotePayload;
import np.com.lims.ird.gateway.IrdGateway;
import np.com.lims.ird.gateway.IrdProperties;
import np.com.lims.platform.dto.PlatformBillingDtos.IrdSubmissionDetail;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.PlatformIrdSubmission;
import np.com.lims.platform.entity.SubscriptionInvoice;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

/**
 * The two database halves of filing a {@link SubscriptionInvoice} with IRD/CBMS, each in its own
 * short transaction, with NO gateway call inside either — the platform-side twin of
 * {@code np.com.lims.ird.IrdSubmissionTxSteps}, kept separate because the row model differs
 * (no child attempts table, see {@link PlatformIrdSubmission}).
 *
 * <p>Why this exists: {@code PlatformIrdSubmissionService} used to file inside one
 * {@code @Transactional} method — load the row, call CBMS (up to 30 s of connect+read timeout),
 * write the outcome — so a pooled connection sat idle inside an open transaction for the whole
 * network call, and the unattended retry sweep did that for every failed invoice in a single
 * transaction. During a CBMS outage that is a connection-pool drain that stalls unrelated
 * requests. Splitting into {@code prepare} → (gateway, no transaction) → {@code record} returns
 * the connection before the network call starts, and makes every row commit independently.
 *
 * <p>Each step is {@code REQUIRES_NEW} so it commits on its own regardless of the caller, and
 * this must stay a separate bean so the orchestrator's calls go through the Spring proxy (a
 * self-call inside the service would silently ignore the annotation).
 *
 * <p>Intermediate state: once {@code prepare} commits, the submission is PENDING with the exact
 * payload about to be sent in {@code request_snapshot}. If the process dies between the gateway
 * call and {@code record}, the invoice MAY have reached CBMS; PENDING is not re-submittable from
 * the UI, so a platform admin reconciles it against the IRD portal and records it manually
 * (CBMS answers a re-send of an already-filed bill with DUPLICATE, so even a mistaken second
 * filing is recorded as such rather than double-counted).
 *
 * <p>Never sets or requires {@code TenantContext}: these rows belong to the platform operator,
 * not any clinic, and the gateway must resolve this deployment's own CBMS credentials.
 */
@Component
public class PlatformIrdTxSteps {

    private static final String MODULE = "PLATFORM_IRD";

    private final PlatformIrdSubmissionRepository repository;
    private final OrganizationRepository organizationRepository;
    private final IrdProperties irdProperties;
    private final PlatformIrdCredentialsService credentialsService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final AppClock appClock;

    public PlatformIrdTxSteps(PlatformIrdSubmissionRepository repository,
                              OrganizationRepository organizationRepository,
                              IrdProperties irdProperties,
                              PlatformIrdCredentialsService credentialsService,
                              SequenceService sequenceService,
                              AuditService auditService,
                              ObjectMapper objectMapper,
                              AppClock appClock) {
        this.repository = repository;
        this.organizationRepository = organizationRepository;
        this.irdProperties = irdProperties;
        this.credentialsService = credentialsService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.appClock = appClock;
    }

    /**
     * What the orchestrator needs to make the gateway call and then record it, captured BEFORE
     * the call. Ids and the frozen payload, never entities: the record step runs in a different
     * transaction and, on the scheduler thread, a different persistence context.
     */
    public record PreparedBill(Long submissionId, String invoiceNumber, IrdBillPayload payload) {
    }

    public record PreparedCreditNote(Long submissionId, String invoiceNumber, IrdCreditNotePayload payload) {
    }

    // ----- bill -----------------------------------------------------------

    /** Step (a): validates, freezes the payload and opens the attempt — then commits before any network call. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PreparedBill prepareBill(Long submissionId) {
        PlatformIrdSubmission submission = load(submissionId);
        submission.assertCanSubmit();
        SubscriptionInvoice invoice = submission.getSubscriptionInvoice();
        Organization org = organizationOf(invoice);

        IrdBillPayload payload = buildPayload(invoice, org);
        submission.beginAttempt(toJson(payload));
        return new PreparedBill(submission.getId(), invoice.invoiceNumber(), payload);
    }

    /**
     * Step (c): applies the gateway's answer to the attempt opened by {@link #prepareBill}. The
     * status transitions and audit action are exactly what the former single-transaction
     * {@code attempt()} produced.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public IrdSubmissionDetail recordBillResult(PreparedBill prepared, IrdGateway.Result result) {
        PlatformIrdSubmission submission = load(prepared.submissionId());

        // response_snapshot is a MySQL JSON column but a provider's raw reply is arbitrary text
        // (CBMS replies with a bare status code, possibly an empty body) — encode it as a JSON
        // string so a non-JSON reply never fails the write with a JSON-cast error.
        String responseSnapshot = toJson(result.rawResponse());
        switch (result.status()) {
            case ACCEPTED -> submission.recordAccepted(result.providerReference(), responseSnapshot);
            case DUPLICATE -> submission.recordDuplicate(result.providerReference(), responseSnapshot);
            case REJECTED -> submission.recordFailure(true, result.errorCode(), result.errorMessage(), responseSnapshot);
            case TRANSPORT_ERROR -> submission.recordFailure(false, result.errorCode(), result.errorMessage(), null);
        }

        IrdSubmissionDetail detail = detailOf(submission);
        auditService.record(MODULE, "SUBMIT", "PlatformIrdSubmission", submission.getId(),
                "IRD submit for subscription invoice " + prepared.invoiceNumber() + " → " + submission.getStatus()
                        + (submission.getLastErrorMessage() == null ? "" : " (" + submission.getLastErrorMessage() + ")"),
                null, detail);
        return detail;
    }

    // ----- credit note ------------------------------------------------------

    /**
     * Step (a) for a credit note. The credit-note number is minted here, inside this committed
     * transaction (SequenceService is MANDATORY), and frozen into the payload before the send so
     * a retry after a transport failure re-sends the SAME number — CBMS then reports DUPLICATE
     * rather than registering a second credit note.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PreparedCreditNote prepareCreditNote(Long submissionId) {
        PlatformIrdSubmission submission = load(submissionId);
        submission.assertCanSubmitCreditNote();
        SubscriptionInvoice invoice = submission.getSubscriptionInvoice();
        Organization org = organizationOf(invoice);

        // Global, not tenant-scoped, on purpose: this is the PLATFORM's own credit-note series.
        // The tenant-scoped nextOrCreate would silently fork the series by whichever tenant the
        // calling platform admin's request happened to carry (and the scheduler carries none).
        String creditNoteNumber = submission.getCreditNoteNumber() != null
                ? submission.getCreditNoteNumber()
                : "SUBCN-%s-%06d".formatted(fiscalYearOf(invoice),
                        sequenceService.nextOrCreateGlobal("PLATFORM_IRD_CREDIT_NOTE:" + fiscalYearOf(invoice)));

        IrdCreditNotePayload payload = buildCreditNotePayload(invoice, org, creditNoteNumber);
        submission.beginCreditNoteAttempt();
        return new PreparedCreditNote(submission.getId(), invoice.invoiceNumber(), payload);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public IrdSubmissionDetail recordCreditNoteResult(PreparedCreditNote prepared, IrdGateway.Result result) {
        PlatformIrdSubmission submission = load(prepared.submissionId());
        switch (result.status()) {
            case ACCEPTED, DUPLICATE -> submission.recordCreditNoteFiled(prepared.payload().creditNoteNumber(),
                    result.providerReference());
            case REJECTED, TRANSPORT_ERROR -> submission.recordCreditNoteFailed(result.errorCode(), result.errorMessage());
        }

        IrdSubmissionDetail detail = detailOf(submission);
        auditService.record(MODULE, "CREDIT_NOTE", "PlatformIrdSubmission", submission.getId(),
                "IRD credit note for subscription invoice " + prepared.invoiceNumber() + " → "
                        + submission.getCreditNoteStatus()
                        + (submission.getCreditNoteErrorMessage() == null ? "" : " (" + submission.getCreditNoteErrorMessage() + ")"),
                null, detail);
        return detail;
    }

    // ----- payload builders -------------------------------------------------

    private IrdBillPayload buildPayload(SubscriptionInvoice invoice, Organization org) {
        // Display-only fields (see CbmsIrdGateway.resolve(): the transmitted seller_pan always
        // comes from whichever credential tier is active, not from this payload) — prefer the
        // platform-admin-configured dashboard credentials, falling back to static config.
        var platformCreds = credentialsService.get();
        String sellerName = StringUtils.hasText(platformCreds.sellerName()) ? platformCreds.sellerName()
                : StringUtils.hasText(irdProperties.sellerName()) ? irdProperties.sellerName() : "LabOS";
        String sellerPan = StringUtils.hasText(platformCreds.sellerPan()) ? platformCreds.sellerPan()
                : irdProperties.sellerPan();
        return new IrdBillPayload(
                invoice.invoiceNumber(),
                fiscalYearOf(invoice),
                invoice.getPeriodStart(),
                sellerName,
                sellerPan,
                org.getName(),
                org.getPan(),
                invoice.getTotalAmount(),
                BigDecimal.ZERO,
                invoice.getTaxableAmount(),
                invoice.getTaxAmount(),
                invoice.getTotalAmount(),
                List.of(new IrdBillPayload.Line(invoice.getPlanName() + " subscription (" + invoice.invoiceNumber() + ")",
                        1, invoice.getTotalAmount(), invoice.getTotalAmount())));
    }

    private IrdCreditNotePayload buildCreditNotePayload(SubscriptionInvoice invoice, Organization org, String creditNoteNumber) {
        var platformCreds = credentialsService.get();
        String sellerName = StringUtils.hasText(platformCreds.sellerName()) ? platformCreds.sellerName()
                : StringUtils.hasText(irdProperties.sellerName()) ? irdProperties.sellerName() : "LabOS";
        String sellerPan = StringUtils.hasText(platformCreds.sellerPan()) ? platformCreds.sellerPan() : irdProperties.sellerPan();
        return new IrdCreditNotePayload(
                invoice.invoiceNumber(),
                creditNoteNumber,
                appClock.instant(),
                invoice.getCancelReason() == null ? "Subscription invoice cancelled" : invoice.getCancelReason(),
                fiscalYearOf(invoice),
                sellerName,
                sellerPan,
                org.getName(),
                org.getPan(),
                invoice.getTotalAmount(),
                BigDecimal.ZERO,
                invoice.getTaxableAmount(),
                invoice.getTaxAmount(),
                invoice.getTotalAmount());
    }

    /**
     * Nepal's fiscal year runs mid-Shrawan (~mid-July) to mid-Shrawan. Rather than hand-roll an
     * AD->BS year offset (the exact mistake this codebase's own IRD work explicitly avoided — see
     * {@code CbmsIrdGateway}'s javadoc — since a wrong guess puts a wrong fiscal year on a real
     * government filing), this converts the invoice period start through the same verified
     * {@link np.com.lims.common.calendar.BikramSambatCalendar} the gateway uses for the invoice
     * date, then derives the "YYYY.YYY" label from the real BS year (fiscal year N runs from BS
     * month 4 of year N to month 3 of year N+1; a date in months 1-3 belongs to the fiscal year
     * that started the previous BS year).
     */
    static String fiscalYearOf(SubscriptionInvoice invoice) {
        var bs = np.com.lims.common.calendar.BikramSambatCalendar.toBs(
                invoice.getPeriodStart().atZone(ZoneId.of("Asia/Kathmandu")).toLocalDate());
        int fiscalStartYear = bs.month() >= 4 ? bs.year() : bs.year() - 1;
        return fiscalStartYear + "." + ((fiscalStartYear + 1) % 1000);
    }

    // ----- helpers ------------------------------------------------------------

    /** Shared with the service so a detail rendered inside and outside a step is the same shape. */
    IrdSubmissionDetail detailOf(PlatformIrdSubmission s) {
        Organization org = organizationRepository.findById(s.getSubscriptionInvoice().getOrganizationId()).orElse(null);
        return IrdSubmissionDetail.from(s, org == null ? null : org.getName());
    }

    private Organization organizationOf(SubscriptionInvoice invoice) {
        return organizationRepository.findById(invoice.getOrganizationId())
                .orElseThrow(() -> ApiException.notFound("Organization", invoice.getOrganizationId()));
    }

    private PlatformIrdSubmission load(Long id) {
        return repository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("IRD submission", id));
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            return null;
        }
    }
}
