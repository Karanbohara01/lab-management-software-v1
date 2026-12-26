package np.com.lims.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.Payment;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.payment.dto.PaymentGatewayDtos.OnlinePaymentDto;
import np.com.lims.payment.entity.OnlinePayment;
import np.com.lims.payment.entity.OnlinePaymentStatus;
import np.com.lims.payment.entity.PaymentProvider;
import np.com.lims.payment.entity.VatRefundReportStatus;
import np.com.lims.payment.gateway.PaymentGateway;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

/**
 * The database halves of {@link OnlinePaymentService#verify}, each in its own short transaction,
 * with the two gateway HTTP calls (status lookup, then the Anusuchi-8 VAT-refund report) made by
 * the service BETWEEN them with no transaction and no connection held.
 *
 * <p>Why: verify used to be one {@code @Transactional} method that loaded the payment, called the
 * gateway (seconds, or a full timeout when eSewa/Khalti are slow), recorded the money, then made a
 * SECOND network call for the VAT report — all while holding a pooled connection and the row locks
 * on the online payment, the invoice and its payments. During a gateway outage a handful of
 * patients returning from checkout at once was enough to drain the pool for every other request.
 *
 * <p>Idempotency without a new status: {@link OnlinePaymentStatus} has no "verifying" value, so
 * the browser redirect being delivered twice (double-click, a refresh of the return page, two tabs)
 * can run two verifications concurrently. A sequential repeat is rejected in {@link #prepare} as
 * before ({@code assertCanVerify}). A truly concurrent one is handled in {@link #recordVerification}:
 * the row is re-read with {@code SELECT ... FOR UPDATE} ({@link EntityManager#refresh} with
 * {@link LockModeType#PESSIMISTIC_WRITE}), which blocks the second recorder until the first has
 * committed and then shows it the fresh VERIFIED/FAILED state, so it returns the existing outcome
 * instead of calling {@code Invoice.recordPayment} a second time. The refresh matters beyond the
 * lock: with open-in-view the record step runs on the same persistence context as the prepare
 * step, so a plain reload would hand back the cached INITIATED instance even after another request
 * had committed VERIFIED. The invoice is refreshed too so the balance check in
 * {@code recordPayment} sees any cashier payment taken during the gateway call; its
 * {@code @Version} column would otherwise fail the commit with a stale write.
 */
@Component
public class OnlinePaymentTxSteps {

    private static final String MODULE = "ONLINE_PAYMENT";
    private static final Logger log = LoggerFactory.getLogger(OnlinePaymentTxSteps.class);

    private final OnlinePaymentRepository repository;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final EntityManager entityManager;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    public OnlinePaymentTxSteps(OnlinePaymentRepository repository,
                                AuditService auditService,
                                ObjectMapper objectMapper,
                                EntityManager entityManager) {
        this.repository = repository;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.entityManager = entityManager;
    }

    /** What the gateway lookup needs, captured before any network call so no entity is in play during it. */
    public record PreparedVerification(Long onlinePaymentId, PaymentProvider provider, String lookupId, BigDecimal amount) {
    }

    /**
     * Outcome of the record step. {@code vatRefund} is non-null only when THIS call recorded the
     * payment — the one case where the Anusuchi-8 report must follow; a failed verification or an
     * already-recorded payment carries {@code null} and the service stops there.
     */
    public record Recorded(OnlinePaymentDto dto, PendingVatRefund vatRefund) {
    }

    /** The VAT-refund report to send, pre-computed inside the record transaction while the invoice was loaded. */
    public record PendingVatRefund(PaymentGateway.VatRefundPayload payload, BigDecimal vatShare, BigDecimal refundAmount) {
    }

