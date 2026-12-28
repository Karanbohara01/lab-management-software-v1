package np.com.lims.billing;

import np.com.lims.billing.dto.BillingCounterDtos.CatalogItem;
import np.com.lims.billing.dto.BillingCounterDtos.CloseShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CollectSplitRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CounterDashboardStats;
import np.com.lims.billing.dto.BillingCounterDtos.OpenShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.PendingDueItem;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillLine;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillRequest;
import np.com.lims.billing.dto.BillingCounterDtos.ShiftSummary;
import np.com.lims.billing.dto.BillingCounterDtos.SplitPaymentTender;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.BillingCounterShift;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.opd.entity.OpdProcedureCatalog;
import np.com.lims.opd.repository.OpdProcedureCatalogRepository;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.radiology.entity.RadiologyProcedure;
import np.com.lims.radiology.repository.RadiologyProcedureRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class BillingCounterService {

    private static final ZoneId NEPAL_ZONE = ZoneId.of("Asia/Kathmandu");

    private final InvoiceService invoiceService;
    private final InvoiceRepository invoiceRepository;
    private final BillingCounterShiftRepository shiftRepository;
    private final PatientRepository patientRepository;
    private final LabTestRepository labTestRepository;
    private final DoctorRepository doctorRepository;
    private final OpdProcedureCatalogRepository opdProcedureCatalogRepository;
    private final RadiologyProcedureRepository radiologyProcedureRepository;
    private final AuditService auditService;
    private final AppClock appClock;

    public BillingCounterService(InvoiceService invoiceService,
                                 InvoiceRepository invoiceRepository,
                                 BillingCounterShiftRepository shiftRepository,
                                 PatientRepository patientRepository,
                                 LabTestRepository labTestRepository,
                                 DoctorRepository doctorRepository,
                                 OpdProcedureCatalogRepository opdProcedureCatalogRepository,
                                 RadiologyProcedureRepository radiologyProcedureRepository,
                                 AuditService auditService,
                                 AppClock appClock) {
        this.invoiceService = invoiceService;
        this.invoiceRepository = invoiceRepository;
        this.shiftRepository = shiftRepository;
        this.patientRepository = patientRepository;
        this.labTestRepository = labTestRepository;
        this.doctorRepository = doctorRepository;
        this.opdProcedureCatalogRepository = opdProcedureCatalogRepository;
        this.radiologyProcedureRepository = radiologyProcedureRepository;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    /**
     * Unified searchable service catalog across OPD Consultations, Minor Procedures,
     * Pathology Lab Tests, and Radiology Studies so the front-desk cashier can add any
     * combination of clinic services onto a single bill.
     */
    @Transactional(readOnly = true)
    public List<CatalogItem> catalog(String category, String query) {
        String catFilter = StringUtils.hasText(category) ? category.trim().toUpperCase() : null;
        String q = StringUtils.hasText(query) ? query.trim().toLowerCase() : null;
        List<CatalogItem> items = new ArrayList<>();

        // 1. Doctor Consultations & Follow-Ups
        if (catFilter == null || "OPD".equals(catFilter) || "ALL".equals(catFilter)) {
            List<Doctor> doctors = doctorRepository.search(null, true, null, PageRequest.of(0, 200)).getContent();
            for (Doctor d : doctors) {
                BigDecimal consult = d.getConsultationFee() != null ? d.getConsultationFee() : BigDecimal.ZERO;
                BigDecimal followUp = d.getFollowUpFee() != null ? d.getFollowUpFee() : BigDecimal.ZERO;
                String spec = StringUtils.hasText(d.getSpecialization()) ? d.getSpecialization() : "OPD Consultation";
                if (consult.signum() > 0 || followUp.signum() == 0) {
                    items.add(new CatalogItem(
                            "OPD-NEW-" + d.getId(),
                            "OPD",
                            "OPD-CON-" + d.getId(),
                            "OPD Consultation — " + d.getFullName(),
                            spec + " · New Visit",
                            consult
                    ));
                }
                if (followUp.signum() > 0) {
                    items.add(new CatalogItem(
                            "OPD-FU-" + d.getId(),
                            "OPD",
                            "OPD-FUP-" + d.getId(),
                            "OPD Follow-Up — " + d.getFullName(),
                            spec + " · Follow-Up",
                            followUp
                    ));
                }
            }
        }

        // 2. Minor OPD Procedures
        if (catFilter == null || "PROCEDURE".equals(catFilter) || "ALL".equals(catFilter)) {
            for (OpdProcedureCatalog p : opdProcedureCatalogRepository.findByActiveTrueOrderByCategoryAscNameAsc()) {
                items.add(new CatalogItem(
                        "PROC-" + p.getId(),
                        "PROCEDURE",
                        p.getCode(),
                        p.getName(),
                        StringUtils.hasText(p.getCategory()) ? p.getCategory() : "Minor Procedure",
                        p.getUnitPrice() != null ? p.getUnitPrice() : BigDecimal.ZERO
                ));
            }
        }

        // 3. Pathology Lab Tests
        if (catFilter == null || "LAB".equals(catFilter) || "ALL".equals(catFilter)) {
            for (LabTest t : labTestRepository.findAllByOrderByNameAsc()) {
                if (!t.isActive()) continue;
                String dept = t.getDepartment() != null ? t.getDepartment().getName() : "Pathology";
                items.add(new CatalogItem(
                        "LAB-" + t.getId(),
                        "LAB",
                        t.getCode(),
                        t.getName(),
                        dept,
                        t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO
                ));
            }
        }

        // 4. Radiology Studies
        if (catFilter == null || "RADIOLOGY".equals(catFilter) || "ALL".equals(catFilter)) {
            for (RadiologyProcedure r : radiologyProcedureRepository.findByIsActiveTrueOrderByNameAsc()) {
                String sub = (r.getModalityCode() != null ? r.getModalityCode() : "RAD")
                        + (StringUtils.hasText(r.getBodyPart()) ? " · " + r.getBodyPart() : "");
                items.add(new CatalogItem(
                        "RAD-" + r.getId(),
                        "RADIOLOGY",
                        r.getCode(),
                        r.getName(),
                        sub,
                        r.getPrice() != null ? r.getPrice() : BigDecimal.ZERO
                ));
            }
        }

        if (q != null) {
            return items.stream()
                    .filter(it -> it.name().toLowerCase().contains(q)
                            || it.code().toLowerCase().contains(q)
                            || (it.subtitle() != null && it.subtitle().toLowerCase().contains(q)))
                    .limit(120)
                    .toList();
        }
        return items.stream().limit(250).toList();
    }

    /**
     * Creates and issues a unified IRD tax invoice from the Billing Counter POS,
     * optionally collecting 1 or more split payment tenders (e.g. Cash + eSewa/Fonepay QR + Card)
     * in the same transaction.
     */
    @Transactional
    public BillingDtos.Detail quickBill(QuickBillRequest req) {
        Patient patient = patientRepository.findById(req.patientId())
                .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));

        List<Invoice.LineInput> lineInputs = req.lines().stream()
                .map(l -> new Invoice.LineInput(
                        l.code().trim(),
                        l.name().trim(),
                        l.unitPrice(),
                        l.quantity(),
                        l.lineDiscount() != null ? l.lineDiscount() : BigDecimal.ZERO
                ))
                .toList();

        String sourceModule = resolveSourceModule(req.sourceModule(), req.lines());
        String counterTag = StringUtils.hasText(req.counterName()) ? req.counterName().trim() : "Billing Counter";
        String sourceRef = "CTR-" + appClock.instant().toEpochMilli() % 1_000_000L;
        String notes = StringUtils.hasText(req.notes())
                ? req.notes().trim() + " [" + counterTag + "]"
                : "Billed at " + counterTag;

        Invoice saved = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                sourceModule,
                sourceRef,
                lineInputs,
                req.discountType() != null ? req.discountType() : DiscountType.NONE,
                req.discountValue() != null ? req.discountValue() : BigDecimal.ZERO,
                req.taxRate() != null ? req.taxRate() : BigDecimal.ZERO,
                req.buyerPan(),
                notes,
                null,
                null
        );

        if (req.payments() != null && !req.payments().isEmpty()) {
            for (SplitPaymentTender tender : req.payments()) {
                if (tender.amount() == null || tender.amount().signum() <= 0) continue;
                invoiceService.recordPayment(saved.getId(), new BillingDtos.PaymentRequest(
                        tender.amount(),
                        tender.method(),
                        tender.reference(),
                        StringUtils.hasText(tender.note()) ? tender.note() : counterTag
                ));
            }
        }

        return invoiceService.get(saved.getId());
    }

    /**
     * Collects one or multiple split payment tenders against an existing unpaid invoice.
     */
    @Transactional
    public BillingDtos.Detail collectSplit(Long invoiceId, CollectSplitRequest req) {
        BillingDtos.Detail latest = null;
        for (SplitPaymentTender tender : req.payments()) {
            if (tender.amount() == null || tender.amount().signum() <= 0) continue;
            latest = invoiceService.recordPayment(invoiceId, new BillingDtos.PaymentRequest(
                    tender.amount(),
                    tender.method(),
                    tender.reference(),
                    tender.note()
            ));
        }
        return latest != null ? latest : invoiceService.get(invoiceId);
    }

    /**
     * Live queue of every unpaid/partially-paid issued invoice across all departments.
     */
    @Transactional(readOnly = true)
    public List<PendingDueItem> pendingDues(String query) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        List<Invoice> unpaid = invoiceRepository.findPendingDueInvoices(normalized, PageRequest.of(0, 150));
        return unpaid.stream()
                .map(i -> new PendingDueItem(
                        "INVOICE",
                        i.getId(),
                        i.getInvoiceNumber() != null ? i.getInvoiceNumber() : ("#" + i.getId()),
                        i.getPatient() != null ? i.getPatient().getId() : null,
                        i.getPatient() != null ? i.getPatient().getFullName() : "—",
                        i.getPatient() != null ? i.getPatient().getMrn() : null,
                        i.getPatient() != null ? i.getPatient().getPhone() : null,
                        i.getSourceModule() != null ? i.getSourceModule() : "LAB",
                        i.getSourceReference() != null ? i.getSourceReference() : (i.getNotes() != null ? i.getNotes() : "Issued Invoice"),
                        i.payableAmount(),
                        i.netPaid(),
                        i.balance(),
                        i.getIssuedAt() != null ? i.getIssuedAt() : i.getCreatedAt()
                ))
                .sorted(Comparator.comparing(PendingDueItem::createdAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /**
     * Today's live Billing Counter KPI strip.
     */
    @Transactional(readOnly = true)
    public CounterDashboardStats stats() {
        Instant startOfDay = LocalDate.now(NEPAL_ZONE).atStartOfDay(NEPAL_ZONE).toInstant();
        Map<PaymentMethod, BigDecimal> byMethod = new EnumMap<>(PaymentMethod.class);
        for (Object[] row : invoiceRepository.paymentBreakdownSince(startOfDay)) {
            PaymentMethod m = (PaymentMethod) row[0];
            BigDecimal sum = (BigDecimal) row[1];
            byMethod.put(m, sum != null ? sum : BigDecimal.ZERO);
        }
        BigDecimal cash = byMethod.getOrDefault(PaymentMethod.CASH, BigDecimal.ZERO);
        BigDecimal card = byMethod.getOrDefault(PaymentMethod.CARD, BigDecimal.ZERO);
        BigDecimal digital = byMethod.getOrDefault(PaymentMethod.DIGITAL_WALLET, BigDecimal.ZERO)
                .add(byMethod.getOrDefault(PaymentMethod.BANK_TRANSFER, BigDecimal.ZERO));
        BigDecimal total = byMethod.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal refunds = invoiceRepository.refundsSince(startOfDay);
        List<Invoice> dues = invoiceRepository.findPendingDueInvoices(null, PageRequest.of(0, 500));
        BigDecimal duesTotal = dues.stream().map(Invoice::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
        long billsToday = invoiceRepository.countIssuedSince(startOfDay);

        return new CounterDashboardStats(
                total,
                cash,
                digital,
                card,
                refunds != null ? refunds : BigDecimal.ZERO,
                dues.size(),
                duesTotal,
                (int) billsToday
        );
    }

    // ---- Cashier Shift Management ----

    @Transactional(readOnly = true)
    public ShiftSummary activeShift() {
        String username = CurrentUser.username();
        Optional<BillingCounterShift> opt = shiftRepository
                .findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(username, BillingCounterShift.STATUS_OPEN);
        return opt.map(this::toLiveSummary).orElse(null);
    }

    @Transactional
    public ShiftSummary openShift(OpenShiftRequest req) {
        String username = CurrentUser.username();
        if (shiftRepository.findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(username, BillingCounterShift.STATUS_OPEN).isPresent()) {
            throw ApiException.conflict("You already have an open cashier shift. Close it before opening a new one.");
        }
        BillingCounterShift shift = BillingCounterShift.open(
                CurrentUser.branchId(),
                req.counterName().trim(),
                username,
                username,
                req.openingFloat(),
                appClock.instant()
        );
        BillingCounterShift saved = shiftRepository.save(shift);
        auditService.record("BILLING_COUNTER", "SHIFT_OPEN", "BillingCounterShift", saved.getId(),
                "Opened " + saved.getCounterName() + " shift with float " + saved.getOpeningFloat(), null, null);
        return toLiveSummary(saved);
    }

    @Transactional
    public ShiftSummary closeShift(Long shiftId, CloseShiftRequest req) {
        BillingCounterShift shift = shiftRepository.findById(shiftId)
                .orElseThrow(() -> ApiException.notFound("Cashier shift", shiftId));
        if (!BillingCounterShift.STATUS_OPEN.equals(shift.getStatus())) {
            throw ApiException.conflict("This cashier shift is already closed.");
        }
        Instant now = appClock.instant();
        ShiftTotals totals = computeShiftTotals(shift.getCashierUsername(), shift.getOpenedAt(), now);
        shift.close(
                totals.cash(), totals.card(), totals.wallet(), totals.bank(), totals.cheque(),
                totals.refunds(), totals.txCount(),
                req.countedCash(), req.denominationJson(),
                StringUtils.hasText(req.closingNotes()) ? req.closingNotes().trim() : null,
                now
        );
        BillingCounterShift saved = shiftRepository.save(shift);
        auditService.record("BILLING_COUNTER", "SHIFT_CLOSE", "BillingCounterShift", saved.getId(),
                "Closed " + saved.getCounterName() + " shift. Expected cash: " + saved.getExpectedCash()
                        + ", Counted: " + saved.getCountedCash() + ", Variance: " + saved.getCashVariance(),
                null, null);
        return toClosedSummary(saved);
    }

    @Transactional(readOnly = true)
    public List<ShiftSummary> shiftHistory() {
        return shiftRepository.findTop50ByOrderByOpenedAtDesc().stream()
                .map(s -> BillingCounterShift.STATUS_OPEN.equals(s.getStatus()) ? toLiveSummary(s) : toClosedSummary(s))
                .toList();
    }

    // ---- Helpers ----

    private record ShiftTotals(BigDecimal cash, BigDecimal card, BigDecimal wallet,
                               BigDecimal bank, BigDecimal cheque, BigDecimal refunds, int txCount) {
    }

    private ShiftTotals computeShiftTotals(String username, Instant from, Instant to) {
        BigDecimal cash = BigDecimal.ZERO;
        BigDecimal card = BigDecimal.ZERO;
        BigDecimal wallet = BigDecimal.ZERO;
        BigDecimal bank = BigDecimal.ZERO;
        BigDecimal cheque = BigDecimal.ZERO;
        int txCount = 0;

        for (Object[] row : invoiceRepository.paymentBreakdownByCashier(username, from, to)) {
            PaymentMethod method = (PaymentMethod) row[0];
            BigDecimal sum = row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO;
            long count = row[2] != null ? ((Number) row[2]).longValue() : 0L;
            txCount += (int) count;
            if (method == null) continue;
            switch (method) {
                case CASH -> cash = cash.add(sum);
                case CARD -> card = card.add(sum);
                case DIGITAL_WALLET -> wallet = wallet.add(sum);
                case BANK_TRANSFER -> bank = bank.add(sum);
                case CHEQUE -> cheque = cheque.add(sum);
                default -> {}
            }
        }
        BigDecimal refunds = invoiceRepository.refundsByCashierBetween(username, from, to);
        return new ShiftTotals(cash, card, wallet, bank, cheque, refunds != null ? refunds : BigDecimal.ZERO, txCount);
    }

    private ShiftSummary toLiveSummary(BillingCounterShift s) {
        ShiftTotals t = computeShiftTotals(s.getCashierUsername(), s.getOpenedAt(), null);
        BigDecimal total = t.cash().add(t.card()).add(t.wallet()).add(t.bank()).add(t.cheque());
        BigDecimal net = total.subtract(t.refunds());
        BigDecimal expectedCash = s.getOpeningFloat().add(t.cash()).subtract(t.refunds());
        return new ShiftSummary(
                s.getId(), s.getCounterName(), s.getCashierUsername(), s.getCashierName(),
                s.getStatus(), s.getOpenedAt(), s.getClosedAt(), s.getOpeningFloat(),
                t.cash(), t.card(), t.wallet(), t.bank(), t.cheque(),
                total, t.refunds(), net, expectedCash,
                null, null, t.txCount(), s.getDenominationJson(), s.getClosingNotes()
        );
    }

    private ShiftSummary toClosedSummary(BillingCounterShift s) {
        BigDecimal total = s.getTotalCashCollected()
                .add(s.getTotalCardCollected())
                .add(s.getTotalWalletCollected())
                .add(s.getTotalBankCollected())
                .add(s.getTotalChequeCollected());
        BigDecimal net = total.subtract(s.getTotalRefunds());
        return new ShiftSummary(
                s.getId(), s.getCounterName(), s.getCashierUsername(), s.getCashierName(),
                s.getStatus(), s.getOpenedAt(), s.getClosedAt(), s.getOpeningFloat(),
                s.getTotalCashCollected(), s.getTotalCardCollected(), s.getTotalWalletCollected(),
                s.getTotalBankCollected(), s.getTotalChequeCollected(),
                total, s.getTotalRefunds(), net, s.getExpectedCash(),
                s.getCountedCash(), s.getCashVariance(), s.getTransactionCount(),
                s.getDenominationJson(), s.getClosingNotes()
        );
    }

    private static String resolveSourceModule(String requested, List<QuickBillLine> lines) {
        if (StringUtils.hasText(requested)) {
            return requested.trim().toUpperCase();
        }
        List<String> cats = lines.stream()
                .map(QuickBillLine::category)
                .filter(StringUtils::hasText)
                .map(c -> c.trim().toUpperCase())
                .distinct()
                .toList();
        if (cats.size() == 1) {
            return switch (cats.get(0)) {
                case "LAB" -> "LAB";
                case "RADIOLOGY" -> "RADIOLOGY";
                case "OPD", "PROCEDURE" -> "OPD";
                case "DENTAL" -> "DENTAL";
                case "DERMATOLOGY" -> "DERMATOLOGY";
                default -> "COUNTER";
            };
        }
        return "COUNTER";
    }
}
