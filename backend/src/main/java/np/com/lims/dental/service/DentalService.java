package np.com.lims.dental.service;

import np.com.lims.billing.InvoiceService;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.model.Priority;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.communication.PatientFollowUpService;
import np.com.lims.communication.dto.CommunicationDtos;
import np.com.lims.dental.dto.DentalDtos.*;
import np.com.lims.dental.entity.DentalPrescriptionLink;
import np.com.lims.dental.entity.DentalProcedureCatalog;
import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalPrescriptionLinkRepository;
import np.com.lims.dental.repository.DentalProcedureCatalogRepository;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.inventory.InventoryItemService;
import np.com.lims.inventory.dto.InventoryDtos;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.dto.OrderDtos;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.dto.PharmacyDtos;
import np.com.lims.pharmacy.service.PharmacyPrescriptionService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

@Service
@Transactional
public class DentalService {

    private final DentalProcedureCatalogRepository catalogRepository;
    private final DentalVisitRepository visitRepository;
    private final DentalTreatmentSessionRepository sessionRepository;
    private final DentalPrescriptionLinkRepository prescriptionLinkRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final PharmacyPrescriptionService pharmacyPrescriptionService;
    private final LabOrderService labOrderService;
    private final InvoiceService invoiceService;
    private final PatientFollowUpService patientFollowUpService;
    private final InventoryItemService inventoryItemService;

    public DentalService(
            DentalProcedureCatalogRepository catalogRepository,
            DentalVisitRepository visitRepository,
            DentalTreatmentSessionRepository sessionRepository,
            DentalPrescriptionLinkRepository prescriptionLinkRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            PharmacyPrescriptionService pharmacyPrescriptionService,
            LabOrderService labOrderService,
            InvoiceService invoiceService,
            PatientFollowUpService patientFollowUpService,
            InventoryItemService inventoryItemService) {
        this.catalogRepository = catalogRepository;
        this.visitRepository = visitRepository;
        this.sessionRepository = sessionRepository;
        this.prescriptionLinkRepository = prescriptionLinkRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.pharmacyPrescriptionService = pharmacyPrescriptionService;
        this.labOrderService = labOrderService;
        this.invoiceService = invoiceService;
        this.patientFollowUpService = patientFollowUpService;
        this.inventoryItemService = inventoryItemService;
    }

