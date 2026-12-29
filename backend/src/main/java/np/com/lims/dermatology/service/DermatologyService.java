package np.com.lims.dermatology.service;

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
import np.com.lims.dermatology.dto.DermatologyDtos.*;
import np.com.lims.dermatology.entity.DermClinicalPhoto;
import np.com.lims.dermatology.entity.DermPrescriptionLink;
import np.com.lims.dermatology.entity.DermProcedureCatalog;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermClinicalPhotoRepository;
import np.com.lims.dermatology.repository.DermPrescriptionLinkRepository;
import np.com.lims.dermatology.repository.DermProcedureCatalogRepository;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.dermatology.storage.DermPhotoRecordStore;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Period;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional
public class DermatologyService {

    private static final Logger log = LoggerFactory.getLogger(DermatologyService.class);

    /** Module tag on every audit row this service writes — one name so the audit screen can filter the whole clinic's trail. */
    private static final String MODULE = "DERMATOLOGY";

    private static final long MAX_PHOTO_SIZE_BYTES = 15L * 1024 * 1024;

    /**
     * A photo served to the browser: the bytes plus what the controller needs to build the
     * response headers. The service deliberately does not return a {@code ResponseEntity} —
     * HTTP shapes belong in the web layer, and keeping the service HTTP-free is what lets the
     * same method back a future PDF export or a thumbnail job.
     */
    public record PhotoFile(byte[] bytes, String contentType, String fileName) {
    }

    private final DermProcedureCatalogRepository catalogRepository;
    private final DermVisitRepository visitRepository;
    private final DermProcedureSessionRepository sessionRepository;
    private final DermClinicalPhotoRepository photoRepository;
    private final DermPrescriptionLinkRepository prescriptionLinkRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final PharmacyPrescriptionService pharmacyPrescriptionService;
    private final LabOrderService labOrderService;
    private final InvoiceService invoiceService;
    private final DermPhotoStorageService photoStorageService;
    private final DermPhotoRecordStore photoRecordStore;
    private final PatientFollowUpService patientFollowUpService;
    private final InventoryItemService inventoryItemService;
    private final EncounterService encounterService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;
    private final AccountingBridgeService accountingBridgeService;

    public DermatologyService(
            DermProcedureCatalogRepository catalogRepository,
            DermVisitRepository visitRepository,
            DermProcedureSessionRepository sessionRepository,
            DermClinicalPhotoRepository photoRepository,
            DermPrescriptionLinkRepository prescriptionLinkRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            PharmacyPrescriptionService pharmacyPrescriptionService,
            LabOrderService labOrderService,
            InvoiceService invoiceService,
            DermPhotoStorageService photoStorageService,
            DermPhotoRecordStore photoRecordStore,
            PatientFollowUpService patientFollowUpService,
            InventoryItemService inventoryItemService,
            EncounterService encounterService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this(catalogRepository, visitRepository, sessionRepository, photoRepository,
                prescriptionLinkRepository, patientRepository, doctorRepository,
                pharmacyPrescriptionService, labOrderService, invoiceService,
                photoStorageService, photoRecordStore, patientFollowUpService,
                inventoryItemService, encounterService, sequenceService, auditService, appClock, null);
    }

    @Autowired
    public DermatologyService(
            DermProcedureCatalogRepository catalogRepository,
            DermVisitRepository visitRepository,
            DermProcedureSessionRepository sessionRepository,
            DermClinicalPhotoRepository photoRepository,
            DermPrescriptionLinkRepository prescriptionLinkRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            PharmacyPrescriptionService pharmacyPrescriptionService,
            LabOrderService labOrderService,
            InvoiceService invoiceService,
            DermPhotoStorageService photoStorageService,
            DermPhotoRecordStore photoRecordStore,
            PatientFollowUpService patientFollowUpService,
            InventoryItemService inventoryItemService,
            EncounterService encounterService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock,
            AccountingBridgeService accountingBridgeService) {
        this.catalogRepository = catalogRepository;
        this.visitRepository = visitRepository;
        this.sessionRepository = sessionRepository;
        this.photoRepository = photoRepository;
        this.prescriptionLinkRepository = prescriptionLinkRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.pharmacyPrescriptionService = pharmacyPrescriptionService;
        this.labOrderService = labOrderService;
        this.invoiceService = invoiceService;
        this.photoStorageService = photoStorageService;
        this.photoRecordStore = photoRecordStore;
        this.patientFollowUpService = patientFollowUpService;
        this.inventoryItemService = inventoryItemService;
        this.encounterService = encounterService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
        this.accountingBridgeService = accountingBridgeService;
    }

