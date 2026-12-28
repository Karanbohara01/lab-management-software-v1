package np.com.lims.billing;

import np.com.lims.billing.dto.BillingCounterDtos.CatalogItem;
import np.com.lims.billing.dto.BillingCounterDtos.CloseShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CollectSplitRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CounterDashboardStats;
import np.com.lims.billing.dto.BillingCounterDtos.OpenShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.PendingDueItem;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillLine;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillRequest;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemRef;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemsRequest;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemsResponse;
import np.com.lims.billing.dto.BillingCounterDtos.SettledItemResult;
import np.com.lims.billing.dto.BillingCounterDtos.ShiftSummary;
import np.com.lims.billing.dto.BillingCounterDtos.SplitPaymentTender;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.BillingCounterShift;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.dental.dto.DentalDtos;
import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dental.service.DentalService;
import np.com.lims.dermatology.dto.DermatologyDtos;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.dermatology.service.DermatologyService;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.opd.dto.OpdDtos;
import np.com.lims.opd.dto.OpdProcedureDtos;
import np.com.lims.opd.entity.OpdProcedureCatalog;
import np.com.lims.opd.entity.OpdProcedureOrder;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.repository.OpdProcedureCatalogRepository;
import np.com.lims.opd.repository.OpdProcedureOrderRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.opd.service.OpdProcedureService;
import np.com.lims.opd.service.OpdService;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.radiology.dto.RadiologyDtos;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.entity.RadiologyProcedure;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import np.com.lims.radiology.repository.RadiologyProcedureRepository;
import np.com.lims.radiology.service.RadiologyService;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.entity.LaboratoryProfile;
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
import java.util.stream.Collectors;

@Service
public class BillingCounterService {

    private static final ZoneId NEPAL_ZONE = ZoneId.of("Asia/Kathmandu");

    private final InvoiceService invoiceService;
    private final InvoiceRepository invoiceRepository;
    private final BillingCounterShiftRepository shiftRepository;
    private final PatientRepository patientRepository;
    private final LabTestRepository labTestRepository;
    private final DoctorRepository doctorRepository;
    private final LabOrderRepository labOrderRepository;
    private final LabOrderService labOrderService;
    private final OpdVisitRepository opdVisitRepository;
    private final OpdService opdService;
    private final OpdProcedureCatalogRepository opdProcedureCatalogRepository;
    private final OpdProcedureOrderRepository opdProcedureOrderRepository;
    private final OpdProcedureService opdProcedureService;
    private final RadiologyProcedureRepository radiologyProcedureRepository;
    private final RadiologyOrderRepository radiologyOrderRepository;
    private final RadiologyService radiologyService;
    private final DentalVisitRepository dentalVisitRepository;
    private final DentalTreatmentSessionRepository dentalTreatmentRepository;
    private final DentalService dentalService;
    private final DermVisitRepository dermVisitRepository;
    private final DermProcedureSessionRepository dermSessionRepository;
    private final DermatologyService dermatologyService;
    private final LaboratoryProfileService laboratoryProfileService;
    private final AuditService auditService;
    private final AppClock appClock;