    @Transactional(readOnly = true)
    public DentalStatsResponse getStats(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        List<DentalVisit> dayVisits = visitRepository.findByVisitDate(target);
        List<DentalTreatmentSession> daySessions = sessionRepository.findByScheduledDate(target);

        BigDecimal collected = dayVisits.stream()
                .map(DentalVisit::getPaidAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .add(daySessions.stream().map(DentalTreatmentSession::getPaidAmount).reduce(BigDecimal.ZERO, BigDecimal::add));

        BigDecimal pendingVisits = dayVisits.stream()
                .filter(v -> !"CANCELLED".equals(v.getStatus()))
                .map(v -> v.getConsultationFee().subtract(v.getPaidAmount()).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal pendingSessions = daySessions.stream()
                .filter(s -> !"CANCELLED".equals(s.getStatus()))
                .map(s -> s.getFeeAmount().subtract(s.getDiscountAmount()).subtract(s.getPaidAmount()).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new DentalStatsResponse(
                dayVisits.size(),
                sessionRepository.countActiveTreatments(),
                sessionRepository.countCompletedOnDate(target),
                sessionRepository.countActivePackages(),
                collected,
                pendingVisits.add(pendingSessions)
        );
    }

    // ================= CATALOG =================

    @Transactional(readOnly = true)
    public List<CatalogResponse> listCatalog(String category, boolean activeOnly) {
        return catalogRepository.findFiltered(category, activeOnly).stream()
                .map(this::toCatalogResponse)
                .toList();
    }

    public CatalogResponse createCatalogItem(CatalogRequest req) {
        TenantContext.require();
        String code = req.code().trim().toUpperCase();
        if (catalogRepository.existsByCodeIgnoreCase(code)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Dental procedure code already exists: " + code);
        }
        DentalProcedureCatalog item = new DentalProcedureCatalog();
        applyCatalogFields(item, req, code);
        item.setActive(true);
        return toCatalogResponse(catalogRepository.save(item));
    }

    public CatalogResponse updateCatalogItem(Long id, CatalogRequest req) {
        DentalProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), DentalProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental procedure", id));
        String code = req.code().trim().toUpperCase();
        applyCatalogFields(item, req, code);
        return toCatalogResponse(catalogRepository.save(item));
    }

    public CatalogResponse toggleCatalogActive(Long id) {
        DentalProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), DentalProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental procedure", id));
        item.setActive(!item.isActive());
        return toCatalogResponse(catalogRepository.save(item));
    }

    public List<CatalogResponse> seedStarterProtocols() {
        TenantContext.require();
        List<CatalogRequest> defaults = List.of(
                new CatalogRequest("SCAL-POL", "Ultrasonic Scaling & Polishing", "PERIODONTICS", 1, 30, new BigDecimal("1800.00"), null, false, "Pacemaker (caution with ultrasonic scaler), severe thrombocytopenia"),
                new CatalogRequest("COMP-FILL", "Light-Cure Composite Restoration", "RESTORATIVE", 1, 30, new BigDecimal("2200.00"), null, true, "Deep subgingival margin unable to isolate moisture"),
                new CatalogRequest("RCT-MOL", "Root Canal Treatment (Molar)", "ENDODONTICS", 3, 45, new BigDecimal("3000.00"), new BigDecimal("8000.00"), true, "Non-restorable root fracture, uncontrolled bleeding"),
                new CatalogRequest("CRN-ZIR", "Zirconia Ceramic Crown", "PROSTHODONTICS", 2, 40, new BigDecimal("6500.00"), new BigDecimal("12000.00"), true, "Insufficient ferrule or untreated periapical pathology"),
                new CatalogRequest("EXT-SIMP", "Simple Tooth Extraction", "ORAL_SURGERY", 1, 25, new BigDecimal("1500.00"), null, true, "Uncontrolled hypertension, recent bisphosphonate IV therapy, INR > 3.0"),
                new CatalogRequest("EXT-IMP", "Surgical Impacted 3rd Molar Extraction", "ORAL_SURGERY", 1, 50, new BigDecimal("5500.00"), null, true, "Inferior alveolar nerve proximity risk, trismus, anticoagulant therapy"),
                new CatalogRequest("IMP-TITAN", "Titanium Dental Implant (2-Stage Package)", "IMPLANTOLOGY", 3, 60, new BigDecimal("25000.00"), new BigDecimal("65000.00"), true, "Uncontrolled HbA1c > 8%, heavy smoking, inadequate alveolar bone volume"),
                new CatalogRequest("ORTHO-MTL", "Comprehensive Metal Braces (12-Visit Ortho Package)", "ORTHODONTICS", 12, 30, new BigDecimal("3500.00"), new BigDecimal("42000.00"), false, "Active generalized periodontitis, poor oral hygiene compliance"),
                new CatalogRequest("ORTHO-ALN", "Clear Aligner Therapy (10-Stage Package)", "ORTHODONTICS", 10, 30, new BigDecimal("9500.00"), new BigDecimal("85000.00"), false, "Severe skeletal discrepancy requiring orthognathic surgery"),
                new CatalogRequest("IOPA-XRAY", "Digital RVG / IOPA Tooth X-Ray", "RADIOLOGY_DENTAL", 1, 10, new BigDecimal("500.00"), null, true, "First-trimester pregnancy (use lead apron & thyroid collar)")
        );
        for (CatalogRequest req : defaults) {
            if (!catalogRepository.existsByCodeIgnoreCase(req.code())) {
                DentalProcedureCatalog item = new DentalProcedureCatalog();
                applyCatalogFields(item, req, req.code());
                item.setActive(true);
                catalogRepository.save(item);
            }
        }
        return listCatalog(null, false);
    }

    private static void applyCatalogFields(DentalProcedureCatalog item, CatalogRequest req, String code) {
        item.setCode(code);
        item.setName(req.name().trim());
        item.setCategory(req.category().trim().toUpperCase());
        item.setDefaultSessions(req.defaultSessions() != null && req.defaultSessions() > 0 ? req.defaultSessions() : 1);
        item.setDurationMinutes(req.durationMinutes() != null && req.durationMinutes() > 0 ? req.durationMinutes() : 30);
        item.setUnitPrice(req.unitPrice().max(BigDecimal.ZERO));
        item.setPackagePrice(req.packagePrice() != null ? req.packagePrice().max(BigDecimal.ZERO) : null);
        item.setToothRequired(req.toothRequired() == null || req.toothRequired());
        item.setContraindications(req.contraindications());
        item.setConsumableItemId(req.consumableItemId());
        item.setConsumableQty(req.consumableQty() != null && req.consumableQty().signum() > 0 ? req.consumableQty() : null);
    }

    // ================= VISITS & ODONTOGRAM EMR =================

    @Transactional(readOnly = true)
    public Page<VisitResponse> listVisits(LocalDate visitDate, String status, String search, Pageable pageable) {
        return visitRepository.searchVisits(visitDate, status, search, pageable)
                .map(this::toVisitResponse);
    }

    @Transactional(readOnly = true)
    public List<VisitResponse> getVisitsByPatient(Long patientId) {
        return visitRepository.findByPatientIdOrderByVisitDateDescIdDesc(patientId).stream()
                .map(this::toVisitResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public VisitDetailResponse getVisitDetail(Long id) {
        DentalVisit visit = requireVisit(id);
        List<TreatmentResponse> treatments = sessionRepository.findByVisitIdOrderByIdAsc(id).stream()
                .map(this::toTreatmentResponse)
                .toList();
        List<PrescriptionLinkResponse> prescriptions = prescriptionLinkRepository.findByVisitIdOrderByCreatedAtDescIdDesc(id).stream()
                .map(this::toRxLinkResponse)
                .toList();
        return new VisitDetailResponse(toVisitResponse(visit), treatments, prescriptions);
    }

    public VisitResponse createVisit(CreateVisitRequest req) {
        TenantContext.require();
        LocalDate today = LocalDate.now();
        long seq = visitRepository.countByVisitDate(today) + 1;
        String visitNumber = String.format("DENT-%s-%03d-%s", today.format(DateTimeFormatter.BASIC_ISO_DATE), seq, randomTag());

        DentalVisit visit = new DentalVisit();
        visit.setVisitNumber(visitNumber);
        visit.setVisitDate(today);

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            visit.setPatientId(p.getId());
            visit.setPatientName(p.getFullName());
            visit.setPatientMrn(p.getMrn());
            visit.setPatientPhone(p.getPhone());
            visit.setPatientAgeGender(formatAgeGender(p));
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Patient name is required");
            }
            visit.setPatientName(req.patientName().trim());
            visit.setPatientMrn(req.patientMrn());
            visit.setPatientPhone(req.patientPhone());
            visit.setPatientAgeGender(req.patientAgeGender());
        }

        if (req.doctorId() != null) {
            Doctor doc = TenantGuard.owned(doctorRepository.findById(req.doctorId()), Doctor::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Doctor", req.doctorId()));
            visit.setDoctorId(doc.getId());
            visit.setDoctorName(doc.getFullName());
        } else {
            visit.setDoctorName(req.doctorName() != null && !req.doctorName().isBlank() ? req.doctorName().trim() : "Dental Surgeon");
        }

        visit.setVisitType(req.visitType() != null && !req.visitType().isBlank() ? req.visitType().trim().toUpperCase() : "CONSULTATION");
        visit.setChiefComplaint(req.chiefComplaint());
        visit.setMedicalAlerts(req.medicalAlerts());
        visit.setStatus("CHECKED_IN");

        BigDecimal fee = req.consultationFee() != null ? req.consultationFee().max(BigDecimal.ZERO) : new BigDecimal("600.00");
        visit.setConsultationFee(fee);
        if (Boolean.TRUE.equals(req.collectPaymentNow()) && fee.compareTo(BigDecimal.ZERO) > 0) {
            visit.setPaidAmount(fee);
            visit.setPaymentStatus("PAID");
            visit.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : "CASH");
        } else if (fee.compareTo(BigDecimal.ZERO) == 0) {
            visit.setPaymentStatus("PAID");
        } else {
            visit.setPaidAmount(BigDecimal.ZERO);
            visit.setPaymentStatus("UNPAID");
        }

        return toVisitResponse(visitRepository.save(visit));
    }

    public VisitResponse updateVisitStatus(Long id, String status) {
        DentalVisit visit = requireVisit(id);
        if (status == null || status.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Status is required");
        }
        visit.setStatus(status.trim().toUpperCase());
        return toVisitResponse(visitRepository.save(visit));
    }

    public VisitResponse saveEmr(Long id, UpdateEmrRequest req) {
        DentalVisit visit = requireVisit(id);
        LocalDate previousFollowUp = visit.getFollowUpDate();
        if (req.chiefComplaint() != null) visit.setChiefComplaint(req.chiefComplaint());
        visit.setMedicalAlerts(req.medicalAlerts());
        visit.setOralHygieneStatus(req.oralHygieneStatus());
        visit.setPeriodontalNotes(req.periodontalNotes());
        visit.setOcclusionType(req.occlusionType());
        visit.setDiagnosis(req.diagnosis());
        visit.setTreatmentPlan(req.treatmentPlan());
        if (req.odontogramJson() != null) {
            visit.setOdontogramJson(req.odontogramJson());
        }
        visit.setHomeCareAdvice(req.homeCareAdvice());
        visit.setFollowUpDate(req.followUpDate());
        if (req.status() != null && !req.status().isBlank()) {
            visit.setStatus(req.status().trim().toUpperCase());
        } else if ("CHECKED_IN".equals(visit.getStatus())) {
            visit.setStatus("IN_CONSULTATION");
        }
        DentalVisit saved = visitRepository.save(visit);

        if (req.followUpDate() != null
                && !req.followUpDate().isBefore(LocalDate.now())
                && !req.followUpDate().equals(previousFollowUp)) {
            String reason = saved.getDiagnosis() != null && !saved.getDiagnosis().isBlank()
                    ? "Dental follow-up (" + truncate(saved.getDiagnosis(), 80) + ")"
                    : "Dental & Oral Surgery follow-up";
            scheduleAutoFollowUpReminder(saved.getPatientId(), req.followUpDate(), reason);
        }

        return toVisitResponse(saved);
    }

    public VisitResponse collectVisitFee(Long id, CollectPaymentRequest req) {
        DentalVisit visit = requireVisit(id);
        BigDecimal previousPaid = visit.getPaidAmount();
        BigDecimal newPaid = previousPaid.add(req.amount()).min(visit.getConsultationFee());
        String method = req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod() : "CASH";
        visit.setPaidAmount(newPaid);
        visit.setPaymentMethod(method);
        if (newPaid.compareTo(visit.getConsultationFee()) >= 0) {
            visit.setPaymentStatus("PAID");
        } else if (newPaid.compareTo(BigDecimal.ZERO) > 0) {
            visit.setPaymentStatus("PARTIAL");
        }
        DentalVisit saved = visitRepository.save(visit);
        syncLinkedInvoicePayment(saved.getInvoiceId(), newPaid.subtract(previousPaid), method, saved.getVisitNumber());
        return toVisitResponse(saved);
    }

    public VisitResponse issueVisitInvoice(Long id, IssueDentalInvoiceRequest req) {
        DentalVisit visit = requireVisit(id);
        if ("CANCELLED".equals(visit.getStatus())) {
            throw ApiException.conflict("Cannot issue an IRD tax invoice for a cancelled visit");
        }
        if (visit.getInvoiceId() != null) {
            throw ApiException.conflict("IRD tax invoice already issued: " + visit.getInvoiceNumber());
        }
        if (visit.getPatientId() == null) {
            throw ApiException.conflict("Link a registered patient (MRN) before issuing an IRD tax invoice");
        }
        if (visit.getConsultationFee() == null || visit.getConsultationFee().signum() <= 0) {
            throw ApiException.conflict("Cannot issue an IRD tax invoice for a zero-fee consultation");
        }

        Patient patient = TenantGuard.owned(patientRepository.findById(visit.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", visit.getPatientId()));

        String lineName = truncate("Dental Consultation — " + visit.getDoctorName(), 160);
        Invoice.LineInput line = new Invoice.LineInput("DENT-CONSULT", lineName, visit.getConsultationFee(), 1, BigDecimal.ZERO);

        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                "DENTAL",
                visit.getVisitNumber(),
                List.of(line),
                DiscountType.NONE,
                BigDecimal.ZERO,
                req != null ? req.taxRate() : null,
                req != null ? req.buyerPan() : null,
                req != null ? req.notes() : null,
                visit.getPaidAmount(),
                mapPaymentMethod(visit.getPaymentMethod()));

        visit.setInvoiceId(invoice.getId());
        visit.setInvoiceNumber(invoice.getInvoiceNumber());
        return toVisitResponse(visitRepository.save(visit));
    }

    // ================= DENTAL TREATMENTS, ORTHO & IMPLANT PACKAGES =================

    @Transactional(readOnly = true)
    public Page<TreatmentResponse> listTreatments(String status, String category, Long patientId, String search, Pageable pageable) {
        return sessionRepository.searchTreatments(status, category, patientId, search, pageable)
                .map(this::toTreatmentResponse);
    }

    public TreatmentResponse createTreatment(CreateTreatmentRequest req) {
        TenantContext.require();
        Patient patient = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));

        DentalProcedureCatalog catalogItem = null;
        if (req.procedureId() != null) {
            catalogItem = TenantGuard.owned(catalogRepository.findById(req.procedureId()), DentalProcedureCatalog::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Dental procedure", req.procedureId()));
        }

        LocalDate schedDate = req.scheduledDate() != null ? req.scheduledDate() : LocalDate.now();
        long seq = sessionRepository.countByScheduledDate(schedDate) + 1;
        String sessionNumber = String.format("DTX-%s-%03d-%s", schedDate.format(DateTimeFormatter.BASIC_ISO_DATE), seq, randomTag());

        DentalTreatmentSession s = new DentalTreatmentSession();
        s.setSessionNumber(sessionNumber);
        s.setVisitId(req.visitId());
        s.setPatientId(patient.getId());
        s.setPatientName(patient.getFullName());
        s.setPatientMrn(patient.getMrn());

        if (catalogItem != null) {
            s.setProcedureId(catalogItem.getId());
            s.setProcedureName(req.procedureName() != null && !req.procedureName().isBlank() ? req.procedureName().trim() : catalogItem.getName());
            s.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : catalogItem.getCategory());
            int total = req.totalSessions() != null && req.totalSessions() > 0 ? req.totalSessions() : catalogItem.getDefaultSessions();
            s.setTotalSessions(total);
            BigDecimal defaultFee = Boolean.TRUE.equals(req.usePackagePrice())
                    ? (catalogItem.getPackagePrice() != null ? catalogItem.getPackagePrice() : catalogItem.getUnitPrice().multiply(BigDecimal.valueOf(total)))
                    : catalogItem.getUnitPrice();
            s.setFeeAmount(req.feeAmount() != null ? req.feeAmount().max(BigDecimal.ZERO) : defaultFee);
            s.setConsumableItemId(catalogItem.getConsumableItemId());
            s.setConsumableQty(catalogItem.getConsumableQty());
        } else {
            if (req.procedureName() == null || req.procedureName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Procedure name is required");
            }
            s.setProcedureName(req.procedureName().trim());
            s.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : "RESTORATIVE");
            s.setTotalSessions(req.totalSessions() != null && req.totalSessions() > 0 ? req.totalSessions() : 1);
            s.setFeeAmount(req.feeAmount() != null ? req.feeAmount().max(BigDecimal.ZERO) : BigDecimal.ZERO);
        }