    @Transactional(readOnly = true)
    public DermStatsResponse getStats(LocalDate date) {
        LocalDate target = date != null ? date : appClock.today();
        List<DermVisit> dayVisits = visitRepository.findByVisitDate(target);
        List<DermProcedureSession> daySessions = sessionRepository.findByScheduledDate(target);

        BigDecimal collected = dayVisits.stream()
                .map(DermVisit::getPaidAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .add(daySessions.stream().map(DermProcedureSession::getPaidAmount).reduce(BigDecimal.ZERO, BigDecimal::add));

        BigDecimal pendingVisits = dayVisits.stream()
                .filter(v -> !"CANCELLED".equals(v.getStatus()))
                .map(v -> v.getConsultationFee().subtract(v.getPaidAmount()).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal pendingSessions = daySessions.stream()
                .filter(s -> !"CANCELLED".equals(s.getStatus()))
                .map(s -> s.getFeeAmount().subtract(s.getDiscountAmount()).subtract(s.getPaidAmount()).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new DermStatsResponse(
                dayVisits.size(),
                sessionRepository.countActiveSessions(),
                sessionRepository.countCompletedOnDate(target),
                photoRepository.count(),
                collected,
                pendingVisits.add(pendingSessions)
        );
    }

    // ================= CATALOG =================

    @Transactional(readOnly = true)
    public List<CatalogResponse> listCatalog(String category, boolean activeOnly) {
        return catalogRepository.findFiltered(category, activeOnly)
                .stream()
                .map(this::toCatalogResponse)
                .toList();
    }

    public CatalogResponse createCatalogItem(CatalogRequest req) {
        TenantContext.require();
        String code = req.code().trim().toUpperCase();
        if (catalogRepository.existsByCodeIgnoreCase(code)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Procedure code already exists: " + code);
        }
        DermProcedureCatalog item = new DermProcedureCatalog();
        applyCatalogFields(item, req, code);
        item.setActive(true);
        DermProcedureCatalog saved = catalogRepository.save(item);
        CatalogResponse response = toCatalogResponse(saved);
        auditService.record(MODULE, "CATALOG_CREATE", "DermProcedureCatalog", saved.getId(),
                "Added procedure " + saved.getCode() + " – " + saved.getName(), null, response);
        return response;
    }

    public CatalogResponse updateCatalogItem(Long id, CatalogRequest req) {
        DermProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), DermProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dermatology procedure", id));
        CatalogResponse before = toCatalogResponse(item);
        String code = req.code().trim().toUpperCase();
        applyCatalogFields(item, req, code);
        CatalogResponse after = toCatalogResponse(catalogRepository.save(item));
        auditService.record(MODULE, "CATALOG_UPDATE", "DermProcedureCatalog", id,
                "Updated procedure " + after.code(), before, after);
        return after;
    }

    public CatalogResponse toggleCatalogActive(Long id) {
        DermProcedureCatalog item = TenantGuard.owned(catalogRepository.findById(id), DermProcedureCatalog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dermatology procedure", id));
        item.setActive(!item.isActive());
        CatalogResponse after = toCatalogResponse(catalogRepository.save(item));
        auditService.record(MODULE, item.isActive() ? "CATALOG_ACTIVATE" : "CATALOG_DEACTIVATE", "DermProcedureCatalog", id,
                (item.isActive() ? "Activated" : "Deactivated") + " procedure " + item.getCode(), null, after);
        return after;
    }

    public List<CatalogResponse> seedStarterProtocols() {
        TenantContext.require();
        List<CatalogRequest> defaults = List.of(
                new CatalogRequest("LHR-FULL", "Diode Laser Hair Removal (Full Face)", "LASER", 6, 30, new BigDecimal("4500.00"), new BigDecimal("22000.00"), "Triple-Wavelength Diode Laser", "755/808/1064 nm", "Pregnancy, photosensitizing drugs, active herpes simplex, recent sunburn"),
                new CatalogRequest("QSW-TONE", "Q-Switched Nd:YAG Laser Toning", "LASER", 4, 25, new BigDecimal("5000.00"), new BigDecimal("17500.00"), "Spectra Q-Switched Nd:YAG", "1064 nm", "Recent isotretinoin (<6m), keloid tendency, active melasma flare"),
                new CatalogRequest("CO2-FRAC", "CO2 Fractional Acne Scar Resurfacing", "LASER", 3, 45, new BigDecimal("9500.00"), new BigDecimal("25000.00"), "Fractional CO2 Laser", "10600 nm", "Active cystic acne, isotretinoin within 6 months, Fitzpatrick VI caution"),
                new CatalogRequest("PRP-HAIR", "PRP Hair Restoration Therapy", "HAIR_PRP", 4, 45, new BigDecimal("6500.00"), new BigDecimal("22000.00"), "Double-Spin Centrifuge + DermaPen", null, "Thrombocytopenia, anticoagulant therapy, scalp infection"),
                new CatalogRequest("PEEL-GA", "Glycolic / Salicylic Chemical Peel", "PEEL", 4, 20, new BigDecimal("2500.00"), new BigDecimal("8500.00"), "Medical Grade AHA/BHA Solution", null, "Retinoid use within 5 days, aspirin allergy (SA), compromised skin barrier"),
                new CatalogRequest("HYDRA-MD", "HydraFacial MD Vortex Glow", "FACIAL", 1, 40, new BigDecimal("5500.00"), new BigDecimal("5500.00"), "HydraFacial MD Tower", null, "Active cystic pustular acne, recent resurfacing <2 weeks"),
                new CatalogRequest("MNRF-SCAR", "Microneedling RF (MNRF) Rejuvenation", "LASER", 3, 45, new BigDecimal("11000.00"), new BigDecimal("29000.00"), "Gold-Tipped Insulated MNRF", "RF Fractional", "Pacemaker, pregnancy, active skin infection, metal implants in area"),
                new CatalogRequest("BIOPSY-EXC", "Punch Skin Biopsy / Excision", "SURGICAL", 1, 30, new BigDecimal("3500.00"), null, "Sterile 4mm Punch + Histopathology", null, "Bleeding disorder, lidocaine hypersensitivity")
        );
        int seeded = 0;
        for (CatalogRequest req : defaults) {
            if (!catalogRepository.existsByCodeIgnoreCase(req.code())) {
                DermProcedureCatalog item = new DermProcedureCatalog();
                applyCatalogFields(item, req, req.code());
                item.setActive(true);
                catalogRepository.save(item);
                seeded++;
            }
        }
        if (seeded > 0) {
            auditService.record(MODULE, "CATALOG_SEED", "DermProcedureCatalog", null,
                    "Seeded " + seeded + " starter procedure protocol(s)", null, null);
        }
        return listCatalog(null, false);
    }

    private static void applyCatalogFields(DermProcedureCatalog item, CatalogRequest req, String code) {
        item.setCode(code);
        item.setName(req.name().trim());
        item.setCategory(req.category().trim().toUpperCase());
        item.setDefaultSessions(req.defaultSessions() != null && req.defaultSessions() > 0 ? req.defaultSessions() : 1);
        item.setDurationMinutes(req.durationMinutes() != null && req.durationMinutes() > 0 ? req.durationMinutes() : 30);
        item.setUnitPrice(req.unitPrice().max(BigDecimal.ZERO));
        item.setPackagePrice(req.packagePrice() != null ? req.packagePrice().max(BigDecimal.ZERO) : null);
        item.setDeviceName(req.deviceName());
        item.setWavelengthNm(req.wavelengthNm());
        item.setContraindications(req.contraindications());
        item.setConsumableItemId(req.consumableItemId());
        item.setConsumableQty(req.consumableQty() != null && req.consumableQty().signum() > 0 ? req.consumableQty() : null);
    }

    // ================= VISITS & EMR =================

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
        DermVisit visit = requireVisit(id);
        List<SessionResponse> sessions = sessionRepository.findByVisitIdOrderByIdAsc(id).stream()
                .map(this::toSessionResponse)
                .toList();
        List<PhotoResponse> photos = photoRepository.findByVisitIdOrderByTakenDateDescIdDesc(id).stream()
                .map(this::toPhotoResponse)
                .toList();
        List<PrescriptionLinkResponse> prescriptions = prescriptionLinkRepository.findByVisitIdOrderByCreatedAtDescIdDesc(id).stream()
                .map(this::toRxLinkResponse)
                .toList();
        return new VisitDetailResponse(toVisitResponse(visit), sessions, photos, prescriptions);
    }

    public VisitResponse createVisit(CreateVisitRequest req) {
        TenantContext.require();
        LocalDate today = appClock.today();

        DermVisit visit = new DermVisit();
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
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Patient is required");
            }
            visit.setPatientName(req.patientName().trim());
            visit.setPatientMrn(req.patientMrn() != null && !req.patientMrn().isBlank() ? req.patientMrn().trim() : "WALK-IN");
            visit.setPatientPhone(req.patientPhone());
            visit.setPatientAgeGender(req.patientAgeGender());
        }

        if (req.doctorId() != null) {
            Doctor doc = TenantGuard.owned(doctorRepository.findById(req.doctorId()), Doctor::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Doctor", req.doctorId()));
            visit.setDoctorId(doc.getId());
            visit.setDoctorName(doc.getFullName());
        } else {
            if (req.doctorName() == null || req.doctorName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Dermatologist / Consultant is required");
            }
            visit.setDoctorName(req.doctorName().trim());
        }

        visit.setVisitType(req.visitType() != null && !req.visitType().isBlank() ? req.visitType().trim().toUpperCase() : "CONSULTATION");
        visit.setFitzpatrickType(req.fitzpatrickType());
        visit.setChiefComplaint(req.chiefComplaint());
        visit.setStatus("CHECKED_IN");

        BigDecimal fee = req.consultationFee() != null ? req.consultationFee().max(BigDecimal.ZERO) : new BigDecimal("800.00");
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
                EncounterType.DERMATOLOGY, visit.getPatientId(), appClock.instant(), visit.getDoctorId(), null, null).getId());
        DermVisit saved = visitRepository.save(visit);
        if (accountingBridgeService != null && saved.getPaidAmount() != null && saved.getPaidAmount().signum() > 0) {
            accountingBridgeService.onDermVisitFeeCollected(
                    saved.getId(), saved.getVisitNumber(), saved.getPatientName(),
                    saved.getPaidAmount(), saved.getPaymentMethod());
        }
        VisitResponse response = toVisitResponse(saved);
        auditService.record(MODULE, "VISIT_CREATE", "DermVisit", saved.getId(),
                "Checked in dermatology visit " + saved.getVisitNumber() + " for " + saved.getPatientName()
                        + (saved.getPaidAmount().signum() > 0 ? " (collected " + saved.getPaidAmount() + ")" : ""),
                null, response);
        return response;
    }

    public VisitResponse updateVisitStatus(Long id, String status) {
        DermVisit visit = requireVisit(id);
        if (status == null || status.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Status is required");
        }
        String previous = visit.getStatus();
        String nextStatus = status.trim().toUpperCase();
        if ("CANCELLED".equals(nextStatus) && !"CANCELLED".equalsIgnoreCase(previous)) {
            if (visit.getInvoiceId() != null) {
                throw ApiException.conflict(
                        "Cannot cancel visit " + visit.getVisitNumber()
                                + " because official IRD Invoice " + visit.getInvoiceNumber()
                                + " is already issued. Issue a Credit Note on the invoice first.");
            }
            if (accountingBridgeService != null && visit.getPaidAmount() != null && visit.getPaidAmount().signum() > 0) {
                accountingBridgeService.reverseDermVisitFeeJournals(visit.getId(), "Visit " + visit.getVisitNumber() + " cancelled");
            }
        }
        visit.setStatus(nextStatus);
        DermVisit saved = visitRepository.save(visit);
        syncVisitEncounterStatus(saved);
        VisitResponse response = toVisitResponse(saved);
        auditService.record(MODULE, "VISIT_STATUS", "DermVisit", id,
                "Visit " + visit.getVisitNumber() + " status " + previous + " → " + visit.getStatus(),
                Map.of("status", previous), Map.of("status", visit.getStatus()));
        return response;
    }

    public VisitResponse saveEmr(Long id, UpdateEmrRequest req) {
        DermVisit visit = requireVisit(id);
        VisitResponse before = toVisitResponse(visit);
        LocalDate previousFollowUp = visit.getFollowUpDate();
        visit.setFitzpatrickType(req.fitzpatrickType());
        visit.setSkinType(req.skinType());
        visit.setHairScalpType(req.hairScalpType());
        if (req.chiefComplaint() != null) {
            visit.setChiefComplaint(req.chiefComplaint());
        }
        visit.setLesionLocation(req.lesionLocation());
        visit.setLesionMorphology(req.lesionMorphology());
        visit.setDermoscopyFindings(req.dermoscopyFindings());
        visit.setDiagnosis(req.diagnosis());
        visit.setTreatmentPlan(req.treatmentPlan());
        visit.setHomeCareRegimen(req.homeCareRegimen());
        visit.setSunscreenAdvice(req.sunscreenAdvice());
        visit.setFollowUpDate(req.followUpDate());
        if (req.status() != null && !req.status().isBlank()) {
            visit.setStatus(req.status().trim().toUpperCase());
        } else if ("CHECKED_IN".equals(visit.getStatus())) {
            visit.setStatus("IN_CONSULTATION");
        }
        DermVisit saved = visitRepository.save(visit);
        syncVisitEncounterStatus(saved);

        if (req.followUpDate() != null
                && !req.followUpDate().isBefore(appClock.today())
                && !req.followUpDate().equals(previousFollowUp)) {
            String reason = saved.getDiagnosis() != null && !saved.getDiagnosis().isBlank()
                    ? "Dermatology follow-up (" + truncate(saved.getDiagnosis(), 80) + ")"
                    : "Dermatology & Skin Clinic follow-up";
            scheduleAutoFollowUpReminder(saved.getPatientId(), req.followUpDate(), reason);
        }

        VisitResponse after = toVisitResponse(saved);
        auditService.record(MODULE, "EMR_UPDATE", "DermVisit", id,
                "Saved EMR for visit " + saved.getVisitNumber()
                        + (saved.getDiagnosis() != null && !saved.getDiagnosis().isBlank() ? " – " + truncate(saved.getDiagnosis(), 120) : ""),
                before, after);
        return after;
    }

    public VisitResponse collectVisitFee(Long id, CollectPaymentRequest req) {
        DermVisit visit = requireVisit(id);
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
        DermVisit saved = visitRepository.save(visit);
        BigDecimal delta = newPaid.subtract(previousPaid);
        if (saved.getInvoiceId() != null) {
            syncLinkedInvoicePayment(saved.getInvoiceId(), delta, method, saved.getVisitNumber());
        } else if (accountingBridgeService != null && delta.signum() > 0) {
            accountingBridgeService.onDermVisitFeeCollected(
                    saved.getId(), saved.getVisitNumber(), saved.getPatientName(), delta, method);
        }
        auditService.record(MODULE, "VISIT_PAYMENT", "DermVisit", id,
                "Collected " + delta + " by " + method + " on visit " + saved.getVisitNumber(),
                paymentSnapshot(previousPaid, previousStatus, null),
                paymentSnapshot(newPaid, saved.getPaymentStatus(), method));
        return toVisitResponse(saved);
    }

    public VisitResponse issueVisitInvoice(Long id, IssueDermInvoiceRequest req) {
        DermVisit visit = requireVisit(id);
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

        String lineName = truncate("Dermatology Consultation — " + visit.getDoctorName(), 160);
        Invoice.LineInput line = new Invoice.LineInput("DERM-CONSULT", lineName, visit.getConsultationFee(), 1, BigDecimal.ZERO);

        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                "DERMATOLOGY",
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
            accountingBridgeService.reverseDermVisitFeeJournals(visit.getId(), invoice.getInvoiceNumber());
        }
        visit.setInvoiceId(invoice.getId());
        visit.setInvoiceNumber(invoice.getInvoiceNumber());
        VisitResponse response = toVisitResponse(visitRepository.save(visit));
        auditService.record(MODULE, "INVOICE_ISSUE", "DermVisit", id,
                "Issued IRD tax invoice " + invoice.getInvoiceNumber() + " for visit " + visit.getVisitNumber(),
                null, Map.of("invoiceId", invoice.getId(), "invoiceNumber", invoice.getInvoiceNumber()));
        return response;
    }

    // ================= LASER & PROCEDURE SESSIONS =================

    @Transactional(readOnly = true)
    public Page<SessionResponse> listSessions(String status, String category, Long patientId, String search, Pageable pageable) {
        return sessionRepository.searchSessions(status, category, patientId, search, pageable)
                .map(this::toSessionResponse);
    }

    public SessionResponse createSession(CreateSessionRequest req) {
        TenantContext.require();
        Patient patient = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));

        DermProcedureCatalog catalogItem = null;
        if (req.procedureId() != null) {
            catalogItem = TenantGuard.owned(catalogRepository.findById(req.procedureId()), DermProcedureCatalog::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Dermatology procedure", req.procedureId()));
        }

        LocalDate schedDate = req.scheduledDate() != null ? req.scheduledDate() : appClock.today();

        DermProcedureSession s = new DermProcedureSession();
        s.setSessionNumber(nextSessionNumber(schedDate));
        s.setVisitId(req.visitId());
        s.setPatientId(patient.getId());
        s.setPatientName(patient.getFullName());
        s.setPatientMrn(patient.getMrn());

        if (catalogItem != null) {
            s.setProcedureId(catalogItem.getId());
            s.setProcedureName(req.procedureName() != null && !req.procedureName().isBlank() ? req.procedureName().trim() : catalogItem.getName());
            s.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : catalogItem.getCategory());
            s.setDeviceUsed(req.deviceUsed() != null && !req.deviceUsed().isBlank() ? req.deviceUsed() : catalogItem.getDeviceName());
            s.setWavelengthNm(req.wavelengthNm() != null && !req.wavelengthNm().isBlank() ? req.wavelengthNm() : catalogItem.getWavelengthNm());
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
            s.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : "LASER");
            s.setDeviceUsed(req.deviceUsed());
            s.setWavelengthNm(req.wavelengthNm());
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

        s.setScheduledDate(schedDate);
        s.setPerformedBy(req.performedBy() != null && !req.performedBy().isBlank() ? req.performedBy() : CurrentUser.username());
        s.setBodyArea(req.bodyArea());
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

        DermProcedureSession saved = sessionRepository.save(s);
        if (accountingBridgeService != null && saved.getPaidAmount() != null && saved.getPaidAmount().signum() > 0) {
            accountingBridgeService.onDermSessionPaymentCollected(
                    saved.getId(), saved.getSessionNumber(), saved.getPatientName(),
                    saved.getProcedureName(), saved.getPaidAmount(), saved.getPaymentMethod());
        }
        if (saved.getScheduledDate() != null && saved.getScheduledDate().isAfter(appClock.today())) {
            LocalDate reminderDate = saved.getScheduledDate().minusDays(1);
            scheduleAutoFollowUpReminder(
                    saved.getPatientId(),
                    reminderDate,
                    "Dermatology / Laser Session #" + saved.getSessionIndex() + "/" + saved.getTotalSessions()
                            + " (" + saved.getProcedureName() + ") on " + saved.getScheduledDate()
            );
        }
        auditService.record(MODULE, "SESSION_CREATE", "DermProcedureSession", saved.getId(),
                "Scheduled " + saved.getProcedureName() + " session " + saved.getSessionNumber()
                        + " (#" + saved.getSessionIndex() + "/" + saved.getTotalSessions() + ") for " + saved.getPatientName()
                        + " on " + saved.getScheduledDate(),
                null, sessionSnapshot(saved));
        return toSessionResponse(saved);
    }

    public SessionResponse bookNextPackageSession(Long existingSessionId, BookNextPackageSessionRequest req) {
        DermProcedureSession prev = requireSession(existingSessionId);
        String pkg = prev.getPackageCode();
        if (pkg == null || pkg.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Session is not part of a multi-session package");
        }
        int nextIdx = sessionRepository.findMaxSessionIndexByPackageCode(pkg) + 1;
        if (nextIdx > prev.getTotalSessions()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "All sessions in this package are already scheduled");
        }

        LocalDate schedDate = req != null && req.scheduledDate() != null ? req.scheduledDate() : appClock.today().plusWeeks(3);

        DermProcedureSession next = new DermProcedureSession();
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
        next.setScheduledDate(schedDate);
        next.setPerformedBy(req != null && req.performedBy() != null && !req.performedBy().isBlank() ? req.performedBy() : prev.getPerformedBy());
        next.setBodyArea(req != null && req.bodyArea() != null && !req.bodyArea().isBlank() ? req.bodyArea() : prev.getBodyArea());
        next.setDeviceUsed(prev.getDeviceUsed());
        next.setWavelengthNm(prev.getWavelengthNm());
        next.setCoolingMethod(prev.getCoolingMethod());
        next.setConsumableItemId(prev.getConsumableItemId());
        next.setConsumableQty(prev.getConsumableQty());
        next.setStatus("SCHEDULED");
        next.setFeeAmount(BigDecimal.ZERO);
        next.setDiscountAmount(BigDecimal.ZERO);
        next.setPaidAmount(BigDecimal.ZERO);
        next.setPaymentStatus("PAID");
        next.setPaymentMethod("PACKAGE");

        DermProcedureSession savedNext = sessionRepository.save(next);
        if (savedNext.getScheduledDate() != null && savedNext.getScheduledDate().isAfter(appClock.today())) {
            scheduleAutoFollowUpReminder(
                    savedNext.getPatientId(),
                    savedNext.getScheduledDate().minusDays(1),
                    "Laser Package Session #" + savedNext.getSessionIndex() + "/" + savedNext.getTotalSessions()
                            + " (" + savedNext.getProcedureName() + ") on " + savedNext.getScheduledDate()
            );
        }
        auditService.record(MODULE, "SESSION_CREATE", "DermProcedureSession", savedNext.getId(),
                "Booked package " + pkg + " session #" + savedNext.getSessionIndex() + "/" + savedNext.getTotalSessions()
                        + " (" + savedNext.getSessionNumber() + ") on " + savedNext.getScheduledDate()
                        + ", continuing from " + prev.getSessionNumber(),
                null, sessionSnapshot(savedNext));
        return toSessionResponse(savedNext);
    }

    public SessionResponse signConsent(Long id, SignConsentRequest req) {
        DermProcedureSession s = requireSession(id);
        if ("CANCELLED".equals(s.getStatus())) {
            throw ApiException.conflict("Cannot capture consent signature for a cancelled session");
        }
        String sig = req.signatureDataUrl() != null ? req.signatureDataUrl().trim() : "";
        if (!sig.startsWith("data:image/png;base64,") || sig.length() > 350_000) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Valid PNG touch signature is required");
        }
        Map<String, Object> before = sessionSnapshot(s);
        s.setConsentSigned(true);
        s.setConsentSignatureData(sig);
        s.setConsentSignedAt(appClock.instant());
        s.setConsentSignedBy(req.signedBy() != null && !req.signedBy().isBlank()
                ? req.signedBy().trim()
                : s.getPatientName());
        if ("SCHEDULED".equals(s.getStatus())) {
            s.setStatus("CONSENT_SIGNED");
        }
        DermProcedureSession saved = sessionRepository.save(s);
        // The signature image itself is deliberately NOT in the snapshot: it is up to 350 KB of
        // base64 and the audit row only needs who signed and when; the image stays on the session.
        auditService.record(MODULE, "CONSENT_SIGN", "DermProcedureSession", id,
                "Consent signed by " + saved.getConsentSignedBy() + " for session " + saved.getSessionNumber(),
                before, sessionSnapshot(saved));
        return toSessionResponse(saved);
    }

    public SessionResponse updateSession(Long id, UpdateSessionRequest req) {
        DermProcedureSession s = requireSession(id);
        Map<String, Object> before = sessionSnapshot(s);
        if (req.bodyArea() != null) s.setBodyArea(req.bodyArea());
        if (req.deviceUsed() != null) s.setDeviceUsed(req.deviceUsed());
        if (req.fluenceJCm2() != null) s.setFluenceJCm2(req.fluenceJCm2());
        if (req.pulseWidthMs() != null) s.setPulseWidthMs(req.pulseWidthMs());
        if (req.spotSizeMm() != null) s.setSpotSizeMm(req.spotSizeMm());
        if (req.wavelengthNm() != null) s.setWavelengthNm(req.wavelengthNm());
        if (req.passesCount() != null) s.setPassesCount(req.passesCount());
        if (req.coolingMethod() != null) s.setCoolingMethod(req.coolingMethod());
        if (req.consentSigned() != null) s.setConsentSigned(req.consentSigned());
        if (req.patchTestDone() != null) s.setPatchTestDone(req.patchTestDone());
        if (req.performedBy() != null && !req.performedBy().isBlank()) s.setPerformedBy(req.performedBy());
        if (req.postCareNotes() != null) s.setPostCareNotes(req.postCareNotes());
        if (req.adverseReaction() != null) s.setAdverseReaction(req.adverseReaction());
        if (req.injectionMapJson() != null) s.setInjectionMapJson(req.injectionMapJson());
        if (req.safetyChecklistJson() != null) s.setSafetyChecklistJson(req.safetyChecklistJson());

        if (!s.isConsumableDeducted()) {
            if (req.consumableItemId() != null) {
                s.setConsumableItemId(req.consumableItemId() > 0 ? req.consumableItemId() : null);
            }
            if (req.consumableQty() != null) {
                s.setConsumableQty(req.consumableQty().signum() > 0 ? req.consumableQty() : null);
            }
        }

        if (req.status() != null && !req.status().isBlank()) {
            String prevStatus = s.getStatus();
            String nextStatus = req.status().trim().toUpperCase();
            if ("CANCELLED".equals(nextStatus) && !"CANCELLED".equalsIgnoreCase(prevStatus)) {
                if (s.getInvoiceId() != null) {
                    throw ApiException.conflict(
                            "Cannot cancel session " + s.getSessionNumber()
                                    + " because official IRD Invoice " + s.getInvoiceNumber()
                                    + " is already issued. Issue a Credit Note on the invoice first.");
                }
                if (accountingBridgeService != null && s.getPaidAmount() != null && s.getPaidAmount().signum() > 0) {
                    accountingBridgeService.reverseDermSessionFeeJournals(s.getId(), "Session " + s.getSessionNumber() + " cancelled");
                }
            }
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
                            "Dermatology procedure: " + truncate(s.getProcedureName(), 200),
                            s.getSessionNumber()
                    )
            );
            s.setConsumableDeducted(true);
            deductedNow = true;
        }

        DermProcedureSession saved = sessionRepository.save(s);
        String summary = "Updated session " + saved.getSessionNumber();
        if (!String.valueOf(before.get("status")).equals(saved.getStatus())) {
            summary += " (" + before.get("status") + " → " + saved.getStatus() + ")";
        }
        if (deductedNow) {
            summary += "; issued " + saved.getConsumableQty() + " of consumable item " + saved.getConsumableItemId();
        }
        auditService.record(MODULE, "SESSION_UPDATE", "DermProcedureSession", id, summary, before, sessionSnapshot(saved));
        return toSessionResponse(saved);
    }

    public SessionResponse collectSessionPayment(Long id, CollectPaymentRequest req) {
        DermProcedureSession s = requireSession(id);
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
        DermProcedureSession saved = sessionRepository.save(s);
        BigDecimal delta = newPaid.subtract(previousPaid);
        if (saved.getInvoiceId() != null) {
            syncLinkedInvoicePayment(saved.getInvoiceId(), delta, method, saved.getSessionNumber());
        } else if (accountingBridgeService != null && delta.signum() > 0) {
            accountingBridgeService.onDermSessionPaymentCollected(
                    saved.getId(), saved.getSessionNumber(), saved.getPatientName(),
                    saved.getProcedureName(), delta, method);
        }
        auditService.record(MODULE, "SESSION_PAYMENT", "DermProcedureSession", id,
                "Collected " + delta + " by " + method + " on session " + saved.getSessionNumber(),
                paymentSnapshot(previousPaid, previousStatus, null),
                paymentSnapshot(newPaid, saved.getPaymentStatus(), method));
        return toSessionResponse(saved);
    }

    public SessionResponse issueSessionInvoice(Long id, IssueDermInvoiceRequest req) {
        DermProcedureSession s = requireSession(id);
        if ("CANCELLED".equals(s.getStatus())) {
            throw ApiException.conflict("Cannot issue an IRD tax invoice for a cancelled procedure session");
        }
        if (s.getInvoiceId() != null) {
            throw ApiException.conflict("IRD tax invoice already issued: " + s.getInvoiceNumber());
        }
        if (s.getPatientId() == null) {
            throw ApiException.conflict("Link a registered patient (MRN) before issuing an IRD tax invoice");
        }
        BigDecimal net = s.getFeeAmount().subtract(s.getDiscountAmount()).max(BigDecimal.ZERO);
        if (net.signum() <= 0) {
            throw ApiException.conflict("Cannot issue an IRD tax invoice for a zero-amount session");
        }

        Patient patient = TenantGuard.owned(patientRepository.findById(s.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", s.getPatientId()));

        String cat = s.getCategory() != null && !s.getCategory().isBlank() ? s.getCategory().trim().toUpperCase() : "PROC";
        String lineCode = truncate("DERM-" + cat, 32);
        String areaSuffix = s.getBodyArea() != null && !s.getBodyArea().isBlank() ? " (" + s.getBodyArea().trim() + ")" : "";
        String lineName = truncate(s.getProcedureName() + areaSuffix, 160);
        Invoice.LineInput line = new Invoice.LineInput(lineCode, lineName, s.getFeeAmount(), 1, s.getDiscountAmount());

        Long sessionEncounterId = s.getVisitId() == null ? null
                : TenantGuard.owned(visitRepository.findById(s.getVisitId()), DermVisit::getOrganizationId)
                        .map(DermVisit::getEncounterId).orElse(null);

        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                "DERMATOLOGY",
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
            accountingBridgeService.reverseDermSessionFeeJournals(s.getId(), invoice.getInvoiceNumber());
        }
        s.setInvoiceId(invoice.getId());
        s.setInvoiceNumber(invoice.getInvoiceNumber());
        SessionResponse response = toSessionResponse(sessionRepository.save(s));
        auditService.record(MODULE, "INVOICE_ISSUE", "DermProcedureSession", id,
                "Issued IRD tax invoice " + invoice.getInvoiceNumber() + " for session " + s.getSessionNumber(),
                null, Map.of("invoiceId", invoice.getId(), "invoiceNumber", invoice.getInvoiceNumber()));
        return response;
    }

    // ================= BEFORE / AFTER CLINICAL PHOTOS =================

    @Transactional(readOnly = true)
    public List<PhotoResponse> listPhotos(Long patientId, Long visitId, String phase) {
        return photoRepository.findFiltered(patientId, visitId, phase).stream()
                .map(this::toPhotoResponse)
                .toList();
    }

    /**
     * Runs with NO transaction on purpose — see {@link DermPhotoRecordStore} for why. The order
     * is: validate, resolve the patient, push the bytes to storage (the slow part, possibly an
     * S3 PUT of up to 15 MB), and only then open a short transaction to write the row. If that
     * row write fails the just-stored object is removed again so the bucket does not accumulate
     * blobs that no chart references; the cleanup is best-effort and logged, because the
     * failure the client needs to hear about is the original one.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public PhotoResponse uploadPhoto(
            Long visitId,
            Long sessionId,
            Long patientId,
            String phase,
            String bodyArea,
            String caption,
            LocalDate takenDate,
            MultipartFile file) {
        Long organizationId = TenantContext.require();
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Image file is required");
        }
        if (file.getSize() > MAX_PHOTO_SIZE_BYTES) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Image size exceeds 15 MB limit");
        }
        String contentType = file.getContentType() != null ? file.getContentType() : MediaType.IMAGE_JPEG_VALUE;
        if (!contentType.toLowerCase().startsWith("image/")) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Only image files (JPG, PNG, WebP) are supported");
        }

        Patient patient = TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));

        DermClinicalPhoto photo = new DermClinicalPhoto();
        photo.setVisitId(visitId);
        photo.setSessionId(sessionId);
        photo.setPatientId(patient.getId());
        photo.setPatientName(patient.getFullName());
        photo.setPatientMrn(patient.getMrn());
        photo.setPhase(phase != null && !phase.isBlank() ? phase.trim().toUpperCase() : "BEFORE");
        photo.setBodyArea(bodyArea);
        photo.setCaption(caption);
        photo.setTakenDate(takenDate != null ? takenDate : appClock.today());
        photo.setFileName(StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "photo.jpg"));
        photo.setFileType(contentType);
        photo.setFileSizeBytes(file.getSize());
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Failed to read uploaded image");
        }

        DermPhotoStorageService.StoredObject stored = photoStorageService.store(
                organizationId, patient.getId(), photo.getFileName(), contentType, bytes);
        photo.setStorageProvider(stored.provider());
        photo.setStorageKey(stored.storageKey());
        photo.setFileData(stored.dbBytes());

        DermClinicalPhoto saved;
        try {
            saved = photoRecordStore.persist(photo);
        } catch (RuntimeException persistFailure) {
            discardStoredObject(stored.provider(), stored.storageKey(), persistFailure);
            throw persistFailure;
        }

        PhotoResponse response = toPhotoResponse(saved);
        auditService.record(MODULE, "PHOTO_UPLOAD", "DermClinicalPhoto", saved.getId(),
                "Uploaded " + saved.getPhase() + " photo " + saved.getFileName() + " (" + saved.getFileSizeBytes() + " bytes, "
                        + saved.getStorageProvider() + ") for " + saved.getPatientName(),
                null, response);
        return response;
    }

    /**
     * Also transaction-free: the row is read in {@link DermPhotoRecordStore#loadForServing}'s own
     * short read-only transaction, and the external download (S3 GET / NAS read) that follows
     * must not hold a pooled connection for its duration.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public PhotoFile getPhotoFile(Long id) {
        DermPhotoRecordStore.PhotoRecord record = photoRecordStore.loadForServing(id);
        byte[] bytes = photoStorageService.load(record.storageProvider(), record.storageKey(), record.dbBytes());
        return new PhotoFile(bytes, record.fileType(), record.fileName());
    }

    /**
     * Row first (committed in its own transaction), stored object second. A failed object delete
     * leaves an orphan in the bucket, which is logged with its key so it can be reclaimed; it
     * must not surface as an error to a user whose chart already shows the photo gone.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void deletePhoto(Long id) {
        DermClinicalPhoto removed = photoRecordStore.deleteRecord(id);
        auditService.record(MODULE, "PHOTO_DELETE", "DermClinicalPhoto", id,
                "Deleted " + removed.getPhase() + " photo " + removed.getFileName() + " of " + removed.getPatientName(),
                toPhotoResponse(removed), null);
        try {
            photoStorageService.delete(removed.getStorageProvider(), removed.getStorageKey());
        } catch (RuntimeException e) {
            log.warn("Clinical photo {} row deleted but stored object {}:{} could not be removed: {}",
                    id, removed.getStorageProvider(), removed.getStorageKey(), e.getMessage());
        }
    }

    private void discardStoredObject(String provider, String storageKey, RuntimeException cause) {
        try {
            photoStorageService.delete(provider, storageKey);
        } catch (RuntimeException cleanupFailure) {
            log.warn("Photo row write failed ({}) and the stored object {}:{} could not be removed either: {}",
                    cause.getMessage(), provider, storageKey, cleanupFailure.getMessage());
        }
    }

    // ================= E-PRESCRIPTION INTEGRATION =================

    public PrescriptionLinkResponse createPrescription(Long visitId, CreateDermPrescriptionRequest req) {
        DermVisit visit = requireVisit(visitId);
        String diagnosis = req.diagnosis() != null && !req.diagnosis().isBlank() ? req.diagnosis() : visit.getDiagnosis();

        List<PharmacyDtos.PrescriptionItemRequest> rxItems = req.items().stream()
                .map(i -> new PharmacyDtos.PrescriptionItemRequest(
                        i.itemId(),
                        i.dosage(),
                        i.frequency(),
                        i.durationDays(),
                        i.quantityPrescribed(),
                        i.unitType(),
                        i.instructions()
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
                "DERMATOLOGY",
                diagnosis,
                req.validUntil(),
                req.notes() != null ? req.notes() : ("Dermatology Visit " + visit.getVisitNumber()),
                rxItems
        );

        PharmacyDtos.PrescriptionDto created = pharmacyPrescriptionService.createPrescriptionForEncounter(rxReq, visit.getEncounterId());
        String summary = created.items().stream()
                .map(it -> it.itemName() + " (" + it.dosage() + ")")
                .collect(Collectors.joining(", "));

        DermPrescriptionLink link = new DermPrescriptionLink();
        link.setVisitId(visitId);
        link.setLinkType("PHARMACY_RX");
        link.setPrescriptionId(created.id());
        link.setPrescriptionNumber(created.prescriptionNumber());
        link.setSummary(summary);
        link.setOrderedBy(visit.getDoctorName());
        DermPrescriptionLink saved = prescriptionLinkRepository.save(link);
        PrescriptionLinkResponse response = toRxLinkResponse(saved);
        auditService.record(MODULE, "PRESCRIPTION_CREATE", "DermPrescriptionLink", saved.getId(),
                "Prescribed " + created.prescriptionNumber() + " on visit " + visit.getVisitNumber()
                        + " (" + created.items().size() + " item(s))",
                null, response);
        return response;
    }

    public PrescriptionLinkResponse orderLabTests(Long visitId, CreateDermLabOrderRequest req) {
        DermVisit visit = requireVisit(visitId);
        if (visit.getPatientId() == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "Walk-in patient must be linked to a Master Patient Record (MRN) before ordering Lab Tests.");
        }

        Priority priority = Priority.ROUTINE;
        if (req.priority() != null) {
            try {
                priority = Priority.valueOf(req.priority().trim().toUpperCase());
            } catch (IllegalArgumentException ignored) {}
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
                        : ("Dermatology Visit " + visit.getVisitNumber() + (visit.getDiagnosis() != null ? " - " + visit.getDiagnosis() : "")),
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

        DermPrescriptionLink link = new DermPrescriptionLink();
        link.setVisitId(visitId);
        link.setLinkType("LAB_ORDER");
        link.setPrescriptionId(created.id());
        link.setPrescriptionNumber(created.orderNumber());
        link.setSummary(summary);
        link.setOrderedBy(visit.getDoctorName());
        DermPrescriptionLink saved = prescriptionLinkRepository.save(link);
        PrescriptionLinkResponse response = toRxLinkResponse(saved);
        auditService.record(MODULE, "LAB_ORDER_CREATE", "DermPrescriptionLink", saved.getId(),
                "Ordered lab tests " + created.orderNumber() + " on visit " + visit.getVisitNumber() + ": " + truncate(summary, 200),
                null, response);
        return response;
    }

    public VisitResponse linkPatient(Long visitId, Long patientId) {
        DermVisit visit = requireVisit(visitId);
        Patient p = TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));
        VisitResponse before = toVisitResponse(visit);
        visit.setPatientId(p.getId());
        visit.setPatientName(p.getFullName());
        visit.setPatientMrn(p.getMrn());
        visit.setPatientPhone(p.getPhone());
        visit.setPatientAgeGender(formatAgeGender(p, appClock.today()));
        VisitResponse after = toVisitResponse(visitRepository.save(visit));
        auditService.record(MODULE, "PATIENT_LINK", "DermVisit", visitId,
                "Linked visit " + visit.getVisitNumber() + " to patient " + p.getMrn() + " (" + p.getFullName() + ")",
                before, after);
        return after;
    }

    // ================= HELPERS =================

    private void syncVisitEncounterStatus(DermVisit visit) {
        if ("COMPLETED".equals(visit.getStatus())) {
            encounterService.closeIfPresent(visit.getEncounterId(), appClock.instant());
        } else if ("CANCELLED".equals(visit.getStatus())) {
            encounterService.cancelIfPresent(visit.getEncounterId());
        }
    }

    private DermVisit requireVisit(Long id) {
        return TenantGuard.owned(visitRepository.findById(id), DermVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dermatology visit", id));
    }

    private DermProcedureSession requireSession(Long id) {
        return TenantGuard.owned(sessionRepository.findById(id), DermProcedureSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Dermatology session", id));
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
        return sequenceService.nextOrCreateFormatted("DERM_VISIT:" + year, "DERM-" + year + "-%05d");
    }

    /** Keyed on the scheduled date's year, as the old date-stamped number was, so a session booked in December for January numbers with January's. */
    private String nextSessionNumber(LocalDate scheduledDate) {
        String year = String.valueOf(scheduledDate.getYear());
        return sequenceService.nextOrCreateFormatted("DERM_SESSION:" + year, "DERMS-" + year + "-%05d");
    }

    /**
     * Package codes group a multi-session course and are what {@code findMaxSessionIndexByPackageCode}
     * keys on, so a collision would splice two patients' courses together — a sequence, not a
     * random tag, is the only safe source.
     */
    private String nextPackageCode(LocalDate scheduledDate) {
        String year = String.valueOf(scheduledDate.getYear());
        return sequenceService.nextOrCreateFormatted("DERM_PKG:" + year, "PKG-" + year + "-%05d");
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

    private CatalogResponse toCatalogResponse(DermProcedureCatalog c) {
        return new CatalogResponse(
                c.getId(), c.getCode(), c.getName(), c.getCategory(),
                c.getDefaultSessions(), c.getDurationMinutes(),
                c.getUnitPrice(), c.getPackagePrice(), c.getDeviceName(),
                c.getWavelengthNm(), c.getContraindications(),
                c.getConsumableItemId(), c.getConsumableQty(),
                c.isActive()
        );
    }

    private void scheduleAutoFollowUpReminder(Long patientId, LocalDate dueDate, String reason) {
        if (patientFollowUpService == null || patientId == null || dueDate == null) {
            return;
        }
        try {
            patientFollowUpService.create(new CommunicationDtos.FollowUpRequest(
                    patientId, dueDate, truncate(reason, 250)));
        } catch (RuntimeException ignored) {
            // Never fail clinical charting or procedure scheduling if SMS follow-up creation fails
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
                        payAmt, mapPaymentMethod(method), ref, "Synced from Dermatology"));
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

    /**
     * Audit snapshot of a session WITHOUT the consent signature image or the injection map JSON:
     * both can run to hundreds of KB and would bloat every audit row for a field that rarely
     * changes. {@link LinkedHashMap} rather than {@code Map.of} because most of these are nullable.
     */
    private static Map<String, Object> sessionSnapshot(DermProcedureSession s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("sessionNumber", s.getSessionNumber());
        m.put("status", s.getStatus());
        m.put("procedureName", s.getProcedureName());
        m.put("category", s.getCategory());
        m.put("packageCode", s.getPackageCode());
        m.put("sessionIndex", s.getSessionIndex());
        m.put("totalSessions", s.getTotalSessions());
        m.put("scheduledDate", s.getScheduledDate());
        m.put("performedAt", s.getPerformedAt());
        m.put("performedBy", s.getPerformedBy());
        m.put("bodyArea", s.getBodyArea());
        m.put("deviceUsed", s.getDeviceUsed());
        m.put("fluenceJCm2", s.getFluenceJCm2());
        m.put("pulseWidthMs", s.getPulseWidthMs());
        m.put("spotSizeMm", s.getSpotSizeMm());
        m.put("wavelengthNm", s.getWavelengthNm());
        m.put("passesCount", s.getPassesCount());
        m.put("coolingMethod", s.getCoolingMethod());
        m.put("consentSigned", s.isConsentSigned());
        m.put("consentSignedAt", s.getConsentSignedAt());
        m.put("consentSignedBy", s.getConsentSignedBy());
        m.put("patchTestDone", s.isPatchTestDone());
        m.put("adverseReaction", s.getAdverseReaction());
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

    private VisitResponse toVisitResponse(DermVisit v) {
        return new VisitResponse(
                v.getId(), v.getVisitNumber(), v.getVisitDate(),
                v.getPatientId(), v.getPatientName(), v.getPatientMrn(), v.getPatientPhone(), v.getPatientAgeGender(),
                v.getDoctorId(), v.getDoctorName(), v.getStatus(), v.getVisitType(),
                v.getFitzpatrickType(), v.getSkinType(), v.getHairScalpType(),
                v.getChiefComplaint(), v.getLesionLocation(), v.getLesionMorphology(),
                v.getDermoscopyFindings(), v.getDiagnosis(), v.getTreatmentPlan(),
                v.getHomeCareRegimen(), v.getSunscreenAdvice(), v.getFollowUpDate(),
                v.getConsultationFee(), v.getPaidAmount(), v.getPaymentStatus(), v.getPaymentMethod(),
                v.getInvoiceId(), v.getInvoiceNumber(),
                v.getCreatedAt()
        );
    }

    private SessionResponse toSessionResponse(DermProcedureSession s) {
        return new SessionResponse(
                s.getId(), s.getSessionNumber(), s.getVisitId(),
                s.getPatientId(), s.getPatientName(), s.getPatientMrn(),
                s.getProcedureId(), s.getProcedureName(), s.getCategory(),
                s.getPackageCode(), s.getSessionIndex(), s.getTotalSessions(),
                s.getScheduledDate(), s.getPerformedAt(), s.getPerformedBy(), s.getStatus(),
                s.getBodyArea(), s.getDeviceUsed(), s.getFluenceJCm2(), s.getPulseWidthMs(),
                s.getSpotSizeMm(), s.getWavelengthNm(), s.getPassesCount(), s.getCoolingMethod(),
                s.isConsentSigned(), s.getConsentSignatureData(), s.getConsentSignedAt(), s.getConsentSignedBy(),
                s.isPatchTestDone(), s.getPostCareNotes(), s.getAdverseReaction(),
                s.getConsumableItemId(), s.getConsumableQty(), s.isConsumableDeducted(), s.getInjectionMapJson(),
                s.getSafetyChecklistJson(),
                s.getFeeAmount(), s.getDiscountAmount(), s.getPaidAmount(), s.getPaymentStatus(), s.getPaymentMethod(),
                s.getInvoiceId(), s.getInvoiceNumber()
        );
    }

    private PhotoResponse toPhotoResponse(DermClinicalPhoto p) {
        return new PhotoResponse(
                p.getId(), p.getVisitId(), p.getSessionId(),
                p.getPatientId(), p.getPatientName(), p.getPatientMrn(),
                p.getPhase(), p.getBodyArea(), p.getCaption(), p.getTakenDate(),
                p.getFileName(), p.getFileType(), p.getFileSizeBytes(), p.getCreatedAt()
        );
    }

    private PrescriptionLinkResponse toRxLinkResponse(DermPrescriptionLink l) {
        return new PrescriptionLinkResponse(
                l.getId(), l.getVisitId(), l.getLinkType(), l.getPrescriptionId(),
                l.getPrescriptionNumber(), l.getSummary(), l.getOrderedBy(), l.getCreatedAt()
        );
    }
}
