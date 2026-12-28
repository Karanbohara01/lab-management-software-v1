package np.com.lims.opd.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceService;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.opd.dto.OpdProcedureDtos.*;
import np.com.lims.opd.entity.OpdProcedureCatalog;
import np.com.lims.opd.entity.OpdProcedureOrder;
import np.com.lims.opd.repository.OpdProcedureCatalogRepository;
import np.com.lims.opd.repository.OpdProcedureOrderRepository;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class OpdProcedureService {

    private static final String MODULE = "OPD";

    private final OpdProcedureCatalogRepository catalogRepository;
    private final OpdProcedureOrderRepository orderRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final InvoiceService invoiceService;
    private final AccountingBridgeService accountingBridgeService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    public OpdProcedureService(
            OpdProcedureCatalogRepository catalogRepository,
            OpdProcedureOrderRepository orderRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            InvoiceService invoiceService,
            AccountingBridgeService accountingBridgeService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.catalogRepository = catalogRepository;
        this.orderRepository = orderRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.invoiceService = invoiceService;
        this.accountingBridgeService = accountingBridgeService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    // ================= PROCEDURE CATALOG =================

    @Transactional(readOnly = true)
    public List<ProcedureCatalogResponse> listCatalog(boolean activeOnly) {
        List<OpdProcedureCatalog> items = activeOnly
                ? catalogRepository.findByActiveTrueOrderByCategoryAscNameAsc()
                : catalogRepository.findAllByOrderByCategoryAscNameAsc();
        return items.stream().map(this::toCatalogResponse).toList();
    }

    public ProcedureCatalogResponse createCatalogItem(ProcedureCatalogRequest req) {
        String code = req.code().trim().toUpperCase();
        if (catalogRepository.findByCodeIgnoreCase(code).isPresent()) {
            throw ApiException.conflict("Procedure code already exists: " + code);
        }
        OpdProcedureCatalog item = new OpdProcedureCatalog();
        applyCatalog(item, req, code);
        OpdProcedureCatalog saved = catalogRepository.save(item);
        auditService.record(MODULE, "PROCEDURE_CATALOG_CREATE", "OpdProcedureCatalog", saved.getId(),
                "Added OPD procedure " + saved.getCode() + " — " + saved.getName(), null, toCatalogResponse(saved));
        return toCatalogResponse(saved);
    }

    public ProcedureCatalogResponse updateCatalogItem(Long id, ProcedureCatalogRequest req) {
        OpdProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), OpdProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OpdProcedureCatalog", id));
        applyCatalog(item, req, req.code().trim().toUpperCase());
        OpdProcedureCatalog saved = catalogRepository.save(item);
        return toCatalogResponse(saved);
    }

    public List<ProcedureCatalogResponse> seedDefaultClinicProcedures() {
        record Starter(String code, String name, String category, String dept, String price, int mins) {}
        List<Starter> starters = List.of(
                new Starter("ECG-12",   "12-Lead ECG",                      "CARDIAC_DIAGNOSTIC", "Cardiology",        "400.00",  15),
                new Starter("NEB-01",   "Nebulization Therapy",             "RESPIRATORY",        "Pulmonology",       "250.00",  15),
                new Starter("DRS-MIN",  "Minor Wound Dressing",             "NURSING",            "Surgery",           "300.00",  15),
                new Starter("DRS-MAJ",  "Major / Debridement Dressing",     "MINOR_SURGERY",      "Surgery",           "750.00",  30),
                new Starter("SUT-01",   "Minor Wound Suturing (per site)",  "MINOR_SURGERY",      "Surgery",          "1200.00",  30),
                new Starter("SUT-REM",  "Suture / Stitch Removal",          "NURSING",            "Surgery",           "250.00",  10),
                new Starter("IV-CAN",   "IV Cannulation & Fluid Infusion",  "NURSING",            "Medicine",          "350.00",  20),
                new Starter("INJ-IM",   "IM / IV / SC Injection Charge",    "NURSING",            "Medicine",          "100.00",   5),
                new Starter("FOLEY-01", "Foley Catheterization",            "MINOR_SURGERY",      "Urology",           "800.00",  20),
                new Starter("POP-01",   "Plaster / POP Cast Application",   "ORTHO",              "Ortho",            "1500.00",  30),
                new Starter("IND-01",   "Abscess Incision & Drainage (I&D)","MINOR_SURGERY",      "Surgery",          "1800.00",  30),
                new Starter("EAR-SYR",  "Ear Syringing / Wax Removal",      "ENT",                "ENT",               "500.00",  15),
                new Starter("FB-REM",   "Superficial Foreign Body Removal", "MINOR_SURGERY",      "Surgery",           "900.00",  20),
                new Starter("GYN-PAP",  "Speculum Exam & Pap Smear",        "GYNAE",              "Gynae",             "800.00",  20),
                new Starter("OXY-HR",   "Oxygen Therapy (per hour)",        "RESPIRATORY",        "Pulmonology",       "300.00",  60)
        );
        for (Starter s : starters) {
            if (catalogRepository.findByCodeIgnoreCase(s.code()).isEmpty()) {
                OpdProcedureCatalog item = new OpdProcedureCatalog();
                item.setCode(s.code());
                item.setName(s.name());
                item.setCategory(s.category());
                item.setDepartmentName(s.dept());
                item.setUnitPrice(new BigDecimal(s.price()));
                item.setDurationMinutes(s.mins());
                item.setActive(true);
                catalogRepository.save(item);
            }
        }
        return listCatalog(false);
    }

    private void applyCatalog(OpdProcedureCatalog item, ProcedureCatalogRequest req, String code) {
        item.setCode(code);
        item.setName(req.name().trim());
        item.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : "NURSING");
        item.setDepartmentName(req.departmentName() != null && !req.departmentName().isBlank() ? req.departmentName().trim() : null);
        item.setUnitPrice(req.unitPrice().max(BigDecimal.ZERO));
        item.setDurationMinutes(req.durationMinutes() != null && req.durationMinutes() > 0 ? req.durationMinutes() : 15);
        if (req.active() != null) {
            item.setActive(req.active());
        }
    }

    // ================= PROCEDURE ORDERS & BILLING =================

    @Transactional(readOnly = true)
    public List<ProcedureOrderResponse> listOrders(LocalDate orderDate) {
        List<OpdProcedureOrder> list = orderDate != null
                ? orderRepository.findByOrderDateOrderByIdDesc(orderDate)
                : orderRepository.findAllByOrderByOrderDateDescIdDesc();
        return list.stream().map(this::toOrderResponse).toList();
    }

    public ProcedureOrderResponse createOrder(CreateProcedureOrderRequest req) {
        LocalDate today = appClock.today();
        OpdProcedureOrder ord = new OpdProcedureOrder();
        ord.setOrderNumber(nextOrderNumber(today));
        ord.setOrderDate(today);
        ord.setOpdVisitId(req.opdVisitId());

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            ord.setPatientId(p.getId());
            ord.setPatientName(p.getFullName());
            ord.setPatientMrn(p.getMrn());
            ord.setPatientPhone(p.getPhone());
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Patient is required");
            }
            ord.setPatientName(req.patientName().trim());
            ord.setPatientMrn(req.patientMrn());
            ord.setPatientPhone(req.patientPhone());
        }

        BigDecimal price = req.unitPrice() != null ? req.unitPrice().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        if (req.procedureId() != null) {
            OpdProcedureCatalog cat = TenantGuard.owned(catalogRepository.findById(req.procedureId()), OpdProcedureCatalog::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("OpdProcedureCatalog", req.procedureId()));
            ord.setProcedureId(cat.getId());
            ord.setProcedureCode(cat.getCode());
            ord.setProcedureName(req.procedureName() != null && !req.procedureName().isBlank() ? req.procedureName().trim() : cat.getName());
            ord.setCategory(cat.getCategory());
            ord.setDepartmentName(req.departmentName() != null && !req.departmentName().isBlank() ? req.departmentName().trim() : cat.getDepartmentName());
            if (req.unitPrice() == null) price = cat.getUnitPrice();
        } else {
            if (req.procedureName() == null || req.procedureName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Procedure is required");
            }
            ord.setProcedureCode("PROC");
            ord.setProcedureName(req.procedureName().trim());
            ord.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : "NURSING");
            ord.setDepartmentName(req.departmentName());
        }

        if (req.doctorId() != null) {
            Doctor doc = TenantGuard.owned(doctorRepository.findById(req.doctorId()), Doctor::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Doctor", req.doctorId()));
            ord.setDoctorId(doc.getId());
            ord.setDoctorName(doc.getFullName());
        } else {
            ord.setDoctorName(req.doctorName());
        }

        ord.setPerformedBy(req.performedBy() != null && !req.performedBy().isBlank() ? req.performedBy().trim() : CurrentUser.username());
        int qty = req.quantity() != null && req.quantity() > 0 ? req.quantity() : 1;
        BigDecimal gross = price.multiply(BigDecimal.valueOf(qty));
        BigDecimal discount = req.discountAmount() != null ? req.discountAmount().max(BigDecimal.ZERO).min(gross) : BigDecimal.ZERO;
        BigDecimal net = gross.subtract(discount).max(BigDecimal.ZERO);

        ord.setQuantity(qty);
        ord.setUnitPrice(price);
        ord.setDiscountAmount(discount);
        ord.setNetAmount(net);
        ord.setStatus("ORDERED");
        ord.setClinicalNotes(req.clinicalNotes());

        if (Boolean.TRUE.equals(req.collectPaymentNow()) && net.signum() > 0) {
            String method = req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod().toUpperCase() : "CASH";
            ord.setPaidAmount(net);
            ord.setPaymentStatus("PAID");
            ord.setPaymentMethod(method);
        } else if (net.signum() == 0) {
            ord.setPaymentStatus("PAID");
        } else {
            ord.setPaidAmount(BigDecimal.ZERO);
            ord.setPaymentStatus("UNPAID");
        }

        OpdProcedureOrder saved = orderRepository.save(ord);
        if (accountingBridgeService != null && saved.getPaidAmount() != null && saved.getPaidAmount().signum() > 0) {
            accountingBridgeService.onOpdProcedureCollected(
                    saved.getId(), saved.getOrderNumber(), saved.getPatientName(),
                    saved.getProcedureName(), saved.getPaidAmount(), saved.getPaymentMethod());
        }
        auditService.record(MODULE, "PROCEDURE_ORDER_CREATE", "OpdProcedureOrder", saved.getId(),
                "Ordered procedure " + saved.getProcedureName() + " (" + saved.getOrderNumber() + ") for " + saved.getPatientName(),
                null, toOrderResponse(saved));
        return toOrderResponse(saved);
    }

    public ProcedureOrderResponse updateStatus(Long id, String status) {
        OpdProcedureOrder ord = requireOrder(id);
        ord.setStatus(status.trim().toUpperCase());
        return toOrderResponse(orderRepository.save(ord));
    }

    public ProcedureOrderResponse collectPayment(Long id, CollectProcedurePaymentRequest req) {
        OpdProcedureOrder ord = requireOrder(id);
        BigDecimal prev = ord.getPaidAmount() != null ? ord.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal net = ord.getNetAmount() != null ? ord.getNetAmount() : BigDecimal.ZERO;
        BigDecimal next = prev.add(req.amount()).min(net);
        String method = req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod().toUpperCase() : "CASH";
        ord.setPaidAmount(next);
        ord.setPaymentMethod(method);
        ord.setPaymentStatus(next.compareTo(net) >= 0 ? "PAID" : next.signum() > 0 ? "PARTIAL" : "UNPAID");

        OpdProcedureOrder saved = orderRepository.save(ord);
        BigDecimal delta = next.subtract(prev);
        if (delta.signum() > 0 && saved.getInvoiceId() == null && accountingBridgeService != null) {
            accountingBridgeService.onOpdProcedureCollected(
                    saved.getId(), saved.getOrderNumber(), saved.getPatientName(),
                    saved.getProcedureName(), delta, method);
        }
        return toOrderResponse(saved);
    }

    public ProcedureOrderResponse issueInvoice(Long id) {
        OpdProcedureOrder ord = requireOrder(id);
        if (ord.getInvoiceId() != null) {
            throw ApiException.conflict("IRD tax invoice already issued: " + ord.getInvoiceNumber());
        }
        if (ord.getPatientId() == null) {
            throw ApiException.conflict("Registered patient (MRN) is required to issue an official IRD tax invoice");
        }
        if (ord.getNetAmount() == null || ord.getNetAmount().signum() <= 0) {
            throw ApiException.conflict("Cannot issue IRD invoice for a zero-amount procedure");
        }
        Patient patient = TenantGuard.owned(patientRepository.findById(ord.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", ord.getPatientId()));

        Invoice.LineInput line = new Invoice.LineInput(
                ord.getProcedureCode() != null ? ord.getProcedureCode() : "OPD-PROC",
                ord.getProcedureName(),
                ord.getUnitPrice(),
                ord.getQuantity(),
                ord.getDiscountAmount());

        Invoice inv = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                "OPD",
                ord.getOrderNumber(),
                List.of(line),
                DiscountType.NONE,
                BigDecimal.ZERO,
                null,
                null,
                ord.getClinicalNotes(),
                ord.getPaidAmount(),
                mapMethod(ord.getPaymentMethod()),
                null);

        if (accountingBridgeService != null) {
            accountingBridgeService.reverseOpdProcedureJournals(ord.getId(), inv.getInvoiceNumber());
        }
        ord.setInvoiceId(inv.getId());
        ord.setInvoiceNumber(inv.getInvoiceNumber());
        OpdProcedureOrder saved = orderRepository.save(ord);
        auditService.record(MODULE, "PROCEDURE_INVOICE_ISSUE", "OpdProcedureOrder", id,
                "Issued IRD invoice " + inv.getInvoiceNumber() + " for procedure " + saved.getOrderNumber(),
                null, Map.of("invoiceId", inv.getId(), "invoiceNumber", inv.getInvoiceNumber()));
        return toOrderResponse(saved);
    }

    private OpdProcedureOrder requireOrder(Long id) {
        return TenantGuard.owned(orderRepository.findById(id), OpdProcedureOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OpdProcedureOrder", id));
    }

    private String nextOrderNumber(LocalDate date) {
        String yr = String.valueOf(date.getYear());
        long seq = sequenceService.next("OPD_PROC_" + yr);
        return String.format("PROC-%s-%04d", yr, seq);
    }

    private static PaymentMethod mapMethod(String raw) {
        if (raw == null) return PaymentMethod.CASH;
        return switch (raw.trim().toUpperCase()) {
            case "CARD" -> PaymentMethod.CARD;
            case "BANK_TRANSFER", "BANK" -> PaymentMethod.BANK_TRANSFER;
            case "DIGITAL_WALLET", "QR", "ESEWA", "KHALTI", "FONEPAY" -> PaymentMethod.DIGITAL_WALLET;
            case "CHEQUE" -> PaymentMethod.CHEQUE;
            default -> PaymentMethod.CASH;
        };
    }

    private ProcedureCatalogResponse toCatalogResponse(OpdProcedureCatalog c) {
        return new ProcedureCatalogResponse(
                c.getId(), c.getCode(), c.getName(), c.getCategory(),
                c.getDepartmentName(), c.getUnitPrice(), c.getDurationMinutes(), c.isActive());
    }

    private ProcedureOrderResponse toOrderResponse(OpdProcedureOrder o) {
        return new ProcedureOrderResponse(
                o.getId(), o.getOrderNumber(), o.getOrderDate(), o.getOpdVisitId(), o.getPatientId(),
                o.getPatientName(), o.getPatientMrn(), o.getPatientPhone(), o.getProcedureId(),
                o.getProcedureCode(), o.getProcedureName(), o.getCategory(), o.getDepartmentName(),
                o.getDoctorId(), o.getDoctorName(), o.getPerformedBy(), o.getQuantity(),
                o.getUnitPrice(), o.getDiscountAmount(), o.getNetAmount(), o.getPaidAmount(),
                o.getPaymentStatus(), o.getPaymentMethod(), o.getStatus(), o.getInvoiceId(),
                o.getInvoiceNumber(), o.getClinicalNotes(), o.getCreatedAt());
    }
}