        if (req.packageCode() != null && !req.packageCode().isBlank()) {
            String pkg = req.packageCode().trim().toUpperCase();
            int nextIndex = sessionRepository.findMaxSessionIndexByPackageCode(pkg) + 1;
            s.setPackageCode(pkg);
            s.setSessionIndex(nextIndex);
            if (req.feeAmount() == null) {
                s.setFeeAmount(BigDecimal.ZERO);
            }
        } else if (Boolean.TRUE.equals(req.usePackagePrice()) && s.getTotalSessions() > 1) {
            s.setPackageCode(String.format("DPKG-%s-%s", schedDate.format(DateTimeFormatter.BASIC_ISO_DATE), randomTag()));
            s.setSessionIndex(1);
        } else {
            s.setSessionIndex(1);
        }

        s.setToothNumbers(req.toothNumbers());
        s.setToothSurfaces(req.toothSurfaces());
        s.setArch(req.arch());
        s.setScheduledDate(schedDate);
        s.setPerformedBy(req.performedBy() != null && !req.performedBy().isBlank() ? req.performedBy() : CurrentUser.username());
        s.setStatus("SCHEDULED");

        BigDecimal discount = req.discountAmount() != null ? req.discountAmount().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        BigDecimal net = s.getFeeAmount().subtract(discount).max(BigDecimal.ZERO);
        s.setDiscountAmount(discount);

