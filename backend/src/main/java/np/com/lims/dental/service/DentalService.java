package np.com.lims.dental.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceService;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.model.Priority;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.communication.PatientFollowUpService;
import np.com.lims.communication.dto.CommunicationDtos;
import np.com.lims.dental.dto.DentalDtos.*;
import np.com.lims.dental.entity.DentalClinicalPhoto;
import np.com.lims.dental.entity.DentalLabCase;
import np.com.lims.dental.entity.DentalPayoutSettlement;
import np.com.lims.dental.entity.DentalPrescriptionLink;
import np.com.lims.dental.entity.DentalProcedureCatalog;
import np.com.lims.dental.entity.DentalRecallLog;
import np.com.lims.dental.entity.DentalSpecialistRule;
import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalClinicalPhotoRepository;
import np.com.lims.dental.repository.DentalLabCaseRepository;
import np.com.lims.dental.repository.DentalPayoutSettlementRepository;
import np.com.lims.dental.repository.DentalPrescriptionLinkRepository;
import np.com.lims.dental.repository.DentalProcedureCatalogRepository;
import np.com.lims.dental.repository.DentalRecallLogRepository;
import np.com.lims.dental.repository.DentalSpecialistRuleRepository;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dermatology.storage.DermPhotoStorageService;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.service.EncounterService;
import np.com.lims.inventory.InventoryItemService;
import np.com.lims.inventory.dto.InventoryDtos;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.dto.OrderDtos;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.dto.PharmacyDtos;
import np.com.lims.pharmacy.service.PharmacyPrescriptionService;
import np.com.lims.radiology.dto.RadiologyDtos;
import np.com.lims.radiology.service.RadiologyService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class DentalService {

    private static final String MODULE = "DENTAL";
    private static final long MAX_PHOTO_BYTES = 10L * 1024 * 1024;
    private static final Set<String> ALLOWED_PHOTO_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp"
    );

    public record PhotoBinary(byte[] bytes, String contentType, String fileName) {}

    private final DentalProcedureCatalogRepository catalogRepository;
    private final DentalVisitRepository visitRepository;
    private final DentalTreatmentSessionRepository sessionRepository;
    private final DentalPrescriptionLinkRepository prescriptionLinkRepository;
    private final DentalLabCaseRepository labCaseRepository;
    private final DentalClinicalPhotoRepository photoRepository;
    private final DentalSpecialistRuleRepository specialistRuleRepository;
    private final DentalPayoutSettlementRepository payoutSettlementRepository;
    private final DentalRecallLogRepository recallLogRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final PharmacyPrescriptionService pharmacyPrescriptionService;
    private final LabOrderService labOrderService;
    private final RadiologyService radiologyService;
    private final DermPhotoStorageService photoStorageService;
    private final InvoiceService invoiceService;
    private final PatientFollowUpService patientFollowUpService;
    private final InventoryItemService inventoryItemService;
    private final EncounterService encounterService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    @Autowired
    public DentalService(
            DentalProcedureCatalogRepository catalogRepository,
            DentalVisitRepository visitRepository,
            DentalTreatmentSessionRepository sessionRepository,
            DentalPrescriptionLinkRepository prescriptionLinkRepository,
            DentalLabCaseRepository labCaseRepository,
            DentalClinicalPhotoRepository photoRepository,
            DentalSpecialistRuleRepository specialistRuleRepository,
            DentalPayoutSettlementRepository payoutSettlementRepository,
            DentalRecallLogRepository recallLogRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            PharmacyPrescriptionService pharmacyPrescriptionService,
            LabOrderService labOrderService,
            RadiologyService radiologyService,
            DermPhotoStorageService photoStorageService,
            InvoiceService invoiceService,
            PatientFollowUpService patientFollowUpService,
            InventoryItemService inventoryItemService,
            EncounterService encounterService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.catalogRepository = catalogRepository;
        this.visitRepository = visitRepository;
        this.sessionRepository = sessionRepository;
        this.prescriptionLinkRepository = prescriptionLinkRepository;
        this.labCaseRepository = labCaseRepository;
        this.photoRepository = photoRepository;
        this.specialistRuleRepository = specialistRuleRepository;
        this.payoutSettlementRepository = payoutSettlementRepository;
        this.recallLogRepository = recallLogRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.pharmacyPrescriptionService = pharmacyPrescriptionService;
        this.labOrderService = labOrderService;
        this.radiologyService = radiologyService;
        this.photoStorageService = photoStorageService;
        this.invoiceService = invoiceService;
        this.patientFollowUpService = patientFollowUpService;
        this.inventoryItemService = inventoryItemService;
        this.encounterService = encounterService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    /** Backwards-compatible constructor used by unit tests that omit lab/photo/radiology/payout beans. */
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
            InventoryItemService inventoryItemService,
            EncounterService encounterService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this(catalogRepository, visitRepository, sessionRepository, prescriptionLinkRepository,
                null, null, null, null, null, patientRepository, doctorRepository, pharmacyPrescriptionService,
                labOrderService, null, null, invoiceService, patientFollowUpService,
                inventoryItemService, encounterService, sequenceService, auditService, appClock);
    }

    @Transactional(readOnly = true)
    public DentalStatsResponse getStats(LocalDate date) {
        LocalDate target = date != null ? date : appClock.today();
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

        long openLabs = labCaseRepository != null ? labCaseRepository.countOpenCases() : 0L;
        long overdueLabs = labCaseRepository != null ? labCaseRepository.countOverdueCases(target) : 0L;

        return new DentalStatsResponse(
                dayVisits.size(),
                sessionRepository.countActiveTreatments(),
                sessionRepository.countCompletedOnDate(target),
                sessionRepository.countActivePackages(),
                collected,
                pendingVisits.add(pendingSessions),
                openLabs,
                overdueLabs
        );
    }

    @Transactional(readOnly = true)
    public DentalAnalyticsResponse getAnalytics(int days) {
        int safeDays = Math.max(7, Math.min(days, 90));
        LocalDate today = appClock.today();
        LocalDate from = today.minusDays(safeDays - 1L);

        List<DentalVisit> visits = visitRepository.findByVisitDateBetween(from, today);
        List<DentalTreatmentSession> sessions = sessionRepository.findByScheduledDateBetween(from, today);

        Map<LocalDate, DailyTrendPoint> daily = new LinkedHashMap<>();
        for (int i = 0; i < safeDays; i++) {
            LocalDate d = from.plusDays(i);
            daily.put(d, new DailyTrendPoint(d, 0L, 0L, BigDecimal.ZERO, BigDecimal.ZERO));
        }

        BigDecimal totalCollected = BigDecimal.ZERO;
        BigDecimal totalPending = BigDecimal.ZERO;

        for (DentalVisit v : visits) {
            if ("CANCELLED".equals(v.getStatus())) continue;
            DailyTrendPoint cur = daily.get(v.getVisitDate());
            BigDecimal fee = v.getConsultationFee() != null ? v.getConsultationFee() : BigDecimal.ZERO;
            BigDecimal paid = v.getPaidAmount() != null ? v.getPaidAmount() : BigDecimal.ZERO;
            totalCollected = totalCollected.add(paid);
            totalPending = totalPending.add(fee.subtract(paid).max(BigDecimal.ZERO));
            if (cur != null) {
                daily.put(v.getVisitDate(), new DailyTrendPoint(
                        cur.date(), cur.visits() + 1, cur.treatments(),
                        cur.collectedRevenue().add(paid), cur.billedRevenue().add(fee)));
            }
        }

        Map<String, CategoryBreakdownPoint> byCategory = new LinkedHashMap<>();
        for (DentalTreatmentSession s : sessions) {
            if ("CANCELLED".equals(s.getStatus())) continue;
            BigDecimal net = s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
            BigDecimal paid = s.getPaidAmount() != null ? s.getPaidAmount() : BigDecimal.ZERO;
            totalCollected = totalCollected.add(paid);
            totalPending = totalPending.add(net.subtract(paid).max(BigDecimal.ZERO));

            DailyTrendPoint cur = daily.get(s.getScheduledDate());
            if (cur != null) {
                daily.put(s.getScheduledDate(), new DailyTrendPoint(
                        cur.date(), cur.visits(), cur.treatments() + 1,
                        cur.collectedRevenue().add(paid), cur.billedRevenue().add(net)));
            }

            String cat = s.getCategory() != null && !s.getCategory().isBlank() ? s.getCategory() : "RESTORATIVE";
            CategoryBreakdownPoint prev = byCategory.getOrDefault(cat, new CategoryBreakdownPoint(cat, 0L, BigDecimal.ZERO));
            byCategory.put(cat, new CategoryBreakdownPoint(cat, prev.count() + 1, prev.revenue().add(net)));
        }

        List<CategoryBreakdownPoint> sortedCategories = byCategory.values().stream()
                .sorted(Comparator.comparing(CategoryBreakdownPoint::revenue).reversed()
                        .thenComparing(Comparator.comparingLong(CategoryBreakdownPoint::count).reversed()))
                .toList();

        List<StageCountPoint> labStages = List.of();
        if (labCaseRepository != null) {
            List<DentalLabCase> allCases = labCaseRepository.findAll();
            List<String> order = List.of("IMPRESSION_TAKEN", "SENT_TO_LAB", "TRY_IN", "RECEIVED", "SEATED", "REMAKE");
            Map<String, Long> counts = allCases.stream()
                    .filter(c -> !"CANCELLED".equals(c.getStage()))
                    .collect(Collectors.groupingBy(DentalLabCase::getStage, Collectors.counting()));
            labStages = order.stream()
                    .map(st -> new StageCountPoint(st, counts.getOrDefault(st, 0L)))
                    .toList();
        }

        List<DentalVisit> todayVisits = visits.stream()
                .filter(v -> today.equals(v.getVisitDate()) && !"CANCELLED".equals(v.getStatus()))
                .toList();
        Map<String, long[]> chairMap = new LinkedHashMap<>();
        for (String defaultChair : List.of("Chair 1", "Chair 2", "Chair 3", "Surgery Suite")) {
            chairMap.put(defaultChair, new long[]{0L, 0L, 0L});
        }
        for (DentalVisit v : todayVisits) {
            String chair = v.getChairName() != null && !v.getChairName().isBlank() ? v.getChairName().trim() : "Chair 1";
            long[] arr = chairMap.computeIfAbsent(chair, k -> new long[]{0L, 0L, 0L});
            if ("COMPLETED".equals(v.getStatus())) {
                arr[2]++;
            } else if ("IN_CONSULTATION".equals(v.getStatus())) {
                arr[1]++;
            } else {
                arr[0]++;
            }
        }
        List<ChairLoadPoint> chairLoads = chairMap.entrySet().stream()
                .map(e -> new ChairLoadPoint(e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[2]))
                .toList();

        long validVisits = visits.stream().filter(v -> !"CANCELLED".equals(v.getStatus())).count();
        long validSessions = sessions.stream().filter(s -> !"CANCELLED".equals(s.getStatus())).count();

        return new DentalAnalyticsResponse(
                safeDays,
                totalCollected,
                totalPending,
                validVisits,
                validSessions,
                new ArrayList<>(daily.values()),
                sortedCategories,
                labStages,
                chairLoads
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
        DentalProcedureCatalog saved = catalogRepository.save(item);
        CatalogResponse response = toCatalogResponse(saved);
        auditService.record(MODULE, "CATALOG_CREATE", "DentalProcedureCatalog", saved.getId(),
                "Created dental procedure " + code + " (" + saved.getName() + ")", null, response);
        return response;
    }

    public CatalogResponse updateCatalogItem(Long id, CatalogRequest req) {
        DentalProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), DentalProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental procedure", id));
        CatalogResponse before = toCatalogResponse(item);
        String code = req.code().trim().toUpperCase();
        applyCatalogFields(item, req, code);
        CatalogResponse response = toCatalogResponse(catalogRepository.save(item));
        auditService.record(MODULE, "CATALOG_UPDATE", "DentalProcedureCatalog", id,
                "Updated dental procedure " + code, before, response);
        return response;
    }

    public CatalogResponse toggleCatalogActive(Long id) {
        DentalProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), DentalProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental procedure", id));
        boolean wasActive = item.isActive();
        item.setActive(!wasActive);
        CatalogResponse response = toCatalogResponse(catalogRepository.save(item));
        auditService.record(MODULE, item.isActive() ? "CATALOG_ACTIVATE" : "CATALOG_DEACTIVATE", "DentalProcedureCatalog", id,
                (item.isActive() ? "Activated" : "Deactivated") + " dental procedure " + item.getCode(),
                Map.of("active", wasActive), Map.of("active", item.isActive()));
        return response;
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
        int seeded = 0;
        for (CatalogRequest req : defaults) {
            if (!catalogRepository.existsByCodeIgnoreCase(req.code())) {
                DentalProcedureCatalog item = new DentalProcedureCatalog();
                applyCatalogFields(item, req, req.code());
                item.setActive(true);
                catalogRepository.save(item);
                seeded++;
            }
        }
        if (seeded > 0) {
            auditService.record(MODULE, "CATALOG_SEED", "DentalProcedureCatalog", null,
                    "Seeded " + seeded + " starter dental procedure(s)", null, null);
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
        List<LabCaseResponse> labCases = labCaseRepository != null
                ? labCaseRepository.findByVisitIdOrderByIdDesc(id).stream().map(this::toLabCaseResponse).toList()
                : List.of();
        List<DentalPhotoResponse> photos = photoRepository != null
                ? photoRepository.findByVisitIdOrderByTakenDateDescIdDesc(id).stream().map(this::toPhotoResponse).toList()
                : List.of();
        return new VisitDetailResponse(toVisitResponse(visit), treatments, prescriptions, labCases, photos);
    }

    public VisitResponse createVisit(CreateVisitRequest req) {
        TenantContext.require();
        LocalDate today = appClock.today();

        DentalVisit visit = new DentalVisit();
        visit.setVisitNumber(nextVisitNumber(today));
        visit.setVisitDate(today);

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            visit.setPatientId(p.getId());
            visit.setPatientName(p.getFullName());
            visit.setPatientMrn(p.getMrn());
            visit.setPatientPhone(p.getPhone());
            visit.setPatientAgeGender(formatAgeGender(p, today));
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
        visit.setChairName(req.chairName() != null && !req.chairName().isBlank() ? req.chairName().trim() : "Chair 1");
        visit.setScheduledTime(req.scheduledTime() != null && !req.scheduledTime().isBlank() ? req.scheduledTime().trim() : null);
        visit.setChiefComplaint(req.chiefComplaint());
        visit.setMedicalAlerts(req.medicalAlerts());
        visit.setStatus("CHECKED_IN");

        // Carry forward latest odontogram, periodontal chart, and medical alerts from prior visits
        if (visit.getPatientId() != null) {
            List<DentalVisit> priorVisits = visitRepository.findByPatientIdOrderByVisitDateDescIdDesc(visit.getPatientId());
            if (priorVisits != null) {
                for (DentalVisit prev : priorVisits) {
                    if (visit.getOdontogramJson() == null && prev.getOdontogramJson() != null && !prev.getOdontogramJson().isBlank()) {
                        visit.setOdontogramJson(prev.getOdontogramJson());
                    }
                    if (visit.getPerioChartJson() == null && prev.getPerioChartJson() != null && !prev.getPerioChartJson().isBlank()) {
                        visit.setPerioChartJson(prev.getPerioChartJson());
                    }
                    if ((visit.getMedicalAlerts() == null || visit.getMedicalAlerts().isBlank())
                            && prev.getMedicalAlerts() != null && !prev.getMedicalAlerts().isBlank()) {
                        visit.setMedicalAlerts(prev.getMedicalAlerts());
                    }
                    if (visit.getOdontogramJson() != null && visit.getPerioChartJson() != null) {
                        break;
                    }
                }
            }
        }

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

        visit.setEncounterId(encounterService.openUnchecked(
                EncounterType.DENTAL, visit.getPatientId(), appClock.instant(), visit.getDoctorId(), null, null).getId());
        DentalVisit saved = visitRepository.save(visit);
        if (saved.getPaidAmount().signum() > 0 && saved.getInvoiceId() == null) {
            if (saved.getPatientId() != null) {
                autoIssueVisitInvoiceQuietly(saved);
            }
            if (saved.getInvoiceId() == null && accountingBridgeService != null) {
                accountingBridgeService.onDentalVisitFeeCollected(
                        saved.getId(), saved.getVisitNumber(), saved.getPatientName(),
                        saved.getPaidAmount(), saved.getPaymentMethod());
            }
        }
        auditService.record(MODULE, "VISIT_CREATE", "DentalVisit", saved.getId(),
                "Checked in dental visit " + saved.getVisitNumber() + " for " + saved.getPatientName()
                        + (saved.getPaidAmount().signum() > 0 ? " (collected " + saved.getPaidAmount() + ")" : ""),
                null, visitSnapshot(saved));
        return toVisitResponse(saved);
    }

    public VisitResponse updateVisitStatus(Long id, String status) {
        DentalVisit visit = requireVisit(id);
        if (status == null || status.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Status is required");
        }
        String previous = visit.getStatus();
        visit.setStatus(status.trim().toUpperCase());
        DentalVisit saved = visitRepository.save(visit);
        syncVisitEncounterStatus(saved);
        auditService.record(MODULE, "VISIT_STATUS", "DentalVisit", id,
                "Visit " + saved.getVisitNumber() + " status " + previous + " → " + saved.getStatus(),
                Map.of("status", previous), Map.of("status", saved.getStatus()));
        return toVisitResponse(saved);
    }

    public VisitResponse saveEmr(Long id, UpdateEmrRequest req) {
        DentalVisit visit = requireVisit(id);
        Map<String, Object> before = visitSnapshot(visit);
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
        if (req.perioChartJson() != null) {
            visit.setPerioChartJson(req.perioChartJson());
        }
        if (req.treatmentQuoteJson() != null) {
            visit.setTreatmentQuoteJson(req.treatmentQuoteJson());
        }
        if (req.chairName() != null && !req.chairName().isBlank()) {
            visit.setChairName(req.chairName().trim());
        }
        if (req.scheduledTime() != null) {
            visit.setScheduledTime(req.scheduledTime().isBlank() ? null : req.scheduledTime().trim());
        }
        visit.setHomeCareAdvice(req.homeCareAdvice());
        visit.setFollowUpDate(req.followUpDate());
        if (req.status() != null && !req.status().isBlank()) {
            visit.setStatus(req.status().trim().toUpperCase());
        } else if ("CHECKED_IN".equals(visit.getStatus())) {
            visit.setStatus("IN_CONSULTATION");
        }
        DentalVisit saved = visitRepository.save(visit);
        syncVisitEncounterStatus(saved);

        if (req.followUpDate() != null
                && !req.followUpDate().isBefore(appClock.today())
                && !req.followUpDate().equals(previousFollowUp)) {
            String reason = saved.getDiagnosis() != null && !saved.getDiagnosis().isBlank()
                    ? "Dental follow-up (" + truncate(saved.getDiagnosis(), 80) + ")"
                    : "Dental & Oral Surgery follow-up";
            scheduleAutoFollowUpReminder(saved.getPatientId(), req.followUpDate(), reason);
        }

        auditService.record(MODULE, "EMR_UPDATE", "DentalVisit", id,
                "Saved dental EMR for visit " + saved.getVisitNumber()
                        + (req.odontogramJson() != null ? " (odontogram updated)" : ""),
                before, visitSnapshot(saved));
        return toVisitResponse(saved);
    }

    public VisitResponse collectVisitFee(Long id, CollectPaymentRequest req) {
        DentalVisit visit = requireVisit(id);
        BigDecimal previousPaid = visit.getPaidAmount();
        String previousStatus = visit.getPaymentStatus();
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
        BigDecimal delta = newPaid.subtract(previousPaid);
        if (saved.getInvoiceId() != null) {
            syncLinkedInvoicePayment(saved.getInvoiceId(), delta, method, saved.getVisitNumber());
        } else if (delta.signum() > 0) {
            if (saved.getPatientId() != null) {
                autoIssueVisitInvoiceQuietly(saved);
            }
            if (saved.getInvoiceId() == null && accountingBridgeService != null) {
                accountingBridgeService.onDentalVisitFeeCollected(
                        saved.getId(), saved.getVisitNumber(), saved.getPatientName(), delta, method);
            }
        }
        auditService.record(MODULE, "VISIT_PAYMENT", "DentalVisit", id,
                "Collected " + delta + " by " + method + " on visit " + saved.getVisitNumber(),
                paymentSnapshot(previousPaid, previousStatus, null),
                paymentSnapshot(newPaid, saved.getPaymentStatus(), method));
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
                mapPaymentMethod(visit.getPaymentMethod()),
                visit.getEncounterId());

        if (accountingBridgeService != null) {
            accountingBridgeService.reverseDentalVisitFeeJournals(visit.getId(), invoice.getInvoiceNumber());
        }
        visit.setInvoiceId(invoice.getId());
        visit.setInvoiceNumber(invoice.getInvoiceNumber());
        DentalVisit saved = visitRepository.save(visit);
        auditService.record(MODULE, "INVOICE_ISSUE", "DentalVisit", id,
                "Issued IRD tax invoice " + invoice.getInvoiceNumber() + " for dental visit " + saved.getVisitNumber()
                        + " (" + saved.getConsultationFee() + ")",
                null, invoiceSnapshot(invoice.getId(), invoice.getInvoiceNumber(), saved.getConsultationFee(), saved.getPaidAmount()));
        return toVisitResponse(saved);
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

        LocalDate today = appClock.today();
        LocalDate schedDate = req.scheduledDate() != null ? req.scheduledDate() : today;

        DentalTreatmentSession s = new DentalTreatmentSession();
        s.setSessionNumber(nextSessionNumber(schedDate));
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
            s.setPackageCode(nextPackageCode(schedDate));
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
        if (saved.getPaidAmount().signum() > 0 && saved.getInvoiceId() == null) {
            if (saved.getPatientId() != null) {
                autoIssueTreatmentInvoiceQuietly(saved);
            }
            if (saved.getInvoiceId() == null && accountingBridgeService != null) {
                accountingBridgeService.onDentalTreatmentPaymentCollected(
                        saved.getId(), saved.getSessionNumber(), saved.getPatientName(),
                        saved.getProcedureName(), saved.getPaidAmount(), saved.getPaymentMethod());
            }
        }
        if (saved.getScheduledDate() != null && saved.getScheduledDate().isAfter(today)) {
            scheduleAutoFollowUpReminder(
                    saved.getPatientId(),
                    saved.getScheduledDate().minusDays(1),
                    "Dental / Ortho Session #" + saved.getSessionIndex() + "/" + saved.getTotalSessions()
                            + " (" + saved.getProcedureName() + ") on " + saved.getScheduledDate()
            );
        }
        auditService.record(MODULE, "TREATMENT_CREATE", "DentalTreatmentSession", saved.getId(),
                "Scheduled dental treatment " + saved.getSessionNumber() + " (" + saved.getProcedureName()
                        + (saved.getToothNumbers() != null && !saved.getToothNumbers().isBlank() ? ", tooth " + saved.getToothNumbers() : "")
                        + ") for " + saved.getPatientName()
                        + (saved.getPackageCode() != null ? " in package " + saved.getPackageCode() : "")
                        + (saved.getPaidAmount().signum() > 0 ? " (collected " + saved.getPaidAmount() + ")" : ""),
                null, treatmentSnapshot(saved));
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

        LocalDate today = appClock.today();
        LocalDate schedDate = req != null && req.scheduledDate() != null ? req.scheduledDate() : today.plusWeeks(3);

        DentalTreatmentSession next = new DentalTreatmentSession();
        next.setSessionNumber(nextSessionNumber(schedDate));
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
        if (savedNext.getScheduledDate() != null && savedNext.getScheduledDate().isAfter(today)) {
            scheduleAutoFollowUpReminder(
                    savedNext.getPatientId(),
                    savedNext.getScheduledDate().minusDays(1),
                    "Dental Package Visit #" + savedNext.getSessionIndex() + "/" + savedNext.getTotalSessions()
                            + " (" + savedNext.getProcedureName() + ") on " + savedNext.getScheduledDate()
            );
        }
        auditService.record(MODULE, "TREATMENT_CREATE", "DentalTreatmentSession", savedNext.getId(),
                "Booked package visit #" + savedNext.getSessionIndex() + "/" + savedNext.getTotalSessions()
                        + " " + savedNext.getSessionNumber() + " of " + pkg + " (" + savedNext.getProcedureName()
                        + ") for " + savedNext.getPatientName() + ", from " + prev.getSessionNumber(),
                null, treatmentSnapshot(savedNext));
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
        String previousStatus = s.getStatus();
        s.setConsentSigned(true);
        s.setConsentSignatureData(sig);
        s.setConsentSignedAt(appClock.instant());
        s.setConsentSignedBy(req.signedBy() != null && !req.signedBy().isBlank()
                ? req.signedBy().trim()
                : s.getPatientName());
        if (req.consentTemplateType() != null && !req.consentTemplateType().isBlank()) {
            s.setConsentTemplateType(req.consentTemplateType().trim().toUpperCase());
        }
        if ("SCHEDULED".equals(s.getStatus())) {
            s.setStatus("CONSENT_SIGNED");
        }
        DentalTreatmentSession saved = sessionRepository.save(s);
        // The signature image itself is deliberately kept out of the audit snapshot: it is
        // biometric-adjacent patient data and up to 350 KB per record.
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", saved.getStatus());
        after.put("consentSigned", true);
        after.put("consentSignedAt", saved.getConsentSignedAt());
        after.put("consentSignedBy", saved.getConsentSignedBy());
        after.put("signatureBytes", sig.length());
        auditService.record(MODULE, "CONSENT_SIGN", "DentalTreatmentSession", id,
                "Consent signed by " + saved.getConsentSignedBy() + " for treatment " + saved.getSessionNumber()
                        + " (" + saved.getProcedureName() + ")",
                Map.of("status", previousStatus, "consentSigned", false), after);
        return toTreatmentResponse(saved);
    }

    public TreatmentResponse updateTreatment(Long id, UpdateTreatmentRequest req) {
        DentalTreatmentSession s = requireTreatment(id);
        Map<String, Object> before = treatmentSnapshot(s);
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
                s.setPerformedAt(appClock.instant());
            }
        }

        boolean deductedNow = false;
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
            deductedNow = true;
        }

        DentalTreatmentSession saved = sessionRepository.save(s);
        String summary = "Updated dental treatment " + saved.getSessionNumber();
        if (!String.valueOf(before.get("status")).equals(saved.getStatus())) {
            summary += " (" + before.get("status") + " → " + saved.getStatus() + ")";
        }
        auditService.record(MODULE, "TREATMENT_UPDATE", "DentalTreatmentSession", id, summary, before, treatmentSnapshot(saved));
        if (deductedNow) {
            // Separate entry so stock movements can be traced from the audit log without
            // reading every treatment update.
            Map<String, Object> deduction = new LinkedHashMap<>();
            deduction.put("consumableItemId", saved.getConsumableItemId());
            deduction.put("consumableQty", saved.getConsumableQty());
            deduction.put("reference", saved.getSessionNumber());
            auditService.record(MODULE, "CONSUMABLE_DEDUCT", "DentalTreatmentSession", id,
                    "Issued " + saved.getConsumableQty() + " of inventory item " + saved.getConsumableItemId()
                            + " for completed treatment " + saved.getSessionNumber(),
                    null, deduction);
        }
        return toTreatmentResponse(saved);
    }

    public TreatmentResponse collectTreatmentPayment(Long id, CollectPaymentRequest req) {
        DentalTreatmentSession s = requireTreatment(id);
        BigDecimal net = s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
        BigDecimal previousPaid = s.getPaidAmount();
        String previousStatus = s.getPaymentStatus();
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
        BigDecimal delta = newPaid.subtract(previousPaid);
        if (saved.getInvoiceId() != null) {
            syncLinkedInvoicePayment(saved.getInvoiceId(), delta, method, saved.getSessionNumber());
        } else if (delta.signum() > 0) {
            if (saved.getPatientId() != null) {
                autoIssueTreatmentInvoiceQuietly(saved);
            }
            if (saved.getInvoiceId() == null && accountingBridgeService != null) {
                accountingBridgeService.onDentalTreatmentPaymentCollected(
                        saved.getId(), saved.getSessionNumber(), saved.getPatientName(),
                        saved.getProcedureName(), delta, method);
            }
        }
        auditService.record(MODULE, "TREATMENT_PAYMENT", "DentalTreatmentSession", id,
                "Collected " + delta + " by " + method + " on treatment " + saved.getSessionNumber(),
                paymentSnapshot(previousPaid, previousStatus, null),
                paymentSnapshot(newPaid, saved.getPaymentStatus(), method));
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

        Long sessionEncounterId = s.getVisitId() == null ? null
                : TenantGuard.owned(visitRepository.findById(s.getVisitId()), DentalVisit::getOrganizationId)
                        .map(DentalVisit::getEncounterId).orElse(null);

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
                mapPaymentMethod(s.getPaymentMethod()),
                sessionEncounterId);

        if (accountingBridgeService != null) {
            accountingBridgeService.reverseDentalTreatmentFeeJournals(s.getId(), invoice.getInvoiceNumber());
        }
        s.setInvoiceId(invoice.getId());
        s.setInvoiceNumber(invoice.getInvoiceNumber());
        DentalTreatmentSession saved = sessionRepository.save(s);
        auditService.record(MODULE, "INVOICE_ISSUE", "DentalTreatmentSession", id,
                "Issued IRD tax invoice " + invoice.getInvoiceNumber() + " for dental treatment " + saved.getSessionNumber()
                        + " (net " + net + ")",
                null, invoiceSnapshot(invoice.getId(), invoice.getInvoiceNumber(), net, saved.getPaidAmount()));
        return toTreatmentResponse(saved);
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

        PharmacyDtos.PrescriptionDto created = pharmacyPrescriptionService.createPrescriptionForEncounter(rxReq, visit.getEncounterId());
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
        DentalPrescriptionLink saved = prescriptionLinkRepository.save(link);
        PrescriptionLinkResponse response = toRxLinkResponse(saved);
        auditService.record(MODULE, "PRESCRIPTION_CREATE", "DentalPrescriptionLink", saved.getId(),
                "Prescribed " + created.items().size() + " item(s) on pharmacy Rx " + created.prescriptionNumber()
                        + " for dental visit " + visit.getVisitNumber(),
                null, response);
        return response;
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
        OrderDtos.Detail created = labOrderService.createForEncounter(orderReq, visit.getEncounterId());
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
        DentalPrescriptionLink saved = prescriptionLinkRepository.save(link);
        PrescriptionLinkResponse response = toRxLinkResponse(saved);
        auditService.record(MODULE, "LAB_ORDER_CREATE", "DentalPrescriptionLink", saved.getId(),
                "Ordered " + created.items().size() + " lab test(s) on order " + created.orderNumber()
                        + " for dental visit " + visit.getVisitNumber(),
                null, response);
        return response;
    }

    public PrescriptionLinkResponse orderRadiology(Long visitId, CreateDentalRadiologyOrderRequest req) {
        DentalVisit visit = requireVisit(visitId);
        if (radiologyService == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Radiology module is not available");
        }
        List<RadiologyDtos.OrderItemRequest> radItems = req.items().stream()
                .map(i -> new RadiologyDtos.OrderItemRequest(
                        i.procedureId(), i.procedureCode(), i.procedureName(), i.modalityCode(), i.price()))
                .toList();

        RadiologyDtos.OrderCreateRequest radReq = new RadiologyDtos.OrderCreateRequest(
                visit.getPatientId(),
                visit.getPatientName(),
                visit.getPatientMrn(),
                visit.getPatientPhone(),
                visit.getPatientAgeGender(),
                visit.getDoctorId(),
                visit.getDoctorName(),
                req.clinicalIndication() != null && !req.clinicalIndication().isBlank()
                        ? req.clinicalIndication()
                        : (visit.getDiagnosis() != null && !visit.getDiagnosis().isBlank()
                            ? visit.getDiagnosis() : visit.getChiefComplaint()),
                req.urgency() != null && !req.urgency().isBlank() ? req.urgency().trim().toUpperCase() : "ROUTINE",
                false,
                null,
                null,
                req.notes() != null && !req.notes().isBlank() ? req.notes() : ("Dental imaging requested from " + visit.getVisitNumber()),
                radItems,
                false,
                null
        );

        RadiologyDtos.OrderResponse created = radiologyService.createOrderForEncounter(radReq, visit.getEncounterId());
        String summary = req.items().stream()
                .map(DentalRadiologyItemInput::procedureName)
                .collect(Collectors.joining(", "));

        DentalPrescriptionLink link = new DentalPrescriptionLink();
        link.setVisitId(visitId);
        link.setLinkType("RADIOLOGY_ORDER");
        link.setPrescriptionId(created.id());
        link.setPrescriptionNumber(created.orderNumber());
        link.setSummary(summary.length() > 490 ? summary.substring(0, 490) : summary);
        link.setOrderedBy(CurrentUser.username());
        DentalPrescriptionLink saved = prescriptionLinkRepository.save(link);
        PrescriptionLinkResponse response = toRxLinkResponse(saved);
        auditService.record(MODULE, "RADIOLOGY_ORDER_CREATE", "DentalPrescriptionLink", saved.getId(),
                "Ordered " + req.items().size() + " dental imaging study(s) on " + created.orderNumber()
                        + " for dental visit " + visit.getVisitNumber(),
                null, response);
        return response;
    }

    // ================= DENTAL LAB / PROSTHETICS CASE TRACKER =================

    @Transactional(readOnly = true)
    public Page<LabCaseResponse> listLabCases(String stage, Long patientId, String search, Pageable pageable) {
        if (labCaseRepository == null) {
            return Page.empty(pageable);
        }
        return labCaseRepository.searchCases(stage, patientId, search, pageable)
                .map(this::toLabCaseResponse);
    }

    public LabCaseResponse createLabCase(LabCaseRequest req) {
        TenantContext.require();
        if (labCaseRepository == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Dental lab repository unavailable");
        }
        LocalDate today = appClock.today();
        DentalLabCase c = new DentalLabCase();
        c.setCaseNumber(nextLabCaseNumber(today));
        c.setVisitId(req.visitId());
        c.setTreatmentSessionId(req.treatmentSessionId());

        if (req.visitId() != null) {
            DentalVisit v = requireVisit(req.visitId());
            c.setPatientId(v.getPatientId());
            c.setPatientName(v.getPatientName());
            c.setPatientMrn(v.getPatientMrn());
            c.setDoctorName(req.doctorName() != null && !req.doctorName().isBlank() ? req.doctorName().trim() : v.getDoctorName());
        } else if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            c.setPatientId(p.getId());
            c.setPatientName(p.getFullName());
            c.setPatientMrn(p.getMrn());
            c.setDoctorName(req.doctorName() != null && !req.doctorName().isBlank() ? req.doctorName().trim() : CurrentUser.username());
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Patient or visit is required for a dental lab case");
            }
            c.setPatientName(req.patientName().trim());
            c.setPatientMrn(req.patientMrn());
            c.setDoctorName(req.doctorName() != null && !req.doctorName().isBlank() ? req.doctorName().trim() : CurrentUser.username());
        }

        c.setLabName(req.labName().trim());
        c.setLabContact(req.labContact());
        c.setProsthesisType(req.prosthesisType().trim().toUpperCase());
        c.setMaterial(req.material().trim().toUpperCase());
        c.setShade(req.shade() != null && !req.shade().isBlank() ? req.shade().trim().toUpperCase() : null);
        c.setToothNumbers(req.toothNumbers());
        c.setArch(req.arch());
        c.setSentDate(req.sentDate() != null ? req.sentDate() : today);
        c.setDueDate(req.dueDate() != null ? req.dueDate() : today.plusDays(5));
        c.setStage(req.sentDate() != null ? "SENT_TO_LAB" : "IMPRESSION_TAKEN");
        c.setLabCost(req.labCost() != null ? req.labCost().max(BigDecimal.ZERO) : BigDecimal.ZERO);
        c.setNotes(req.notes());

        DentalLabCase saved = labCaseRepository.save(c);
        if (accountingBridgeService != null
                && ("RECEIVED".equals(saved.getStage()) || "SEATED".equals(saved.getStage()))
                && saved.getLabCost() != null && saved.getLabCost().signum() > 0) {
            accountingBridgeService.onDentalLabCaseReceived(
                    saved.getId(), saved.getCaseNumber(), saved.getLabName(),
                    saved.getLabCost(), saved.getReceivedDate() != null ? saved.getReceivedDate() : today);
        }
        LabCaseResponse resp = toLabCaseResponse(saved);
        auditService.record(MODULE, "LAB_CASE_CREATE", "DentalLabCase", saved.getId(),
                "Created prosthetic lab case " + saved.getCaseNumber() + " (" + saved.getMaterial() + " "
                        + saved.getProsthesisType() + ") with " + saved.getLabName(),
                null, resp);
        return resp;
    }

    public LabCaseResponse updateLabCase(Long id, UpdateLabCaseRequest req) {
        if (labCaseRepository == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Dental lab repository unavailable");
        }
        DentalLabCase c = TenantGuard.owned(labCaseRepository.findById(id), DentalLabCase::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental lab case", id));
        String prevStage = c.getStage();
        LocalDate today = appClock.today();

        if (req.labName() != null && !req.labName().isBlank()) c.setLabName(req.labName().trim());
        if (req.labContact() != null) c.setLabContact(req.labContact());
        if (req.prosthesisType() != null && !req.prosthesisType().isBlank()) c.setProsthesisType(req.prosthesisType().trim().toUpperCase());
        if (req.material() != null && !req.material().isBlank()) c.setMaterial(req.material().trim().toUpperCase());
        if (req.shade() != null) c.setShade(req.shade().trim().toUpperCase());
        if (req.toothNumbers() != null) c.setToothNumbers(req.toothNumbers());
        if (req.arch() != null) c.setArch(req.arch());
        if (req.sentDate() != null) c.setSentDate(req.sentDate());
        if (req.dueDate() != null) c.setDueDate(req.dueDate());
        if (req.receivedDate() != null) c.setReceivedDate(req.receivedDate());
        if (req.seatedDate() != null) c.setSeatedDate(req.seatedDate());
        if (req.labCost() != null) c.setLabCost(req.labCost().max(BigDecimal.ZERO));
        if (req.notes() != null) c.setNotes(req.notes());
        if (req.stage() != null && !req.stage().isBlank()) {
            String nextStage = req.stage().trim().toUpperCase();
            c.setStage(nextStage);
            if ("SENT_TO_LAB".equals(nextStage) && c.getSentDate() == null) c.setSentDate(today);
            if ("RECEIVED".equals(nextStage) && c.getReceivedDate() == null) c.setReceivedDate(today);
            if ("SEATED".equals(nextStage) && c.getSeatedDate() == null) c.setSeatedDate(today);
        }

        DentalLabCase saved = labCaseRepository.save(c);
        if (accountingBridgeService != null
                && ("RECEIVED".equals(saved.getStage()) || "SEATED".equals(saved.getStage()))
                && saved.getLabCost() != null && saved.getLabCost().signum() > 0) {
            accountingBridgeService.onDentalLabCaseReceived(
                    saved.getId(), saved.getCaseNumber(), saved.getLabName(),
                    saved.getLabCost(), saved.getReceivedDate() != null ? saved.getReceivedDate() : today);
        }
        LabCaseResponse resp = toLabCaseResponse(saved);
        auditService.record(MODULE, "LAB_CASE_UPDATE", "DentalLabCase", id,
                "Updated prosthetic lab case " + saved.getCaseNumber()
                        + (!prevStage.equals(saved.getStage()) ? " (" + prevStage + " → " + saved.getStage() + ")" : ""),
                Map.of("stage", prevStage), resp);
        return resp;
    }

    // ================= DENTAL X-RAY & INTRAORAL CLINICAL PHOTOS =================

    @Transactional(readOnly = true)
    public List<DentalPhotoResponse> listPhotos(Long visitId, Long patientId) {
        if (photoRepository == null) return List.of();
        if (visitId != null) {
            return photoRepository.findByVisitIdOrderByTakenDateDescIdDesc(visitId).stream()
                    .map(this::toPhotoResponse).toList();
        }
        if (patientId != null) {
            return photoRepository.findByPatientIdOrderByTakenDateDescIdDesc(patientId).stream()
                    .map(this::toPhotoResponse).toList();
        }
        return List.of();
    }

    public DentalPhotoResponse uploadPhoto(Long visitId, Long patientId, String toothNumber, String modality,
                                           String caption, LocalDate takenDate, MultipartFile file) {
        Long orgId = TenantContext.require();
        if (photoRepository == null || photoStorageService == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Dental photo storage is unavailable");
        }
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Image file is required");
        }
        if (file.getSize() > MAX_PHOTO_BYTES) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Image exceeds maximum 10 MB limit");
        }
        String ct = file.getContentType() != null ? file.getContentType().toLowerCase() : "application/octet-stream";
        if (!ALLOWED_PHOTO_TYPES.contains(ct)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Only JPEG, PNG, and WebP dental images are supported");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Could not read uploaded image");
        }

        DentalClinicalPhoto p = new DentalClinicalPhoto();
        if (visitId != null) {
            DentalVisit v = requireVisit(visitId);
            p.setVisitId(v.getId());
            p.setPatientId(v.getPatientId());
            p.setPatientName(v.getPatientName());
            p.setPatientMrn(v.getPatientMrn());
        } else if (patientId != null) {
            Patient pat = TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", patientId));
            p.setPatientId(pat.getId());
            p.setPatientName(pat.getFullName());
            p.setPatientMrn(pat.getMrn());
        } else {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Visit or patient is required");
        }

        String safeName = file.getOriginalFilename() != null && !file.getOriginalFilename().isBlank()
                ? truncate(file.getOriginalFilename().trim(), 190) : "dental-image.jpg";
        var stored = photoStorageService.store(orgId, p.getPatientId(), safeName, ct, bytes);

        p.setToothNumber(toothNumber != null && !toothNumber.isBlank() ? toothNumber.trim() : null);
        p.setModality(modality != null && !modality.isBlank() ? modality.trim().toUpperCase() : "IOPA_XRAY");
        p.setCaption(caption != null && !caption.isBlank() ? truncate(caption.trim(), 235) : null);
        p.setTakenDate(takenDate != null ? takenDate : appClock.today());
        p.setFileName(safeName);
        p.setFileType(ct);
        p.setFileSizeBytes(bytes.length);
        p.setStorageProvider(stored.provider());
        p.setStorageKey(stored.storageKey());
        p.setImageData(stored.dbBytes());

        DentalClinicalPhoto saved = photoRepository.save(p);
        DentalPhotoResponse resp = toPhotoResponse(saved);
        auditService.record(MODULE, "PHOTO_UPLOAD", "DentalClinicalPhoto", saved.getId(),
                "Uploaded " + saved.getModality() + " image for " + saved.getPatientName()
                        + (saved.getToothNumber() != null ? " (tooth #" + saved.getToothNumber() + ")" : ""),
                null, resp);
        return resp;
    }

    @Transactional(readOnly = true)
    public PhotoBinary loadPhotoBytes(Long id) {
        if (photoRepository == null || photoStorageService == null) {
            throw ApiException.notFound("Dental clinical photo", id);
        }
        DentalClinicalPhoto p = TenantGuard.owned(photoRepository.findById(id), DentalClinicalPhoto::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental clinical photo", id));
        byte[] bytes = photoStorageService.load(p.getStorageProvider(), p.getStorageKey(), p.getImageData());
        return new PhotoBinary(bytes, p.getFileType(), p.getFileName());
    }

    public void deletePhoto(Long id) {
        if (photoRepository == null) return;
        DentalClinicalPhoto p = TenantGuard.owned(photoRepository.findById(id), DentalClinicalPhoto::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental clinical photo", id));
        if (photoStorageService != null) {
            photoStorageService.delete(p.getStorageProvider(), p.getStorageKey());
        }
        photoRepository.delete(p);
        auditService.record(MODULE, "PHOTO_DELETE", "DentalClinicalPhoto", id,
                "Deleted " + p.getModality() + " image (" + p.getFileName() + ") for " + p.getPatientName(),
                null, null);
    }

    public VisitResponse linkPatient(Long visitId, Long patientId) {
        DentalVisit visit = requireVisit(visitId);
        Patient p = TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("patientId", visit.getPatientId());
        before.put("patientName", visit.getPatientName());
        before.put("patientMrn", visit.getPatientMrn());
        visit.setPatientId(p.getId());
        visit.setPatientName(p.getFullName());
        visit.setPatientMrn(p.getMrn());
        visit.setPatientPhone(p.getPhone());
        visit.setPatientAgeGender(formatAgeGender(p, appClock.today()));
        DentalVisit saved = visitRepository.save(visit);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("patientId", saved.getPatientId());
        after.put("patientName", saved.getPatientName());
        after.put("patientMrn", saved.getPatientMrn());
        auditService.record(MODULE, "PATIENT_LINK", "DentalVisit", visitId,
                "Linked dental visit " + saved.getVisitNumber() + " to patient " + p.getMrn() + " (" + p.getFullName() + ")",
                before, after);
        return toVisitResponse(saved);
    }

    // ================= HELPERS =================

    private void syncVisitEncounterStatus(DentalVisit visit) {
        if ("COMPLETED".equals(visit.getStatus())) {
            encounterService.closeIfPresent(visit.getEncounterId(), appClock.instant());
        } else if ("CANCELLED".equals(visit.getStatus())) {
            encounterService.cancelIfPresent(visit.getEncounterId());
        }
    }

    private DentalVisit requireVisit(Long id) {
        return TenantGuard.owned(visitRepository.findById(id), DentalVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental visit", id));
    }

    private DentalTreatmentSession requireTreatment(Long id) {
        return TenantGuard.owned(sessionRepository.findById(id), DentalTreatmentSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dental treatment", id));
    }

    /**
     * Document numbers come from {@link SequenceService} (per-organization, row-locked, consumed
     * only if the enclosing transaction commits). The previous scheme — {@code COUNT(*) + 1} for
     * the day plus a 4-character random tag — was neither gap-free nor collision-proof: two
     * receptionists checking in at the same second both counted the same rows, and only the
     * random suffix kept the numbers apart. The counters reset per calendar year, so the year is
     * part of both the sequence name and the printed number.
     */
    private String nextVisitNumber(LocalDate visitDate) {
        String year = String.valueOf(visitDate.getYear());
        return sequenceService.nextOrCreateFormatted("DENTAL_VISIT:" + year, "DENT-" + year + "-%05d");
    }

    /** Keyed on the scheduled date's year, as the old date-stamped number was, so a session booked in December for January numbers with January's. */
    private String nextSessionNumber(LocalDate scheduledDate) {
        String year = String.valueOf(scheduledDate.getYear());
        return sequenceService.nextOrCreateFormatted("DENTAL_SESSION:" + year, "DENTS-" + year + "-%05d");
    }

    /**
     * Package codes group a multi-visit ortho/implant/RCT course and are what
     * {@code findMaxSessionIndexByPackageCode} keys on, so a collision would splice two patients'
     * courses together — a sequence, not a random tag, is the only safe source.
     */
    private String nextPackageCode(LocalDate scheduledDate) {
        String year = String.valueOf(scheduledDate.getYear());
        return sequenceService.nextOrCreateFormatted("DENTAL_PKG:" + year, "DPKG-" + year + "-%05d");
    }

    private String nextLabCaseNumber(LocalDate date) {
        String year = String.valueOf(date.getYear());
        return sequenceService.nextOrCreateFormatted("DENTAL_LAB:" + year, "DLAB-" + year + "-%05d");
    }

    private void autoIssueVisitInvoiceQuietly(DentalVisit visit) {
        if (invoiceService == null || visit.getPatientId() == null || visit.getInvoiceId() != null) return;
        if (visit.getConsultationFee() == null || visit.getConsultationFee().signum() <= 0) return;
        try {
            Patient patient = TenantGuard.owned(patientRepository.findById(visit.getPatientId()), Patient::getOrganizationId)
                    .orElse(null);
            if (patient == null) return;
            String lineName = truncate("Dental Consultation — " + visit.getDoctorName(), 160);
            Invoice.LineInput line = new Invoice.LineInput("DENT-CONSULT", lineName, visit.getConsultationFee(), 1, BigDecimal.ZERO);
            Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                    patient, "DENTAL", visit.getVisitNumber(), List.of(line),
                    DiscountType.NONE, BigDecimal.ZERO, null, null, null,
                    visit.getPaidAmount(), mapPaymentMethod(visit.getPaymentMethod()), visit.getEncounterId());
            if (accountingBridgeService != null) {
            accountingBridgeService.reverseDentalVisitFeeJournals(visit.getId(), invoice.getInvoiceNumber());
        }
        visit.setInvoiceId(invoice.getId());
            visit.setInvoiceNumber(invoice.getInvoiceNumber());
            visitRepository.save(visit);
        } catch (RuntimeException ignored) {
            // Never block clinical check-in; staff can still trigger explicit IRD invoice issuance
        }
    }

    private void autoIssueTreatmentInvoiceQuietly(DentalTreatmentSession s) {
        if (invoiceService == null || s.getPatientId() == null || s.getInvoiceId() != null) return;
        BigDecimal net = s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
        if (net.signum() <= 0) return;
        try {
            Patient patient = TenantGuard.owned(patientRepository.findById(s.getPatientId()), Patient::getOrganizationId)
                    .orElse(null);
            if (patient == null) return;
            String cat = s.getCategory() != null && !s.getCategory().isBlank() ? s.getCategory().trim().toUpperCase() : "TX";
            String lineCode = truncate("DENT-" + cat, 32);
            String toothSuffix = s.getToothNumbers() != null && !s.getToothNumbers().isBlank()
                    ? " [Tooth " + s.getToothNumbers().trim() + "]" : "";
            String lineName = truncate(s.getProcedureName() + toothSuffix, 160);
            Invoice.LineInput line = new Invoice.LineInput(lineCode, lineName, s.getFeeAmount(), 1, s.getDiscountAmount());
            Long sessionEncounterId = s.getVisitId() == null ? null
                    : TenantGuard.owned(visitRepository.findById(s.getVisitId()), DentalVisit::getOrganizationId)
                            .map(DentalVisit::getEncounterId).orElse(null);
            Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                    patient, "DENTAL", s.getSessionNumber(), List.of(line),
                    DiscountType.NONE, BigDecimal.ZERO, null, null, null,
                    s.getPaidAmount(), mapPaymentMethod(s.getPaymentMethod()), sessionEncounterId);
            if (accountingBridgeService != null) {
            accountingBridgeService.reverseDentalTreatmentFeeJournals(s.getId(), invoice.getInvoiceNumber());
        }
        s.setInvoiceId(invoice.getId());
            s.setInvoiceNumber(invoice.getInvoiceNumber());
            sessionRepository.save(s);
        } catch (RuntimeException ignored) {
            // Never block clinical treatment booking; staff can still trigger explicit IRD invoice issuance
        }
    }

    private static String formatAgeGender(Patient p, LocalDate today) {
        String age = "";
        if (p.getDateOfBirth() != null) {
            age = Period.between(p.getDateOfBirth(), today).getYears() + "Y";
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

    // ----- audit snapshots -----
    // Small, explicit maps rather than the full response records: the visit response carries the
    // odontogram JSON (LONGTEXT) and the treatment response carries the consent signature PNG, and
    // neither belongs in an audit_log row.

    private static Map<String, Object> visitSnapshot(DentalVisit v) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("visitNumber", v.getVisitNumber());
        m.put("visitDate", v.getVisitDate());
        m.put("status", v.getStatus());
        m.put("visitType", v.getVisitType());
        m.put("patientId", v.getPatientId());
        m.put("patientName", v.getPatientName());
        m.put("patientMrn", v.getPatientMrn());
        m.put("doctorId", v.getDoctorId());
        m.put("doctorName", v.getDoctorName());
        m.put("chiefComplaint", v.getChiefComplaint());
        m.put("medicalAlerts", v.getMedicalAlerts());
        m.put("oralHygieneStatus", v.getOralHygieneStatus());
        m.put("occlusionType", v.getOcclusionType());
        m.put("diagnosis", v.getDiagnosis());
        m.put("treatmentPlan", v.getTreatmentPlan());
        m.put("odontogramPresent", v.getOdontogramJson() != null && !v.getOdontogramJson().isBlank());
        m.put("followUpDate", v.getFollowUpDate());
        m.put("consultationFee", v.getConsultationFee());
        m.put("paidAmount", v.getPaidAmount());
        m.put("paymentStatus", v.getPaymentStatus());
        m.put("paymentMethod", v.getPaymentMethod());
        m.put("invoiceId", v.getInvoiceId());
        m.put("invoiceNumber", v.getInvoiceNumber());
        return m;
    }

    private static Map<String, Object> treatmentSnapshot(DentalTreatmentSession s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("sessionNumber", s.getSessionNumber());
        m.put("visitId", s.getVisitId());
        m.put("status", s.getStatus());
        m.put("patientId", s.getPatientId());
        m.put("patientName", s.getPatientName());
        m.put("procedureId", s.getProcedureId());
        m.put("procedureName", s.getProcedureName());
        m.put("category", s.getCategory());
        m.put("packageCode", s.getPackageCode());
        m.put("sessionIndex", s.getSessionIndex());
        m.put("totalSessions", s.getTotalSessions());
        m.put("toothNumbers", s.getToothNumbers());
        m.put("toothSurfaces", s.getToothSurfaces());
        m.put("arch", s.getArch());
        m.put("scheduledDate", s.getScheduledDate());
        m.put("performedAt", s.getPerformedAt());
        m.put("performedBy", s.getPerformedBy());
        m.put("anesthesiaUsed", s.getAnesthesiaUsed());
        m.put("complications", s.getComplications());
        m.put("consentSigned", s.isConsentSigned());
        m.put("consentSignedAt", s.getConsentSignedAt());
        m.put("consentSignedBy", s.getConsentSignedBy());
        m.put("consumableItemId", s.getConsumableItemId());
        m.put("consumableQty", s.getConsumableQty());
        m.put("consumableDeducted", s.isConsumableDeducted());
        m.put("feeAmount", s.getFeeAmount());
        m.put("discountAmount", s.getDiscountAmount());
        m.put("paidAmount", s.getPaidAmount());
        m.put("paymentStatus", s.getPaymentStatus());
        m.put("paymentMethod", s.getPaymentMethod());
        m.put("invoiceId", s.getInvoiceId());
        m.put("invoiceNumber", s.getInvoiceNumber());
        return m;
    }

    private static Map<String, Object> paymentSnapshot(BigDecimal paidAmount, String paymentStatus, String paymentMethod) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("paidAmount", paidAmount);
        m.put("paymentStatus", paymentStatus);
        m.put("paymentMethod", paymentMethod);
        return m;
    }

    private static Map<String, Object> invoiceSnapshot(Long invoiceId, String invoiceNumber, BigDecimal amount, BigDecimal paidAtIssue) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("invoiceId", invoiceId);
        m.put("invoiceNumber", invoiceNumber);
        m.put("amount", amount);
        m.put("paidAtIssue", paidAtIssue);
        return m;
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
                v.getChairName(), v.getScheduledTime(),
                v.getChiefComplaint(), v.getMedicalAlerts(), v.getOralHygieneStatus(),
                v.getPeriodontalNotes(), v.getOcclusionType(), v.getDiagnosis(),
                v.getTreatmentPlan(), v.getTreatmentQuoteJson(), v.getOdontogramJson(), v.getPerioChartJson(),
                v.getHomeCareAdvice(),
                v.getFollowUpDate(), v.getConsultationFee(), v.getPaidAmount(),
                v.getPaymentStatus(), v.getPaymentMethod(),
                v.getInvoiceId(), v.getInvoiceNumber(), v.getCreatedAt()
        );
    }

    private LabCaseResponse toLabCaseResponse(DentalLabCase c) {
        LocalDate today = appClock.today();
        boolean overdue = c.getDueDate() != null
                && c.getDueDate().isBefore(today)
                && !"SEATED".equals(c.getStage())
                && !"CANCELLED".equals(c.getStage());
        return new LabCaseResponse(
                c.getId(), c.getCaseNumber(), c.getVisitId(), c.getTreatmentSessionId(),
                c.getPatientId(), c.getPatientName(), c.getPatientMrn(), c.getDoctorName(),
                c.getLabName(), c.getLabContact(), c.getProsthesisType(), c.getMaterial(),
                c.getShade(), c.getToothNumbers(), c.getArch(), c.getStage(),
                c.getSentDate(), c.getDueDate(), c.getReceivedDate(), c.getSeatedDate(),
                c.getLabCost(), c.getNotes(), overdue, c.getCreatedAt()
        );
    }

    private DentalPhotoResponse toPhotoResponse(DentalClinicalPhoto p) {
        return new DentalPhotoResponse(
                p.getId(), p.getVisitId(), p.getPatientId(), p.getPatientName(), p.getPatientMrn(),
                p.getToothNumber(), p.getModality(), p.getCaption(), p.getTakenDate(),
                p.getFileName(), p.getFileType(), p.getFileSizeBytes(), p.getCreatedAt()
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
                s.getConsentTemplateType(),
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

    // ================= SPECIALIST PAYOUTS & COMMISSION SPLIT =================

    @Transactional(readOnly = true)
    public DentalPayoutSummaryResponse getPayoutSummary(LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : appClock.today();
        LocalDate start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end)) {
            LocalDate tmp = start;
            start = end;
            end = tmp;
        }

        List<DentalTreatmentSession> sessions = sessionRepository.findByScheduledDateBetween(start, end).stream()
                .filter(s -> !"CANCELLED".equals(s.getStatus()))
                .toList();
        List<DentalLabCase> allLabs = labCaseRepository != null ? labCaseRepository.findAll() : List.of();
        final LocalDate periodStart = start;
        final LocalDate periodEnd = end;
        List<DentalLabCase> periodLabs = allLabs.stream()
                .filter(c -> !"CANCELLED".equals(c.getStage()))
                .filter(c -> {
                    LocalDate refDate = c.getSentDate() != null ? c.getSentDate()
                            : (c.getDueDate() != null ? c.getDueDate() : periodEnd);
                    return !refDate.isBefore(periodStart) && !refDate.isAfter(periodEnd);
                })
                .toList();

        Map<String, DentalSpecialistRule> rulesByDoc = new LinkedHashMap<>();
        if (specialistRuleRepository != null) {
            for (DentalSpecialistRule r : specialistRuleRepository.findAllByOrderByDoctorNameAsc()) {
                if (r.getDoctorName() != null) {
                    rulesByDoc.put(r.getDoctorName().trim().toLowerCase(), r);
                }
            }
        }

        Map<String, String> specByDoc = new LinkedHashMap<>();
        if (doctorRepository != null) {
            for (Doctor d : doctorRepository.findAll()) {
                if (d.getFullName() != null && d.getSpecialization() != null) {
                    specByDoc.put(d.getFullName().trim().toLowerCase(), d.getSpecialization());
                }
            }
        }

        List<DentalPayoutSettlement> settlements = payoutSettlementRepository != null
                ? payoutSettlementRepository.findTop50ByOrderBySettledAtDesc()
                : List.of();

        Map<String, BigDecimal> settledInRange = new LinkedHashMap<>();
        for (DentalPayoutSettlement st : settlements) {
            if (st.getDoctorName() == null) continue;
            if (!st.getPeriodTo().isBefore(periodStart) && !st.getPeriodFrom().isAfter(periodEnd)) {
                String k = st.getDoctorName().trim().toLowerCase();
                settledInRange.merge(k, st.getPayableAmount(), BigDecimal::add);
            }
        }

        Map<String, String> displayNames = new LinkedHashMap<>();
        Map<String, Integer> sessCount = new LinkedHashMap<>();
        Map<String, BigDecimal> grossByDoc = new LinkedHashMap<>();
        Map<String, Integer> labCount = new LinkedHashMap<>();
        Map<String, BigDecimal> labCostByDoc = new LinkedHashMap<>();

        for (DentalTreatmentSession s : sessions) {
            String doc = s.getPerformedBy() != null && !s.getPerformedBy().isBlank()
                    ? s.getPerformedBy().trim() : "Unassigned Specialist";
            String k = doc.toLowerCase();
            displayNames.putIfAbsent(k, doc);
            sessCount.merge(k, 1, Integer::sum);
            BigDecimal netCollected = s.getPaidAmount() != null && s.getPaidAmount().signum() > 0
                    ? s.getPaidAmount()
                    : s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
            grossByDoc.merge(k, netCollected, BigDecimal::add);
        }

        for (DentalLabCase lc : periodLabs) {
            String doc = lc.getDoctorName() != null && !lc.getDoctorName().isBlank()
                    ? lc.getDoctorName().trim() : "Unassigned Specialist";
            String k = doc.toLowerCase();
            displayNames.putIfAbsent(k, doc);
            labCount.merge(k, 1, Integer::sum);
            labCostByDoc.merge(k, lc.getLabCost() != null ? lc.getLabCost() : BigDecimal.ZERO, BigDecimal::add);
        }

        List<DoctorPayoutRow> rows = new ArrayList<>();
        BigDecimal totalGross = BigDecimal.ZERO;
        BigDecimal totalLab = BigDecimal.ZERO;
        BigDecimal totalNet = BigDecimal.ZERO;
        BigDecimal totalPayable = BigDecimal.ZERO;
        BigDecimal totalRetained = BigDecimal.ZERO;

        for (Map.Entry<String, String> e : displayNames.entrySet()) {
            String k = e.getKey();
            String docName = e.getValue();
            DentalSpecialistRule rule = rulesByDoc.get(k);
            BigDecimal sharePct = rule != null && rule.getSharePercent() != null
                    ? rule.getSharePercent() : new BigDecimal("40.00");
            boolean deductLab = rule == null || rule.isDeductLabCost();
            String spec = rule != null && rule.getSpecialization() != null && !rule.getSpecialization().isBlank()
                    ? rule.getSpecialization()
                    : specByDoc.getOrDefault(k, "Dental Specialist");

            BigDecimal gross = grossByDoc.getOrDefault(k, BigDecimal.ZERO);
            BigDecimal rawLab = labCostByDoc.getOrDefault(k, BigDecimal.ZERO);
            BigDecimal labDeducted = deductLab ? rawLab : BigDecimal.ZERO;
            BigDecimal netRev = gross.subtract(labDeducted).max(BigDecimal.ZERO);
            BigDecimal payable = netRev.multiply(sharePct)
                    .divide(new BigDecimal("100"), 2, java.math.RoundingMode.HALF_UP);
            BigDecimal retained = netRev.subtract(payable).max(BigDecimal.ZERO);
            BigDecimal settled = settledInRange.getOrDefault(k, BigDecimal.ZERO);
            BigDecimal balance = payable.subtract(settled).max(BigDecimal.ZERO);

            rows.add(new DoctorPayoutRow(
                    docName, spec,
                    sessCount.getOrDefault(k, 0),
                    labCount.getOrDefault(k, 0),
                    gross, labDeducted, netRev, sharePct, deductLab,
                    payable, retained, settled, balance
            ));

            totalGross = totalGross.add(gross);
            totalLab = totalLab.add(labDeducted);
            totalNet = totalNet.add(netRev);
            totalPayable = totalPayable.add(payable);
            totalRetained = totalRetained.add(retained);
        }

        rows.sort(Comparator.comparing(DoctorPayoutRow::grossRevenue).reversed());

        List<PayoutSettlementResponse> recent = settlements.stream()
                .map(this::toPayoutSettlementResponse)
                .toList();

        return new DentalPayoutSummaryResponse(
                start, end, totalGross, totalLab, totalNet, totalPayable, totalRetained, rows, recent
        );
    }

    public SpecialistRuleResponse saveSpecialistRule(SpecialistRuleRequest req) {
        if (specialistRuleRepository == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Specialist payout rules unavailable");
        }
        String name = req.doctorName().trim();
        DentalSpecialistRule rule = specialistRuleRepository.findByDoctorNameIgnoreCase(name)
                .orElseGet(DentalSpecialistRule::new);
        rule.setDoctorName(name);
        if (req.doctorId() != null) rule.setDoctorId(req.doctorId());
        if (req.specialization() != null) rule.setSpecialization(req.specialization().trim());
        rule.setSharePercent(req.sharePercent());
        rule.setDeductLabCost(req.deductLabCost() == null || req.deductLabCost());
        rule.setNotes(req.notes());
        DentalSpecialistRule saved = specialistRuleRepository.save(rule);
        auditService.record(MODULE, "PAYOUT_RULE_UPDATE", "DentalSpecialistRule", saved.getId(),
                "Updated dental specialist split for " + saved.getDoctorName() + ": " + saved.getSharePercent()
                        + "% (deductLabCost=" + saved.isDeductLabCost() + ")",
                null, saved);
        return new SpecialistRuleResponse(
                saved.getId(), saved.getDoctorId(), saved.getDoctorName(),
                saved.getSpecialization(), saved.getSharePercent(), saved.isDeductLabCost(), saved.getNotes()
        );
    }

    public PayoutSettlementResponse settleDoctorPayout(PayoutSettlementRequest req) {
        if (payoutSettlementRepository == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Specialist payout settlements unavailable");
        }
        int year = appClock.today().getYear();
        String num = sequenceService.nextOrCreateFormatted("DENTAL_PAYOUT:" + year, "DPAY-" + year + "-%05d");
        DentalPayoutSettlement st = new DentalPayoutSettlement();
        st.setSettlementNumber(num);
        st.setDoctorName(req.doctorName().trim());
        st.setPeriodFrom(req.periodFrom());
        st.setPeriodTo(req.periodTo());
        st.setSessionsCount(Math.max(0, req.sessionsCount()));
        st.setGrossRevenue(req.grossRevenue());
        st.setLabCostDeducted(req.labCostDeducted());
        st.setNetRevenue(req.netRevenue());
        st.setSharePercent(req.sharePercent());
        st.setPayableAmount(req.payableAmount());
        st.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase() : "BANK_TRANSFER");
        st.setReferenceNumber(req.referenceNumber());
        st.setStatus("SETTLED");
        st.setSettledAt(appClock.instant());
        st.setSettledBy(CurrentUser.username());
        st.setNotes(req.notes());
        DentalPayoutSettlement saved = payoutSettlementRepository.save(st);
        if (accountingBridgeService != null) {
            accountingBridgeService.onDentalSpecialistPayoutSettled(
                    saved.getId(), saved.getSettlementNumber(), saved.getDoctorName(),
                    saved.getPayableAmount(), saved.getPaymentMethod(), appClock.today());
        }
        PayoutSettlementResponse resp = toPayoutSettlementResponse(saved);
        auditService.record(MODULE, "PAYOUT_SETTLE", "DentalPayoutSettlement", saved.getId(),
                "Settled dental specialist payout " + saved.getSettlementNumber() + " for " + saved.getDoctorName()
                        + " (" + saved.getPayableAmount() + ")",
                null, resp);
        return resp;
    }

    private PayoutSettlementResponse toPayoutSettlementResponse(DentalPayoutSettlement s) {
        return new PayoutSettlementResponse(
                s.getId(), s.getSettlementNumber(), s.getDoctorName(),
                s.getPeriodFrom(), s.getPeriodTo(), s.getSessionsCount(),
                s.getGrossRevenue(), s.getLabCostDeducted(), s.getNetRevenue(),
                s.getSharePercent(), s.getPayableAmount(), s.getPaymentMethod(),
                s.getReferenceNumber(), s.getStatus(), s.getSettledAt(), s.getSettledBy(), s.getNotes()
        );
    }

    // ================= WHATSAPP / SMS RECALL & LAB-READY NOTIFICATION LOG =================

    @Transactional(readOnly = true)
    public List<RecallLogResponse> listRecallLogs() {
        if (recallLogRepository == null) return List.of();
        return recallLogRepository.findTop100ByOrderBySentAtDesc().stream()
                .map(this::toRecallLogResponse)
                .toList();
    }

    public RecallLogResponse recordRecallLog(CreateRecallLogRequest req) {
        if (recallLogRepository == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Recall log unavailable");
        }
        DentalRecallLog log = new DentalRecallLog();
        log.setPatientId(req.patientId());
        log.setPatientName(req.patientName().trim());
        log.setPatientPhone(req.patientPhone());
        log.setVisitId(req.visitId());
        log.setLabCaseId(req.labCaseId());
        log.setRecallType(req.recallType() != null && !req.recallType().isBlank()
                ? req.recallType().trim().toUpperCase() : "FOLLOW_UP");
        log.setChannel(req.channel() != null && !req.channel().isBlank()
                ? req.channel().trim().toUpperCase() : "WHATSAPP");
        log.setLanguage(req.language() != null && !req.language().isBlank()
                ? req.language().trim().toUpperCase() : "EN");
        log.setMessageBody(req.messageBody().trim());
        log.setSentBy(CurrentUser.username());
        log.setSentAt(appClock.instant());
        DentalRecallLog saved = recallLogRepository.save(log);
        RecallLogResponse resp = toRecallLogResponse(saved);
        auditService.record(MODULE, "RECALL_DISPATCH", "DentalRecallLog", saved.getId(),
                "Dispatched " + saved.getChannel() + " " + saved.getRecallType() + " reminder to " + saved.getPatientName(),
                null, resp);
        return resp;
    }

    private RecallLogResponse toRecallLogResponse(DentalRecallLog l) {
        return new RecallLogResponse(
                l.getId(), l.getPatientId(), l.getPatientName(), l.getPatientPhone(),
                l.getVisitId(), l.getLabCaseId(), l.getRecallType(), l.getChannel(),
                l.getLanguage(), l.getMessageBody(), l.getSentBy(), l.getSentAt()
        );
    }
}