    public BillingCounterService(InvoiceService invoiceService,
                                 InvoiceRepository invoiceRepository,
                                 BillingCounterShiftRepository shiftRepository,
                                 PatientRepository patientRepository,
                                 LabTestRepository labTestRepository,
                                 DoctorRepository doctorRepository,
                                 LabOrderRepository labOrderRepository,
                                 LabOrderService labOrderService,
                                 OpdVisitRepository opdVisitRepository,
                                 OpdService opdService,
                                 OpdProcedureCatalogRepository opdProcedureCatalogRepository,
                                 OpdProcedureOrderRepository opdProcedureOrderRepository,
                                 OpdProcedureService opdProcedureService,
                                 RadiologyProcedureRepository radiologyProcedureRepository,
                                 RadiologyOrderRepository radiologyOrderRepository,
                                 RadiologyService radiologyService,
                                 DentalVisitRepository dentalVisitRepository,
                                 DentalTreatmentSessionRepository dentalTreatmentRepository,
                                 DentalService dentalService,
                                 DermVisitRepository dermVisitRepository,
                                 DermProcedureSessionRepository dermSessionRepository,
                                 DermatologyService dermatologyService,
                                 LaboratoryProfileService laboratoryProfileService,
                                 AuditService auditService,
                                 AppClock appClock) {
        this.invoiceService = invoiceService;
        this.invoiceRepository = invoiceRepository;
        this.shiftRepository = shiftRepository;
        this.patientRepository = patientRepository;
        this.labTestRepository = labTestRepository;
        this.doctorRepository = doctorRepository;
        this.labOrderRepository = labOrderRepository;
        this.labOrderService = labOrderService;
        this.opdVisitRepository = opdVisitRepository;
        this.opdService = opdService;
        this.opdProcedureCatalogRepository = opdProcedureCatalogRepository;
        this.opdProcedureOrderRepository = opdProcedureOrderRepository;
        this.opdProcedureService = opdProcedureService;
        this.radiologyProcedureRepository = radiologyProcedureRepository;
        this.radiologyOrderRepository = radiologyOrderRepository;
        this.radiologyService = radiologyService;
        this.dentalVisitRepository = dentalVisitRepository;
        this.dentalTreatmentRepository = dentalTreatmentRepository;
        this.dentalService = dentalService;
        this.dermVisitRepository = dermVisitRepository;
        this.dermSessionRepository = dermSessionRepository;
        this.dermatologyService = dermatologyService;
        this.laboratoryProfileService = laboratoryProfileService;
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
     * optionally collecting 1 or more split payment tenders in the same transaction.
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
     * Unified live Billing Counter Queue:
     * Pulls ALL unbilled doctor-assigned orders (Lab, Radiology, Minor OPD Procedures, OPD Visits,
     * Dental Visits/Treatments, Dermatology Visits/Sessions) plus all existing unpaid/partial Invoices.
     */
    @Transactional(readOnly = true)
    public List<PendingDueItem> pendingDues(String query) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        PageRequest limit = PageRequest.of(0, 100);
        List<PendingDueItem> all = new ArrayList<>();

        // 1. Unbilled Lab Orders (Doctor Desk or Front Desk draft/confirmed orders without issued invoice)
        for (LabOrder o : labOrderRepository.findUnbilledForCounter(normalized, limit)) {
            String tests = o.getItems().stream()
                    .map(LabOrderItem::getTestName)
                    .filter(StringUtils::hasText)
                    .collect(Collectors.joining(", "));
            if (tests.isBlank()) tests = "Pathology Lab Order";
            all.add(new PendingDueItem(
                    "LAB_ORDER",
                    o.getId(),
                    o.getOrderNumber(),
                    o.getPatient() != null ? o.getPatient().getId() : null,
                    o.getPatient() != null ? o.getPatient().getFullName() : "—",
                    o.getPatient() != null ? o.getPatient().getMrn() : null,
                    o.getPatient() != null ? o.getPatient().getPhone() : null,
                    "LAB",
                    tests,
                    o.getReferringDoctor() != null ? o.getReferringDoctor().getFullName() : null,
                    o.getStatus().name(),
                    nvl(o.getTotalAmount()),
                    BigDecimal.ZERO,
                    nvl(o.getTotalAmount()),
                    o.getOrderedAt() != null ? o.getOrderedAt() : o.getCreatedAt()
            ));
        }

        // 2. Unbilled Minor OPD Procedures (ECG, Dressing, Nebulization, Injections, Suturing, etc.)
        for (OpdProcedureOrder p : opdProcedureOrderRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(p.getNetAmount());
            BigDecimal paid = nvl(p.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "OPD_PROCEDURE",
                    p.getId(),
                    p.getOrderNumber(),
                    p.getPatientId(),
                    p.getPatientName(),
                    p.getPatientMrn(),
                    p.getPatientPhone(),
                    "PROCEDURE",
                    p.getProcedureName() + (p.getQuantity() > 1 ? " × " + p.getQuantity() : ""),
                    p.getDoctorName(),
                    p.getStatus(),
                    net,
                    paid,
                    bal,
                    p.getCreatedAt()
            ));
        }

