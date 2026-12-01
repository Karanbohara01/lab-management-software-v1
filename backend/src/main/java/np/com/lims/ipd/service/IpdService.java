package np.com.lims.ipd.service;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.ipd.dto.IpdDtos.*;
import np.com.lims.ipd.entity.*;
import np.com.lims.ipd.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class IpdService {

    private static final Logger log = LoggerFactory.getLogger(IpdService.class);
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
    private final SmsAutomationTriggerService smsTriggerService;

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
                      SmsAutomationTriggerService smsTriggerService) {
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
        this.smsTriggerService = smsTriggerService;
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
                admissionRepository.countByStatus("ADMITTED"));
    }

    // ---------------------------------------------------------------- wards
    @Transactional(readOnly = true)
    public List<WardResponse> getWards() {
        return wardRepository.findByIsActiveTrueOrderByNameAsc().stream().map(this::toWardResponse).collect(Collectors.toList());
    }

    public WardResponse createWard(WardRequest req) {
        IpdWard w = new IpdWard();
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

    // ----------------------------------------------------------------- beds
    @Transactional(readOnly = true)
    public List<BedResponse> getBeds(Long wardId) {
        List<IpdBed> beds = wardId == null
                ? bedRepository.findByIsActiveTrueOrderByBedNumberAsc()
                : bedRepository.findByWardIdAndIsActiveTrueOrderByBedNumberAsc(wardId);
        return beds.stream().map(this::toBedResponse).collect(Collectors.toList());
    }

    public BedResponse createBed(BedRequest req) {
        IpdWard ward = wardRepository.findById(req.wardId())
                .orElseThrow(() -> ApiException.notFound("Ward", req.wardId()));
        IpdBed bed = new IpdBed();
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
        IpdBed bed = bedRepository.findById(bedId).orElseThrow(() -> ApiException.notFound("Bed", bedId));
        if ("OCCUPIED".equals(bed.getStatus()) && !"OCCUPIED".equals(status)) {
            throw ApiException.invalidTransition("Bed is occupied; discharge or transfer the patient first.");
        }
        bed.setStatus(status);
        return toBedResponse(bedRepository.save(bed));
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
        IpdBed bed = bedRepository.findById(req.bedId()).orElseThrow(() -> ApiException.notFound("Bed", req.bedId()));
        if (!"VACANT".equals(bed.getStatus())) {
            throw ApiException.conflict("Bed " + bed.getBedNumber() + " is not vacant.");
        }
        IpdWard ward = wardRepository.findById(req.wardId()).orElseThrow(() -> ApiException.notFound("Ward", req.wardId()));

        int year = Year.now().getValue();
        String admNo = sequenceService.nextOrCreateFormatted("IPD_ADMISSION_" + year, "IPD-" + year + "-%05d");

        IpdAdmission a = new IpdAdmission();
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
        a.setStatus("ADMITTED");
        a.setAllergies(req.allergies());
        a.setDietOrder(req.dietOrder() != null && !req.dietOrder().isBlank() ? req.dietOrder() : "Regular Diet");
        a.setCodeStatus(req.codeStatus() != null && !req.codeStatus().isBlank() ? req.codeStatus() : "FULL_CODE");
        a.setInsuranceProvider(req.insuranceProvider());
        a.setInsurancePolicyNo(req.insurancePolicyNo());
        a.setCreditLimit(req.creditLimit() != null ? req.creditLimit() : BigDecimal.ZERO);
        a.setLastBedChargeDate(LocalDate.now());
        a.setNotes(req.notes());
        a = admissionRepository.save(a);

        bed.setStatus("OCCUPIED");
        bed.setCurrentAdmissionId(a.getId());
        bedRepository.save(bed);

        // Initial deposit receipt
        if (deposit.signum() > 0) {
            String rcpt = sequenceService.nextOrCreateFormatted("IPD_RECEIPT_" + year, "IPD-RCPT-" + year + "-%05d");
            IpdDeposit d = new IpdDeposit();
            d.setAdmissionId(a.getId());
            d.setReceiptNumber(rcpt);
            d.setAmount(deposit);
            d.setPaymentMethod("CASH");
            d.setReceivedBy("Admission Desk");
            d.setReceivedAt(Instant.now());
            d.setNotes("Initial admission advance deposit");
            depositRepository.save(d);
        }

        // Day-1 bed tariff
        if (bed.getDailyRate() != null && bed.getDailyRate().signum() > 0) {
            addChargeInternal(a, "BED_CHARGE", ward.getName() + " - Bed " + bed.getBedNumber() + " (Day 1)",
                    BigDecimal.ONE, bed.getDailyRate());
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
        if (!"ADMITTED".equals(a.getStatus())) {
            throw ApiException.invalidTransition("Only currently admitted patients can be transferred.");
        }
        IpdBed toBed = bedRepository.findById(req.toBedId()).orElseThrow(() -> ApiException.notFound("Bed", req.toBedId()));
        IpdWard toWard = wardRepository.findById(req.toWardId()).orElseThrow(() -> ApiException.notFound("Ward", req.toWardId()));
        if (!"VACANT".equals(toBed.getStatus())) {
            throw ApiException.conflict("Destination bed " + toBed.getBedNumber() + " is not vacant.");
        }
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
        t.setAdmission(a);
        t.setFromWard(fromWard);
        t.setFromBed(fromBed);
        t.setToWard(toWard);
        t.setToBed(toBed);
        t.setTransferReason(req.transferReason());
        t.setTransferredBy(req.transferredBy());
        t.setTransferredAt(Instant.now());
        transferRepository.save(t);
        return toAdmissionResponse(a);
    }

    // ------------------------------------------------------- clinical notes
    @Transactional(readOnly = true)
    public List<ClinicalNoteResponse> getNotes(Long admissionId) {
        return noteRepository.findByAdmissionIdOrderByRecordedAtDesc(admissionId).stream().map(this::toNoteResponse).collect(Collectors.toList());
    }

    public ClinicalNoteResponse addNote(Long admissionId, ClinicalNoteRequest req) {
        findAdmission(admissionId);
        IpdClinicalNote n = new IpdClinicalNote();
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
        findAdmission(admissionId);
        IpdVitalSign v = new IpdVitalSign();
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
        findAdmission(admissionId);
        IpdMedicationAdmin m = new IpdMedicationAdmin();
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
        IpdMedicationAdmin m = medicationRepository.findById(medId).orElseThrow(() -> ApiException.notFound("Medication record", medId));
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
        IpdCharge c = chargeRepository.findById(chargeId).orElseThrow(() -> ApiException.notFound("Charge", chargeId));
        if (Boolean.TRUE.equals(c.getIsVoided())) {
            return toChargeResponse(c);
        }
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
            if (!"ADMITTED".equals(target.getStatus())) {
                throw ApiException.invalidTransition("Cannot bill to IPD admission " + target.getAdmissionNumber() + " because patient is already discharged.");
            }
        } else if (patientId != null) {
            target = admissionRepository.findByPatientIdOrderByAdmissionDateDesc(patientId).stream()
                    .filter(adm -> "ADMITTED".equals(adm.getStatus()))
                    .findFirst()
                    .orElse(null);
        }
        if (target == null) {
            return Optional.empty();
        }
        addChargeInternal(target, chargeType, description, BigDecimal.ONE, amount);
        return Optional.of(target.getId());
    }

    private IpdCharge addChargeInternal(IpdAdmission a, String type, String description, BigDecimal qty, BigDecimal unit) {
        IpdCharge c = new IpdCharge();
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
        int year = Year.now().getValue();
        String rcpt = sequenceService.nextOrCreateFormatted("IPD_RECEIPT_" + year, "IPD-RCPT-" + year + "-%05d");

        IpdDeposit d = new IpdDeposit();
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
        smsTriggerService.ipdDepositReceived(a, d);
        return toDepositResponse(d);
    }

    /** Applies optional discount, records settlement payment receipt, marks charges billed, and issues final IPD bill number. */
    public AdmissionResponse settleBill(Long admissionId, SettleBillRequest req) {
        IpdAdmission a = findAdmission(admissionId);
        int year = Year.now().getValue();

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
        findAdmission(admissionId);
        IpdHandover h = new IpdHandover();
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
    @Scheduled(cron = "0 5 0 * * *")
    public void scheduledMidnightBedCharges() {
        DailyBillingRunResponse run = postDailyBedCharges();
        if (run.postedCount() > 0) {
            log.info("Midnight IPD bed tariff run posted {} bed charges totaling {}", run.postedCount(), run.totalAmountPosted());
        }
    }

    /** Idempotent per admission per calendar day — safe to invoke manually or via midnight cron. */
    public DailyBillingRunResponse postDailyBedCharges() {
        LocalDate today = LocalDate.now();
        List<IpdAdmission> active = admissionRepository.findByStatus("ADMITTED");
        int count = 0;
        BigDecimal total = BigDecimal.ZERO;
        for (IpdAdmission a : active) {
            if (today.equals(a.getLastBedChargeDate())) {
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
        IpdDischargeSummary d = dischargeRepository.findByAdmissionId(admissionId).orElseGet(() -> {
            IpdDischargeSummary n = new IpdDischargeSummary();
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
        return toDischargeResponse(dischargeRepository.save(d));
    }

    public AdmissionResponse finalizeDischarge(Long admissionId) {
        IpdAdmission a = findAdmission(admissionId);
        IpdDischargeSummary d = dischargeRepository.findByAdmissionId(admissionId)
                .orElseThrow(() -> ApiException.badRequest("Save a discharge summary before discharging the patient."));
        if ("DISCHARGED".equals(a.getStatus())) {
            return toAdmissionResponse(a);
        }
        a.setStatus("DISCHARGED");
        a.setDischargeDate(Instant.now());
        a.setDischargeType(d.getDischargeType());
        admissionRepository.save(a);
        IpdBed bed = a.getBed();
        if (bed != null) {
            bed.setStatus("CLEANING_MAINTENANCE");
            bed.setCurrentAdmissionId(null);
            bedRepository.save(bed);
        }
        smsTriggerService.ipdDischarged(a);
        return toAdmissionResponse(a);
    }

    // -------------------------------------------------------------- helpers
    private IpdAdmission findAdmission(Long id) {
        return admissionRepository.findById(id).orElseThrow(() -> ApiException.notFound("IPD admission", id));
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
                ? admissionRepository.findById(b.getCurrentAdmissionId()).orElse(null) : null;
        return new BedResponse(b.getId(), b.getWard().getId(), b.getWard().getName(), b.getBedNumber(),
                b.getRoomNumber(), b.getBedType(), b.getDailyRate(), b.getStatus(), b.getCurrentAdmissionId(),
                a != null ? a.getPatientName() : null, a != null ? a.getPatientMrn() : null,
                a != null ? a.getPatientAgeGender() : null, a != null ? a.getAttendingDoctorName() : null,
                a != null ? a.getAdmissionDate() : null);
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
