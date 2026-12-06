package np.com.lims.ird;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceItem;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.ird.dto.IrdDtos.Detail;
import np.com.lims.ird.entity.CreditNoteStatus;
import np.com.lims.ird.entity.IrdStatus;
import np.com.lims.ird.entity.IrdSubmission;
import np.com.lims.ird.entity.IrdSubmissionAttempt;
import np.com.lims.ird.gateway.IrdBillPayload;
import np.com.lims.ird.gateway.IrdCreditNotePayload;
import np.com.lims.ird.gateway.IrdGateway;
import np.com.lims.notification.NotificationService;
import np.com.lims.notification.entity.Notification;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * The two database halves of an IRD/CBMS filing, each in its own short transaction, with NO
 * gateway call in between inside either of them.
 *
 * <p>Why this exists: a filing used to run as one {@code @Transactional} method that loaded the
 * submission, called CBMS (10 s connect / 20 s read timeout) and then wrote the outcome — so for
 * up to 30 s per bill a database connection sat idle inside an open transaction, holding the
 * submission row's lock and, during a CBMS outage, exhausting the connection pool for every other
 * request (billing included, the very thing the IRD module promises never to block). The
 * unattended retry sweep made it worse by doing that for every failed bill in a single
 * transaction. Splitting the work into {@code prepare} → (gateway, outside any transaction) →
 * {@code record} means the connection is returned to the pool before the network call starts.
 *
 * <p>Each step is {@code REQUIRES_NEW} so it commits on its own regardless of what the caller is
 * doing — the orchestrating methods on {@link IrdSubmissionService} are deliberately NOT
 * transactional, and this must stay a separate bean so those calls go through the Spring proxy
 * (a self-call inside the service would silently ignore the annotation).
 *
 * <p>What the intermediate state means: once {@code prepare} commits, the submission is
 * {@link IrdStatus#PENDING} and its newest attempt row is {@code PREPARED} with the exact payload
 * about to be sent. If the process dies between the gateway call and {@code record}, that is the
 * forensic trail: the bill MAY have reached CBMS. {@code PENDING} is not re-submittable through
 * the UI (see {@link IrdStatus#canSubmit()}), so a human reconciles it against the IRD portal and
 * records it manually or cancels it — CBMS itself reports a re-send of an already-filed bill as
 * {@code DUPLICATE}, so even a mistaken second filing would be recorded as such rather than
 * double-counted.
 *
 * <p>Tenant safety: every load here is wrapped in {@link TenantGuard#owned} because the sweep
 * calls these steps from a scheduler thread where the Hibernate tenant filter is never enabled on
 * the session — the only thing scoping a row to its organization there is
 * {@code TenantContext} set per row by the caller, and this check makes a mismatch fail loudly
 * instead of filing one clinic's bill under another's credentials.
 */
@Component
public class IrdSubmissionTxSteps {

    private static final String MODULE = "IRD";

    private final IrdSubmissionRepository repository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final NotificationService notificationService;
    private final SequenceService sequenceService;

    public IrdSubmissionTxSteps(IrdSubmissionRepository repository,
                                LaboratoryProfileService laboratoryProfileService,
                                AuditService auditService,
                                ObjectMapper objectMapper,
                                NotificationService notificationService,
                                SequenceService sequenceService) {
        this.repository = repository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.notificationService = notificationService;
        this.sequenceService = sequenceService;
    }

    /**
     * Everything the orchestrator needs to make the gateway call and then record it, captured
     * BEFORE the call so no entity is touched while the connection is released. Ids, not
     * entities, because the record step runs in a different transaction (and, on a scheduler
     * thread, a different persistence context).
     */
    public record PreparedBill(Long submissionId, Long attemptId, IrdSubmissionAttempt.Action action,
                               String invoiceNumber, IrdBillPayload payload) {
    }

    public record PreparedCreditNote(Long submissionId, Long attemptId, IrdSubmissionAttempt.Action action,
                                     String invoiceNumber, IrdCreditNotePayload payload) {
    }

    // ----- bill: prepare ----------------------------------------------

    /** Step (a) for a bill addressed by its invoice, as the "Submit" button from an invoice does. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PreparedBill prepareBillByInvoice(Long invoiceId, IrdSubmissionAttempt.Action action) {
        IrdSubmission submission = TenantGuard.owned(repository.findByInvoiceId(invoiceId), IrdSubmission::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IRD submission for invoice", invoiceId));
        return prepareBill(submission, action);
    }

    /** Step (a) for a bill addressed by its submission id (retry button, auto-retry sweep). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PreparedBill prepareBill(Long submissionId, IrdSubmissionAttempt.Action action) {
        return prepareBill(load(submissionId), action);
    }

    private PreparedBill prepareBill(IrdSubmission submission, IrdSubmissionAttempt.Action action) {
        submission.assertCanSubmit();
        Invoice invoice = submission.getInvoice();
        if (invoice.getStatus() != InvoiceStatus.ISSUED) {
            throw ApiException.conflict("Only an issued invoice can be submitted to IRD");
        }

        IrdBillPayload payload = buildPayload(invoice);
        IrdSubmissionAttempt attempt = submission.beginAttempt(action, CurrentUser.username(), toJson(payload));
        // The attempt row is persisted by cascade at flush, and its IDENTITY id only exists after
        // that insert — flush now so the id can be handed to the record step, and so an insert
        // failure (e.g. a snapshot the JSON column rejects) surfaces here, before anything is sent.
        repository.flush();
        return new PreparedBill(submission.getId(), attempt.getId(), action, invoice.getInvoiceNumber(), payload);
    }

    // ----- bill: record -----------------------------------------------

    /**
     * Step (c): applies the gateway's answer to the attempt opened by {@link #prepareBill}. Every
     * status transition, audit action name and the FAILED notification are exactly what the
     * former single-transaction {@code attempt()} produced.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Detail recordBillResult(PreparedBill prepared, IrdGateway.Result result) {
        IrdSubmission submission = load(prepared.submissionId());
        IrdSubmissionAttempt attempt = attemptOf(submission, prepared.attemptId());

        // request_snapshot/response_snapshot are MySQL JSON columns, but a gateway's raw provider
        // response is arbitrary text (CBMS replies with a bare status code, not JSON, and can
        // reply with an empty body) — encode it as a JSON string so an empty/non-JSON response
        // never fails the insert with a JSON-cast error.
        String responseSnapshot = toJson(result.rawResponse());

        switch (result.status()) {
            case ACCEPTED -> submission.recordAccepted(attempt, result.providerReference(), responseSnapshot);
            case DUPLICATE -> submission.recordDuplicate(attempt, result.providerReference(), responseSnapshot);
            case REJECTED -> submission.recordFailure(attempt, true, result.errorCode(), result.errorMessage(),
                    responseSnapshot);
            case TRANSPORT_ERROR -> submission.recordFailure(attempt, false, result.errorCode(),
                    result.errorMessage(), null);
        }

        IrdSubmissionAttempt.Action action = prepared.action();
        auditService.record(MODULE, action.name(), "IrdSubmission", submission.getId(),
                "IRD " + action + " for invoice " + prepared.invoiceNumber() + " → " + submission.getStatus()
                        + (submission.getLastErrorMessage() == null ? "" : " (" + submission.getLastErrorMessage() + ")"),
                null, Detail.from(submission));

        if (submission.getStatus() == IrdStatus.FAILED) {
            notificationService.publish(Notification.Type.IRD_FAILED, Notification.Severity.WARNING,
                    "IRD submission failed",
                    "Invoice " + prepared.invoiceNumber() + " — " + submission.getLastErrorMessage(),
                    "/ird/" + submission.getId(), "IRD_SUBMISSION_READ",
                    "ird:" + submission.getId() + ":" + submission.getAttemptCount());
        }
        return Detail.from(submission);
    }

    // ----- credit note: prepare / record -------------------------------

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PreparedCreditNote prepareCreditNote(Long submissionId, IrdSubmissionAttempt.Action action) {
        IrdSubmission submission = load(submissionId);
        submission.assertCanSubmitCreditNote();
        Invoice invoice = submission.getInvoice();

        // The credit-note number comes from SequenceService (MANDATORY transaction) — this is the
        // transaction it needs, and the number is frozen into the payload snapshot before the send.
        IrdCreditNotePayload payload = buildCreditNotePayload(submission, invoice);
        IrdSubmissionAttempt attempt = submission.beginCreditNoteAttempt(action, CurrentUser.username(), toJson(payload));
        repository.flush();
        return new PreparedCreditNote(submission.getId(), attempt.getId(), action, invoice.getInvoiceNumber(), payload);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Detail recordCreditNoteResult(PreparedCreditNote prepared, IrdGateway.Result result) {
        IrdSubmission submission = load(prepared.submissionId());
        IrdSubmissionAttempt attempt = attemptOf(submission, prepared.attemptId());
        String responseSnapshot = toJson(result.rawResponse());

        switch (result.status()) {
            case ACCEPTED, DUPLICATE -> submission.recordCreditNoteFiled(attempt, prepared.payload().creditNoteNumber(),
                    result.providerReference(), responseSnapshot);
            case REJECTED -> submission.recordCreditNoteFailed(attempt, true, result.errorCode(), result.errorMessage(),
                    responseSnapshot);
            case TRANSPORT_ERROR -> submission.recordCreditNoteFailed(attempt, false, result.errorCode(),
                    result.errorMessage(), null);
        }

        auditService.record(MODULE, prepared.action().name(), "IrdSubmission", submission.getId(),
                "IRD credit note for invoice " + prepared.invoiceNumber() + " → " + submission.getCreditNoteStatus()
                        + (submission.getCreditNoteErrorMessage() == null ? "" : " (" + submission.getCreditNoteErrorMessage() + ")"),
                null, Detail.from(submission));

        if (submission.getCreditNoteStatus() == CreditNoteStatus.FAILED) {
            notificationService.publish(Notification.Type.IRD_FAILED, Notification.Severity.WARNING,
                    "IRD credit note failed",
                    "Invoice " + prepared.invoiceNumber() + " — " + submission.getCreditNoteErrorMessage(),
                    "/ird/" + submission.getId(), "IRD_SUBMISSION_READ",
                    "ird-credit-note:" + submission.getId() + ":" + submission.getAttemptCount());
        }
        return Detail.from(submission);
    }

    // ----- payload builders ---------------------------------------------

    private IrdCreditNotePayload buildCreditNotePayload(IrdSubmission submission, Invoice invoice) {
        LaboratoryProfile lab = laboratoryProfileService.require();
        String creditNoteNumber = submission.getCreditNoteNumber() != null
                ? submission.getCreditNoteNumber()
                : "CN-%s-%06d".formatted(invoice.getFiscalYear(),
                        sequenceService.nextOrCreate("IRD_CREDIT_NOTE:" + invoice.getFiscalYear()));
        return new IrdCreditNotePayload(
                invoice.getInvoiceNumber(),
                creditNoteNumber,
                Instant.now(),
                invoice.getCancelReason() == null ? "Invoice cancelled" : invoice.getCancelReason(),
                invoice.getFiscalYear(),
                lab.getName(),
                lab.getPanNumber(),
                invoice.getPatient().getFullName(),
                invoice.getBuyerPan(),
                invoice.getSubtotal(),
                invoice.getDiscountAmount(),
                invoice.getTaxableAmount(),
                invoice.getTaxAmount(),
                invoice.getTotalAmount());
    }

    private IrdBillPayload buildPayload(Invoice invoice) {
        LaboratoryProfile lab = laboratoryProfileService.require();
        return new IrdBillPayload(
                invoice.getInvoiceNumber(),
                invoice.getFiscalYear(),
                invoice.getIssuedAt(),
                lab.getName(),
                lab.getPanNumber(),
                invoice.getPatient().getFullName(),
                invoice.getBuyerPan(),
                invoice.getSubtotal(),
                invoice.getDiscountAmount(),
                invoice.getTaxableAmount(),
                invoice.getTaxAmount(),
                invoice.getTotalAmount(),
                invoice.getItems().stream()
                        .map(this::toLine)
                        .toList());
    }

    private IrdBillPayload.Line toLine(InvoiceItem item) {
        return new IrdBillPayload.Line(item.getTestName(), item.getQuantity(), item.getUnitPrice(), item.getLineTotal());
    }

    // ----- helpers --------------------------------------------------------

    private IrdSubmission load(Long id) {
        return TenantGuard.owned(repository.findDetailedById(id), IrdSubmission::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IRD submission", id));
    }

    private static IrdSubmissionAttempt attemptOf(IrdSubmission submission, Long attemptId) {
        return submission.getAttempts().stream()
                .filter(a -> attemptId != null && attemptId.equals(a.getId()))
                .findFirst()
                .orElseThrow(() -> ApiException.notFound("IRD submission attempt", attemptId));
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            return null;
        }
    }
}