    /** Step (a): validate the payment can be verified and capture the gateway lookup parameters. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public PreparedVerification prepare(Long onlinePaymentId) {
        OnlinePayment onlinePayment = load(onlinePaymentId);
        onlinePayment.assertCanVerify();
        // Khalti's lookup call takes the pidx it handed back at initiate time, not our own
        // transaction_uuid — see OnlinePaymentService.initiate.
        String lookupId = onlinePayment.getProvider() == PaymentProvider.KHALTI && onlinePayment.getProviderReference() != null
                ? onlinePayment.getProviderReference()
                : onlinePayment.getTransactionUuid();
        return new PreparedVerification(onlinePayment.getId(), onlinePayment.getProvider(), lookupId, onlinePayment.getAmount());
    }

    /**
     * Step (c): records the gateway's verdict. On success this is the ONLY place a verified online
     * payment turns into money on the invoice, through the same {@link Invoice#recordPayment} a
     * cashier's manual entry uses.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Recorded recordVerification(PreparedVerification prepared, PaymentGateway.VerifyResult result) {
        OnlinePayment onlinePayment = load(prepared.onlinePaymentId());
        entityManager.refresh(onlinePayment, LockModeType.PESSIMISTIC_WRITE);
        if (onlinePayment.getStatus() != OnlinePaymentStatus.INITIATED) {
            // A concurrent verification of the same payment got here first and has committed —
            // its outcome stands; recording again would double-count the money.
            log.info("Online payment {} was already {} by a concurrent verification; not recording again",
                    onlinePayment.getId(), onlinePayment.getStatus());
            return new Recorded(OnlinePaymentDto.from(onlinePayment), null);
        }

        if (!result.verified()) {
            onlinePayment.markFailed(result.errorMessage(), toJson(result.rawResponse()));
            auditService.record(MODULE, "VERIFY_FAILED", "OnlinePayment", onlinePayment.getId(),
                    onlinePayment.getProvider() + " payment NOT verified: " + result.errorMessage(), null, null);
            return new Recorded(OnlinePaymentDto.from(onlinePayment), null);
        }

        Invoice invoice = onlinePayment.getInvoice();
        entityManager.refresh(invoice);
        String reference = onlinePayment.getProvider() + " "
                + (result.providerReference() != null ? result.providerReference() : prepared.lookupId());
        Payment payment = invoice.recordPayment(onlinePayment.getAmount(), PaymentMethod.DIGITAL_WALLET,
                reference, "Paid online via " + onlinePayment.getProvider(), "system:" + onlinePayment.getProvider());
        onlinePayment.markVerified(result.providerReference(), payment, toJson(result.rawResponse()));
        if (accountingBridgeService != null) {
            accountingBridgeService.onPaymentReceived(invoice, onlinePayment.getAmount(), PaymentMethod.DIGITAL_WALLET);
        }
        auditService.record(MODULE, "VERIFIED", "OnlinePayment", onlinePayment.getId(),
                onlinePayment.getProvider() + " payment verified for invoice " + invoice.getInvoiceNumber()
                        + ", amount " + onlinePayment.getAmount(), null, null);

        return new Recorded(OnlinePaymentDto.from(onlinePayment), vatRefundFor(onlinePayment, invoice));
    }

    /**
     * दफा ६(त) / Anusuchi-8: the refund amount is this payment's proportional share of the
     * invoice's total VAT (a partial payment only reports VAT on the portion actually paid
     * electronically), and the customer is credited 10% of that share.
     */
    private static PendingVatRefund vatRefundFor(OnlinePayment onlinePayment, Invoice invoice) {
        BigDecimal invoiceTotal = invoice.getTotalAmount();
        BigDecimal vatShare = invoiceTotal == null || invoiceTotal.signum() <= 0
                ? BigDecimal.ZERO
                : invoice.getTaxAmount().multiply(onlinePayment.getAmount())
                        .divide(invoiceTotal, 2, RoundingMode.HALF_UP);
        BigDecimal refundAmount = vatShare.multiply(BigDecimal.valueOf(0.10)).setScale(2, RoundingMode.HALF_UP);
        PaymentGateway.VatRefundPayload payload = new PaymentGateway.VatRefundPayload(
                invoice.getBuyerPan(), invoice.getInvoiceNumber(), Instant.now(),
                invoiceTotal, vatShare, refundAmount,
                invoice.getPatient().getMrn(), onlinePayment.getTransactionUuid());
        return new PendingVatRefund(payload, vatShare, refundAmount);
    }

    /**
     * Step (e): stores how the Anusuchi-8 report went. Best-effort by design — whatever the result,
     * it is recorded on the {@link OnlinePayment} row and never reopens or reverses the payment
     * already committed in {@link #recordVerification}, since the money genuinely changed hands
     * regardless of whether this reporting step succeeds.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public OnlinePaymentDto recordVatRefundReport(Long onlinePaymentId, PendingVatRefund pending,
                                                  PaymentGateway.VatRefundResult result) {
        OnlinePayment onlinePayment = load(onlinePaymentId);
        String invoiceNumber = pending.payload().invoiceNumber();
        if (!result.supported()) {
            onlinePayment.recordVatRefundReport(VatRefundReportStatus.NOT_SUPPORTED, pending.vatShare(), result.errorMessage());
            auditService.record(MODULE, "VAT_REFUND_NOT_SUPPORTED", "OnlinePayment", onlinePayment.getId(),
                    "Anusuchi-8 VAT-refund report skipped for invoice " + invoiceNumber + ": "
                            + onlinePayment.getProvider() + " does not yet implement this reporting call", null, null);
        } else if (result.sent()) {
            onlinePayment.recordVatRefundReport(VatRefundReportStatus.SENT, pending.vatShare(), null);
            auditService.record(MODULE, "VAT_REFUND_REPORTED", "OnlinePayment", onlinePayment.getId(),
                    "Anusuchi-8 VAT-refund report sent to " + onlinePayment.getProvider() + " for invoice "
                            + invoiceNumber + ", refund amount " + pending.refundAmount(), null, null);
        } else {
            onlinePayment.recordVatRefundReport(VatRefundReportStatus.FAILED, pending.vatShare(), result.errorMessage());
            auditService.record(MODULE, "VAT_REFUND_REPORT_FAILED", "OnlinePayment", onlinePayment.getId(),
                    "Anusuchi-8 VAT-refund report to " + onlinePayment.getProvider() + " failed: " + result.errorMessage(), null, null);
        }
        return OnlinePaymentDto.from(onlinePayment);
    }

    private OnlinePayment load(Long id) {
        return TenantGuard.owned(repository.findDetailedById(id), OnlinePayment::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Online payment", id));
    }

    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            return null;
        }
    }
}
