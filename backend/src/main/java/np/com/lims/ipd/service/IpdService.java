package np.com.lims.ipd.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import np.com.lims.common.exception.ResourceNotFoundException;
import np.com.lims.ipd.dto.IpdDtos.*;
import np.com.lims.ipd.entity.*;
import np.com.lims.ipd.repository.*;
import np.com.lims.patient.entity.Patient;
import np.com.lims.patient.repository.PatientRepository;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class IpdService {

    private final IpdWardRepository wardRepository;
    private final IpdBedRepository bedRepository;
    private final IpdAdmissionRepository admissionRepository;
    private final IpdBedTransferRepository bedTransferRepository;
    private final IpdClinicalNoteRepository clinicalNoteRepository;
    private final IpdVitalSignRepository vitalSignRepository;
    private final IpdMedicationAdminRepository medicationAdminRepository;
    private final IpdChargeRepository chargeRepository;
    private final IpdDischargeSummaryRepository dischargeSummaryRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;

    // =========================================================================
    // STATS & DASHBOARD
    // =========================================================================
    @Transactional(readOnly = true)
    public IpdStatsResponse getDashboardStats() {
        long totalBeds = bedRepository.count();
        long occupiedBeds = bedRepository.countByStatus(BedStatus.OCCUPIED);
        long vacantBeds = bedRepository.countByStatus(BedStatus.VACANT);
        long maintenanceBeds = bedRepository.countByStatus(BedStatus.MAINTENANCE) + bedRepository.countByStatus(BedStatus.CLEANING);
        long reservedBeds = bedRepository.countByStatus(BedStatus.RESERVED);

        double occupancyRate = totalBeds > 0 ? ((double) occupiedBeds / totalBeds) * 100.0 : 0.0;

        long activeAdmissions = admissionRepository.countByStatus(AdmissionStatus.ADMITTED);
        long pendingDischarges = admissionRepository.countByStatus(AdmissionStatus.PENDING_DISCHARGE);

        LocalDateTime startOfDay = LocalDateTime.now().truncatedTo(ChronoUnit.DAYS);
        LocalDateTime endOfDay = startOfDay.plusDays(1);

        long admissionsToday = admissionRepository.countByAdmittedAtBetween(startOfDay, endOfDay);
        long dischargesToday = admissionRepository.countByDischargedAtBetween(startOfDay, endOfDay);

        // Critical beds: ICU, CCU, NICU
        List<IpdWard> criticalWards = wardRepository.findByWardTypeIn(List.of(WardType.ICU, WardType.CCU, WardType.NICU));
        List<Long> criticalWardIds = criticalWards.stream().map(IpdWard::getId).collect(Collectors.toList());
        long criticalPatients = criticalWardIds.isEmpty() ? 0 : bedRepository.countByWardIdInAndStatus(criticalWardIds, BedStatus.OCCUPIED);

        return new IpdStatsResponse(
                totalBeds,
                occupiedBeds,
                vacantBeds,
                maintenanceBeds,
                reservedBeds,
                Math.round(occupancyRate * 10.0) / 10.0,
                activeAdmissions,
                pendingDischarges,
                admissionsToday,
                dischargesToday,
                criticalPatients
        );
    }

    // =========================================================================
    // WARDS & BEDS
    // =========================================================================
    @Transactional(readOnly = true)
    public List<WardResponse> getAllWardsWithBeds() {
        List<IpdWard> wards = wardRepository.findAll();
        return wards.stream().map(ward -> {
            List<IpdBed> beds = bedRepository.findByWardIdOrderByBedNumberAsc(ward.getId());
            List<BedResponse> bedResponses = beds.stream()
                    .map(this::mapBedToResponse)
                    .collect(Collectors.toList());
            return mapWardToResponse(ward, bedResponses);
        }).collect(Collectors.toList());
    }

    @Transactional
    public WardResponse createWard(CreateWardRequest req) {
        IpdWard ward = IpdWard.builder()
                .wardCode(req.wardCode().trim().toUpperCase())
                .wardName(req.wardName().trim())
                .wardType(req.wardType())
                .floor(req.floor())
                .building(req.building())
                .totalBeds(req.totalBeds() != null ? req.totalBeds() : 0)
                .chargePerDay(req.chargePerDay() != null ? req.chargePerDay() : BigDecimal.ZERO)
                .nurseInCharge(req.nurseInCharge())
                .description(req.description())
                .isActive(true)
                .build();
        ward = wardRepository.save(ward);
        return mapWardToResponse(ward, Collections.emptyList());
    }

    @Transactional
    public BedResponse createBed(CreateBedRequest req) {
        IpdWard ward = wardRepository.findById(req.wardId())
                .orElseThrow(() -> new ResourceNotFoundException("Ward not found with ID: " + req.wardId()));

        IpdBed bed = IpdBed.builder()
                .ward(ward)
                .bedNumber(req.bedNumber().trim().toUpperCase())
                .bedType(req.bedType() != null ? req.bedType() : BedType.STANDARD)
                .status(BedStatus.VACANT)
                .dailyRate(req.dailyRate() != null ? req.dailyRate() : ward.getChargePerDay())
                .hasOxygen(req.hasOxygen() != null && req.hasOxygen())
                .hasVentilator(req.hasVentilator() != null && req.hasVentilator())
                .hasMonitor(req.hasMonitor() != null && req.hasMonitor())
                .notes(req.notes())
                .isActive(true)
                .build();
        bed = bedRepository.save(bed);
        return mapBedToResponse(bed);
    }

    @Transactional
    public BedResponse updateBedStatus(Long bedId, UpdateBedStatusRequest req) {
        IpdBed bed = bedRepository.findById(bedId)
                .orElseThrow(() -> new ResourceNotFoundException("Bed not found with ID: " + bedId));

        bed.setStatus(req.status());
        if (req.notes() != null) {
            bed.setNotes(req.notes());
        }
        bed = bedRepository.save(bed);
        return mapBedToResponse(bed);
    }

    // =========================================================================
    // ADMISSIONS
    // =========================================================================
    @Transactional(readOnly = true)
    public Page<AdmissionListResponse> searchAdmissions(String statusStr, Long wardId, String search, Pageable pageable) {
        AdmissionStatus status = null;
        if (statusStr != null && !statusStr.isBlank() && !statusStr.equalsIgnoreCase("ALL")) {
            try {
                status = AdmissionStatus.valueOf(statusStr.toUpperCase());
            } catch (IllegalArgumentException ignored) {}
        }
        Page<IpdAdmission> admissions = admissionRepository.searchAdmissions(status, wardId, search, pageable);
        return admissions.map(this::mapAdmissionToListResponse);
    }

    @Transactional(readOnly = true)
    public AdmissionDetailResponse getAdmissionDetail(Long admissionId) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("IPD Admission not found: " + admissionId));

        // Get related sub-records
        List<BedTransferResponse> transfers = bedTransferRepository.findByAdmissionIdOrderByTransferredAtDesc(admissionId)
                .stream().map(this::mapTransferToResponse).collect(Collectors.toList());

        List<ClinicalNoteResponse> notes = clinicalNoteRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId)
                .stream().map(this::mapNoteToResponse).collect(Collectors.toList());

        List<VitalSignResponse> vitals = vitalSignRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId)
                .stream().map(this::mapVitalToResponse).collect(Collectors.toList());

        List<MedicationAdminResponse> mars = medicationAdminRepository.findByAdmissionIdOrderByScheduledTimeDesc(admissionId)
                .stream().map(this::mapMarToResponse).collect(Collectors.toList());

        List<ChargeResponse> charges = chargeRepository.findByAdmissionIdOrderByChargeDateDesc(admissionId)
                .stream().map(this::mapChargeToResponse).collect(Collectors.toList());

        DischargeSummaryResponse discharge = dischargeSummaryRepository.findByAdmissionId(admissionId)
                .map(this::mapDischargeToResponse).orElse(null);

        return mapAdmissionToDetailResponse(admission, transfers, notes, vitals, mars, charges, discharge);
    }

    @Transactional
    public AdmissionDetailResponse admitPatient(AdmitPatientRequest req, String currentUsername) {
        Patient patient = patientRepository.findById(req.patientId())
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found: " + req.patientId()));

        IpdBed bed = bedRepository.findById(req.bedId())
                .orElseThrow(() -> new ResourceNotFoundException("Bed not found: " + req.bedId()));

        if (bed.getStatus() == BedStatus.OCCUPIED) {
            throw new IllegalStateException("Bed " + bed.getBedNumber() + " is already occupied.");
        }

        User admittingDoctor = null;
        if (req.admittingDoctorId() != null) {
            admittingDoctor = userRepository.findById(req.admittingDoctorId()).orElse(null);
        }

        User attendingDoctor = null;
        if (req.attendingDoctorId() != null) {
            attendingDoctor = userRepository.findById(req.attendingDoctorId()).orElse(admittingDoctor);
        }

        // Generate IPD Number: IPD-YYYYMM-XXXX
        String ipdNumber = "IPD-" + System.currentTimeMillis() % 10000000;

        IpdAdmission admission = IpdAdmission.builder()
                .ipdNumber(ipdNumber)
                .patient(patient)
                .bed(bed)
                .ward(bed.getWard())
                .admittingDoctor(admittingDoctor)
                .attendingDoctor(attendingDoctor)
                .admittedAt(req.admittedAt() != null ? req.admittedAt() : LocalDateTime.now())
                .admissionType(req.admissionType() != null ? req.admissionType() : "EMERGENCY")
                .triageCategory(req.triageCategory() != null ? req.triageCategory() : TriageCategory.YELLOW)
                .status(AdmissionStatus.ADMITTED)
                .provisionalDiagnosis(req.provisionalDiagnosis())
                .chiefComplaints(req.chiefComplaints())
                .emergencyContactName(req.emergencyContactName())
                .emergencyContactPhone(req.emergencyContactPhone())
                .emergencyContactRelation(req.emergencyContactRelation())
                .advanceDeposit(req.advanceDeposit() != null ? req.advanceDeposit() : BigDecimal.ZERO)
                .totalCharges(BigDecimal.ZERO)
                .totalPaid(req.advanceDeposit() != null ? req.advanceDeposit() : BigDecimal.ZERO)
                .insuranceProvider(req.insuranceProvider())
                .insurancePolicyNumber(req.insurancePolicyNumber())
                .admissionNotes(req.admissionNotes())
                .build();

        admission = admissionRepository.save(admission);

        // Mark Bed as OCCUPIED
        bed.setStatus(BedStatus.OCCUPIED);
        bed.setCurrentAdmission(admission);
        bedRepository.save(bed);

        // If advance deposit is paid, add as initial credit charge
        if (req.advanceDeposit() != null && req.advanceDeposit().compareTo(BigDecimal.ZERO) > 0) {
            IpdCharge depositCharge = IpdCharge.builder()
                    .admission(admission)
                    .chargeType(ChargeType.DEPOSIT)
                    .itemDescription("Initial Admission Advance Deposit (" + ipdNumber + ")")
                    .quantity(1)
                    .unitPrice(req.advanceDeposit())
                    .totalAmount(req.advanceDeposit())
                    .chargeDate(LocalDateTime.now())
                    .billedBy(currentUsername)
                    .isPaid(true)
                    .build();
            chargeRepository.save(depositCharge);
        }

        // Also add first day Bed Tariff charge
        BigDecimal bedDailyRate = bed.getDailyRate() != null ? bed.getDailyRate() : bed.getWard().getChargePerDay();
        if (bedDailyRate != null && bedDailyRate.compareTo(BigDecimal.ZERO) > 0) {
            IpdCharge bedCharge = IpdCharge.builder()
                    .admission(admission)
                    .chargeType(ChargeType.BED_TARIFF)
                    .itemDescription(bed.getWard().getWardName() + " - Bed " + bed.getBedNumber() + " Day 1 Tariff")
                    .quantity(1)
                    .unitPrice(bedDailyRate)
                    .totalAmount(bedDailyRate)
                    .chargeDate(LocalDateTime.now())
                    .billedBy("SYSTEM")
                    .isPaid(false)
                    .build();
            chargeRepository.save(bedCharge);
            admission.setTotalCharges(admission.getTotalCharges().add(bedDailyRate));
            admissionRepository.save(admission);
        }

        log.info("Patient {} successfully admitted with IPD number {}", patient.getFullName(), ipdNumber);
        return getAdmissionDetail(admission.getId());
    }

    // =========================================================================
    // BED TRANSFERS
    // =========================================================================
    @Transactional
    public BedTransferResponse transferBed(Long admissionId, BedTransferRequest req, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        IpdBed oldBed = admission.getBed();
        IpdWard oldWard = admission.getWard();

        IpdBed newBed = bedRepository.findById(req.toBedId())
                .orElseThrow(() -> new ResourceNotFoundException("Destination Bed not found: " + req.toBedId()));

        if (newBed.getStatus() == BedStatus.OCCUPIED) {
            throw new IllegalStateException("Destination bed " + newBed.getBedNumber() + " is currently occupied.");
        }

        // Free old bed
        if (oldBed != null) {
            oldBed.setStatus(BedStatus.CLEANING);
            oldBed.setCurrentAdmission(null);
            bedRepository.save(oldBed);
        }

        // Occupy new bed
        newBed.setStatus(BedStatus.OCCUPIED);
        newBed.setCurrentAdmission(admission);
        bedRepository.save(newBed);

        // Update Admission
        admission.setBed(newBed);
        admission.setWard(newBed.getWard());
        admissionRepository.save(admission);

        // Record Transfer
        IpdBedTransfer transfer = IpdBedTransfer.builder()
                .admission(admission)
                .fromWard(oldWard)
                .fromBed(oldBed)
                .toWard(newBed.getWard())
                .toBed(newBed)
                .transferredAt(LocalDateTime.now())
                .transferReason(req.transferReason())
                .authorizedBy(currentUsername)
                .build();
        transfer = bedTransferRepository.save(transfer);

        log.info("Patient {} transferred from bed {} to bed {}", admission.getPatient().getFullName(),
                oldBed != null ? oldBed.getBedNumber() : "None", newBed.getBedNumber());

        return mapTransferToResponse(transfer);
    }

    // =========================================================================
    // CLINICAL NOTES (SOAP)
    // =========================================================================
    @Transactional
    public ClinicalNoteResponse addClinicalNote(Long admissionId, CreateClinicalNoteRequest req, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        IpdClinicalNote note = IpdClinicalNote.builder()
                .admission(admission)
                .noteType(req.noteType() != null ? req.noteType() : NoteType.DOCTOR_ROUND)
                .recordedAt(LocalDateTime.now())
                .authorName(currentUsername)
                .authorRole(req.authorRole() != null ? req.authorRole() : "Attending Doctor")
                .subjective(req.subjective())
                .objective(req.objective())
                .assessment(req.assessment())
                .plan(req.plan())
                .generalNote(req.generalNote())
                .isCritical(req.isCritical() != null && req.isCritical())
                .build();

        note = clinicalNoteRepository.save(note);
        return mapNoteToResponse(note);
    }

    @Transactional(readOnly = true)
    public List<ClinicalNoteResponse> getClinicalNotes(Long admissionId) {
        return clinicalNoteRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId)
                .stream().map(this::mapNoteToResponse).collect(Collectors.toList());
    }

    // =========================================================================
    // VITALS & INTAKE / OUTPUT
    // =========================================================================
    @Transactional
    public VitalSignResponse recordVitals(Long admissionId, RecordVitalsRequest req, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        // Evaluate abnormal alert automatically
        boolean abnormal = req.isAbnormal() != null && req.isAbnormal();
        if (req.oxygenSaturation() != null && req.oxygenSaturation() < 94) abnormal = true;
        if (req.temperatureCelsius() != null && (req.temperatureCelsius().compareTo(new BigDecimal("38.0")) >= 0 || req.temperatureCelsius().compareTo(new BigDecimal("35.5")) <= 0)) abnormal = true;
        if (req.heartRate() != null && (req.heartRate() > 110 || req.heartRate() < 50)) abnormal = true;
        if (req.bloodPressureSystolic() != null && (req.bloodPressureSystolic() > 160 || req.bloodPressureSystolic() < 90)) abnormal = true;

        IpdVitalSign vital = IpdVitalSign.builder()
                .admission(admission)
                .recordedAt(req.recordedAt() != null ? req.recordedAt() : LocalDateTime.now())
                .recordedBy(currentUsername)
                .temperatureCelsius(req.temperatureCelsius())
                .heartRate(req.heartRate())
                .respiratoryRate(req.respiratoryRate())
                .bloodPressureSystolic(req.bloodPressureSystolic())
                .bloodPressureDiastolic(req.bloodPressureDiastolic())
                .oxygenSaturation(req.oxygenSaturation())
                .bloodGlucoseMgDl(req.bloodGlucoseMgDl())
                .consciousnessGcs(req.consciousnessGcs())
                .painScore(req.painScore())
                .intakeFluidMl(req.intakeFluidMl())
                .outputUrineMl(req.outputUrineMl())
                .drainOutputMl(req.drainOutputMl())
                .notes(req.notes())
                .isAbnormal(abnormal)
                .build();

        vital = vitalSignRepository.save(vital);
        return mapVitalToResponse(vital);
    }

    @Transactional(readOnly = true)
    public List<VitalSignResponse> getVitals(Long admissionId) {
        return vitalSignRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId)
                .stream().map(this::mapVitalToResponse).collect(Collectors.toList());
    }

    // =========================================================================
    // MEDICATION ADMINISTRATION RECORD (MAR)
    // =========================================================================
    @Transactional
    public MedicationAdminResponse scheduleMedication(Long admissionId, ScheduleMedicationRequest req, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        IpdMedicationAdmin mar = IpdMedicationAdmin.builder()
                .admission(admission)
                .medicationName(req.medicationName().trim())
                .dosage(req.dosage().trim())
                .route(req.route() != null ? req.route() : MedicationRoute.ORAL)
                .frequency(req.frequency() != null ? req.frequency() : "BID")
                .scheduledTime(req.scheduledTime() != null ? req.scheduledTime() : LocalDateTime.now().plusHours(1))
                .status(AdminStatus.SCHEDULED)
                .prescribedBy(currentUsername)
                .instructions(req.instructions())
                .build();

        mar = medicationAdminRepository.save(mar);
        return mapMarToResponse(mar);
    }

    @Transactional
    public MedicationAdminResponse recordAdministration(Long adminId, AdministerMedicationRequest req, String currentUsername) {
        IpdMedicationAdmin mar = medicationAdminRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("MAR record not found: " + adminId));

        mar.setStatus(req.status());
        mar.setAdministeredTime(LocalDateTime.now());
        mar.setAdministeredBy(currentUsername);
        mar.setNotes(req.notes());

        mar = medicationAdminRepository.save(mar);
        return mapMarToResponse(mar);
    }

    @Transactional(readOnly = true)
    public List<MedicationAdminResponse> getMar(Long admissionId) {
        return medicationAdminRepository.findByAdmissionIdOrderByScheduledTimeDesc(admissionId)
                .stream().map(this::mapMarToResponse).collect(Collectors.toList());
    }

    // =========================================================================
    // INPATIENT CHARGES & FOLIO
    // =========================================================================
    @Transactional
    public ChargeResponse addCharge(Long admissionId, AddChargeRequest req, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        int qty = req.quantity() != null && req.quantity() > 0 ? req.quantity() : 1;
        BigDecimal unitPrice = req.unitPrice() != null ? req.unitPrice() : BigDecimal.ZERO;
        BigDecimal totalAmount = unitPrice.multiply(BigDecimal.valueOf(qty));

        IpdCharge charge = IpdCharge.builder()
                .admission(admission)
                .chargeType(req.chargeType() != null ? req.chargeType() : ChargeType.OTHER)
                .itemDescription(req.itemDescription().trim())
                .quantity(qty)
                .unitPrice(unitPrice)
                .totalAmount(totalAmount)
                .chargeDate(LocalDateTime.now())
                .billedBy(currentUsername)
                .isPaid(false)
                .build();

        charge = chargeRepository.save(charge);

        if (req.chargeType() != ChargeType.DEPOSIT) {
            admission.setTotalCharges(admission.getTotalCharges().add(totalAmount));
            admissionRepository.save(admission);
        }

        return mapChargeToResponse(charge);
    }

    @Transactional(readOnly = true)
    public List<ChargeResponse> getCharges(Long admissionId) {
        return chargeRepository.findByAdmissionIdOrderByChargeDateDesc(admissionId)
                .stream().map(this::mapChargeToResponse).collect(Collectors.toList());
    }

    // =========================================================================
    // DISCHARGE & SUMMARY
    // =========================================================================
    @Transactional
    public DischargeSummaryResponse createOrUpdateDischargeSummary(Long admissionId, DischargeSummaryRequest req, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        IpdDischargeSummary summary = dischargeSummaryRepository.findByAdmissionId(admissionId)
                .orElse(IpdDischargeSummary.builder().admission(admission).build());

        summary.setDischargeType(req.dischargeType() != null ? req.dischargeType() : DischargeType.ROUTINE);
        summary.setDischargedAt(req.dischargedAt() != null ? req.dischargedAt() : LocalDateTime.now());
        summary.setHospitalCourse(req.hospitalCourse());
        summary.setFinalDiagnosis(req.finalDiagnosis());
        summary.setSecondaryDiagnosis(req.secondaryDiagnosis());
        summary.setProceduresPerformed(req.proceduresPerformed());
        summary.setDischargeCondition(req.dischargeCondition());
        summary.setDischargeMedications(req.dischargeMedications());
        summary.setDietaryAdvice(req.dietaryAdvice());
        summary.setActivityRestrictions(req.activityRestrictions());
        summary.setFollowUpDate(req.followUpDate());
        summary.setFollowUpInstructions(req.followUpInstructions());
        summary.setEmergencyRedFlags(req.emergencyRedFlags());
        summary.setPreparedBy(currentUsername);

        summary = dischargeSummaryRepository.save(summary);

        // Update admission status
        if (admission.getStatus() != AdmissionStatus.DISCHARGED) {
            admission.setStatus(AdmissionStatus.PENDING_DISCHARGE);
            admissionRepository.save(admission);
        }

        return mapDischargeToResponse(summary);
    }

    @Transactional
    public AdmissionDetailResponse finalizeDischarge(Long admissionId, String currentUsername) {
        IpdAdmission admission = admissionRepository.findById(admissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Admission not found: " + admissionId));

        admission.setStatus(AdmissionStatus.DISCHARGED);
        admission.setDischargedAt(LocalDateTime.now());
        admissionRepository.save(admission);

        // Free bed and mark for cleaning
        IpdBed bed = admission.getBed();
        if (bed != null) {
            bed.setStatus(BedStatus.CLEANING);
            bed.setCurrentAdmission(null);
            bedRepository.save(bed);
        }

        log.info("Admission {} successfully marked DISCHARGED by {}", admission.getIpdNumber(), currentUsername);
        return getAdmissionDetail(admissionId);
    }

    // =========================================================================
    // MAPPERS
    // =========================================================================
    private WardResponse mapWardToResponse(IpdWard w, List<BedResponse> beds) {
        long occupied = beds.stream().filter(b -> b.status() == BedStatus.OCCUPIED).count();
        long vacant = beds.stream().filter(b -> b.status() == BedStatus.VACANT).count();
        long maintenance = beds.stream().filter(b -> b.status() == BedStatus.MAINTENANCE || b.status() == BedStatus.CLEANING).count();

        return new WardResponse(
                w.getId(),
                w.getWardCode(),
                w.getWardName(),
                w.getWardType(),
                w.getFloor(),
                w.getBuilding(),
                w.getTotalBeds(),
                occupied,
                vacant,
                maintenance,
                w.getChargePerDay(),
                w.getNurseInCharge(),
                w.getDescription(),
                w.getIsActive(),
                beds
        );
    }

    private BedResponse mapBedToResponse(IpdBed b) {
        String patientName = null;
        String ipdNumber = null;
        Long admissionId = null;

        if (b.getCurrentAdmission() != null) {
            admissionId = b.getCurrentAdmission().getId();
            ipdNumber = b.getCurrentAdmission().getIpdNumber();
            if (b.getCurrentAdmission().getPatient() != null) {
                patientName = b.getCurrentAdmission().getPatient().getFullName();
            }
        }

        return new BedResponse(
                b.getId(),
                b.getWard().getId(),
                b.getWard().getWardName(),
                b.getBedNumber(),
                b.getBedType(),
                b.getStatus(),
                b.getDailyRate(),
                b.getHasOxygen(),
                b.getHasVentilator(),
                b.getHasMonitor(),
                b.getNotes(),
                b.getIsActive(),
                patientName,
                ipdNumber,
                admissionId
        );
    }

    private AdmissionListResponse mapAdmissionToListResponse(IpdAdmission a) {
        String patientName = a.getPatient() != null ? a.getPatient().getFullName() : "Unknown";
        String patientCode = a.getPatient() != null ? a.getPatient().getMrn() : "";
        String gender = a.getPatient() != null && a.getPatient().getGender() != null ? a.getPatient().getGender().name() : "";
        Integer age = a.getPatient() != null ? a.getPatient().ageYears() : null;

        String wardName = a.getWard() != null ? a.getWard().getWardName() : "";
        String bedNumber = a.getBed() != null ? a.getBed().getBedNumber() : "";
        String doctorName = a.getAttendingDoctor() != null ? a.getAttendingDoctor().getFullName() : (a.getAdmittingDoctor() != null ? a.getAdmittingDoctor().getFullName() : "N/A");

        long lengthOfStayDays = 0;
        if (a.getAdmittedAt() != null) {
            LocalDateTime end = a.getDischargedAt() != null ? a.getDischargedAt() : LocalDateTime.now();
            lengthOfStayDays = ChronoUnit.DAYS.between(a.getAdmittedAt(), end);
            if (lengthOfStayDays == 0) lengthOfStayDays = 1;
        }

        BigDecimal netBalance = a.getTotalCharges().subtract(a.getTotalPaid());

        return new AdmissionListResponse(
                a.getId(),
                a.getIpdNumber(),
                a.getPatient() != null ? a.getPatient().getId() : null,
                patientName,
                patientCode,
                gender,
                age,
                a.getWard() != null ? a.getWard().getId() : null,
                wardName,
                a.getBed() != null ? a.getBed().getId() : null,
                bedNumber,
                doctorName,
                a.getAdmittedAt(),
                a.getDischargedAt(),
                a.getStatus(),
                a.getTriageCategory(),
                a.getAdmissionType(),
                a.getProvisionalDiagnosis(),
                a.getTotalCharges(),
                a.getTotalPaid(),
                netBalance,
                lengthOfStayDays
        );
    }

    private AdmissionDetailResponse mapAdmissionToDetailResponse(
            IpdAdmission a,
            List<BedTransferResponse> transfers,
            List<ClinicalNoteResponse> notes,
            List<VitalSignResponse> vitals,
            List<MedicationAdminResponse> mars,
            List<ChargeResponse> charges,
            DischargeSummaryResponse discharge
    ) {
        String patientName = a.getPatient() != null ? a.getPatient().getFullName() : "Unknown";
        String patientCode = a.getPatient() != null ? a.getPatient().getMrn() : "";
        String gender = a.getPatient() != null && a.getPatient().getGender() != null ? a.getPatient().getGender().name() : "";
        Integer age = a.getPatient() != null ? a.getPatient().ageYears() : null;
        String phone = a.getPatient() != null ? a.getPatient().getPhone() : "";
        String bloodGroup = a.getPatient() != null && a.getPatient().getBloodGroup() != null ? a.getPatient().getBloodGroup().name() : "";

        String wardName = a.getWard() != null ? a.getWard().getWardName() : "";
        String bedNumber = a.getBed() != null ? a.getBed().getBedNumber() : "";
        String admittingDoc = a.getAdmittingDoctor() != null ? a.getAdmittingDoctor().getFullName() : null;
        String attendingDoc = a.getAttendingDoctor() != null ? a.getAttendingDoctor().getFullName() : null;

        long lengthOfStayDays = 0;
        if (a.getAdmittedAt() != null) {
            LocalDateTime end = a.getDischargedAt() != null ? a.getDischargedAt() : LocalDateTime.now();
            lengthOfStayDays = ChronoUnit.DAYS.between(a.getAdmittedAt(), end);
            if (lengthOfStayDays == 0) lengthOfStayDays = 1;
        }

        BigDecimal netBalance = a.getTotalCharges().subtract(a.getTotalPaid());

        return new AdmissionDetailResponse(
                a.getId(),
                a.getIpdNumber(),
                a.getPatient() != null ? a.getPatient().getId() : null,
                patientName,
                patientCode,
                gender,
                age,
                phone,
                bloodGroup,
                a.getWard() != null ? a.getWard().getId() : null,
                wardName,
                a.getBed() != null ? a.getBed().getId() : null,
                bedNumber,
                admittingDoc,
                attendingDoc,
                a.getAdmittedAt(),
                a.getDischargedAt(),
                a.getStatus(),
                a.getTriageCategory(),
                a.getAdmissionType(),
                a.getProvisionalDiagnosis(),
                a.getChiefComplaints(),
                a.getEmergencyContactName(),
                a.getEmergencyContactPhone(),
                a.getEmergencyContactRelation(),
                a.getAdvanceDeposit(),
                a.getTotalCharges(),
                a.getTotalPaid(),
                netBalance,
                a.getInsuranceProvider(),
                a.getInsurancePolicyNumber(),
                a.getAdmissionNotes(),
                lengthOfStayDays,
                transfers,
                notes,
                vitals,
                mars,
                charges,
                discharge
        );
    }

    private BedTransferResponse mapTransferToResponse(IpdBedTransfer t) {
        return new BedTransferResponse(
                t.getId(),
                t.getFromWard() != null ? t.getFromWard().getWardName() : "",
                t.getFromBed() != null ? t.getFromBed().getBedNumber() : "",
                t.getToWard() != null ? t.getToWard().getWardName() : "",
                t.getToBed() != null ? t.getToBed().getBedNumber() : "",
                t.getTransferredAt(),
                t.getTransferReason(),
                t.getAuthorizedBy()
        );
    }

    private ClinicalNoteResponse mapNoteToResponse(IpdClinicalNote n) {
        return new ClinicalNoteResponse(
                n.getId(),
                n.getNoteType(),
                n.getRecordedAt(),
                n.getAuthorName(),
                n.getAuthorRole(),
                n.getSubjective(),
                n.getObjective(),
                n.getAssessment(),
                n.getPlan(),
                n.getGeneralNote(),
                n.getIsCritical()
        );
    }

    private VitalSignResponse mapVitalToResponse(IpdVitalSign v) {
        return new VitalSignResponse(
                v.getId(),
                v.getRecordedAt(),
                v.getRecordedBy(),
                v.getTemperatureCelsius(),
                v.getHeartRate(),
                v.getRespiratoryRate(),
                v.getBloodPressureSystolic(),
                v.getBloodPressureDiastolic(),
                v.getOxygenSaturation(),
                v.getBloodGlucoseMgDl(),
                v.getConsciousnessGcs(),
                v.getPainScore(),
                v.getIntakeFluidMl(),
                v.getOutputUrineMl(),
                v.getDrainOutputMl(),
                v.getNotes(),
                v.getIsAbnormal()
        );
    }

    private MedicationAdminResponse mapMarToResponse(IpdMedicationAdmin m) {
        return new MedicationAdminResponse(
                m.getId(),
                m.getMedicationName(),
                m.getDosage(),
                m.getRoute(),
                m.getFrequency(),
                m.getScheduledTime(),
                m.getAdministeredTime(),
                m.getStatus(),
                m.getAdministeredBy(),
                m.getPrescribedBy(),
                m.getNotes(),
                m.getInstructions()
        );
    }

    private ChargeResponse mapChargeToResponse(IpdCharge c) {
        return new ChargeResponse(
                c.getId(),
                c.getChargeType(),
                c.getItemDescription(),
                c.getQuantity(),
                c.getUnitPrice(),
                c.getTotalAmount(),
                c.getChargeDate(),
                c.getBilledBy(),
                c.getIsPaid()
        );
    }

    private DischargeSummaryResponse mapDischargeToResponse(IpdDischargeSummary d) {
        return new DischargeSummaryResponse(
                d.getId(),
                d.getAdmission().getId(),
                d.getDischargeType(),
                d.getDischargedAt(),
                d.getHospitalCourse(),
                d.getFinalDiagnosis(),
                d.getSecondaryDiagnosis(),
                d.getProceduresPerformed(),
                d.getDischargeCondition(),
                d.getDischargeMedications(),
                d.getDietaryAdvice(),
                d.getActivityRestrictions(),
                d.getFollowUpDate(),
                d.getFollowUpInstructions(),
                d.getEmergencyRedFlags(),
                d.getPreparedBy()
        );
    }
}
