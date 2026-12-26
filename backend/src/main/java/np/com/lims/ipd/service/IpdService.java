package np.com.lims.ipd.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import org.springframework.beans.factory.annotation.Autowired;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.service.EncounterService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.ipd.dto.IpdDtos.*;
import np.com.lims.ipd.entity.*;
import np.com.lims.ipd.repository.*;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.platform.entity.ModuleName;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Inpatient department: wards, beds, admissions, the per-admission folio (charges + deposits) and
 * discharge.
 *
 * <h2>Tenant safety</h2>
 * Every primary-key load of an IPD entity goes through {@link TenantGuard#owned} because
 * {@code JpaRepository.findById} is an {@code EntityManager.find()} that the Hibernate
 * {@code tenantFilter} does not cover — without the guard {@code POST /ipd/charges/{id}/void}
 * would void another clinic's charge by numeric id. New rows always carry the owning admission's
 * {@code organizationId} explicitly (the entities' {@code @PrePersist} only backstops that with
 * {@link TenantContext#require()}), so a row can never silently default to organization 1.
 *
 * <h2>Audit</h2>
 * Every state change on a folio or an admission (admit, transfer, charge, void, deposit, settle,
 * discharge summary sign-off, discharge) is recorded through {@link AuditService} under module
 * {@code IPD}; snapshots are small maps/records and never include contact details.
 */
@Service
@Transactional
public class IpdService {

    private static final Logger log = LoggerFactory.getLogger(IpdService.class);
    private static final String MODULE = "IPD";
    private static final String STATUS_ADMITTED = "ADMITTED";
    private static final Set<String> CRITICAL_CATEGORIES = Set.of("ICU", "CCU", "NICU");

    private final IpdWardRepository wardRepository;
    private final IpdBedRepository bedRepository;
    private final IpdAdmissionRepository admissionRepository;
    private final IpdBedTransferRepository transferRepository;
    private final IpdClinicalNoteRepository noteRepository;
    private final IpdVitalSignRepository vitalRepository;
    private final IpdMedicationAdminRepository medicationRepository;
    private final IpdChargeRepository chargeRepository;
    private final IpdDischargeSummaryRepository dischargeRepository;
    private final IpdDepositRepository depositRepository;
    private final IpdHandoverRepository handoverRepository;
    private final SequenceService sequenceService;
    private final EncounterService encounterService;
    private final SmsAutomationTriggerService smsTriggerService;
    private final AuditService auditService;
    private final SchedulerLock schedulerLock;
    private final AppClock appClock;
    private final ModuleEntitlementService moduleEntitlementService;
    /**
     * The transactional proxy of this bean, so the scheduled bed-charge run can open a fresh
     * {@code REQUIRES_NEW} transaction per organization — a direct {@code this.} call would bypass
     * the proxy and run every organization inside one shared transaction (see
     * {@code NotificationSweeper} for why that silently discards every other clinic's work when
     * one throws).
     */
    private final IpdService self;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    public IpdService(IpdWardRepository wardRepository,
                      IpdBedRepository bedRepository,
                      IpdAdmissionRepository admissionRepository,
                      IpdBedTransferRepository transferRepository,
                      IpdClinicalNoteRepository noteRepository,
                      IpdVitalSignRepository vitalRepository,
                      IpdMedicationAdminRepository medicationRepository,
                      IpdChargeRepository chargeRepository,
                      IpdDischargeSummaryRepository dischargeRepository,
                      IpdDepositRepository depositRepository,
                      IpdHandoverRepository handoverRepository,
                      SequenceService sequenceService,
                      EncounterService encounterService,
                      SmsAutomationTriggerService smsTriggerService,
                      AuditService auditService,
                      SchedulerLock schedulerLock,
                      AppClock appClock,
                      ModuleEntitlementService moduleEntitlementService,
                      @Lazy IpdService self) {
        this.wardRepository = wardRepository;
        this.bedRepository = bedRepository;
        this.admissionRepository = admissionRepository;
        this.transferRepository = transferRepository;
        this.noteRepository = noteRepository;
        this.vitalRepository = vitalRepository;
        this.medicationRepository = medicationRepository;
        this.chargeRepository = chargeRepository;
        this.dischargeRepository = dischargeRepository;
        this.depositRepository = depositRepository;
        this.handoverRepository = handoverRepository;
        this.sequenceService = sequenceService;
        this.encounterService = encounterService;
        this.smsTriggerService = smsTriggerService;
        this.auditService = auditService;
        this.schedulerLock = schedulerLock;
        this.appClock = appClock;
        this.moduleEntitlementService = moduleEntitlementService;
        this.self = self;
    }

    // ---------------------------------------------------------------- stats
    @Transactional(readOnly = true)
    public IpdStatsResponse getStats() {
        List<IpdBed> beds = bedRepository.findByIsActiveTrueOrderByBedNumberAsc();
        long total = beds.size();
        long occupied = beds.stream().filter(b -> "OCCUPIED".equals(b.getStatus())).count();
        long vacant = beds.stream().filter(b -> "VACANT".equals(b.getStatus())).count();
        long cleaning = beds.stream().filter(b -> "CLEANING_MAINTENANCE".equals(b.getStatus())).count();
        long critical = beds.stream()
                .filter(b -> "OCCUPIED".equals(b.getStatus()))
                .filter(b -> b.getWard() != null && CRITICAL_CATEGORIES.contains(b.getWard().getCategory()))
                .count();
        double rate = total == 0 ? 0 : Math.round(occupied * 1000.0 / total) / 10.0;
        return new IpdStatsResponse(total, occupied, vacant, cleaning, critical, rate,
                admissionRepository.countByStatus(STATUS_ADMITTED));
    }

    // ---------------------------------------------------------------- wards
    @Transactional(readOnly = true)
    public List<WardResponse> getWards() {
        return wardRepository.findByIsActiveTrueOrderByNameAsc().stream().map(this::toWardResponse).collect(Collectors.toList());
    }

    public WardResponse createWard(WardRequest req) {
        IpdWard w = new IpdWard();
        w.setOrganizationId(TenantContext.require());
        w.setCode(req.code().trim().toUpperCase());
        w.setName(req.name().trim());
        w.setCategory(req.category());
        w.setFloorNumber(req.floorNumber());
        w.setInChargeNurse(req.inChargeNurse());
        w.setContactExt(req.contactExt());
        w.setTotalBeds(req.totalBeds() != null ? req.totalBeds() : 0);
        w.setIsActive(true);
        return toWardResponse(wardRepository.save(w));
    }

    public WardResponse updateWard(Long wardId, WardRequest req) {
        IpdWard w = findWard(wardId);
        Map<String, Object> before = Map.of(
                "name", w.getName(),
                "category", w.getCategory(),
                "floorNumber", w.getFloorNumber() != null ? w.getFloorNumber() : "",
                "inChargeNurse", w.getInChargeNurse() != null ? w.getInChargeNurse() : "");
        if (req.code() != null && !req.code().isBlank()) {
            w.setCode(req.code().trim().toUpperCase());
        }
        w.setName(req.name().trim());
        w.setCategory(req.category());
        w.setFloorNumber(req.floorNumber());
        w.setInChargeNurse(req.inChargeNurse());
        w.setContactExt(req.contactExt());
        if (req.totalBeds() != null) {
            w.setTotalBeds(req.totalBeds());
        }
        IpdWard saved = wardRepository.save(w);
        auditService.record(MODULE, "UPDATE_WARD", "IpdWard", saved.getId(),
                "Updated ward " + saved.getCode() + " (" + saved.getName() + ")",
                before,
                Map.of("name", saved.getName(), "category", saved.getCategory()));
        return toWardResponse(saved);
    }

    // ----------------------------------------------------------------- beds
    @Transactional(readOnly = true)
    public List<BedResponse> getBeds(Long wardId) {
        List<IpdBed> beds = wardId == null
                ? bedRepository.findByIsActiveTrueOrderByBedNumberAsc()
                : bedRepository.findByWardIdAndIsActiveTrueOrderByBedNumberAsc(wardId);
        return beds.stream().map(this::toBedResponse).collect(Collectors.toList());
    }

    public BedResponse createBed(BedRequest req) {
        IpdWard ward = findWard(req.wardId());
        IpdBed bed = new IpdBed();
        bed.setOrganizationId(ward.getOrganizationId());
        bed.setWard(ward);
        bed.setBedNumber(req.bedNumber().trim().toUpperCase());
        bed.setRoomNumber(req.roomNumber());
        bed.setBedType(req.bedType() != null ? req.bedType() : "STANDARD");
        bed.setDailyRate(req.dailyRate());
        bed.setStatus(req.status() != null ? req.status() : "VACANT");
        bed.setIsActive(true);
        return toBedResponse(bedRepository.save(bed));
    }

    public BedResponse updateBedStatus(Long bedId, String status) {
        IpdBed bed = findBed(bedId);
        if ("OCCUPIED".equals(bed.getStatus()) && !"OCCUPIED".equals(status)) {
            throw ApiException.invalidTransition("Bed is occupied; discharge or transfer the patient first.");
        }
        bed.setStatus(status);
        return toBedResponse(bedRepository.save(bed));
    }

    public BedResponse updateBed(Long bedId, BedRequest req) {
        IpdBed bed = findBed(bedId);
        Map<String, Object> before = Map.of(
                "bedNumber", bed.getBedNumber(),
                "bedType", bed.getBedType(),
                "dailyRate", bed.getDailyRate());
        if (req.bedNumber() != null && !req.bedNumber().isBlank()) {
            bed.setBedNumber(req.bedNumber().trim().toUpperCase());
        }
        bed.setRoomNumber(req.roomNumber());
        if (req.bedType() != null && !req.bedType().isBlank()) {
            bed.setBedType(req.bedType());
        }
        if (req.dailyRate() != null) {
            bed.setDailyRate(req.dailyRate());
        }
        IpdBed saved = bedRepository.save(bed);
        auditService.record(MODULE, "UPDATE_BED", "IpdBed", saved.getId(),
                "Updated bed " + saved.getBedNumber() + " tariff to NPR " + saved.getDailyRate(),
                before,
                Map.of("bedNumber", saved.getBedNumber(), "bedType", saved.getBedType(), "dailyRate", saved.getDailyRate()));
        return toBedResponse(saved);
    }

    @Transactional(readOnly = true)
    public NursingWorklistResponse getNursingWorklist(Long wardId) {
        List<IpdAdmission> active = wardId == null
                ? admissionRepository.findByStatus(STATUS_ADMITTED)
                : admissionRepository.findByWard_IdAndStatus(wardId, STATUS_ADMITTED);

        Instant now = Instant.now();
        List<NursingMedTask> medTasks = new java.util.ArrayList<>();
        List<NursingVitalTask> patientTasks = new java.util.ArrayList<>();

        for (IpdAdmission a : active) {
            String wardName = a.getWard() != null ? a.getWard().getName() : "";
            String bedNo = a.getBed() != null ? a.getBed().getBedNumber() : "";

            List<IpdMedicationAdmin> scheduled = medicationRepository.findByAdmissionIdAndStatus(a.getId(), "SCHEDULED");
            for (IpdMedicationAdmin m : scheduled) {
                boolean overdue = m.getScheduledTime() != null && m.getScheduledTime().isBefore(now);
                medTasks.add(new NursingMedTask(
                        m.getId(), a.getId(), a.getAdmissionNumber(), a.getPatientName(),
                        wardName, bedNo, a.getTriageLevel(), a.getAllergies(),
                        m.getMedicationName(), m.getDose(), m.getRoute(), m.getFrequency(),
                        m.getScheduledTime(), overdue));
            }

            Optional<IpdVitalSign> latestVital = vitalRepository.findFirstByAdmissionIdOrderByRecordedAtDesc(a.getId());
            Integer news2Score = latestVital.map(this::computeNews2).orElse(null);
            String news2Risk = news2Score != null ? news2Risk(news2Score) : null;
            Instant lastVitalAt = latestVital.map(IpdVitalSign::getRecordedAt).orElse(null);
            Long hoursSince = lastVitalAt != null ? Duration.between(lastVitalAt, now).toHours() : null;
            boolean vitalsOverdue = lastVitalAt == null || hoursSince >= 4;

            Optional<IpdHandover> latestHandover = handoverRepository.findFirstByAdmissionIdOrderByHandedOverAtDesc(a.getId());
            boolean hasRecentHandover = latestHandover
                    .map(h -> Duration.between(h.getHandedOverAt(), now).toHours() < 12)
                    .orElse(false);

            patientTasks.add(new NursingVitalTask(
                    a.getId(), a.getAdmissionNumber(), a.getPatientName(), wardName, bedNo,
                    a.getTriageLevel(), a.getAdmittingDiagnosis(), a.getAllergies(),
                    news2Score, news2Risk, lastVitalAt, hoursSince, vitalsOverdue,
                    scheduled.size(), hasRecentHandover));
        }

        medTasks.sort((x, y) -> {
            if (x.overdue() != y.overdue()) return x.overdue() ? -1 : 1;
            Instant sx = x.scheduledTime() != null ? x.scheduledTime() : Instant.MAX;
            Instant sy = y.scheduledTime() != null ? y.scheduledTime() : Instant.MAX;
            return sx.compareTo(sy);
        });

        patientTasks.sort((x, y) -> {
            int sx = x.latestNews2Score() != null ? x.latestNews2Score() : -1;
            int sy = y.latestNews2Score() != null ? y.latestNews2Score() : -1;
            if (sx != sy) return Integer.compare(sy, sx);
            if (x.vitalsOverdue() != y.vitalsOverdue()) return x.vitalsOverdue() ? -1 : 1;
            return Long.compare(y.pendingMedsCount(), x.pendingMedsCount());
        });

        return new NursingWorklistResponse(medTasks, patientTasks);
    }

    // ----------------------------------------------------------- admissions
    @Transactional(readOnly = true)
    public Page<AdmissionResponse> searchAdmissions(String status, Long wardId, String search, Pageable pageable) {
        String s = (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) ? null : status.toUpperCase();
        String q = (search == null || search.isBlank()) ? null : search.trim();
        return admissionRepository.searchAdmissions(s, wardId, q, pageable).map(this::toAdmissionResponse);
    }

    @Transactional(readOnly = true)
    public AdmissionResponse getAdmission(Long id) {
        return toAdmissionResponse(findAdmission(id));
    }

    @Transactional(readOnly = true)
    public List<AdmissionResponse> getAdmissionsByPatient(Long patientId) {
        return admissionRepository.findByPatientIdOrderByAdmissionDateDesc(patientId)
                .stream().map(this::toAdmissionResponse).collect(Collectors.toList());
    }

    public AdmissionResponse admit(AdmissionCreateRequest req) {
        Long organizationId = TenantContext.require();
        IpdBed bed = findBed(req.bedId());
        if (!"VACANT".equals(bed.getStatus())) {
            throw ApiException.conflict("Bed " + bed.getBedNumber() + " is not vacant.");
        }
        IpdWard ward = findWard(req.wardId());

        LocalDate today = appClock.today();
        int year = today.getYear();
        String admNo = sequenceService.nextOrCreateFormatted("IPD_ADMISSION_" + year, "IPD-" + year + "-%05d");

        IpdAdmission a = new IpdAdmission();
        a.setOrganizationId(organizationId);
        a.setAdmissionNumber(admNo);
        a.setPatientId(req.patientId());
        a.setPatientName(req.patientName());
        a.setPatientMrn(req.patientMrn());
        a.setPatientPhone(req.patientPhone());
        a.setPatientAgeGender(req.patientAgeGender());
        a.setEmergencyContactName(req.emergencyContactName());
        a.setEmergencyContactPhone(req.emergencyContactPhone());
        a.setRelationship(req.relationship());
        a.setAttendingDoctorId(req.attendingDoctorId());
        a.setAttendingDoctorName(req.attendingDoctorName());
        a.setDepartmentId(req.departmentId());
        a.setDepartmentName(req.departmentName());
        a.setAdmittingDiagnosis(req.admittingDiagnosis());
        a.setInitialVitals(req.initialVitals());
        a.setTriageLevel(req.triageLevel() != null ? req.triageLevel() : "ROUTINE");
        a.setWard(ward);
        a.setBed(bed);
        a.setAdmissionDate(Instant.now());
        BigDecimal deposit = req.initialDepositAmount() != null ? req.initialDepositAmount() : BigDecimal.ZERO;
        a.setInitialDepositAmount(deposit);
        a.setTotalDepositsPaid(deposit);
        a.setRunningChargesTotal(BigDecimal.ZERO);
        a.setStatus(STATUS_ADMITTED);
        a.setAllergies(req.allergies());
        a.setDietOrder(req.dietOrder() != null && !req.dietOrder().isBlank() ? req.dietOrder() : "Regular Diet");
        a.setCodeStatus(req.codeStatus() != null && !req.codeStatus().isBlank() ? req.codeStatus() : "FULL_CODE");
        a.setInsuranceProvider(req.insuranceProvider());
        a.setInsurancePolicyNo(req.insurancePolicyNo());
        a.setCreditLimit(req.creditLimit() != null ? req.creditLimit() : BigDecimal.ZERO);
        // Day 1 is billed below, so the midnight job must not post a second bed charge for today.
        // Same clock as the job (AppClock, clinic zone) — a JVM-default-zone date here would roll
        // over at 05:45 local and let the job double-bill admissions made between midnight and then.
        a.setLastBedChargeDate(today);
        a.setNotes(req.notes());

        // The episode of care this admission belongs to. Opened before the admission is saved so
        // the pointer is written in the same transaction — an admission with no encounter would be
        // invisible to every cross-department read the spine exists to serve.
        //
        // openUnchecked, not openFor: see its javadoc. Enforcing one-open-IPD-episode-per-patient
        // on day one would reject re-admission of any patient a clinic left in ADMITTED without
        // formally discharging, which is common.
        a.setEncounterId(encounterService.openUnchecked(EncounterType.IPD, req.patientId(),
                a.getAdmissionDate(), req.attendingDoctorId(), req.departmentId(), null).getId());

        a = admissionRepository.save(a);

        bed.setStatus("OCCUPIED");
        bed.setCurrentAdmissionId(a.getId());
        bedRepository.save(bed);

        // Initial deposit receipt
        IpdDeposit initialDeposit = null;
        if (deposit.signum() > 0) {
            String rcpt = sequenceService.nextOrCreateFormatted("IPD_RECEIPT_" + year, "IPD-RCPT-" + year + "-%05d");
            IpdDeposit d = new IpdDeposit();
            d.setOrganizationId(a.getOrganizationId());
            d.setAdmissionId(a.getId());
            d.setReceiptNumber(rcpt);
            d.setAmount(deposit);
            d.setPaymentMethod("CASH");
            d.setReceivedBy("Admission Desk");
            d.setReceivedAt(Instant.now());
            d.setNotes("Initial admission advance deposit");
            initialDeposit = depositRepository.save(d);
        }

        // Day-1 bed tariff
        if (bed.getDailyRate() != null && bed.getDailyRate().signum() > 0) {
            addChargeInternal(a, "BED_CHARGE", ward.getName() + " - Bed " + bed.getBedNumber() + " (Day 1)",
                    BigDecimal.ONE, bed.getDailyRate());
        }
        auditService.record(MODULE, "ADMIT", "IpdAdmission", a.getId(),
                "Admitted " + a.getAdmissionNumber() + " to " + ward.getName() + " bed " + bed.getBedNumber(),
                null, admissionSnapshot(a));
        if (initialDeposit != null) {
            if (accountingBridgeService != null) {
                accountingBridgeService.onIpdDepositReceived(
                        initialDeposit.getId(), initialDeposit.getReceiptNumber(),
                        a.getAdmissionNumber(), a.getPatientName(),
                        initialDeposit.getAmount(), initialDeposit.getPaymentMethod());
            }
            auditService.record(MODULE, "DEPOSIT", "IpdDeposit", initialDeposit.getId(),
                    "Initial deposit " + initialDeposit.getReceiptNumber() + " of " + initialDeposit.getAmount()
                            + " on " + a.getAdmissionNumber(),
                    null, toDepositResponse(initialDeposit));
        }
        smsTriggerService.ipdAdmitted(a);
        return toAdmissionResponse(a);
    }

    public AdmissionResponse updateClinicalProfile(Long admissionId, ClinicalProfileRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        a.setAllergies(req.allergies());
        if (req.dietOrder() != null) a.setDietOrder(req.dietOrder());
        if (req.codeStatus() != null && !req.codeStatus().isBlank()) a.setCodeStatus(req.codeStatus());
        a.setInsuranceProvider(req.insuranceProvider());
        a.setInsurancePolicyNo(req.insurancePolicyNo());
        if (req.creditLimit() != null) a.setCreditLimit(req.creditLimit());
        return toAdmissionResponse(admissionRepository.save(a));
    }

    // ------------------------------------------------------------ transfers
    @Transactional(readOnly = true)
    public List<BedTransferResponse> getTransfers(Long admissionId) {
        return transferRepository.findByAdmissionIdOrderByTransferredAtDesc(admissionId)
                .stream().map(this::toTransferResponse).collect(Collectors.toList());
    }

    public AdmissionResponse transfer(BedTransferRequest req) {
        IpdAdmission a = findAdmission(req.admissionId());
        if (!STATUS_ADMITTED.equals(a.getStatus())) {
            throw ApiException.invalidTransition("Only currently admitted patients can be transferred.");
        }
        IpdBed toBed = findBed(req.toBedId());
        IpdWard toWard = findWard(req.toWardId());
        if (!"VACANT".equals(toBed.getStatus())) {
            throw ApiException.conflict("Destination bed " + toBed.getBedNumber() + " is not vacant.");
        }
        Map<String, Object> before = admissionSnapshot(a);
        IpdBed fromBed = a.getBed();
        IpdWard fromWard = a.getWard();

        if (fromBed != null) {
            fromBed.setStatus("CLEANING_MAINTENANCE");
            fromBed.setCurrentAdmissionId(null);
            bedRepository.save(fromBed);
        }
        toBed.setStatus("OCCUPIED");
        toBed.setCurrentAdmissionId(a.getId());
        bedRepository.save(toBed);

        a.setBed(toBed);
        a.setWard(toWard);
        admissionRepository.save(a);

        IpdBedTransfer t = new IpdBedTransfer();
        t.setOrganizationId(a.getOrganizationId());
        t.setAdmission(a);
        t.setFromWard(fromWard);
        t.setFromBed(fromBed);
        t.setToWard(toWard);
        t.setToBed(toBed);
        t.setTransferReason(req.transferReason());
        t.setTransferredBy(req.transferredBy());
        t.setTransferredAt(Instant.now());
        t = transferRepository.save(t);
        auditService.record(MODULE, "TRANSFER_BED", "IpdAdmission", a.getId(),
                "Transferred " + a.getAdmissionNumber() + " from "
                        + (fromWard != null ? fromWard.getName() : "?") + "/" + (fromBed != null ? fromBed.getBedNumber() : "?")
                        + " to " + toWard.getName() + "/" + toBed.getBedNumber()
                        + " (transfer #" + t.getId() + "): " + req.transferReason(),
                before, admissionSnapshot(a));
        return toAdmissionResponse(a);
    }

    // ------------------------------------------------------- clinical notes
    @Transactional(readOnly = true)
    public List<ClinicalNoteResponse> getNotes(Long admissionId) {
        return noteRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId).stream().map(this::toNoteResponse).collect(Collectors.toList());
    }

    public ClinicalNoteResponse addNote(Long admissionId, ClinicalNoteRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        IpdClinicalNote n = new IpdClinicalNote();
        n.setOrganizationId(a.getOrganizationId());
        n.setAdmissionId(admissionId);
        n.setNoteType(req.noteType() != null ? req.noteType() : "DOCTOR_ROUND");
        n.setDoctorName(req.doctorName());
        n.setSubjective(req.subjective());
        n.setObjective(req.objective());
        n.setAssessment(req.assessment());
        n.setPlan(req.plan());
        n.setIsConfidential(Boolean.TRUE.equals(req.isConfidential()));
        n.setRecordedAt(Instant.now());
        return toNoteResponse(noteRepository.save(n));
    }

    // --------------------------------------------------------------- vitals
    @Transactional(readOnly = true)
    public List<VitalSignResponse> getVitals(Long admissionId) {
        return vitalRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId).stream().map(this::toVitalResponse).collect(Collectors.toList());
    }

    public VitalSignResponse addVital(Long admissionId, VitalSignRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        IpdVitalSign v = new IpdVitalSign();
        v.setOrganizationId(a.getOrganizationId());
        v.setAdmissionId(admissionId);
        v.setTemperatureC(req.temperatureC());
        v.setPulseBpm(req.pulseBpm());
        v.setBpSystolic(req.bpSystolic());
        v.setBpDiastolic(req.bpDiastolic());
        v.setSpo2Percent(req.spo2Percent());
        v.setRespiratoryRate(req.respiratoryRate());
        v.setBloodGlucoseMgdl(req.bloodGlucoseMgdl());
        v.setPainScore(req.painScore() != null ? req.painScore() : 0);
        v.setGcsScore(req.gcsScore() != null ? req.gcsScore() : 15);
        v.setIvIntakeMl(req.ivIntakeMl() != null ? req.ivIntakeMl() : 0);
        v.setOralIntakeMl(req.oralIntakeMl() != null ? req.oralIntakeMl() : 0);
        v.setUrineOutputMl(req.urineOutputMl() != null ? req.urineOutputMl() : 0);
        v.setDrainOutputMl(req.drainOutputMl() != null ? req.drainOutputMl() : 0);
        int news2 = computeNews2(v);
        v.setIsAbnormal(Boolean.TRUE.equals(req.isAbnormal()) || news2 >= 3 || isAbnormal(req));
        v.setRecordedBy(req.recordedBy());
        v.setRecordedAt(Instant.now());
        return toVitalResponse(vitalRepository.save(v));
    }

    private boolean isAbnormal(VitalSignRequest r) {
        if (r.spo2Percent() != null && r.spo2Percent() < 94) return true;
        if (r.temperatureC() != null && (r.temperatureC().compareTo(new BigDecimal("38.0")) >= 0
                || r.temperatureC().compareTo(new BigDecimal("35.5")) <= 0)) return true;
        if (r.pulseBpm() != null && (r.pulseBpm() > 110 || r.pulseBpm() < 50)) return true;
        if (r.bpSystolic() != null && (r.bpSystolic() > 160 || r.bpSystolic() < 90)) return true;
        if (r.respiratoryRate() != null && (r.respiratoryRate() > 24 || r.respiratoryRate() < 10)) return true;
        return r.gcsScore() != null && r.gcsScore() < 13;
    }

    /** Royal College of Physicians NEWS2 Early Warning Score. */
    private int computeNews2(IpdVitalSign v) {
        int score = 0;
        if (v.getRespiratoryRate() != null) {
            int rr = v.getRespiratoryRate();
            if (rr <= 8 || rr >= 25) score += 3;
            else if (rr >= 21) score += 2;
            else if (rr <= 11) score += 1;
        }
        if (v.getSpo2Percent() != null) {
            int sp = v.getSpo2Percent();
            if (sp <= 91) score += 3;
            else if (sp <= 93) score += 2;
            else if (sp <= 95) score += 1;
        }
        if (v.getBpSystolic() != null) {
            int sbp = v.getBpSystolic();
            if (sbp <= 90 || sbp >= 220) score += 3;
            else if (sbp <= 100) score += 2;
            else if (sbp <= 110) score += 1;
        }
        if (v.getPulseBpm() != null) {
            int hr = v.getPulseBpm();
            if (hr <= 40 || hr >= 131) score += 3;
            else if (hr >= 111) score += 2;
            else if (hr <= 50 || hr >= 91) score += 1;
        }
        if (v.getTemperatureC() != null) {
            double t = v.getTemperatureC().doubleValue();
            if (t <= 35.0) score += 3;
            else if (t >= 39.1) score += 2;
            else if (t <= 36.0 || t >= 38.1) score += 1;
        }
        if (v.getGcsScore() != null && v.getGcsScore() < 15) {
            score += 3;
        }
        return score;
    }

    private String news2Risk(int score) {
        if (score >= 7) return "HIGH";
        if (score >= 5) return "MEDIUM";
        if (score >= 3) return "LOW_MEDIUM";
        return "LOW";
    }

    // ------------------------------------------------------------------ MAR
    @Transactional(readOnly = true)
    public List<MedicationAdminResponse> getMedications(Long admissionId) {
        return medicationRepository.findByAdmissionIdOrderByScheduledTimeDesc(admissionId).stream().map(this::toMedicationResponse).collect(Collectors.toList());
    }

    public MedicationAdminResponse scheduleMedication(Long admissionId, MedicationAdminRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        IpdMedicationAdmin m = new IpdMedicationAdmin();
        m.setOrganizationId(a.getOrganizationId());
        m.setAdmissionId(admissionId);
        m.setMedicationName(req.medicationName());
        m.setDose(req.dose());
        m.setRoute(req.route() != null ? req.route() : "IV_BOLUS");
        m.setFrequency(req.frequency() != null ? req.frequency() : "TDS");
        m.setScheduledTime(req.scheduledTime() != null ? req.scheduledTime() : Instant.now().plus(Duration.ofHours(1)));
        m.setStatus("SCHEDULED");
        m.setNotes(req.notes());
        return toMedicationResponse(medicationRepository.save(m));
    }

    public MedicationAdminResponse administerMedication(Long medId, MedicationAdminRequest req) {
        IpdMedicationAdmin m = TenantGuard.owned(medicationRepository.findById(medId), IpdMedicationAdmin::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Medication record", medId));
        m.setStatus(req.status() != null ? req.status() : "GIVEN");
        m.setAdministeredTime(req.administeredTime() != null ? req.administeredTime() : Instant.now());
        m.setAdministeredBy(req.administeredBy());
        if (req.notes() != null) m.setNotes(req.notes());
        return toMedicationResponse(medicationRepository.save(m));
    }

    // -------------------------------------------------------------- charges
    @Transactional(readOnly = true)
    public List<ChargeResponse> getCharges(Long admissionId) {
        return chargeRepository.findByAdmissionIdOrderByChargeDateDesc(admissionId).stream().map(this::toChargeResponse).collect(Collectors.toList());
    }

    public ChargeResponse addCharge(Long admissionId, ChargeRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        BigDecimal qty = req.quantity() != null ? req.quantity() : BigDecimal.ONE;
        return toChargeResponse(addChargeInternal(a, req.chargeType(), req.description(), qty, req.unitPrice()));
    }

    public ChargeResponse voidCharge(Long chargeId, VoidChargeRequest req) {
        // Guarded: a charge id from another clinic must read as "not found", never be voided.
        IpdCharge c = TenantGuard.owned(chargeRepository.findById(chargeId), IpdCharge::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Charge", chargeId));
        if (Boolean.TRUE.equals(c.getIsVoided())) {
            return toChargeResponse(c);
        }
        ChargeResponse before = toChargeResponse(c);
        c.setIsVoided(true);
        c.setVoidReason(req.reason());
        c.setVoidedBy(req.voidedBy() != null && !req.voidedBy().isBlank() ? req.voidedBy() : "Staff");
        c.setVoidedAt(Instant.now());
        c = chargeRepository.save(c);

        IpdAdmission a = findAdmission(c.getAdmissionId());
        BigDecimal updated = a.getRunningChargesTotal().subtract(c.getTotalAmount());
        a.setRunningChargesTotal(updated.signum() < 0 ? BigDecimal.ZERO : updated);
        recalculateBillingStatus(a);
        admissionRepository.save(a);
        auditService.record(MODULE, "CHARGE_VOID", "IpdCharge", c.getId(),
                "Voided " + c.getChargeType() + " charge of " + c.getTotalAmount() + " on " + a.getAdmissionNumber()
                        + ": " + req.reason(),
                before, toChargeResponse(c));
        return toChargeResponse(c);
    }

    /**
     * Posts a charge from another hospital module (Laboratory, Radiology, Pharmacy) directly onto an active IPD folio.
     * Returns the IPD admission ID the charge was posted to, or empty if no active admission was found.
     */
    public Optional<Long> postCrossDepartmentCharge(Long ipdAdmissionId, Long patientId, String chargeType, String description, BigDecimal amount) {
        if (amount == null || amount.signum() <= 0) {
            return Optional.empty();
        }
        IpdAdmission target = null;
        if (ipdAdmissionId != null) {
            target = findAdmission(ipdAdmissionId);
            if (!STATUS_ADMITTED.equals(target.getStatus())) {
                throw ApiException.invalidTransition("Cannot bill to IPD admission " + target.getAdmissionNumber() + " because patient is already discharged.");
            }
        } else if (patientId != null) {
            target = admissionRepository.findByPatientIdOrderByAdmissionDateDesc(patientId).stream()
                    .filter(adm -> STATUS_ADMITTED.equals(adm.getStatus()))
                    .findFirst()
                    .orElse(null);
        }
        if (target == null) {
            return Optional.empty();
        }
        addChargeInternal(target, chargeType, description, BigDecimal.ONE, amount);
        return Optional.of(target.getId());
    }

    /** Returns the encounter id linked to an IPD admission, if present. */
    @Transactional(readOnly = true)
    public Optional<Long> encounterIdForAdmission(Long admissionId) {
        if (admissionId == null) {
            return Optional.empty();
        }
        return TenantGuard.owned(admissionRepository.findById(admissionId), IpdAdmission::getOrganizationId)
                .map(IpdAdmission::getEncounterId);
    }

    /**
     * The single place a folio line is created (manual, cross-department and the midnight bed job
     * all come through here). The charge takes its organization from the admission it belongs to,
     * not from the ambient tenant: on the scheduler thread the ambient value is whatever the job
     * set for the current organization, and before this was explicit the entity fallback stamped
     * every job-posted bed charge with organization 1 (repaired by migration V118).
     */
    /**
     * Credits an IPD folio when another module reverses something it had charged there — a
     * pharmacy return being the case this exists for.
     *
     * <p>Posts a negative line rather than voiding the original charge, because a return is
     * usually partial and the folio should show both what was charged and what came back off it.
     * {@code addChargeInternal} adds the line total to the running charges, so a negative total
     * reduces the bill and the billing status recalculates as it would for any other movement.
     *
     * <p>Refuses once the patient is discharged. Skipping quietly would leave the module that
     * called this believing the charge was reversed when the folio still carries it — which on a
     * pharmacy return means the patient is handed a refund and billed for the medicine as well.
     */
    public void creditCrossDepartmentCharge(Long admissionId, String chargeType, String description,
                                            BigDecimal amount) {
        if (admissionId == null || amount == null || amount.signum() <= 0) {
            return;
        }
        IpdAdmission admission = findAdmission(admissionId);
        if (!STATUS_ADMITTED.equals(admission.getStatus())) {
            throw ApiException.invalidTransition("Cannot credit IPD admission "
                    + admission.getAdmissionNumber() + " because the patient has been discharged."
                    + " Settle this refund against the discharge bill instead.");
        }
        addChargeInternal(admission, chargeType, description, BigDecimal.ONE, amount.negate());
    }

    private IpdCharge addChargeInternal(IpdAdmission a, String type, String description, BigDecimal qty, BigDecimal unit) {
        IpdCharge c = new IpdCharge();
        c.setOrganizationId(a.getOrganizationId());
        c.setAdmissionId(a.getId());
        c.setChargeType(type);
        c.setDescription(description);
        c.setQuantity(qty);
        c.setUnitPrice(unit);
        c.setTotalAmount(unit.multiply(qty));
        c.setChargeDate(Instant.now());
        c.setIsBilled(false);
        c.setIsVoided(false);
        c = chargeRepository.save(c);
        a.setRunningChargesTotal(a.getRunningChargesTotal().add(c.getTotalAmount()));
        recalculateBillingStatus(a);
        admissionRepository.save(a);
        auditService.record(MODULE, "CHARGE_ADD", "IpdCharge", c.getId(),
                type + " charge of " + c.getTotalAmount() + " on " + a.getAdmissionNumber() + ": " + description,
                null, toChargeResponse(c));
        return c;
    }

    // ------------------------------------------------------------- deposits
    @Transactional(readOnly = true)
    public List<DepositResponse> getDeposits(Long admissionId) {
        return depositRepository.findByAdmissionIdOrderByReceivedAtDesc(admissionId)
                .stream().map(this::toDepositResponse).collect(Collectors.toList());
    }

    public DepositResponse addDeposit(Long admissionId, DepositRequest req) {
        if (req.amount() == null || req.amount().signum() <= 0) {
            throw ApiException.badRequest("Deposit amount must be greater than zero.");
        }
        IpdAdmission a = findAdmission(admissionId);
        int year = appClock.today().getYear();
        String rcpt = sequenceService.nextOrCreateFormatted("IPD_RECEIPT_" + year, "IPD-RCPT-" + year + "-%05d");

        IpdDeposit d = new IpdDeposit();
        d.setOrganizationId(a.getOrganizationId());
        d.setAdmissionId(admissionId);
        d.setReceiptNumber(rcpt);
        d.setAmount(req.amount());
        d.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod() : "CASH");
        d.setReferenceNo(req.referenceNo());
        d.setReceivedBy(req.receivedBy() != null && !req.receivedBy().isBlank() ? req.receivedBy() : "Billing Desk");
        d.setReceivedAt(Instant.now());
        d.setNotes(req.notes());
        d = depositRepository.save(d);

        BigDecimal prev = a.getTotalDepositsPaid() != null ? a.getTotalDepositsPaid() : BigDecimal.ZERO;
        a.setTotalDepositsPaid(prev.add(req.amount()));
        recalculateBillingStatus(a);
        admissionRepository.save(a);
        if (accountingBridgeService != null) {
            accountingBridgeService.onIpdDepositReceived(
                    d.getId(), d.getReceiptNumber(), a.getAdmissionNumber(), a.getPatientName(),
                    d.getAmount(), d.getPaymentMethod());
        }
        auditService.record(MODULE, "DEPOSIT", "IpdDeposit", d.getId(),
                "Deposit " + d.getReceiptNumber() + " of " + d.getAmount() + " (" + d.getPaymentMethod() + ") on "
                        + a.getAdmissionNumber(),
                null, toDepositResponse(d));
        smsTriggerService.ipdDepositReceived(a, d);
        return toDepositResponse(d);
    }

    /** Applies optional discount, records settlement payment receipt, marks charges billed, and issues final IPD bill number. */
    public AdmissionResponse settleBill(Long admissionId, SettleBillRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        Map<String, Object> before = admissionSnapshot(a);
        int year = appClock.today().getYear();

        if (req.discountAmount() != null && req.discountAmount().signum() >= 0) {
            if (req.discountAmount().compareTo(a.getRunningChargesTotal()) > 0) {
                throw ApiException.badRequest("Discount cannot exceed total running charges.");
            }
            a.setDiscountAmount(req.discountAmount());
            a.setDiscountReason(req.discountReason());
        }

        String actor = req.receivedBy() != null && !req.receivedBy().isBlank() ? req.receivedBy() : "Billing Desk";
        IpdDeposit settlementDeposit = null;

        if (req.paymentAmount() != null && req.paymentAmount().signum() > 0) {
            String rcpt = sequenceService.nextOrCreateFormatted("IPD_RECEIPT_" + year, "IPD-RCPT-" + year + "-%05d");
            IpdDeposit d = new IpdDeposit();
            d.setOrganizationId(a.getOrganizationId());
            d.setAdmissionId(admissionId);
            d.setReceiptNumber(rcpt);
            d.setAmount(req.paymentAmount());
            d.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod() : "CASH");
            d.setReferenceNo(req.referenceNo());
            d.setReceivedBy(actor);
            d.setReceivedAt(Instant.now());
            d.setNotes(req.notes() != null && !req.notes().isBlank() ? req.notes() : "IPD Bill Settlement Payment");
            settlementDeposit = depositRepository.save(d);

            BigDecimal prev = a.getTotalDepositsPaid() != null ? a.getTotalDepositsPaid() : BigDecimal.ZERO;
            a.setTotalDepositsPaid(prev.add(req.paymentAmount()));
        }

        recalculateBillingStatus(a);

        if ("SETTLED".equals(a.getBillingStatus()) || "REFUND_DUE".equals(a.getBillingStatus())) {
            if (a.getFinalBillNumber() == null || a.getFinalBillNumber().isBlank()) {
                a.setFinalBillNumber(sequenceService.nextOrCreateFormatted("IPD_BILL_" + year, "IPD-INV-" + year + "-%05d"));
            }
            a.setSettledAt(Instant.now());
            a.setSettledBy(actor);
            List<IpdCharge> openCharges = chargeRepository.findByAdmissionIdOrderByChargeDateDesc(admissionId);
            for (IpdCharge c : openCharges) {
                if (!Boolean.TRUE.equals(c.getIsVoided()) && !Boolean.TRUE.equals(c.getIsBilled())) {
                    c.setIsBilled(true);
                    chargeRepository.save(c);
                }
            }
        }

        IpdAdmission saved = admissionRepository.save(a);
        if (accountingBridgeService != null) {
            if (settlementDeposit != null) {
                accountingBridgeService.onIpdDepositReceived(
                        settlementDeposit.getId(), settlementDeposit.getReceiptNumber(),
                        saved.getAdmissionNumber(), saved.getPatientName(),
                        settlementDeposit.getAmount(), settlementDeposit.getPaymentMethod());
            }
            if ("SETTLED".equals(saved.getBillingStatus()) || "REFUND_DUE".equals(saved.getBillingStatus())) {
                BigDecimal gross = saved.getRunningChargesTotal() != null ? saved.getRunningChargesTotal() : BigDecimal.ZERO;
                BigDecimal disc = saved.getDiscountAmount() != null ? saved.getDiscountAmount() : BigDecimal.ZERO;
                BigDecimal netBillable = gross.subtract(disc).max(BigDecimal.ZERO);
                accountingBridgeService.onIpdBillSettled(
                        saved.getId(), saved.getFinalBillNumber(), saved.getAdmissionNumber(),
                        saved.getPatientName(), netBillable, saved.getTotalDepositsPaid());
            }
        }
        if (settlementDeposit != null) {
            auditService.record(MODULE, "DEPOSIT", "IpdDeposit", settlementDeposit.getId(),
                    "Settlement payment " + settlementDeposit.getReceiptNumber() + " of " + settlementDeposit.getAmount()
                            + " (" + settlementDeposit.getPaymentMethod() + ") on " + saved.getAdmissionNumber(),
                    null, toDepositResponse(settlementDeposit));
        }
        auditService.record(MODULE, "SETTLE_BILL", "IpdAdmission", saved.getId(),
                "Bill settlement on " + saved.getAdmissionNumber() + " -> " + saved.getBillingStatus()
                        + (saved.getFinalBillNumber() != null ? " (" + saved.getFinalBillNumber() + ")" : ""),
                before, admissionSnapshot(saved));
        if (settlementDeposit != null) {
            smsTriggerService.ipdDepositReceived(saved, settlementDeposit);
        }
        return toAdmissionResponse(saved);
    }

    private void recalculateBillingStatus(IpdAdmission a) {
        BigDecimal gross = a.getRunningChargesTotal() != null ? a.getRunningChargesTotal() : BigDecimal.ZERO;
        BigDecimal discount = a.getDiscountAmount() != null ? a.getDiscountAmount() : BigDecimal.ZERO;
        BigDecimal paid = a.getTotalDepositsPaid() != null ? a.getTotalDepositsPaid() : BigDecimal.ZERO;
        BigDecimal netBillable = gross.subtract(discount);
        if (netBillable.signum() < 0) netBillable = BigDecimal.ZERO;

        int cmp = paid.compareTo(netBillable);
        if (netBillable.signum() == 0 && paid.signum() == 0) {
            a.setBillingStatus("OPEN");
        } else if (cmp > 0) {
            a.setBillingStatus("REFUND_DUE");
        } else if (cmp == 0) {
            a.setBillingStatus("SETTLED");
        } else if (paid.signum() > 0) {
            a.setBillingStatus("PARTIALLY_PAID");
        } else {
            a.setBillingStatus("OPEN");
        }
    }

    // ------------------------------------------------------- SBAR handovers
    @Transactional(readOnly = true)
    public List<HandoverResponse> getHandovers(Long admissionId) {
        return handoverRepository.findByAdmissionIdOrderByHandedOverAtDesc(admissionId)
                .stream().map(this::toHandoverResponse).collect(Collectors.toList());
    }

    public HandoverResponse addHandover(Long admissionId, HandoverRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        IpdHandover h = new IpdHandover();
        h.setOrganizationId(a.getOrganizationId());
        h.setAdmissionId(admissionId);
        h.setShiftName(req.shiftName() != null && !req.shiftName().isBlank() ? req.shiftName() : "MORNING");
        h.setHandedOverBy(req.handedOverBy());
        h.setReceivedBy(req.receivedBy());
        h.setSituation(req.situation());
        h.setBackground(req.background());
        h.setAssessment(req.assessment());
        h.setRecommendation(req.recommendation());
        h.setPendingTasks(req.pendingTasks());
        h.setHandedOverAt(Instant.now());
        return toHandoverResponse(handoverRepository.save(h));
    }

    // --------------------------------------------------- daily bed postings
    /**
     * Midnight bed-tariff run, 00:05 clinic time (Asia/Kathmandu unless {@code lims.app.time-zone}
     * says otherwise — on the JVM's UTC default this fired at 05:50 local).
     *
     * <p>Runs under {@link SchedulerLock} so a second backend instance cannot post the same day's
     * charges again, and iterates organizations explicitly, one {@code REQUIRES_NEW} transaction
     * each, for two reasons that were both live bugs: (1) the Hibernate tenantFilter is only enabled
     * for HTTP requests, so on this thread a plain {@code findByStatus} saw every clinic's inpatients
     * and the charges it saved all fell through to organization 1; (2) a single transaction across
     * clinics meant one clinic's failure rolled back every other clinic's bed charges at commit.
     * Deliberately NOT_SUPPORTED here so the class-level {@code @Transactional} does not hold one
     * connection open for the whole run while each organization uses its own.
     */
    @Scheduled(cron = "${lims.ipd.bed-charge-cron:0 5 0 * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void scheduledMidnightBedCharges() {
        schedulerLock.runExclusive("ipd-bed-charges", Duration.ofMinutes(30), this::postBedChargesForAllOrganizations);
    }

    /**
     * Whether this clinic is still entitled to {@link ModuleName#IPD}, asked once per clinic at
     * the top of the bed-charge loop.
     *
     * <p><strong>Why a scheduled job needs its own guard.</strong> Entitlement is enforced where
     * permissions are checked, and this cron thread authenticates nobody — it never builds an
     * {@code AppUserDetails}, so no {@code @PreAuthorize} and no permission intersection ever
     * sees it. Without this check a clinic that switched IPD off keeps accruing a day's bed
     * tariff on every admission at 00:05, every night, and finds the charges on its next
     * invoice. That — spending the clinic's money — is the whole reason this run is gated while
     * the token-authenticated portals and the LIS bridge deliberately are not: entitlement
     * governs access, not retention, so a patient holding a report link or an analyzer mid-run
     * must not start failing because of an admin toggle, whereas nothing anyone holds depends on
     * tonight's bed charge being posted.
     *
     * <p>A clinic that fails this check is <em>skipped quietly</em> and the loop moves on to the
     * next clinic; it is never an exception, which would be indistinguishable from a real posting
     * failure. The call itself sits <em>inside</em> the loop's per-clinic {@code try}, because
     * {@code resolve} is not infallible — on a cache miss or after its TTL it queries
     * {@code organization_module}, and a {@code DataAccessException} raised there would otherwise
     * escape the loop and lose every clinic behind this one a night's bed charges, which is the
     * exact failure mode this loop (see {@code self}'s javadoc) was built to contain.
     * Already-posted charges are left alone — this stops the accrual, it does not reverse
     * history. Entitlement is cached per organization inside {@link ModuleEntitlementService}, so
     * one call per clinic per run costs nothing.
     */
    public boolean shouldPostBedChargesFor(Long organizationId) {
        return moduleEntitlementService.resolve(organizationId).enabled().contains(ModuleName.IPD);
    }

    private void postBedChargesForAllOrganizations() {
        List<Long> organizationIds = admissionRepository.findDistinctOrganizationIdsByStatus(STATUS_ADMITTED);
        int posted = 0;
        int ran = 0;
        BigDecimal total = BigDecimal.ZERO;
        for (Long orgId : organizationIds) {
            try {
                // Gated where the token portals deliberately are not: this run spends the clinic's money.
                // Inside the try on purpose: resolve() queries on a cache miss, and a DataAccessException
                // there must stay this clinic's problem, exactly like a failed posting would.
                if (!shouldPostBedChargesFor(orgId)) {
                    continue;
                }
                ran++;
                TenantContext.set(orgId);
                DailyBillingRunResponse run = self.postDailyBedChargesForOrganization(orgId);
                posted += run.postedCount();
                total = total.add(run.totalAmountPosted());
            } catch (RuntimeException ex) {
                log.warn("IPD bed tariff run failed for organization {}: {}", orgId, ex.toString());
            } finally {
                TenantContext.clear();
            }
        }
        if (posted > 0) {
            log.info("Midnight IPD bed tariff run posted {} bed charges totaling {} across {} organizations",
                    posted, total, ran);
        }
    }

    /**
     * One organization's bed-charge run in its own transaction. Public only so the scheduled loop
     * can reach it through the transactional proxy ({@code self}); callers must have
     * {@link TenantContext} set to {@code organizationId}, which the entities' {@code @PrePersist}
     * and the audit rows rely on.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public DailyBillingRunResponse postDailyBedChargesForOrganization(Long organizationId) {
        return postBedCharges(organizationId);
    }

    /**
     * Manual trigger ({@code POST /ipd/billing/post-daily-bed-charges}) for the calling clinic only.
     * Idempotent per admission per calendar day — safe to run after the cron, or twice.
     */
    public DailyBillingRunResponse postDailyBedCharges() {
        return postBedCharges(TenantContext.require());
    }

    private DailyBillingRunResponse postBedCharges(Long organizationId) {
        LocalDate today = appClock.today();
        List<IpdAdmission> active = admissionRepository.findByOrganizationIdAndStatus(organizationId, STATUS_ADMITTED);
        int count = 0;
        BigDecimal total = BigDecimal.ZERO;
        for (IpdAdmission a : active) {
            // Already charged for today (or later — a clock correction must not re-bill either).
            if (a.getLastBedChargeDate() != null && !a.getLastBedChargeDate().isBefore(today)) {
                continue;
            }
            IpdBed bed = a.getBed();
            if (bed != null && bed.getDailyRate() != null && bed.getDailyRate().signum() > 0) {
                String wardName = a.getWard() != null ? a.getWard().getName() : "Ward";
                addChargeInternal(a, "BED_CHARGE",
                        wardName + " - Bed " + bed.getBedNumber() + " (Daily Tariff " + today + ")",
                        BigDecimal.ONE, bed.getDailyRate());
                a.setLastBedChargeDate(today);
                admissionRepository.save(a);
                count++;
                total = total.add(bed.getDailyRate());
            }
        }
        return new DailyBillingRunResponse(count, total, today);
    }

    // ------------------------------------------------------------ discharge
    @Transactional(readOnly = true)
    public DischargeSummaryResponse getDischargeSummary(Long admissionId) {
        return dischargeRepository.findByAdmissionId(admissionId).map(this::toDischargeResponse).orElse(null);
    }

    public DischargeSummaryResponse saveDischargeSummary(Long admissionId, DischargeSummaryRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        Optional<IpdDischargeSummary> existing = dischargeRepository.findByAdmissionId(admissionId);
        Map<String, Object> before = existing.map(this::dischargeSnapshot).orElse(null);
        IpdDischargeSummary d = existing.orElseGet(() -> {
            IpdDischargeSummary n = new IpdDischargeSummary();
            n.setOrganizationId(a.getOrganizationId());
            n.setAdmissionId(admissionId);
            n.setDischargeNumber(a.getAdmissionNumber().replace("IPD", "DC"));
            return n;
        });
        d.setDischargeType(req.dischargeType());
        d.setFinalDiagnosis(req.finalDiagnosis());
        d.setIcd10Code(req.icd10Code());
        d.setClinicalSummary(req.clinicalSummary());
        d.setHospitalCourse(req.hospitalCourse());
        d.setProceduresPerformed(req.proceduresPerformed());
        d.setConditionAtDischarge(req.conditionAtDischarge());
        d.setLabInvestigationsSummary(req.labInvestigationsSummary());
        d.setRadiologySummary(req.radiologySummary());
        d.setDischargeMedications(req.dischargeMedications());
        d.setFollowUpInstructions(req.followUpInstructions());
        d.setWarningSigns(req.warningSigns());
        d.setVerifiedByDoctor(req.verifiedByDoctor());
        d.setVerifiedAt(Instant.now());
        d.setDischargeDate(Instant.now());
        d = dischargeRepository.save(d);
        auditService.record(MODULE, "DISCHARGE_SUMMARY_SIGN", "IpdDischargeSummary", d.getId(),
                "Discharge summary " + d.getDischargeNumber() + " for " + a.getAdmissionNumber()
                        + " signed by " + d.getVerifiedByDoctor(),
                before, dischargeSnapshot(d));
        return toDischargeResponse(d);
    }

    public AdmissionResponse finalizeDischarge(Long admissionId) {
        IpdAdmission a = findAdmission(admissionId);
        IpdDischargeSummary d = dischargeRepository.findByAdmissionId(admissionId)
                .orElseThrow(() -> ApiException.badRequest("Save a discharge summary before discharging the patient."));
        if ("DISCHARGED".equals(a.getStatus())) {
            return toAdmissionResponse(a);
        }
        Map<String, Object> before = admissionSnapshot(a);
        a.setStatus("DISCHARGED");
        a.setDischargeDate(Instant.now());
        a.setDischargeType(d.getDischargeType());
        admissionRepository.save(a);
        // Closes the episode so "is this patient still an inpatient?" stops being a question only
        // this module can answer. closeIfPresent tolerates a null for admissions written before
        // V164 by an older deployment mid-rollout.
        encounterService.closeIfPresent(a.getEncounterId(), a.getDischargeDate());
        IpdBed bed = a.getBed();
        if (bed != null) {
            bed.setStatus("CLEANING_MAINTENANCE");
            bed.setCurrentAdmissionId(null);
            bedRepository.save(bed);
        }
        auditService.record(MODULE, "DISCHARGE", "IpdAdmission", a.getId(),
                "Discharged " + a.getAdmissionNumber() + " (" + d.getDischargeType() + ")",
                before, admissionSnapshot(a));
        smsTriggerService.ipdDischarged(a);
        return toAdmissionResponse(a);
    }

    // -------------------------------------------------------------- helpers
    /** Tenant-guarded primary-key loads — see the class javadoc for why bare findById is unsafe here. */
    private IpdAdmission findAdmission(Long id) {
        return TenantGuard.owned(admissionRepository.findById(id), IpdAdmission::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IPD admission", id));
    }

    private IpdWard findWard(Long id) {
        return TenantGuard.owned(wardRepository.findById(id), IpdWard::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Ward", id));
    }

    private IpdBed findBed(Long id) {
        return TenantGuard.owned(bedRepository.findById(id), IpdBed::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Bed", id));
    }

    /** Audit snapshot of the admission's ownership and folio state — no contact details. */
    private Map<String, Object> admissionSnapshot(IpdAdmission a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("admissionNumber", a.getAdmissionNumber());
        m.put("patientId", a.getPatientId());
        m.put("status", a.getStatus());
        m.put("wardId", a.getWard() != null ? a.getWard().getId() : null);
        m.put("bedId", a.getBed() != null ? a.getBed().getId() : null);
        m.put("runningChargesTotal", a.getRunningChargesTotal());
        m.put("totalDepositsPaid", a.getTotalDepositsPaid());
        m.put("discountAmount", a.getDiscountAmount());
        m.put("billingStatus", a.getBillingStatus());
        m.put("finalBillNumber", a.getFinalBillNumber());
        m.put("dischargeType", a.getDischargeType());
        return m;
    }

    private Map<String, Object> dischargeSnapshot(IpdDischargeSummary d) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("dischargeNumber", d.getDischargeNumber());
        m.put("dischargeType", d.getDischargeType());
        m.put("icd10Code", d.getIcd10Code());
        m.put("conditionAtDischarge", d.getConditionAtDischarge());
        m.put("verifiedByDoctor", d.getVerifiedByDoctor());
        m.put("verifiedAt", d.getVerifiedAt());
        return m;
    }

    private WardResponse toWardResponse(IpdWard w) {
        List<IpdBed> beds = bedRepository.findByWardIdAndIsActiveTrueOrderByBedNumberAsc(w.getId());
        long vacant = beds.stream().filter(b -> "VACANT".equals(b.getStatus())).count();
        long occupied = beds.stream().filter(b -> "OCCUPIED".equals(b.getStatus())).count();
        return new WardResponse(w.getId(), w.getCode(), w.getName(), w.getCategory(), w.getFloorNumber(),
                w.getInChargeNurse(), w.getContactExt(), beds.size(), w.getIsActive(), vacant, occupied);
    }

    private BedResponse toBedResponse(IpdBed b) {
        IpdAdmission a = b.getCurrentAdmissionId() != null
                ? TenantGuard.owned(admissionRepository.findById(b.getCurrentAdmissionId()), IpdAdmission::getOrganizationId)
                        .orElse(null)
                : null;
        Integer news2Score = null;
        String news2Risk = null;
        Instant lastVitalAt = null;
        long pendingMedsCount = 0L;
        if (a != null) {
            Optional<IpdVitalSign> latest = vitalRepository.findFirstByAdmissionIdOrderByRecordedAtDesc(a.getId());
            if (latest.isPresent()) {
                int s = computeNews2(latest.get());
                news2Score = s;
                news2Risk = news2Risk(s);
                lastVitalAt = latest.get().getRecordedAt();
            }
            pendingMedsCount = medicationRepository.countByAdmissionIdAndStatus(a.getId(), "SCHEDULED");
        }
        return new BedResponse(b.getId(), b.getWard().getId(), b.getWard().getName(), b.getBedNumber(),
                b.getRoomNumber(), b.getBedType(), b.getDailyRate(), b.getStatus(), b.getCurrentAdmissionId(),
                a != null ? a.getPatientName() : null, a != null ? a.getPatientMrn() : null,
                a != null ? a.getPatientAgeGender() : null, a != null ? a.getAttendingDoctorName() : null,
                a != null ? a.getAdmissionDate() : null,
                news2Score, news2Risk, lastVitalAt, pendingMedsCount);
    }

    private BedTransferResponse toTransferResponse(IpdBedTransfer t) {
        return new BedTransferResponse(
                t.getId(),
                t.getAdmission().getId(),
                t.getFromWard() != null ? t.getFromWard().getId() : null,
                t.getFromWard() != null ? t.getFromWard().getName() : null,
                t.getFromBed() != null ? t.getFromBed().getId() : null,
                t.getFromBed() != null ? t.getFromBed().getBedNumber() : null,
                t.getToWard() != null ? t.getToWard().getId() : null,
                t.getToWard() != null ? t.getToWard().getName() : null,
                t.getToBed() != null ? t.getToBed().getId() : null,
                t.getToBed() != null ? t.getToBed().getBedNumber() : null,
                t.getTransferReason(),
                t.getTransferredBy(),
                t.getTransferredAt()
        );
    }

    private AdmissionResponse toAdmissionResponse(IpdAdmission a) {
        Instant end = a.getDischargeDate() != null ? a.getDischargeDate() : Instant.now();
        long los = Math.max(1, Duration.between(a.getAdmissionDate(), end).toDays() + 1);
        BigDecimal totalDeposits = a.getTotalDepositsPaid() != null && a.getTotalDepositsPaid().signum() > 0
                ? a.getTotalDepositsPaid()
                : a.getInitialDepositAmount();
        BigDecimal discount = a.getDiscountAmount() != null ? a.getDiscountAmount() : BigDecimal.ZERO;
        String bStatus = a.getBillingStatus() != null ? a.getBillingStatus() : "OPEN";
        return new AdmissionResponse(a.getId(), a.getAdmissionNumber(), a.getPatientId(), a.getPatientName(),
                a.getPatientMrn(), a.getPatientPhone(), a.getPatientAgeGender(), a.getEmergencyContactName(),
                a.getEmergencyContactPhone(), a.getRelationship(), a.getAttendingDoctorId(), a.getAttendingDoctorName(),
                a.getDepartmentId(), a.getDepartmentName(), a.getAdmittingDiagnosis(), a.getInitialVitals(),
                a.getTriageLevel(), a.getWard().getId(), a.getWard().getName(), a.getBed().getId(),
                a.getBed().getBedNumber(), a.getBed().getRoomNumber(), a.getAdmissionDate(), a.getDischargeDate(),
                a.getInitialDepositAmount(), totalDeposits, a.getRunningChargesTotal(), discount,
                a.getDiscountReason(), bStatus, a.getFinalBillNumber(), a.getSettledAt(), a.getSettledBy(),
                a.getStatus(), a.getDischargeType(), a.getNotes(), a.getAllergies(), a.getDietOrder(),
                a.getCodeStatus(), a.getInsuranceProvider(), a.getInsurancePolicyNo(), a.getCreditLimit(), los);
    }

    private ClinicalNoteResponse toNoteResponse(IpdClinicalNote n) {
        return new ClinicalNoteResponse(n.getId(), n.getAdmissionId(), n.getNoteType(), n.getDoctorName(),
                n.getSubjective(), n.getObjective(), n.getAssessment(), n.getPlan(), n.getIsConfidential(), n.getRecordedAt());
    }

    private VitalSignResponse toVitalResponse(IpdVitalSign v) {
        int score = computeNews2(v);
        return new VitalSignResponse(v.getId(), v.getAdmissionId(), v.getTemperatureC(), v.getPulseBpm(),
                v.getBpSystolic(), v.getBpDiastolic(), v.getSpo2Percent(), v.getRespiratoryRate(),
                v.getBloodGlucoseMgdl(), v.getPainScore(), v.getGcsScore(), v.getIvIntakeMl(), v.getOralIntakeMl(),
                v.getUrineOutputMl(), v.getDrainOutputMl(), v.getIsAbnormal(), score, news2Risk(score),
                v.getRecordedBy(), v.getRecordedAt());
    }

    private MedicationAdminResponse toMedicationResponse(IpdMedicationAdmin m) {
        return new MedicationAdminResponse(m.getId(), m.getAdmissionId(), m.getMedicationName(), m.getDose(),
                m.getRoute(), m.getFrequency(), m.getScheduledTime(), m.getAdministeredTime(), m.getStatus(),
                m.getAdministeredBy(), m.getNotes());
    }

    private ChargeResponse toChargeResponse(IpdCharge c) {
        return new ChargeResponse(c.getId(), c.getAdmissionId(), c.getChargeType(), c.getDescription(),
                c.getQuantity(), c.getUnitPrice(), c.getTotalAmount(), c.getChargeDate(), c.getIsBilled(),
                Boolean.TRUE.equals(c.getIsVoided()), c.getVoidReason(), c.getVoidedBy(), c.getVoidedAt());
    }

    private DepositResponse toDepositResponse(IpdDeposit d) {
        return new DepositResponse(d.getId(), d.getAdmissionId(), d.getReceiptNumber(), d.getAmount(),
                d.getPaymentMethod(), d.getReferenceNo(), d.getReceivedBy(), d.getReceivedAt(), d.getNotes());
    }

    private HandoverResponse toHandoverResponse(IpdHandover h) {
        return new HandoverResponse(h.getId(), h.getAdmissionId(), h.getShiftName(), h.getHandedOverBy(),
                h.getReceivedBy(), h.getSituation(), h.getBackground(), h.getAssessment(), h.getRecommendation(),
                h.getPendingTasks(), h.getHandedOverAt());
    }

    private DischargeSummaryResponse toDischargeResponse(IpdDischargeSummary d) {
        return new DischargeSummaryResponse(d.getId(), d.getAdmissionId(), d.getDischargeNumber(), d.getDischargeDate(),
                d.getDischargeType(), d.getFinalDiagnosis(), d.getIcd10Code(), d.getClinicalSummary(),
                d.getHospitalCourse(), d.getProceduresPerformed(), d.getConditionAtDischarge(),
                d.getLabInvestigationsSummary(), d.getRadiologySummary(), d.getDischargeMedications(),
                d.getFollowUpInstructions(), d.getWarningSigns(), d.getVerifiedByDoctor(), d.getVerifiedAt());
    }
}
