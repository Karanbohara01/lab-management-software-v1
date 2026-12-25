package np.com.lims.billing;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.commission.CommissionService;
import np.com.lims.billing.dto.BillingDtos.RefundDto;
import np.com.lims.billing.dto.BillingDtos.RefundRequest;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.Payment;
import np.com.lims.billing.entity.Refund;
import np.com.lims.billing.entity.RefundStatus;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.web.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
public class RefundService {

    private static final String MODULE = "REFUND";

    private final RefundRepository refundRepository;
    private final InvoiceRepository invoiceRepository;
    private final AuditService auditService;
    private final AccountingBridgeService accountingBridgeService;
    private final CommissionService commissionService;
    /** Optional, like the two above, so the slim test constructor keeps working. */
    private final np.com.lims.pathologyops.service.ClientLedgerService clientLedgerService;

    @org.springframework.beans.factory.annotation.Autowired
    public RefundService(RefundRepository refundRepository,
                         InvoiceRepository invoiceRepository,
                         AuditService auditService,
                         @org.springframework.beans.factory.annotation.Autowired(required = false)
                         AccountingBridgeService accountingBridgeService,
                         @org.springframework.beans.factory.annotation.Autowired(required = false)
                         CommissionService commissionService,
                         @org.springframework.beans.factory.annotation.Autowired(required = false)
                         np.com.lims.pathologyops.service.ClientLedgerService clientLedgerService) {
        this.clientLedgerService = clientLedgerService;
        this.refundRepository = refundRepository;
        this.invoiceRepository = invoiceRepository;
        this.auditService = auditService;
        this.accountingBridgeService = accountingBridgeService;
        this.commissionService = commissionService;
    }

    public RefundService(RefundRepository refundRepository,
                         InvoiceRepository invoiceRepository,
                         AuditService auditService,
                         AccountingBridgeService accountingBridgeService) {
        this(refundRepository, invoiceRepository, auditService, accountingBridgeService, null, null);
    }

    @Transactional(readOnly = true)
    public Page<RefundDto> list(RefundStatus status, Pageable pageable) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return refundRepository.search(status, effectiveBranchId, pageable).map(RefundDto::from);
    }

    @Transactional(readOnly = true)
    public RefundDto get(Long id) {
        return RefundDto.from(load(id));
    }

    @Transactional
    public RefundDto request(Long invoiceId, RefundRequest request) {
        Invoice invoice = invoiceRepository.findDetailedById(invoiceId)
                .orElseThrow(() -> ApiException.notFound("Invoice", invoiceId));
        np.com.lims.common.web.BranchScope.assertVisible(
                invoice.getOrder() == null || invoice.getOrder().getBranch() == null
                        ? null : invoice.getOrder().getBranch().getId(), "Invoice", invoiceId);

        Payment payment = null;
        if (request.paymentId() != null) {
            payment = invoice.getPayments().stream()
                    .filter(p -> p.getId().equals(request.paymentId()))
                    .findFirst()
                    .orElseThrow(() -> ApiException.notFound("Payment", request.paymentId()));
        }

        Refund refund = invoice.requestRefund(request.amount(), request.reason().trim(), payment,
                CurrentUser.username());
        Refund saved = refundRepository.save(refund);
        auditService.record(MODULE, "REQUEST", "Refund", saved.getId(),
                "Requested refund of " + request.amount() + " on invoice " + invoice.getInvoiceNumber()
                        + " – " + request.reason(), null, RefundDto.from(saved));
        return RefundDto.from(saved);
    }

    @Transactional
    public RefundDto approve(Long id, String note) {
        Refund refund = load(id);
        refund.approve(CurrentUser.username(), trimToNull(note));
        refund.getInvoice().applyApprovedRefund(refund);
        if (commissionService != null) commissionService.reverseOnRefundApproved(refund);
        if (accountingBridgeService != null) accountingBridgeService.onRefundApproved(refund);
        // On a client-billed invoice, disbursing a cash refund restores the receivable on the
        // client's statement (+amount), matching both Invoice.applyApprovedRefund (+balance) and
        // AccountingBridgeService.onRefundApproved (Dr 1100 AR / Cr Cash). If the invoice is then
        // cancelled, InvoiceService.cancel posts the CREDIT_NOTE (-payable) so both books net to 0.
        if (clientLedgerService != null) {
            clientLedgerService.recordInvoiceRefund(refund.getInvoice(), refund.getAmount(),
                    refund.getReason());
        }
        auditService.record(MODULE, "APPROVE", "Refund", id,
                "Approved refund of " + refund.getAmount() + " on invoice "
                        + refund.getInvoice().getInvoiceNumber(), null, RefundDto.from(refund));
        return RefundDto.from(refund);
    }

    @Transactional
    public RefundDto reject(Long id, String note) {
        Refund refund = load(id);
        refund.reject(CurrentUser.username(), trimToNull(note));
        auditService.record(MODULE, "REJECT", "Refund", id,
                "Rejected refund of " + refund.getAmount() + " on invoice "
                        + refund.getInvoice().getInvoiceNumber(), null, RefundDto.from(refund));
        return RefundDto.from(refund);
    }

    private Refund load(Long id) {
        Refund loaded = refundRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Refund", id));
        Invoice inv = loaded.getInvoice();
        np.com.lims.common.web.BranchScope.assertVisible(
                inv == null || inv.getOrder() == null || inv.getOrder().getBranch() == null
                        ? null : inv.getOrder().getBranch().getId(), "Refund", id);
        return loaded;
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