        if (Boolean.TRUE.equals(req.collectPaymentNow()) && net.compareTo(BigDecimal.ZERO) > 0) {
            s.setPaidAmount(net);
            s.setPaymentStatus("PAID");
            s.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : "CASH");
        } else if (net.compareTo(BigDecimal.ZERO) == 0) {
            s.setPaymentStatus("PAID");
            if (s.getPackageCode() != null && s.getSessionIndex() > 1) {
                s.setPaymentMethod("PACKAGE");
            }
        } else {
            s.setPaidAmount(BigDecimal.ZERO);
            s.setPaymentStatus("UNPAID");
        }

        DentalTreatmentSession saved = sessionRepository.save(s);
        if (saved.getScheduledDate() != null && saved.getScheduledDate().isAfter(LocalDate.now())) {
            scheduleAutoFollowUpReminder(
                    saved.getPatientId(),
                    saved.getScheduledDate().minusDays(1),
                    "Dental / Ortho Session #" + saved.getSessionIndex() + "/" + saved.getTotalSessions()
                            + " (" + saved.getProcedureName() + ") on " + saved.getScheduledDate()
            );
        }
        return toTreatmentResponse(saved);
    }

    public TreatmentResponse bookNextPackageSession(Long existingId, BookNextPackageSessionRequest req) {
        DentalTreatmentSession prev = requireTreatment(existingId);
        String pkg = prev.getPackageCode();
        if (pkg == null || pkg.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Treatment is not part of a multi-visit ortho/implant/RCT package");
        }
        int nextIdx = sessionRepository.findMaxSessionIndexByPackageCode(pkg) + 1;
        if (nextIdx > prev.getTotalSessions()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "All visits in this treatment package are already scheduled");
        }

        LocalDate schedDate = req != null && req.scheduledDate() != null ? req.scheduledDate() : LocalDate.now().plusWeeks(3);
        long seq = sessionRepository.countByScheduledDate(schedDate) + 1;
        String sessionNumber = String.format("DTX-%s-%03d-%s", schedDate.format(DateTimeFormatter.BASIC_ISO_DATE), seq, randomTag());

        DentalTreatmentSession next = new DentalTreatmentSession();
        next.setSessionNumber(sessionNumber);
        next.setVisitId(prev.getVisitId());
        next.setPatientId(prev.getPatientId());
        next.setPatientName(prev.getPatientName());
        next.setPatientMrn(prev.getPatientMrn());
        next.setProcedureId(prev.getProcedureId());
        next.setProcedureName(prev.getProcedureName());
        next.setCategory(prev.getCategory());
        next.setPackageCode(pkg);
        next.setSessionIndex(nextIdx);
        next.setTotalSessions(prev.getTotalSessions());
        next.setToothNumbers(req != null && req.toothNumbers() != null && !req.toothNumbers().isBlank() ? req.toothNumbers() : prev.getToothNumbers());
        next.setToothSurfaces(prev.getToothSurfaces());
        next.setArch(prev.getArch());
        next.setScheduledDate(schedDate);
        next.setPerformedBy(req != null && req.performedBy() != null && !req.performedBy().isBlank() ? req.performedBy() : prev.getPerformedBy());
        next.setConsumableItemId(prev.getConsumableItemId());
        next.setConsumableQty(prev.getConsumableQty());
        next.setStatus("SCHEDULED");
        next.setFeeAmount(BigDecimal.ZERO);
        next.setDiscountAmount(BigDecimal.ZERO);
        next.setPaidAmount(BigDecimal.ZERO);
        next.setPaymentStatus("PAID");
        next.setPaymentMethod("PACKAGE");

        DentalTreatmentSession savedNext = sessionRepository.save(next);
        if (savedNext.getScheduledDate() != null && savedNext.getScheduledDate().isAfter(LocalDate.now())) {
            scheduleAutoFollowUpReminder(
                    savedNext.getPatientId(),
                    savedNext.getScheduledDate().minusDays(1),
                    "Dental Package Visit #" + savedNext.getSessionIndex() + "/" + savedNext.getTotalSessions()
                            + " (" + savedNext.getProcedureName() + ") on " + savedNext.getScheduledDate()
            );
        }
        return toTreatmentResponse(savedNext);
    }

    public TreatmentResponse signConsent(Long id, SignConsentRequest req) {
        DentalTreatmentSession s = requireTreatment(id);
        if ("CANCELLED".equals(s.getStatus())) {
            throw ApiException.conflict("Cannot capture consent signature for a cancelled treatment");
        }
        String sig = req.signatureDataUrl() != null ? req.signatureDataUrl().trim() : "";
        if (!sig.startsWith("data:image/png;base64,") || sig.length() > 350_000) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Valid PNG touch signature is required");
        }
        s.setConsentSigned(true);
        s.setConsentSignatureData(sig);
        s.setConsentSignedAt(Instant.now());
        s.setConsentSignedBy(req.signedBy() != null && !req.signedBy().isBlank()
                ? req.signedBy().trim()
                : s.getPatientName());
        if ("SCHEDULED".equals(s.getStatus())) {
            s.setStatus("CONSENT_SIGNED");
        }
        return toTreatmentResponse(sessionRepository.save(s));
    }

    public TreatmentResponse updateTreatment(Long id, UpdateTreatmentRequest req) {
        DentalTreatmentSession s = requireTreatment(id);
        if (req.toothNumbers() != null) s.setToothNumbers(req.toothNumbers());
        if (req.toothSurfaces() != null) s.setToothSurfaces(req.toothSurfaces());
        if (req.arch() != null) s.setArch(req.arch());
        if (req.anesthesiaUsed() != null) s.setAnesthesiaUsed(req.anesthesiaUsed());
        if (req.clinicalNotes() != null) s.setClinicalNotes(req.clinicalNotes());
        if (req.postOpInstructions() != null) s.setPostOpInstructions(req.postOpInstructions());
        if (req.complications() != null) s.setComplications(req.complications());
        if (req.consentSigned() != null) s.setConsentSigned(req.consentSigned());
        if (req.performedBy() != null && !req.performedBy().isBlank()) s.setPerformedBy(req.performedBy());

        if (!s.isConsumableDeducted()) {
            if (req.consumableItemId() != null) {
                s.setConsumableItemId(req.consumableItemId() > 0 ? req.consumableItemId() : null);
            }
            if (req.consumableQty() != null) {
                s.setConsumableQty(req.consumableQty().signum() > 0 ? req.consumableQty() : null);
            }
        }

        if (req.status() != null && !req.status().isBlank()) {
            String nextStatus = req.status().trim().toUpperCase();
            s.setStatus(nextStatus);
            if ("COMPLETED".equals(nextStatus) && s.getPerformedAt() == null) {
                s.setPerformedAt(Instant.now());
            }
        }

        if ("COMPLETED".equals(s.getStatus())
                && !s.isConsumableDeducted()
                && s.getConsumableItemId() != null
                && s.getConsumableQty() != null
                && s.getConsumableQty().signum() > 0
                && inventoryItemService != null) {
            inventoryItemService.issueStock(
                    s.getConsumableItemId(),
                    new InventoryDtos.IssueStockRequest(
                            s.getConsumableQty(),
                            "Dental treatment: " + truncate(s.getProcedureName(), 200),
                            s.getSessionNumber()
                    )
            );
            s.setConsumableDeducted(true);
        }

        return toTreatmentResponse(sessionRepository.save(s));
    }

    public TreatmentResponse collectTreatmentPayment(Long id, CollectPaymentRequest req) {
        DentalTreatmentSession s = requireTreatment(id);
        BigDecimal net = s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
        BigDecimal previousPaid = s.getPaidAmount();
        BigDecimal newPaid = previousPaid.add(req.amount()).min(net);
        String method = req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod() : "CASH";
        s.setPaidAmount(newPaid);
        s.setPaymentMethod(method);
        if (newPaid.compareTo(net) >= 0) {
            s.setPaymentStatus("PAID");
        } else if (newPaid.compareTo(BigDecimal.ZERO) > 0) {
            s.setPaymentStatus("PARTIAL");
        }
        DentalTreatmentSession saved = sessionRepository.save(s);
        syncLinkedInvoicePayment(saved.getInvoiceId(), newPaid.subtract(previousPaid), method, saved.getSessionNumber());
        return toTreatmentResponse(saved);
    }

    public TreatmentResponse issueTreatmentInvoice(Long id, IssueDentalInvoiceRequest req) {
        DentalTreatmentSession s = requireTreatment(id);
        if ("CANCELLED".equals(s.getStatus())) {
            throw ApiException.conflict("Cannot issue an IRD tax invoice for a cancelled treatment");
        }
        if (s.getInvoiceId() != null) {
            throw ApiException.conflict("IRD tax invoice already issued: " + s.getInvoiceNumber());
        }
        if (s.getPatientId() == null) {
            throw ApiException.conflict("Link a registered patient (MRN) before issuing an IRD tax invoice");
        }
        BigDecimal net = s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
        if (net.signum() <= 0) {
            throw ApiException.conflict("Cannot issue an IRD tax invoice for a zero-amount treatment");
        }

        Patient patient = TenantGuard.owned(patientRepository.findById(s.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", s.getPatientId()));

        String cat = s.getCategory() != null && !s.getCategory().isBlank() ? s.getCategory().trim().toUpperCase() : "TX";
        String lineCode = truncate("DENT-" + cat, 32);
        String toothSuffix = s.getToothNumbers() != null && !s.getToothNumbers().isBlank()
                ? " [Tooth " + s.getToothNumbers().trim() + "]" : "";
        String lineName = truncate(s.getProcedureName() + toothSuffix, 160);
        Invoice.LineInput line = new Invoice.LineInput(lineCode, lineName, s.getFeeAmount(), 1, s.getDiscountAmount());

        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                "DENTAL",
                s.getSessionNumber(),
                List.of(line),
                DiscountType.NONE,
                BigDecimal.ZERO,
                req != null ? req.taxRate() : null,
                req != null ? req.buyerPan() : null,
                req != null ? req.notes() : null,
                s.getPaidAmount(),
                mapPaymentMethod(s.getPaymentMethod()));

        s.setInvoiceId(invoice.getId());
        s.setInvoiceNumber(invoice.getInvoiceNumber());
        return toTreatmentResponse(sessionRepository.save(s));
    }

    // ================= E-PRESCRIPTION & LAB ORDERS =================

    public PrescriptionLinkResponse createPrescription(Long visitId, CreateDentalPrescriptionRequest req) {
        DentalVisit visit = requireVisit(visitId);
        String diagnosis = req.diagnosis() != null && !req.diagnosis().isBlank() ? req.diagnosis() : visit.getDiagnosis();

        List<PharmacyDtos.PrescriptionItemRequest> rxItems = req.items().stream()
                .map(i -> new PharmacyDtos.PrescriptionItemRequest(
                        i.itemId(), i.dosage(), i.frequency(), i.durationDays(),
                        i.quantityPrescribed(), i.unitType(), i.instructions()
                ))
                .toList();

        PharmacyDtos.CreatePrescriptionRequest rxReq = new PharmacyDtos.CreatePrescriptionRequest(
                visit.getPatientId(),
                visit.getPatientName(),
                visit.getPatientMrn(),
                visit.getPatientPhone(),
                visit.getDoctorId(),
                visit.getDoctorName(),
                null,
                "DENTAL",
                diagnosis,
                req.validUntil(),
                req.notes() != null ? req.notes() : ("Dental Visit " + visit.getVisitNumber()),
                rxItems
        );

        PharmacyDtos.PrescriptionDto created = pharmacyPrescriptionService.createPrescription(rxReq);
        String summary = created.items().stream()
                .map(it -> it.itemName() + " (" + it.dosage() + ")")
                .collect(Collectors.joining(", "));

        DentalPrescriptionLink link = new DentalPrescriptionLink();
        link.setVisitId(visitId);
        link.setLinkType("PHARMACY_RX");
        link.setPrescriptionId(created.id());
        link.setPrescriptionNumber(created.prescriptionNumber());
        link.setSummary(summary.length() > 490 ? summary.substring(0, 490) : summary);
        link.setOrderedBy(CurrentUser.username());
        return toRxLinkResponse(prescriptionLinkRepository.save(link));
    }

    public PrescriptionLinkResponse orderLabTests(Long visitId, CreateDentalLabOrderRequest req) {
        DentalVisit visit = requireVisit(visitId);
        if (visit.getPatientId() == null) {
            throw ApiException.conflict("Link this walk-in dental visit to a registered patient MRN before placing lab orders");
        }
        Priority priority = Priority.ROUTINE;
        if (req.priority() != null && !req.priority().isBlank()) {
            try {
                priority = Priority.valueOf(req.priority().trim().toUpperCase());
            } catch (IllegalArgumentException ignored) {
                priority = Priority.ROUTINE;
            }
        }
        List<OrderDtos.ItemRequest> items = req.testIds().stream()
                .distinct()
                .map(testId -> new OrderDtos.ItemRequest(testId, 1, BigDecimal.ZERO))
                .toList();

        OrderDtos.SaveRequest orderReq = new OrderDtos.SaveRequest(
                visit.getPatientId(),
                visit.getDoctorId(),
                null,
                null,
                req.clinicalNotes() != null && !req.clinicalNotes().isBlank()
                        ? req.clinicalNotes()
                        : ("Dental pre-op / surgical workup (" + visit.getVisitNumber() + ")"),
                priority,
                items,
                DiscountType.NONE,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                Boolean.TRUE.equals(req.confirmOrder()),
                false,
                null
        );
        OrderDtos.Detail created = labOrderService.create(orderReq);
        String summary = created.items().stream()
                .map(OrderDtos.ItemResponse::testName)
                .collect(Collectors.joining(", "));

        DentalPrescriptionLink link = new DentalPrescriptionLink();
        link.setVisitId(visitId);
        link.setLinkType("LAB_ORDER");
        link.setPrescriptionId(created.id());
        link.setPrescriptionNumber(created.orderNumber());
        link.setSummary(summary.length() > 490 ? summary.substring(0, 490) : summary);
        link.setOrderedBy(CurrentUser.username());
        return toRxLinkResponse(prescriptionLinkRepository.save(link));
    }

    public VisitResponse linkPatient(Long visitId, Long patientId) {
        DentalVisit visit = requireVisit(visitId);
        Patient p = TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));
        visit.setPatientId(p.getId());
        visit.setPatientName(p.getFullName());
        visit.setPatientMrn(p.getMrn());
        visit.setPatientPhone(p.getPhone());
        visit.setPatientAgeGender(formatAgeGender(p));
        return toVisitResponse(visitRepository.save(visit));
    }

    // ================= HELPERS =================

    private DentalVisit requireVisit(Long id) {
        return TenantGuard.owned(visitRepository.findById(id), DentalVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental visit", id));
    }

    private DentalTreatmentSession requireTreatment(Long id) {
        return TenantGuard.owned(sessionRepository.findById(id), DentalTreatmentSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental treatment", id));
    }

    private static String randomTag() {
        final String chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        ThreadLocalRandom rng = ThreadLocalRandom.current();
        StringBuilder sb = new StringBuilder(4);
        for (int i = 0; i < 4; i++) {
            sb.append(chars.charAt(rng.nextInt(chars.length())));
        }
        return sb.toString();
    }

    private static String formatAgeGender(Patient p) {
        String age = "";
        if (p.getDateOfBirth() != null) {
            age = Period.between(p.getDateOfBirth(), LocalDate.now()).getYears() + "Y";
        } else if (p.getApproximateAgeYears() != null) {
            age = p.getApproximateAgeYears() + "Y";
        }
        String gender = p.getGender() != null ? p.getGender().name() : "";
        if (!age.isEmpty() && !gender.isEmpty()) return age + " / " + gender;
        return !age.isEmpty() ? age : gender;
    }

    private void scheduleAutoFollowUpReminder(Long patientId, LocalDate dueDate, String reason) {
        if (patientFollowUpService == null || patientId == null || dueDate == null) {
            return;
        }
        try {
            patientFollowUpService.create(new CommunicationDtos.FollowUpRequest(
                    patientId, dueDate, truncate(reason, 250)));
        } catch (RuntimeException ignored) {
            // Never block clinical charting
        }
    }

    private void syncLinkedInvoicePayment(Long invoiceId, BigDecimal delta, String method, String ref) {
        if (invoiceId == null || delta == null || delta.signum() <= 0) {
            return;
        }
        BillingDtos.Detail inv = invoiceService.get(invoiceId);
        if (inv.balance() != null && inv.balance().signum() > 0) {
            BigDecimal payAmt = delta.min(inv.balance());
            if (payAmt.signum() > 0) {
                invoiceService.recordPayment(invoiceId, new BillingDtos.PaymentRequest(
                        payAmt, mapPaymentMethod(method), ref, "Synced from Dental"));
            }
        }
    }

    private static PaymentMethod mapPaymentMethod(String raw) {
        if (raw == null || raw.isBlank()) {
            return PaymentMethod.CASH;
        }
        return switch (raw.trim().toUpperCase()) {
            case "CARD" -> PaymentMethod.CARD;
            case "BANK_TRANSFER", "BANK" -> PaymentMethod.BANK_TRANSFER;
            case "DIGITAL_WALLET", "ESEWA", "KHALTI", "FONEPAY", "QR" -> PaymentMethod.DIGITAL_WALLET;
            case "CHEQUE" -> PaymentMethod.CHEQUE;
            case "CREDIT" -> PaymentMethod.CREDIT;
            default -> PaymentMethod.CASH;
        };
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) return "";
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }

    private CatalogResponse toCatalogResponse(DentalProcedureCatalog c) {
        return new CatalogResponse(
                c.getId(), c.getCode(), c.getName(), c.getCategory(),
                c.getDefaultSessions(), c.getDurationMinutes(),
                c.getUnitPrice(), c.getPackagePrice(), c.isToothRequired(),
                c.getContraindications(), c.getConsumableItemId(), c.getConsumableQty(),
                c.isActive()
        );
    }

    private VisitResponse toVisitResponse(DentalVisit v) {
        return new VisitResponse(
                v.getId(), v.getVisitNumber(), v.getVisitDate(),
                v.getPatientId(), v.getPatientName(), v.getPatientMrn(), v.getPatientPhone(), v.getPatientAgeGender(),
                v.getDoctorId(), v.getDoctorName(), v.getStatus(), v.getVisitType(),
                v.getChiefComplaint(), v.getMedicalAlerts(), v.getOralHygieneStatus(),
                v.getPeriodontalNotes(), v.getOcclusionType(), v.getDiagnosis(),
                v.getTreatmentPlan(), v.getOdontogramJson(), v.getHomeCareAdvice(),
                v.getFollowUpDate(), v.getConsultationFee(), v.getPaidAmount(),
                v.getPaymentStatus(), v.getPaymentMethod(),
                v.getInvoiceId(), v.getInvoiceNumber(), v.getCreatedAt()
        );
    }

    private TreatmentResponse toTreatmentResponse(DentalTreatmentSession s) {
        return new TreatmentResponse(
                s.getId(), s.getSessionNumber(), s.getVisitId(),
                s.getPatientId(), s.getPatientName(), s.getPatientMrn(),
                s.getProcedureId(), s.getProcedureName(), s.getCategory(),
                s.getPackageCode(), s.getSessionIndex(), s.getTotalSessions(),
                s.getToothNumbers(), s.getToothSurfaces(), s.getArch(),
                s.getScheduledDate(), s.getPerformedAt(), s.getPerformedBy(), s.getStatus(),
                s.getAnesthesiaUsed(), s.getClinicalNotes(), s.getPostOpInstructions(), s.getComplications(),
                s.isConsentSigned(), s.getConsentSignatureData(), s.getConsentSignedAt(), s.getConsentSignedBy(),
                s.getConsumableItemId(), s.getConsumableQty(), s.isConsumableDeducted(),
                s.getFeeAmount(), s.getDiscountAmount(), s.getPaidAmount(), s.getPaymentStatus(), s.getPaymentMethod(),
                s.getInvoiceId(), s.getInvoiceNumber()
        );
    }

    private PrescriptionLinkResponse toRxLinkResponse(DentalPrescriptionLink l) {
        return new PrescriptionLinkResponse(
                l.getId(), l.getVisitId(), l.getLinkType(), l.getPrescriptionId(),
                l.getPrescriptionNumber(), l.getSummary(), l.getOrderedBy(), l.getCreatedAt()
        );
    }
}