        // 3. Unpaid Radiology Orders (X-Ray, USG, CT, MRI ordered from Doctor Desk or Radiology)
        for (RadiologyOrder r : radiologyOrderRepository.findUnpaidForCounter(normalized, limit)) {
            BigDecimal total = nvl(r.getTotalAmount());
            BigDecimal paid = nvl(r.getPaidAmount());
            BigDecimal bal = total.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            String scans = r.getItems().stream()
                    .map(it -> it.getProcedureName())
                    .filter(StringUtils::hasText)
                    .collect(Collectors.joining(", "));
            if (scans.isBlank()) scans = "Radiology Study";
            all.add(new PendingDueItem(
                    "RADIOLOGY_ORDER",
                    r.getId(),
                    r.getOrderNumber(),
                    r.getPatientId(),
                    r.getPatientName(),
                    r.getPatientMrn(),
                    r.getPatientPhone(),
                    "RADIOLOGY",
                    scans,
                    r.getReferringDoctorName(),
                    r.getStatus(),
                    total,
                    paid,
                    bal,
                    r.getCreatedAt()
            ));
        }

        // 4. Unpaid OPD Consultations
        for (OpdVisit v : opdVisitRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(v.getNetFee());
            BigDecimal paid = nvl(v.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "OPD_VISIT",
                    v.getId(),
                    v.getVisitNumber(),
                    v.getPatientId(),
                    v.getPatientName(),
                    v.getPatientMrn(),
                    v.getPatientPhone(),
                    "OPD",
                    "OPD Consultation (" + (v.getVisitType() != null ? v.getVisitType() : "NEW") + ")",
                    v.getDoctorName(),
                    v.getStatus(),
                    net,
                    paid,
                    bal,
                    v.getCreatedAt()
            ));
        }

        // 5. Unpaid Dental Visits & Treatments
        for (DentalVisit dv : dentalVisitRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal fee = nvl(dv.getConsultationFee());
            BigDecimal paid = nvl(dv.getPaidAmount());
            BigDecimal bal = fee.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DENTAL_VISIT",
                    dv.getId(),
                    dv.getVisitNumber(),
                    dv.getPatientId(),
                    dv.getPatientName(),
                    dv.getPatientMrn(),
                    dv.getPatientPhone(),
                    "DENTAL",
                    "Dental Consultation",
                    dv.getDoctorName(),
                    dv.getStatus(),
                    fee,
                    paid,
                    bal,
                    dv.getCreatedAt()
            ));
        }
        for (DentalTreatmentSession dt : dentalTreatmentRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(dt.getFeeAmount()).subtract(nvl(dt.getDiscountAmount())).max(BigDecimal.ZERO);
            BigDecimal paid = nvl(dt.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            String desc = dt.getProcedureName()
                    + (StringUtils.hasText(dt.getToothNumbers()) ? " (#" + dt.getToothNumbers() + ")" : "");
            all.add(new PendingDueItem(
                    "DENTAL_TREATMENT",
                    dt.getId(),
                    dt.getSessionNumber(),
                    dt.getPatientId(),
                    dt.getPatientName(),
                    dt.getPatientMrn(),
                    null,
                    "DENTAL",
                    desc,
                    null,
                    dt.getStatus(),
                    net,
                    paid,
                    bal,
                    dt.getCreatedAt()
            ));
        }

        // 6. Unpaid Dermatology Visits & Sessions
        for (DermVisit dv : dermVisitRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal fee = nvl(dv.getConsultationFee());
            BigDecimal paid = nvl(dv.getPaidAmount());
            BigDecimal bal = fee.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DERM_VISIT",
                    dv.getId(),
                    dv.getVisitNumber(),
                    dv.getPatientId(),
                    dv.getPatientName(),
                    dv.getPatientMrn(),
                    dv.getPatientPhone(),
                    "DERMATOLOGY",
                    "Dermatology Consultation",
                    dv.getDoctorName(),
                    dv.getStatus(),
                    fee,
                    paid,
                    bal,
                    dv.getCreatedAt()
            ));
        }
        for (DermProcedureSession ds : dermSessionRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(ds.getFeeAmount()).subtract(nvl(ds.getDiscountAmount())).max(BigDecimal.ZERO);
            BigDecimal paid = nvl(ds.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DERM_SESSION",
                    ds.getId(),
                    ds.getSessionNumber(),
                    ds.getPatientId(),
                    ds.getPatientName(),
                    ds.getPatientMrn(),
                    null,
                    "DERMATOLOGY",
                    ds.getProcedureName(),
                    ds.getPerformedBy(),
                    ds.getStatus(),
                    net,
                    paid,
                    bal,
                    ds.getCreatedAt()
            ));
        }

        // 7. Already-issued unpaid / partially paid Invoices
        for (Invoice i : invoiceRepository.findPendingDueInvoices(normalized, limit)) {
            all.add(new PendingDueItem(
                    "INVOICE",
                    i.getId(),
                    i.getInvoiceNumber() != null ? i.getInvoiceNumber() : ("#" + i.getId()),
                    i.getPatient() != null ? i.getPatient().getId() : null,
                    i.getPatient() != null ? i.getPatient().getFullName() : "—",
                    i.getPatient() != null ? i.getPatient().getMrn() : null,
                    i.getPatient() != null ? i.getPatient().getPhone() : null,
                    i.getSourceModule() != null ? i.getSourceModule() : "LAB",
                    i.getSourceReference() != null ? i.getSourceReference() : (i.getNotes() != null ? i.getNotes() : "Issued Invoice"),
                    null,
                    i.getStatus().name(),
                    i.payableAmount(),
                    i.netPaid(),
                    i.balance(),
                    i.getIssuedAt() != null ? i.getIssuedAt() : i.getCreatedAt()
            ));
        }

        all.sort(Comparator.comparing(PendingDueItem::createdAt, Comparator.nullsLast(Comparator.reverseOrder())));
        return all;
    }

    /**
     * Atomically settles one or more selected doctor-assigned clinical orders and/or unpaid invoices
     * for a patient using split payment tenders (Cash / QR / Card / Bank / Cheque).
     * Automatically confirms draft Lab Orders, issues official IRD invoices, marks clinical records PAID,
     * avoids double GL posting, and returns a unified counter receipt + invoice details.
     */
    @Transactional
    public SettleItemsResponse settleItems(SettleItemsRequest req) {
        List<MutableTender> pool = new ArrayList<>();
        for (SplitPaymentTender t : req.payments()) {
            if (t.amount() != null && t.amount().signum() > 0) {
                pool.add(new MutableTender(t.amount(), t.method(), t.reference(), t.note()));
            }
        }
        if (pool.isEmpty()) {
            throw ApiException.badRequest("At least one positive payment tender is required.");
        }

        List<SettledItemResult> results = new ArrayList<>();
        List<BillingDtos.Detail> invoices = new ArrayList<>();
        BigDecimal grandTotalCollected = BigDecimal.ZERO;
        Long patientId = null;
        String patientName = null;
        String patientMrn = null;

        for (SettleItemRef item : req.items()) {
            BigDecimal remainingPool = pool.stream().map(m -> m.remaining).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (remainingPool.signum() <= 0) break;

            String kind = item.kind().trim().toUpperCase();
            SettlementOutcome out = switch (kind) {
                case "INVOICE" -> settleInvoice(item.id(), pool);
                case "LAB_ORDER" -> settleLabOrder(item.id(), pool);
                case "OPD_PROCEDURE" -> settleOpdProcedure(item.id(), pool);
                case "OPD_VISIT" -> settleOpdVisit(item.id(), pool);
                case "RADIOLOGY_ORDER" -> settleRadiologyOrder(item.id(), pool, req.buyerPan(), req.notes());
                case "DENTAL_VISIT" -> settleDentalVisit(item.id(), pool, req.buyerPan(), req.notes());
                case "DENTAL_TREATMENT" -> settleDentalTreatment(item.id(), pool, req.buyerPan(), req.notes());
                case "DERM_VISIT" -> settleDermVisit(item.id(), pool, req.buyerPan(), req.notes());
                case "DERM_SESSION" -> settleDermSession(item.id(), pool, req.buyerPan(), req.notes());
                default -> throw ApiException.badRequest("Unsupported billing item kind: " + kind);
            };

            if (out != null) {
                results.add(out.result());
                if (out.invoice() != null) invoices.add(out.invoice());
                grandTotalCollected = grandTotalCollected.add(out.result().amountCollected());
                if (patientName == null && out.patientName() != null) {
                    patientId = out.patientId();
                    patientName = out.patientName();
                    patientMrn = out.patientMrn();
                }
            }
        }

        LaboratoryProfile lab = laboratoryProfileService.require();
        String receiptNo = "RCP-" + (appClock.instant().toEpochMilli() % 10_000_000L);
        return new SettleItemsResponse(
                receiptNo,
                patientId,
                patientName != null ? patientName : "Patient",
                patientMrn,
                lab.getName(),
                lab.getAddressLine(),
                lab.getPhone(),
                lab.getPanNumber(),
                grandTotalCollected,
                req.payments(),
                results,
                invoices
        );
    }

    /**
     * Today's live Billing Counter KPI strip (now includes all unbilled doctor orders).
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

        List<PendingDueItem> allPending = pendingDues(null);
        BigDecimal duesTotal = allPending.stream().map(PendingDueItem::balanceDue).reduce(BigDecimal.ZERO, BigDecimal::add);
        long billsToday = invoiceRepository.countIssuedSince(startOfDay);

        return new CounterDashboardStats(
                total,
                cash,
                digital,
                card,
                refunds != null ? refunds : BigDecimal.ZERO,
                allPending.size(),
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

    // ---- Settlement Handlers (Zero Double GL) ----

    private static final class MutableTender {
        BigDecimal remaining;
        final PaymentMethod method;
        final String reference;
        final String note;

        MutableTender(BigDecimal amount, PaymentMethod method, String reference, String note) {
            this.remaining = amount;
            this.method = method;
            this.reference = reference;
            this.note = note;
        }
    }

    private record AllocatedSlice(BigDecimal amount, PaymentMethod method, String reference, String note) {}

    private record SettlementOutcome(SettledItemResult result, BillingDtos.Detail invoice,
                                     Long patientId, String patientName, String patientMrn) {}

    private List<AllocatedSlice> allocate(BigDecimal due, List<MutableTender> pool) {
        List<AllocatedSlice> slices = new ArrayList<>();
        BigDecimal need = due;
        for (MutableTender t : pool) {
            if (need.signum() <= 0) break;
            if (t.remaining.signum() <= 0) continue;
            BigDecimal take = need.min(t.remaining);
            slices.add(new AllocatedSlice(take, t.method, t.reference, t.note));
            t.remaining = t.remaining.subtract(take);
            need = need.subtract(take);
        }
        return slices;
    }

    private BillingDtos.Detail applySlicesToInvoice(Long invoiceId, List<AllocatedSlice> slices) {
        BillingDtos.Detail latest = invoiceService.get(invoiceId);
        for (AllocatedSlice s : slices) {
            if (s.amount().signum() <= 0) continue;
            latest = invoiceService.recordPayment(invoiceId, new BillingDtos.PaymentRequest(
                    s.amount(), s.method(), s.reference(),
                    StringUtils.hasText(s.note()) ? s.note() : "Billing Counter"
            ));
        }
        return latest;
    }

    private SettlementOutcome settleInvoice(Long invoiceId, List<MutableTender> pool) {
        BillingDtos.Detail existing = invoiceService.get(invoiceId);
        if (existing.balance().signum() <= 0) return null;
        List<AllocatedSlice> slices = allocate(existing.balance(), pool);
        BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (collected.signum() <= 0) return null;
        BillingDtos.Detail updated = applySlicesToInvoice(invoiceId, slices);
        return new SettlementOutcome(
                new SettledItemResult("INVOICE", invoiceId, updated.invoiceNumber(), "INVOICE",
                        "Invoice " + updated.invoiceNumber(), collected, updated.id(), updated.invoiceNumber()),
                updated, updated.patientId(), updated.patientName(), updated.patientMrn()
        );
    }

    private SettlementOutcome settleLabOrder(Long orderId, List<MutableTender> pool) {
        LabOrder order = labOrderRepository.findDetailedById(orderId)
                .orElseThrow(() -> ApiException.notFound("Lab order", orderId));
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw ApiException.conflict("Cannot bill a cancelled lab order: " + order.getOrderNumber());
        }
        if (order.getStatus() == OrderStatus.DRAFT) {
            labOrderService.confirm(orderId);
        }
        Optional<Invoice> existingOpt = invoiceRepository.findByOrderId(orderId);
        BillingDtos.Detail invDetail;
        if (existingOpt.isEmpty()) {
            BillingDtos.Detail draft = invoiceService.createFromOrder(orderId);
            invDetail = invoiceService.issue(draft.id());
        } else if (existingOpt.get().getStatus() == InvoiceStatus.DRAFT) {
            invDetail = invoiceService.issue(existingOpt.get().getId());
        } else {
            invDetail = invoiceService.get(existingOpt.get().getId());
        }
        List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
        BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (collected.signum() > 0) {
            invDetail = applySlicesToInvoice(invDetail.id(), slices);
        }
        String tests = order.getItems().stream().map(LabOrderItem::getTestName).collect(Collectors.joining(", "));
        return new SettlementOutcome(
                new SettledItemResult("LAB_ORDER", orderId, order.getOrderNumber(), "LAB",
                        tests.isBlank() ? order.getOrderNumber() : tests,
                        collected, invDetail.id(), invDetail.invoiceNumber()),
                invDetail, invDetail.patientId(), invDetail.patientName(), invDetail.patientMrn()
        );
    }

    private SettlementOutcome settleOpdProcedure(Long procOrderId, List<MutableTender> pool) {
        OpdProcedureOrder ord = TenantGuard.owned(opdProcedureOrderRepository.findById(procOrderId), OpdProcedureOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OpdProcedureOrder", procOrderId));
        BigDecimal net = nvl(ord.getNetAmount());
        BigDecimal prevPaid = nvl(ord.getPaidAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        if (ord.getPatientId() != null) {
            Long invId = ord.getInvoiceId();
            if (invId == null) {
                OpdProcedureDtos.ProcedureOrderResponse issued = opdProcedureService.issueInvoice(procOrderId);
                invId = issued.invoiceId();
                ord = opdProcedureOrderRepository.findById(procOrderId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                ord.setPaidAmount(nextPaid);
                ord.setPaymentMethod(slices.get(0).method().name());
                ord.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                opdProcedureOrderRepository.save(ord);
            }
            return new SettlementOutcome(
                    new SettledItemResult("OPD_PROCEDURE", procOrderId, ord.getOrderNumber(), "PROCEDURE",
                            ord.getProcedureName(), collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, ord.getPatientId(), ord.getPatientName(), ord.getPatientMrn()
            );
        }

        // Walk-in without MRN: settle directly via OpdProcedureService (posts GL 4020 once)
        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            opdProcedureService.collectPayment(procOrderId,
                    new OpdProcedureDtos.CollectProcedurePaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("OPD_PROCEDURE", procOrderId, ord.getOrderNumber(), "PROCEDURE",
                        ord.getProcedureName(), collected, null, null),
                null, null, ord.getPatientName(), ord.getPatientMrn()
        );
    }

    private SettlementOutcome settleOpdVisit(Long visitId, List<MutableTender> pool) {
        OpdVisit visit = TenantGuard.owned(opdVisitRepository.findById(visitId), OpdVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OpdVisit", visitId));
        BigDecimal net = nvl(visit.getNetFee());
        BigDecimal prevPaid = nvl(visit.getPaidAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        if (visit.getPatientId() != null) {
            Long invId = visit.getInvoiceId();
            if (invId == null) {
                OpdDtos.OpdVisitResponse issued = opdService.issueInvoice(visitId);
                invId = issued.invoiceId();
                visit = opdVisitRepository.findById(visitId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                visit.setPaidAmount(nextPaid);
                visit.setPaymentMethod(slices.get(0).method().name());
                visit.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                visit.setPaidAt(appClock.instant());
                opdVisitRepository.save(visit);
            }
            return new SettlementOutcome(
                    new SettledItemResult("OPD_VISIT", visitId, visit.getVisitNumber(), "OPD",
                            "OPD Consultation — " + visit.getDoctorName(), collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            opdService.collectFee(visitId, new OpdDtos.CollectFeeRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("OPD_VISIT", visitId, visit.getVisitNumber(), "OPD",
                        "OPD Consultation — " + visit.getDoctorName(), collected, null, null),
                null, null, visit.getPatientName(), visit.getPatientMrn()
        );
    }

    private SettlementOutcome settleRadiologyOrder(Long radOrderId, List<MutableTender> pool,
                                                   String buyerPan, String notes) {
        RadiologyOrder order = TenantGuard.owned(radiologyOrderRepository.findById(radOrderId), RadiologyOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("RadiologyOrder", radOrderId));
        BigDecimal total = nvl(order.getTotalAmount());
        BigDecimal prevPaid = nvl(order.getPaidAmount());
        BigDecimal due = total.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        String scans = order.getItems().stream().map(it -> it.getProcedureName()).collect(Collectors.joining(", "));
        if (scans.isBlank()) scans = "Radiology Study";

        // Full IRD invoice + GL 4050 path when patient is registered and no prior direct partial payment exists
        if (order.getPatientId() != null && prevPaid.signum() == 0) {
            Patient patient = patientRepository.findById(order.getPatientId())
                    .orElseThrow(() -> ApiException.notFound("Patient", order.getPatientId()));
            List<Invoice.LineInput> lines = order.getItems().isEmpty()
                    ? List.of(new Invoice.LineInput("RAD", scans, total, 1, BigDecimal.ZERO))
                    : order.getItems().stream()
                    .map(it -> new Invoice.LineInput(
                            StringUtils.hasText(it.getProcedureCode()) ? it.getProcedureCode() : "RAD",
                            it.getProcedureName(),
                            nvl(it.getPrice()),
                            1,
                            BigDecimal.ZERO))
                    .toList();
            Invoice inv = invoiceService.createAndIssueDepartmentInvoice(
                    patient, "RADIOLOGY", order.getOrderNumber(), lines,
                    DiscountType.NONE, BigDecimal.ZERO, BigDecimal.ZERO,
                    buyerPan, StringUtils.hasText(notes) ? notes : order.getNotes(),
                    null, null, order.getEncounterId());
            BillingDtos.Detail invDetail = invoiceService.get(inv.getId());
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(inv.getId(), slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(total);
                order.setPaidAmount(nextPaid);
                order.setPaymentMethod(slices.get(0).method().name());
                order.setPaymentStatus(nextPaid.compareTo(total) >= 0 ? "PAID" : "PARTIAL");
                order.setPaidAt(appClock.instant());
                radiologyOrderRepository.save(order);
            }
            return new SettlementOutcome(
                    new SettledItemResult("RADIOLOGY_ORDER", radOrderId, order.getOrderNumber(), "RADIOLOGY",
                            scans, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, order.getPatientId(), order.getPatientName(), order.getPatientMrn()
            );
        }

        // Walk-in or already-partially-paid directly in Radiology: delegate to RadiologyService (zero double GL)
        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            radiologyService.recordPayment(radOrderId, new RadiologyDtos.OrderPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("RADIOLOGY_ORDER", radOrderId, order.getOrderNumber(), "RADIOLOGY",
                        scans, collected, null, null),
                null, order.getPatientId(), order.getPatientName(), order.getPatientMrn()
        );
    }

    private SettlementOutcome settleDentalVisit(Long visitId, List<MutableTender> pool, String buyerPan, String notes) {
        DentalVisit visit = TenantGuard.owned(dentalVisitRepository.findById(visitId), DentalVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DentalVisit", visitId));
        BigDecimal fee = nvl(visit.getConsultationFee());
        BigDecimal prevPaid = nvl(visit.getPaidAmount());
        BigDecimal due = fee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        if (visit.getPatientId() != null) {
            Long invId = visit.getInvoiceId();
            if (invId == null) {
                DentalDtos.VisitResponse issued = dentalService.issueVisitInvoice(visitId,
                        new DentalDtos.IssueDentalInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                visit = dentalVisitRepository.findById(visitId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(fee);
                visit.setPaidAmount(nextPaid);
                visit.setPaymentMethod(slices.get(0).method().name());
                visit.setPaymentStatus(nextPaid.compareTo(fee) >= 0 ? "PAID" : "PARTIAL");
                dentalVisitRepository.save(visit);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DENTAL_VISIT", visitId, visit.getVisitNumber(), "DENTAL",
                            "Dental Consultation — " + visit.getDoctorName(), collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            dentalService.collectVisitFee(visitId, new DentalDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DENTAL_VISIT", visitId, visit.getVisitNumber(), "DENTAL",
                        "Dental Consultation", collected, null, null),
                null, null, visit.getPatientName(), visit.getPatientMrn()
        );
    }

    private SettlementOutcome settleDentalTreatment(Long txId, List<MutableTender> pool, String buyerPan, String notes) {
        DentalTreatmentSession s = TenantGuard.owned(dentalTreatmentRepository.findById(txId), DentalTreatmentSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DentalTreatmentSession", txId));
        BigDecimal net = nvl(s.getFeeAmount()).subtract(nvl(s.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal prevPaid = nvl(s.getPaidAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        if (s.getPatientId() != null) {
            Long invId = s.getInvoiceId();
            if (invId == null) {
                DentalDtos.TreatmentResponse issued = dentalService.issueTreatmentInvoice(txId,
                        new DentalDtos.IssueDentalInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                s = dentalTreatmentRepository.findById(txId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                s.setPaidAmount(nextPaid);
                s.setPaymentMethod(slices.get(0).method().name());
                s.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                dentalTreatmentRepository.save(s);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DENTAL_TREATMENT", txId, s.getSessionNumber(), "DENTAL",
                            s.getProcedureName(), collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, s.getPatientId(), s.getPatientName(), s.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            dentalService.collectTreatmentPayment(txId, new DentalDtos.CollectPaymentRequest(sl.amount(), sl.method().name()));
            collected = collected.add(sl.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DENTAL_TREATMENT", txId, s.getSessionNumber(), "DENTAL",
                        s.getProcedureName(), collected, null, null),
                null, null, s.getPatientName(), s.getPatientMrn()
        );
    }

    private SettlementOutcome settleDermVisit(Long visitId, List<MutableTender> pool, String buyerPan, String notes) {
        DermVisit visit = TenantGuard.owned(dermVisitRepository.findById(visitId), DermVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DermVisit", visitId));
        BigDecimal fee = nvl(visit.getConsultationFee());
        BigDecimal prevPaid = nvl(visit.getPaidAmount());
        BigDecimal due = fee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        if (visit.getPatientId() != null) {
            Long invId = visit.getInvoiceId();
            if (invId == null) {
                DermatologyDtos.VisitResponse issued = dermatologyService.issueVisitInvoice(visitId,
                        new DermatologyDtos.IssueDermInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                visit = dermVisitRepository.findById(visitId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(fee);
                visit.setPaidAmount(nextPaid);
                visit.setPaymentMethod(slices.get(0).method().name());
                visit.setPaymentStatus(nextPaid.compareTo(fee) >= 0 ? "PAID" : "PARTIAL");
                dermVisitRepository.save(visit);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DERM_VISIT", visitId, visit.getVisitNumber(), "DERMATOLOGY",
                            "Dermatology Consultation — " + visit.getDoctorName(), collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            dermatologyService.collectVisitFee(visitId, new DermatologyDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DERM_VISIT", visitId, visit.getVisitNumber(), "DERMATOLOGY",
                        "Dermatology Consultation", collected, null, null),
                null, null, visit.getPatientName(), visit.getPatientMrn()
        );
    }

    private SettlementOutcome settleDermSession(Long sessionId, List<MutableTender> pool, String buyerPan, String notes) {
        DermProcedureSession s = TenantGuard.owned(dermSessionRepository.findById(sessionId), DermProcedureSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DermProcedureSession", sessionId));
        BigDecimal net = nvl(s.getFeeAmount()).subtract(nvl(s.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal prevPaid = nvl(s.getPaidAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        if (s.getPatientId() != null) {
            Long invId = s.getInvoiceId();
            if (invId == null) {
                DermatologyDtos.SessionResponse issued = dermatologyService.issueSessionInvoice(sessionId,
                        new DermatologyDtos.IssueDermInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                s = dermSessionRepository.findById(sessionId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                s.setPaidAmount(nextPaid);
                s.setPaymentMethod(slices.get(0).method().name());
                s.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                dermSessionRepository.save(s);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DERM_SESSION", sessionId, s.getSessionNumber(), "DERMATOLOGY",
                            s.getProcedureName(), collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, s.getPatientId(), s.getPatientName(), s.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            dermatologyService.collectSessionPayment(sessionId, new DermatologyDtos.CollectPaymentRequest(sl.amount(), sl.method().name()));
            collected = collected.add(sl.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DERM_SESSION", sessionId, s.getSessionNumber(), "DERMATOLOGY",
                        s.getProcedureName(), collected, null, null),
                null, null, s.getPatientName(), s.getPatientMrn()
        );
    }

    // ---- Shift Helpers ----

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

    private static BigDecimal nvl(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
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
