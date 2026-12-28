package np.com.lims.billing;

import np.com.lims.accounting.service.AccountingBridgeService;
import org.springframework.beans.factory.annotation.Autowired;
import np.com.lims.billing.dto.BillingDtos.AdjustInvoiceRequest;
import np.com.lims.billing.dto.BillingDtos.Detail;
import np.com.lims.billing.dto.BillingDtos.ListItem;
import np.com.lims.billing.dto.BillingDtos.MasterBillRow;
import np.com.lims.billing.dto.BillingDtos.PaymentRequest;
import np.com.lims.billing.dto.BillingDtos.SalesBookRow;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceItem;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.PaymentStatus;
import np.com.lims.patient.entity.Patient;
import np.com.lims.commission.CommissionService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.ird.IrdSubmissionRepository;
import np.com.lims.ird.IrdSubmissionService;
import np.com.lims.ird.entity.IrdSubmission;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.OrderPricingCalculator;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.settings.entity.LaboratoryProfile;
import np.com.lims.settings.LaboratoryProfileService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.util.List;

@Service
public class InvoiceService {

    private static final String MODULE = "INVOICE";
    private static final int EXPORT_LIMIT = 10_000;

    private final InvoiceRepository invoiceRepository;
    private final LabOrderRepository orderRepository;
    private final OrderPricingCalculator pricingCalculator;
    private final LaboratoryProfileService laboratoryProfileService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final IrdSubmissionService irdSubmissionService;
    private final IrdSubmissionRepository irdSubmissionRepository;
    private final CommissionService commissionService;
    private final SmsAutomationTriggerService smsAutomationTriggerService;
    private final AppClock appClock;
    private final AccountingBridgeService accountingBridgeService;
    /** Null-tolerated, like {@link #accountingBridgeService}, so the slim test constructor works. */
    private final np.com.lims.pathologyops.service.ClientLedgerService clientLedgerService;
    private final np.com.lims.pathologyops.service.ClientRateService clientRateService;

    public InvoiceService(InvoiceRepository invoiceRepository,
                          LabOrderRepository orderRepository,
                          OrderPricingCalculator pricingCalculator,
                          LaboratoryProfileService laboratoryProfileService,
                          SequenceService sequenceService,
                          AuditService auditService,
                          IrdSubmissionService irdSubmissionService,
                          IrdSubmissionRepository irdSubmissionRepository,
                          CommissionService commissionService,
                          SmsAutomationTriggerService smsAutomationTriggerService,
                          AppClock appClock) {
        this(invoiceRepository, orderRepository, pricingCalculator, laboratoryProfileService,
                sequenceService, auditService, irdSubmissionService, irdSubmissionRepository,
                commissionService, smsAutomationTriggerService, appClock, null, null, null);
    }

    @Autowired
    public InvoiceService(InvoiceRepository invoiceRepository,
                          LabOrderRepository orderRepository,
                          OrderPricingCalculator pricingCalculator,
                          LaboratoryProfileService laboratoryProfileService,
                          SequenceService sequenceService,
                          AuditService auditService,
                          IrdSubmissionService irdSubmissionService,
                          IrdSubmissionRepository irdSubmissionRepository,
                          CommissionService commissionService,
                          SmsAutomationTriggerService smsAutomationTriggerService,
                          AppClock appClock,
                          AccountingBridgeService accountingBridgeService,
                          np.com.lims.pathologyops.service.ClientLedgerService clientLedgerService,
                          np.com.lims.pathologyops.service.ClientRateService clientRateService) {
        this.clientLedgerService = clientLedgerService;
        this.clientRateService = clientRateService;
        this.invoiceRepository = invoiceRepository;
        this.orderRepository = orderRepository;
        this.pricingCalculator = pricingCalculator;
        this.laboratoryProfileService = laboratoryProfileService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.irdSubmissionService = irdSubmissionService;
        this.irdSubmissionRepository = irdSubmissionRepository;
        this.commissionService = commissionService;
        this.smsAutomationTriggerService = smsAutomationTriggerService;
        this.appClock = appClock;
        this.accountingBridgeService = accountingBridgeService;
    }

    @Transactional(readOnly = true)
    public Page<ListItem> search(InvoiceStatus status, Long patientId, Long branchId, boolean unpaidOnly,
                                 String query, Pageable pageable) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        return invoiceRepository.search(status, patientId, effectiveBranchId, unpaidOnly, normalized, pageable)
                .map(ListItem::from);
    }

    @Transactional(readOnly = true)
    public Detail get(Long id) {
        return detail(load(id));
    }

    @Transactional(readOnly = true)
    public Detail getByOrder(Long orderId) {
        Invoice loaded = invoiceRepository.findByOrderId(orderId)
                .orElseThrow(() -> ApiException.notFound("Invoice for order", orderId));
        np.com.lims.common.web.BranchScope.assertVisible(
                loaded.getOrder() == null || loaded.getOrder().getBranch() == null
                        ? null : loaded.getOrder().getBranch().getId(), "Invoice", loaded.getId());
        return detail(loaded);
    }

    @Transactional
    public Detail createFromOrder(Long orderId) {
        if (invoiceRepository.existsByOrderId(orderId)) {
            throw ApiException.conflict("An invoice already exists for this order");
        }
        LabOrder order = orderRepository.findDetailedById(orderId)
                .orElseThrow(() -> ApiException.notFound("Order", orderId));
        if (order.getStatus() != OrderStatus.CONFIRMED) {
            throw ApiException.conflict("Invoices can only be raised for confirmed orders");
        }
        Invoice invoice = Invoice.openFor(order, np.com.lims.common.calendar.BikramSambatCalendar.currentFiscalYear(appClock.instant()));
        reprice(invoice, order.getDiscountType(), order.getDiscountValue(), order.getTaxRate());

        Invoice saved = invoiceRepository.save(invoice);
        auditService.record(MODULE, "CREATE", "Invoice", saved.getId(),
                "Created draft invoice for order " + order.getOrderNumber(), null, detail(saved));
        return detail(saved);
    }

    @Transactional
    public Detail adjust(Long id, AdjustInvoiceRequest request) {
        Invoice invoice = load(id);
        Detail before = detail(invoice);
        reprice(invoice, request.discountType(), request.discountValue(), request.taxRate());
        invoice.setNotes(trimToNull(request.notes()));
        invoice.setBuyerPan(trimToNull(request.buyerPan()));
        auditService.record(MODULE, "ADJUST", "Invoice", id,
                "Adjusted draft invoice", before, detail(invoice));
        return detail(invoice);
    }

    @Transactional
    public Detail issue(Long id) {
        Invoice invoice = load(id);
        if (invoice.getStatus() != InvoiceStatus.DRAFT) {
            throw ApiException.invalidTransition("Only a draft invoice can be issued");
        }
        // Checked before the number is minted: refusing afterwards would burn an invoice number
        // out of a gap-free IRD sequence.
        if (invoice.isClientBilled() && clientRateService != null && clientLedgerService != null) {
            clientRateService.findBillableClient(invoice.getBillToPartnerId())
                    .ifPresent(client -> clientLedgerService.assertWithinCreditLimit(client, invoice.payableAmount()));
        }
        String fiscalYear = np.com.lims.common.calendar.BikramSambatCalendar.currentFiscalYear(appClock.instant());
        String number = nextInvoiceNumber(fiscalYear);
        invoice.issue(CurrentUser.username(), number, fiscalYear);
        irdSubmissionService.onInvoiceIssued(invoice);
        commissionService.earnOnInvoiceIssued(invoice);
        if (accountingBridgeService != null) accountingBridgeService.onInvoiceIssued(invoice);
        // Both must follow the issue above: the charge references the minted invoice number, and
        // the due date counts from the issue instant.
        if (invoice.isClientBilled() && clientRateService != null) {
            clientRateService.findBillableClient(invoice.getBillToPartnerId())
                    .ifPresent(client -> invoice.applyCreditTerms(client.getCreditDays()));
        }
        if (clientLedgerService != null) clientLedgerService.chargeInvoice(invoice);
        auditService.record(MODULE, "ISSUE", "Invoice", id,
                "Issued invoice " + number
                        + (invoice.isClientBilled() ? " billed to " + invoice.getBillToClientName() : ""),
                null, detail(invoice));
        return detail(invoice);
    }

    /**
     * Creates, prices, issues, and registers an IRD/CBMS tax invoice for a non-lab clinical
     * department (such as Dermatology & Aesthetics), optionally syncing an already-collected fee.
     */
    @Transactional
    public Invoice createAndIssueDepartmentInvoice(Patient patient,
                                                   String sourceModule,
                                                   String sourceReference,
                                                   List<Invoice.LineInput> lines,
                                                   DiscountType discountType,
                                                   BigDecimal discountValue,
                                                   BigDecimal taxRate,
                                                   String buyerPan,
                                                   String notes,
                                                   BigDecimal alreadyPaidAmount,
                                                   PaymentMethod paymentMethod) {
        return createAndIssueDepartmentInvoice(patient, sourceModule, sourceReference, lines,
                discountType, discountValue, taxRate, buyerPan, notes, alreadyPaidAmount, paymentMethod, null);
    }

    @Transactional
    public Invoice createAndIssueDepartmentInvoice(Patient patient,
                                                   String sourceModule,
                                                   String sourceReference,
                                                   List<Invoice.LineInput> lines,
                                                   DiscountType discountType,
                                                   BigDecimal discountValue,
                                                   BigDecimal taxRate,
                                                   String buyerPan,
                                                   String notes,
                                                   BigDecimal alreadyPaidAmount,
                                                   PaymentMethod paymentMethod,
                                                   Long encounterId) {
        return createAndIssueDepartmentInvoice(patient, sourceModule, sourceReference, lines,
                discountType, discountValue, taxRate, buyerPan, notes, alreadyPaidAmount, paymentMethod, encounterId, null);
    }

    @Transactional
    public Invoice createAndIssueDepartmentInvoice(Patient patient,
                                                   String sourceModule,
                                                   String sourceReference,
                                                   List<Invoice.LineInput> lines,
                                                   DiscountType discountType,
                                                   BigDecimal discountValue,
                                                   BigDecimal taxRate,
                                                   String buyerPan,
                                                   String notes,
                                                   BigDecimal alreadyPaidAmount,
                                                   PaymentMethod paymentMethod,
                                                   Long encounterId,
                                                   LabOrder linkedLabOrder) {
        String fiscalYear = np.com.lims.common.calendar.BikramSambatCalendar.currentFiscalYear(appClock.instant());
        Invoice invoice = Invoice.openForDepartment(patient, fiscalYear, sourceModule, sourceReference, lines, linkedLabOrder);
        invoice.setEncounterId(encounterId);
        BigDecimal effectiveTaxRate = taxRate != null
                ? taxRate
                : laboratoryProfileService.require().getDefaultTaxRate();
        reprice(invoice, discountType != null ? discountType : DiscountType.NONE,
                discountValue != null ? discountValue : BigDecimal.ZERO,
                effectiveTaxRate != null ? effectiveTaxRate : BigDecimal.ZERO);
        invoice.setNotes(trimToNull(notes));
        invoice.setBuyerPan(trimToNull(buyerPan));
        String number = nextInvoiceNumber(fiscalYear);
        invoice.issue(CurrentUser.username(), number, fiscalYear);
        Invoice saved = invoiceRepository.save(invoice);
        irdSubmissionService.onInvoiceIssued(saved);
        if (accountingBridgeService != null) accountingBridgeService.onInvoiceIssued(saved);

        if (alreadyPaidAmount != null && alreadyPaidAmount.signum() > 0 && saved.balance().signum() > 0) {
            BigDecimal payAmt = alreadyPaidAmount.min(saved.balance());
            if (payAmt.signum() > 0) {
                PaymentMethod effectiveMethod = paymentMethod != null ? paymentMethod : PaymentMethod.CASH;
                saved.recordPayment(payAmt,
                        effectiveMethod,
                        trimToNull(sourceReference),
                        "Synced from " + sourceModule,
                        CurrentUser.username());
                saved = invoiceRepository.save(saved);
                if (accountingBridgeService != null) accountingBridgeService.onPaymentReceived(saved, payAmt, effectiveMethod);
                if (clientLedgerService != null) {
                    clientLedgerService.recordInvoicePayment(saved, payAmt, effectiveMethod,
                            trimToNull(sourceReference), "Synced from " + sourceModule);
                }
            }
        }

        auditService.record(MODULE, "ISSUE", "Invoice", saved.getId(),
                "Issued " + sourceModule + " tax invoice " + number + " for " + sourceReference, null, detail(saved));
        return saved;
    }

    @Transactional
    public Detail cancel(Long id, String reason) {
        Invoice invoice = load(id);
        invoice.cancel(CurrentUser.username(), reason.trim());
        irdSubmissionService.onInvoiceCancelled(invoice);
        commissionService.reverseOnInvoiceCancelled(invoice, reason.trim());
        if (accountingBridgeService != null) accountingBridgeService.onInvoiceCancelled(invoice);
        // Take it back off the client's account too, or they keep being billed for a cancelled
        // invoice: the statement, their balance and the credit limit would all still count it.
        //
        // Net of refunds, not the raw total: an approved refund has already credited the client
        // for its own amount, so reversing the full total here would credit that slice a second
        // time. A fully refunded invoice therefore reverses nothing further — reverseInvoiceCharge
        // ignores a non-positive amount.
        if (clientLedgerService != null) {
            BigDecimal uncredited = invoice.payableAmount().subtract(invoice.getAmountRefunded());
            clientLedgerService.reverseInvoiceCharge(invoice, uncredited, "Invoice cancelled: " + reason.trim());
        }
        auditService.record(MODULE, "CANCEL", "Invoice", id,
                "Cancelled invoice " + invoice.getInvoiceNumber() + " – " + reason, null, detail(invoice));
        return detail(invoice);
    }

    /**
     * Every invoice matching the current filters (up to {@link #EXPORT_LIMIT}), for CSV/XML
     * export — the web layer's {@code spring.data.web.pageable.max-page-size} (100) would
     * otherwise silently truncate a naive "just ask for a huge page size" export to 100 rows.
     * Not truly unbounded: a fully unpaged sort over a large table can exhaust MySQL's sort
     * buffer (hit live on the audit log during testing) — narrow the filters if a report needs
     * more than {@link #EXPORT_LIMIT} rows.
     */
    @Transactional(readOnly = true)
    public List<ListItem> exportAll(InvoiceStatus status, Long branchId, boolean unpaidOnly, String query) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        Pageable page = org.springframework.data.domain.PageRequest.of(0, EXPORT_LIMIT,
                org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "createdAt"));
        return invoiceRepository.search(status, null, effectiveBranchId, unpaidOnly, normalized, page)
                .map(ListItem::from).getContent();
    }

    /**
     * Master Bill report (Anusuchi-5): every bill issued within a calendar month, including
     * later-cancelled ones (flagged via {@code isBillActive}) — unlike the Sales Book, which is
     * scoped to still-valid sales only.
     */
    @Transactional(readOnly = true)
    public List<MasterBillRow> masterBill(int year, int month, Long branchId) {
        java.time.YearMonth ym = java.time.YearMonth.of(year, month);
        java.time.Instant from = ym.atDay(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        java.time.Instant to = ym.plusMonths(1).atDay(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        List<Invoice> invoices = invoiceRepository.findAllIssuedBetween(
                from, to, np.com.lims.common.web.BranchScope.effective(branchId));
        java.util.Map<Long, IrdSubmission> submissionsByInvoiceId = irdSubmissionRepository
                .findByInvoiceIdIn(invoices.stream().map(Invoice::getId).toList()).stream()
                .collect(java.util.stream.Collectors.toMap(s -> s.getInvoice().getId(), s -> s));
        return invoices.stream()
                .map(i -> MasterBillRow.from(i, submissionsByInvoiceId.get(i.getId())))
                .toList();
    }

    /** Standalone corrections report (दफा ६(ठ)): every invoice cancelled within a calendar month. */
    @Transactional(readOnly = true)
    public List<np.com.lims.billing.dto.BillingDtos.CorrectionRow> corrections(int year, int month, Long branchId) {
        java.time.YearMonth ym = java.time.YearMonth.of(year, month);
        java.time.Instant from = ym.atDay(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        java.time.Instant to = ym.plusMonths(1).atDay(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        List<Invoice> invoices = invoiceRepository.findCancelledBetween(
                from, to, np.com.lims.common.web.BranchScope.effective(branchId));
        java.util.Map<Long, IrdSubmission> submissionsByInvoiceId = irdSubmissionRepository
                .findByInvoiceIdIn(invoices.stream().map(Invoice::getId).toList()).stream()
                .collect(java.util.stream.Collectors.toMap(s -> s.getInvoice().getId(), s -> s));
        return invoices.stream()
                .map(i -> np.com.lims.billing.dto.BillingDtos.CorrectionRow.from(i, submissionsByInvoiceId.get(i.getId())))
                .toList();
    }

    /** Sales Book report (Anusuchi-7): every issued invoice within a calendar month. */
    @Transactional(readOnly = true)
    public List<SalesBookRow> salesBook(int year, int month, Long branchId) {
        java.time.YearMonth ym = java.time.YearMonth.of(year, month);
        java.time.Instant from = ym.atDay(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        java.time.Instant to = ym.plusMonths(1).atDay(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        return invoiceRepository.findIssuedBetween(
                        from, to, np.com.lims.common.web.BranchScope.effective(branchId))
                .stream().map(SalesBookRow::from).toList();
    }

    @Transactional
    public Detail markPrinted(Long id) {
        Invoice invoice = load(id);
        // A DRAFT invoice was never issued (no invoice number) and truly can't be printed. A
        // CANCELLED one CAN and per दफा ६(ज) of the e-invoice procedure MUST remain printable —
        // cancelled bills must stay viewable/printable, not disappear from what can be produced.
        if (invoice.getStatus() == InvoiceStatus.DRAFT) {
            throw ApiException.conflict("A draft invoice has no invoice number yet — issue it first");
        }
        int printNo = invoice.recordPrint(CurrentUser.username());
        auditService.record(MODULE, "PRINT", "Invoice", id,
                (printNo == 1 ? "Printed" : "Reprinted (copy #" + printNo + ")") + " invoice "
                        + invoice.getInvoiceNumber(), null, detail(invoice));
        return detail(invoice);
    }

    @Transactional
    public Detail recordPayment(Long id, PaymentRequest request) {
        Invoice invoice = load(id);
        invoice.recordPayment(request.amount(), request.method(),
                trimToNull(request.reference()), trimToNull(request.note()), CurrentUser.username());
        if (accountingBridgeService != null) accountingBridgeService.onPaymentReceived(invoice, request.amount(), request.method());
        if (clientLedgerService != null) {
            clientLedgerService.recordInvoicePayment(invoice, request.amount(), request.method(),
                    trimToNull(request.reference()), trimToNull(request.note()));
        }
        auditService.record("PAYMENT", "RECORD", "Invoice", invoice.getId(),
                "Recorded " + request.method() + " payment of " + request.amount()
                        + " against invoice " + invoice.getInvoiceNumber()
                        + " (balance now " + invoice.balance() + ")", null, detail(invoice));
        if (invoice.paymentStatus() == PaymentStatus.PAID) {
            smsAutomationTriggerService.paymentCompleted(invoice);
        }
        return detail(invoice);
    }

    // ----- helpers --------------------------------------------------

    private void reprice(Invoice invoice, DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate) {
        List<BigDecimal> lineTotals = invoice.getItems().stream().map(InvoiceItem::getLineTotal).toList();
        OrderPricingCalculator.Result r = pricingCalculator.compute(lineTotals, discountType, discountValue, taxRate);
        invoice.applyPricing(r.discountType(), r.discountValue(), r.taxRate(), r.subtotal(), r.discountAmount(),
                r.taxableAmount(), r.taxAmount(), r.totalAmount());
    }

    private String nextInvoiceNumber(String fiscalYear) {
        LaboratoryProfile lab = laboratoryProfileService.require();
        long seq = sequenceService.nextOrCreate("INVOICE:" + fiscalYear);
        return "%s-%s-%06d".formatted(lab.getInvoicePrefix(), fiscalYear, seq);
    }

    /**
     * Refuses a record outside a branch-restricted user's own branch, read or write.
     *
     * <p>Placed on the loader rather than on each read, so a restricted user cannot reach another
     * branch's record by id at all — the branch filters on the listings never covered that, and
     * every mutation below goes through here too.
     */
    private Invoice load(Long id) {
        Invoice loaded = invoiceRepository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("Invoice", id));
        np.com.lims.common.web.BranchScope.assertVisible(loaded.getOrder() == null || loaded.getOrder().getBranch() == null ? null : loaded.getOrder().getBranch().getId(), "Invoice", id);
        return loaded;
    }

    /**
     * Builds the response DTO with the lab's header fields embedded (name/address/PAN/logo),
     * rather than making the frontend fetch {@code /settings/laboratory} separately — that
     * endpoint requires PERM_SETTINGS_READ, which billing-facing roles like Accountant or
     * Receptionist reasonably don't hold, and would otherwise block them from printing an
     * IRD-compliant invoice at all.
     */
    private Detail detail(Invoice invoice) {
        java.math.BigDecimal commissionEarned = invoice.getId() == null ? null
                : commissionService.commissionForInvoice(invoice.getId());
        return Detail.from(invoice, laboratoryProfileService.require(), commissionEarned);
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
