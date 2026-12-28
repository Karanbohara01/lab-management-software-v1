package np.com.lims.opd.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.appointment.AppointmentRepository;
import np.com.lims.billing.InvoiceService;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.appointment.entity.Appointment;
import np.com.lims.appointment.entity.AppointmentStatus;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.model.Priority;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.service.EncounterService;
import np.com.lims.ipd.dto.IpdDtos;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.opd.dto.OpdDtos.*;
import np.com.lims.opd.entity.OpdConsultation;
import np.com.lims.opd.entity.OpdOrderLink;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.entity.OpdVital;
import np.com.lims.opd.repository.OpdConsultationRepository;
import np.com.lims.opd.repository.OpdOrderLinkRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.opd.repository.OpdVitalRepository;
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

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Outpatient front desk, triage and consultation flow.
 *
 * <p>Numbering: the daily queue token and the visit number both come from
 * {@link SequenceService}, which takes a row lock per organization and sequence name. The
 * earlier {@code MAX(token_number) + 1} read-then-write handed two receptionists registering at
 * the same moment the same token, so two patients were called for one slot. The token sequence
 * is keyed by calendar day ({@code OPD_TOKEN:yyyyMMdd}) so it restarts at 1 every morning; the
 * visit number is keyed by year ({@code OPD_VISIT:yyyy}) so it is unique for the whole year and
 * can be quoted on lab, radiology and pharmacy orders without ambiguity.
 *
 * <p>"Today" is {@link AppClock#today()}, never the JVM default zone: the container runs in UTC
 * and a 02:00 Kathmandu registration must take a token for the Nepali date, not yesterday's.
 *
 * <p>Every state change — registration, triage, consultation, each downstream order, the IPD
 * referral and closing the visit — is written to the audit trail under module {@code OPD} so a
 * dispute about who ordered what, or when a patient was called, can be answered from the log.
 */
@Service
@Transactional
public class OpdService {

    private static final String MODULE = "OPD";
    private static final String VISIT_ENTITY = "OpdVisit";

    private final OpdVisitRepository visitRepository;
    private final OpdVitalRepository vitalRepository;
    private final OpdConsultationRepository consultationRepository;
    private final OpdOrderLinkRepository orderLinkRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final AppointmentRepository appointmentRepository;
    private final LabOrderService labOrderService;
    private final RadiologyService radiologyService;
    private final PharmacyPrescriptionService pharmacyPrescriptionService;
    private final IpdService ipdService;
    private final EncounterService encounterService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    @Autowired(required = false)
    private InvoiceService invoiceService;

    @Autowired(required = false)
    private OpdProcedureService opdProcedureService;

    public OpdService(
            OpdVisitRepository visitRepository,
            OpdVitalRepository vitalRepository,
            OpdConsultationRepository consultationRepository,
            OpdOrderLinkRepository orderLinkRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            AppointmentRepository appointmentRepository,
            LabOrderService labOrderService,
            RadiologyService radiologyService,
            PharmacyPrescriptionService pharmacyPrescriptionService,
            IpdService ipdService,
            EncounterService encounterService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.visitRepository = visitRepository;
        this.vitalRepository = vitalRepository;
        this.consultationRepository = consultationRepository;
        this.orderLinkRepository = orderLinkRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.appointmentRepository = appointmentRepository;
        this.labOrderService = labOrderService;
        this.radiologyService = radiologyService;
        this.pharmacyPrescriptionService = pharmacyPrescriptionService;
        this.ipdService = ipdService;
        this.encounterService = encounterService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    @Transactional(readOnly = true)
    public OpdStatsResponse getStats(LocalDate date) {
        LocalDate target = date != null ? date : appClock.today();
        List<OpdVisit> visits = visitRepository.findByVisitDate(target);

        long total = visits.stream().filter(v -> !"CANCELLED".equals(v.getStatus())).count();
        long waiting = visits.stream().filter(v -> "WAITING".equals(v.getStatus())).count();
        long vitalsDone = visits.stream().filter(v -> "VITALS_DONE".equals(v.getStatus())).count();
        long inConsult = visits.stream().filter(v -> "IN_CONSULTATION".equals(v.getStatus())).count();
        long completed = visits.stream().filter(v -> "COMPLETED".equals(v.getStatus())).count();
        long admitted = visits.stream().filter(v -> "ADMITTED_TO_IPD".equals(v.getStatus())).count();
        long emergency = visits.stream()
                .filter(v -> !"CANCELLED".equals(v.getStatus()) && !"COMPLETED".equals(v.getStatus()))
                .filter(v -> "EMERGENCY".equals(v.getTriagePriority()) || "URGENT".equals(v.getTriagePriority()))
                .count();

        BigDecimal collected = visits.stream()
                .filter(v -> !"CANCELLED".equals(v.getStatus()))
                .map(OpdVisit::getPaidAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal pending = visits.stream()
                .filter(v -> !"CANCELLED".equals(v.getStatus()))
                .map(v -> v.getNetFee().subtract(v.getPaidAmount()).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new OpdStatsResponse(total, waiting, vitalsDone, inConsult, completed, admitted, emergency, collected, pending);
    }

    @Transactional(readOnly = true)
    public Page<OpdVisitResponse> listVisits(
            LocalDate visitDate,
            String status,
            Long doctorId,
            String triagePriority,
            String search,
            Pageable pageable) {
        Page<OpdVisit> page = visitRepository.searchVisits(visitDate, status, doctorId, triagePriority, search, pageable);
        Map<Long, OpdVitalResponse> latestVitals = loadLatestVitals(page.getContent().stream().map(OpdVisit::getId).toList());
        return page.map(v -> toVisitResponse(v, latestVitals.get(v.getId())));
    }

    @Transactional(readOnly = true)
    public List<OpdVisitResponse> getQueue(LocalDate date) {
        LocalDate target = date != null ? date : appClock.today();
        List<OpdVisit> queue = visitRepository.findTodayQueue(target);
        Map<Long, OpdVitalResponse> latestVitals = loadLatestVitals(queue.stream().map(OpdVisit::getId).toList());
        return queue.stream().map(v -> toVisitResponse(v, latestVitals.get(v.getId()))).toList();
    }

    @Transactional(readOnly = true)
    public List<OpdVisitResponse> getByPatient(Long patientId) {
        List<OpdVisit> visits = visitRepository.findByPatientIdOrderByVisitDateDescIdDesc(patientId);
        Map<Long, OpdVitalResponse> latestVitals = loadLatestVitals(visits.stream().map(OpdVisit::getId).toList());
        return visits.stream().map(v -> toVisitResponse(v, latestVitals.get(v.getId()))).toList();
    }

    @Transactional(readOnly = true)
    public OpdVisitDetailResponse getVisitDetail(Long id) {
        OpdVisit visit = requireVisit(id);
        List<OpdVitalResponse> vitals = vitalRepository.findByVisitIdOrderByRecordedAtDesc(id)
                .stream().map(this::toVitalResponse).toList();
        OpdConsultationResponse consult = consultationRepository.findByVisitId(id)
                .map(this::toConsultationResponse)
                .orElse(null);
        List<OpdOrderLinkResponse> links = orderLinkRepository.findByVisitIdOrderByOrderedAtDesc(id)
                .stream().map(this::toOrderLinkResponse).toList();
        return new OpdVisitDetailResponse(
                toVisitResponse(visit, vitals.isEmpty() ? null : vitals.get(0)),
                vitals,
                consult,
                links
        );
    }

    public OpdVisitResponse createVisit(CreateVisitRequest req) {
        // The sequence is scoped by tenant; without a tenant it would silently fall back to a
        // shared global counter, so fail loudly here before any number is consumed.
        TenantContext.require();
        LocalDate today = appClock.today();
        Instant now = appClock.instant();

        // Both numbers are taken inside this transaction (SequenceService is MANDATORY), so a
        // registration that fails validation below rolls the counters back with it.
        int nextToken = (int) sequenceService.nextOrCreate("OPD_TOKEN:" + today.format(DateTimeFormatter.BASIC_ISO_DATE));
        String tokenDisplay = String.format("OPD-%03d", nextToken);
        String year = String.valueOf(today.getYear());
        String visitNumber = sequenceService.nextOrCreateFormatted("OPD_VISIT:" + year, "OPD-" + year + "-%06d");

        OpdVisit visit = new OpdVisit();
        visit.setVisitNumber(visitNumber);
        visit.setTokenNumber(nextToken);
        visit.setTokenDisplay(tokenDisplay);
        visit.setVisitDate(today);
        visit.setCheckedInAt(now);

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            visit.setPatientId(p.getId());
            visit.setPatientName(p.getFullName());
            visit.setPatientMrn(p.getMrn());
            visit.setPatientPhone(p.getPhone());
            visit.setPatientAgeGender(formatAgeGender(p, today));
        } else {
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
            visit.setDoctorNmc(doc.getNmcNumber());
            visit.setDepartmentName(req.departmentName() != null && !req.departmentName().isBlank()
                    ? req.departmentName().trim()
                    : (doc.getSpecialization() != null && !doc.getSpecialization().isBlank() ? doc.getSpecialization() : "General Medicine"));
        } else {
            if (req.doctorName() == null || req.doctorName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Consulting doctor is required");
            }
            visit.setDoctorName(req.doctorName().trim());
            visit.setDoctorNmc(req.doctorNmc());
            visit.setDepartmentName(req.departmentName() != null && !req.departmentName().isBlank()
                    ? req.departmentName().trim() : "General Medicine");
        }

        visit.setRoomNumber(req.roomNumber() != null && !req.roomNumber().isBlank() ? req.roomNumber().trim() : "OPD-101");
        visit.setAppointmentId(req.appointmentId());
        visit.setVisitType(req.visitType() != null && !req.visitType().isBlank() ? req.visitType() : "NEW");
        visit.setTriagePriority(req.triagePriority() != null && !req.triagePriority().isBlank() ? req.triagePriority() : "ROUTINE");
        visit.setStatus("WAITING");
        visit.setChiefComplaint(req.chiefComplaint());
        visit.setNotes(req.notes());

        BigDecimal fee = req.consultationFee() != null ? req.consultationFee() : new BigDecimal("500.00");
        BigDecimal discount = req.discountAmount() != null ? req.discountAmount() : BigDecimal.ZERO;
        BigDecimal net = fee.subtract(discount).max(BigDecimal.ZERO);
        visit.setConsultationFee(fee);
        visit.setDiscountAmount(discount);
        visit.setNetFee(net);

        if (Boolean.TRUE.equals(req.collectPaymentNow()) && net.compareTo(BigDecimal.ZERO) > 0) {
            visit.setPaidAmount(net);
            visit.setPaymentStatus("PAID");
            visit.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : "CASH");
            visit.setPaidAt(now);
        } else if (net.compareTo(BigDecimal.ZERO) == 0) {
            visit.setPaidAmount(BigDecimal.ZERO);
            visit.setPaymentStatus("PAID");
            visit.setPaidAt(now);
        } else {
            visit.setPaidAmount(BigDecimal.ZERO);
            visit.setPaymentStatus("UNPAID");
        }

        if (req.appointmentId() != null) {
            TenantGuard.owned(appointmentRepository.findById(req.appointmentId()), Appointment::getOrganizationId)
                    .ifPresent(appt -> {
                        if (appt.getStatus() == AppointmentStatus.SCHEDULED) {
                            appt.checkIn();
                            appointmentRepository.save(appt);
                        }
                    });
        }

        visit.setEncounterId(encounterService.openUnchecked(
                EncounterType.OPD, visit.getPatientId(), now, visit.getDoctorId(), null, null).getId());
        OpdVisit saved = visitRepository.save(visit);
        if (accountingBridgeService != null && saved.getPaidAmount() != null && saved.getPaidAmount().signum() > 0) {
            accountingBridgeService.onOpdFeeCollected(
                    saved.getId(), saved.getVisitNumber(), saved.getPatientName(),
                    saved.getPaidAmount(), saved.getPaymentMethod());
        }
        auditService.record(MODULE, "REGISTER", VISIT_ENTITY, saved.getId(),
                "Registered OPD visit " + saved.getVisitNumber() + " (token " + saved.getTokenDisplay() + ") for "
                        + saved.getPatientName() + " with " + saved.getDoctorName(),
                null, visitSnapshot(saved));
        return toVisitResponse(saved, null);
    }

    public OpdVisitResponse updateStatus(Long id, UpdateVisitStatusRequest req) {
        OpdVisit visit = requireVisit(id);
        Map<String, Object> before = visitSnapshot(visit);
        Instant now = appClock.instant();
        String nextStatus = req.status().trim().toUpperCase();
        visit.setStatus(nextStatus);
        if ("IN_CONSULTATION".equals(nextStatus) && visit.getCalledAt() == null) {
            visit.setCalledAt(now);
        } else if ("COMPLETED".equals(nextStatus)) {
            visit.setCompletedAt(now);
        }
        if (req.roomNumber() != null && !req.roomNumber().isBlank()) {
            visit.setRoomNumber(req.roomNumber().trim());
        }
        if (req.notes() != null) {
            visit.setNotes(req.notes());
        }
        OpdVisit saved = visitRepository.save(visit);
        if ("COMPLETED".equals(nextStatus) || "ADMITTED_TO_IPD".equals(nextStatus)) {
            encounterService.closeIfPresent(saved.getEncounterId(), now);
        } else if ("CANCELLED".equals(nextStatus)) {
            encounterService.cancelIfPresent(saved.getEncounterId());
        }
        // Closing the visit is the event clinicians and billing care about; every other status
        // move (called in, cancelled, ...) is still logged, under a generic action.
        String action = "COMPLETED".equals(nextStatus) ? "VISIT_CLOSE" : "STATUS_CHANGE";
        auditService.record(MODULE, action, VISIT_ENTITY, id,
                "OPD visit " + saved.getVisitNumber() + " " + before.get("status") + " -> " + nextStatus,
                before, visitSnapshot(saved));
        OpdVitalResponse latest = vitalRepository.findFirstByVisitIdOrderByRecordedAtDesc(id).map(this::toVitalResponse).orElse(null);
        return toVisitResponse(saved, latest);
    }

    public OpdVisitResponse collectFee(Long id, CollectFeeRequest req) {
        OpdVisit visit = requireVisit(id);
        Map<String, Object> before = visitSnapshot(visit);
        BigDecimal prevPaid = visit.getPaidAmount() != null ? visit.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal totalPaid = prevPaid.add(req.amount());
        if (totalPaid.compareTo(visit.getNetFee()) > 0) {
            totalPaid = visit.getNetFee();
        }
        BigDecimal collected = totalPaid.subtract(prevPaid);
        visit.setPaidAmount(totalPaid);
        visit.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : "CASH");
        visit.setPaidAt(appClock.instant());
        if (totalPaid.compareTo(visit.getNetFee()) >= 0) {
            visit.setPaymentStatus("PAID");
        } else if (totalPaid.compareTo(BigDecimal.ZERO) > 0) {
            visit.setPaymentStatus("PARTIAL");
        }
        OpdVisit saved = visitRepository.save(visit);
        if (collected.signum() > 0) {
            if (saved.getInvoiceId() != null && invoiceService != null) {
                try {
                    invoiceService.recordPayment(saved.getInvoiceId(), new BillingDtos.PaymentRequest(
                            collected, mapPaymentMethod(saved.getPaymentMethod()),
                            saved.getVisitNumber(), "OPD consultation fee payment"));
                } catch (Exception ignored) {
                    // invoice may already reflect payment
                }
            } else if (accountingBridgeService != null) {
                accountingBridgeService.onOpdFeeCollected(
                        saved.getId(), saved.getVisitNumber(), saved.getPatientName(),
                        collected, saved.getPaymentMethod());
            }
        }
        auditService.record(MODULE, "FEE_COLLECT", VISIT_ENTITY, id,
                "Collected " + req.amount() + " (" + saved.getPaymentMethod() + ") on OPD visit " + saved.getVisitNumber()
                        + "; paid " + saved.getPaidAmount() + " of " + saved.getNetFee(),
                before, visitSnapshot(saved));
        OpdVitalResponse latest = vitalRepository.findFirstByVisitIdOrderByRecordedAtDesc(id).map(this::toVitalResponse).orElse(null);
        return toVisitResponse(saved, latest);
    }

    /**
     * Issues an official gap-free Nepal IRD Tax Invoice for an OPD visit into the statutory Sales
     * Book, reversing any prior standalone OPD_FEE GL receipt so revenue and cash are never double-counted.
     */
    public OpdVisitResponse issueInvoice(Long id) {
        if (invoiceService == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Billing invoice service is unavailable");
        }
        OpdVisit visit = requireVisit(id);
        OpdVitalResponse latest = vitalRepository.findFirstByVisitIdOrderByRecordedAtDesc(id).map(this::toVitalResponse).orElse(null);
        if (visit.getInvoiceId() != null) {
            return toVisitResponse(visit, latest);
        }
        if (visit.getPatientId() == null) {
            throw ApiException.badRequest("Link a registered patient to this OPD visit before issuing an official IRD invoice.");
        }
        if (visit.getConsultationFee() == null || visit.getConsultationFee().signum() <= 0) {
            throw ApiException.badRequest("Consultation fee must be greater than zero to issue an IRD invoice.");
        }
        Patient patient = TenantGuard.owned(patientRepository.findById(visit.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", visit.getPatientId()));

        if (accountingBridgeService != null) {
            accountingBridgeService.reverseOpdFeeJournals(visit.getId(), visit.getVisitNumber());
        }

        String lineName = "OPD Consultation — " + visit.getDoctorName()
                + (visit.getDepartmentName() != null && !visit.getDepartmentName().isBlank()
                        ? " (" + visit.getDepartmentName() + ")" : "");
        if (lineName.length() > 160) lineName = lineName.substring(0, 160);
        Invoice.LineInput line = new Invoice.LineInput("OPD-CONSULT", lineName, visit.getConsultationFee(), 1, BigDecimal.ZERO);
        DiscountType discType = visit.getDiscountAmount() != null && visit.getDiscountAmount().signum() > 0
                ? DiscountType.AMOUNT : DiscountType.NONE;
        BigDecimal discVal = visit.getDiscountAmount() != null ? visit.getDiscountAmount() : BigDecimal.ZERO;

        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient, "OPD", visit.getVisitNumber(), List.of(line),
                discType, discVal, null, null, null,
                visit.getPaidAmount(), mapPaymentMethod(visit.getPaymentMethod()), visit.getEncounterId());

        visit.setInvoiceId(invoice.getId());
        visit.setInvoiceNumber(invoice.getInvoiceNumber());
        OpdVisit saved = visitRepository.save(visit);
        auditService.record(MODULE, "ISSUE_INVOICE", VISIT_ENTITY, id,
                "Issued official IRD invoice " + invoice.getInvoiceNumber() + " for OPD visit " + saved.getVisitNumber(),
                null, visitSnapshot(saved));
        return toVisitResponse(saved, latest);
    }

    private static PaymentMethod mapPaymentMethod(String raw) {
        if (raw == null || raw.isBlank()) return PaymentMethod.CASH;
        return switch (raw.trim().toUpperCase()) {
            case "CARD" -> PaymentMethod.CARD;
            case "BANK_TRANSFER", "BANK", "IPS" -> PaymentMethod.BANK_TRANSFER;
            case "CHEQUE" -> PaymentMethod.CHEQUE;
            case "DIGITAL_WALLET", "ESEWA", "KHALTI", "FONEPAY", "QR" -> PaymentMethod.DIGITAL_WALLET;
            default -> PaymentMethod.CASH;
        };
    }

    public OpdVitalResponse recordVitals(Long visitId, RecordVitalsRequest req) {
        OpdVisit visit = requireVisit(visitId);
        Map<String, Object> before = visitSnapshot(visit);

        OpdVital vital = new OpdVital();
        vital.setVisitId(visitId);
        vital.setBpSystolic(req.bpSystolic());
        vital.setBpDiastolic(req.bpDiastolic());
        vital.setPulseBpm(req.pulseBpm());
        vital.setTemperatureC(req.temperatureC());
        vital.setSpo2Percent(req.spo2Percent());
        vital.setRespiratoryRate(req.respiratoryRate());
        vital.setWeightKg(req.weightKg());
        vital.setHeightCm(req.heightCm());
        if (req.weightKg() != null && req.heightCm() != null && req.heightCm().compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal heightM = req.heightCm().divide(new BigDecimal("100"), 4, RoundingMode.HALF_UP);
            BigDecimal bmi = req.weightKg().divide(heightM.multiply(heightM), 1, RoundingMode.HALF_UP);
            vital.setBmi(bmi);
        }
        vital.setBloodSugarMgdl(req.bloodSugarMgdl());
        vital.setPainScore(req.painScore());
        vital.setAllergies(req.allergies());
        vital.setTriageNotes(req.triageNotes());
        vital.setRecordedBy(req.recordedBy() != null && !req.recordedBy().isBlank()
                ? req.recordedBy()
                : (CurrentUser.username() != null ? CurrentUser.username() : "Triage Nurse"));
        vital.setRecordedAt(appClock.instant());

        if (req.triagePriority() != null && !req.triagePriority().isBlank()) {
            visit.setTriagePriority(req.triagePriority().trim().toUpperCase());
        }
        if ("WAITING".equals(visit.getStatus())) {
            visit.setStatus("VITALS_DONE");
        }
        visitRepository.save(visit);
        OpdVital savedVital = vitalRepository.save(vital);
        OpdVitalResponse response = toVitalResponse(savedVital);
        auditService.record(MODULE, "TRIAGE", VISIT_ENTITY, visitId,
                "Triage vitals recorded on OPD visit " + visit.getVisitNumber() + " by " + savedVital.getRecordedBy()
                        + "; priority " + visit.getTriagePriority(),
                before, response);
        return response;
    }

    public OpdConsultationResponse saveConsultation(Long visitId, SaveConsultationRequest req) {
        OpdVisit visit = requireVisit(visitId);
        Map<String, Object> visitBefore = visitSnapshot(visit);
        Instant now = appClock.instant();
        OpdConsultation consult = consultationRepository.findByVisitId(visitId).orElseGet(() -> {
            OpdConsultation c = new OpdConsultation();
            c.setVisitId(visitId);
            return c;
        });
        OpdConsultationResponse consultBefore = consult.getId() == null ? null : toConsultationResponse(consult);

        consult.setChiefComplaint(req.chiefComplaint());
        consult.setHistoryOfPresentIllness(req.historyOfPresentIllness());
        consult.setPastMedicalHistory(req.pastMedicalHistory());
        consult.setPhysicalExamination(req.physicalExamination());
        consult.setProvisionalDiagnosis(req.provisionalDiagnosis());
        consult.setFinalDiagnosis(req.finalDiagnosis());
        consult.setIcd10Code(req.icd10Code());
        consult.setClinicalPlan(req.clinicalPlan());
        consult.setDietAndLifestyleAdvice(req.dietAndLifestyleAdvice());
        consult.setFollowUpDate(req.followUpDate());
        consult.setFollowUpNotes(req.followUpNotes());
        consult.setReferredToDepartment(req.referredToDepartment());
        consult.setDoctorId(visit.getDoctorId());
        consult.setDoctorName(visit.getDoctorName());
        consult.setDoctorNmc(visit.getDoctorNmc());
        consult.setSignedAt(now);

        if (req.chiefComplaint() != null && !req.chiefComplaint().isBlank()) {
            visit.setChiefComplaint(req.chiefComplaint());
        }
        if (req.followUpDate() != null) {
            visit.setFollowUpDate(req.followUpDate());
        }
        boolean closing = Boolean.TRUE.equals(req.completeVisit());
        if (closing) {
            visit.setStatus("COMPLETED");
            visit.setCompletedAt(now);
        } else if ("WAITING".equals(visit.getStatus()) || "VITALS_DONE".equals(visit.getStatus())) {
            visit.setStatus("IN_CONSULTATION");
            if (visit.getCalledAt() == null) {
                visit.setCalledAt(now);
            }
        }
        visitRepository.save(visit);
        if (closing) {
            encounterService.closeIfPresent(visit.getEncounterId(), now);
        }
        OpdConsultationResponse response = toConsultationResponse(consultationRepository.save(consult));
        auditService.record(MODULE, "CONSULT_SAVE", VISIT_ENTITY, visitId,
                (consultBefore == null ? "Consultation signed" : "Consultation updated") + " on OPD visit "
                        + visit.getVisitNumber() + " by " + visit.getDoctorName()
                        + (response.finalDiagnosis() != null && !response.finalDiagnosis().isBlank()
                                ? "; diagnosis: " + response.finalDiagnosis() : ""),
                consultBefore, response);
        if (closing) {
            auditService.record(MODULE, "VISIT_CLOSE", VISIT_ENTITY, visitId,
                    "OPD visit " + visit.getVisitNumber() + " completed by " + visit.getDoctorName(),
                    visitBefore, visitSnapshot(visit));
        }
        return response;
    }

    public OpdOrderLinkResponse orderLabTests(Long visitId, CreateOpdLabOrderRequest req) {
        OpdVisit visit = requireVisit(visitId);
        if (visit.getPatientId() == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "Walk-in patient is not linked to a Master Patient Record (MRN). Register or link patient first before placing a Lab Order.");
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
                        : ("OPD Visit " + visit.getVisitNumber() + (visit.getChiefComplaint() != null ? " - " + visit.getChiefComplaint() : "")),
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
        String summary = created.items().stream().map(OrderDtos.ItemResponse::testName)
                .collect(Collectors.joining(", "));
        OpdOrderLinkResponse link = saveOrderLink(visitId, "LAB", created.id(), created.orderNumber(), summary, visit.getDoctorName());
        auditService.record(MODULE, "ORDER_LAB", VISIT_ENTITY, visitId,
                "Lab order " + created.orderNumber() + " placed from OPD visit " + visit.getVisitNumber() + ": " + summary,
                null, link);
        return link;
    }

    public OpdOrderLinkResponse orderRadiology(Long visitId, CreateOpdRadiologyOrderRequest req) {
        OpdVisit visit = requireVisit(visitId);
        List<RadiologyDtos.OrderItemRequest> radItems = req.items().stream()
                .map(i -> new RadiologyDtos.OrderItemRequest(i.procedureId(), i.procedureCode(), i.procedureName(), i.modalityCode(), i.price()))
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
                        ? req.clinicalIndication() : visit.getChiefComplaint(),
                req.urgency() != null ? req.urgency() : visit.getTriagePriority(),
                false,
                null,
                null,
                req.notes() != null ? req.notes() : ("Requested from OPD " + visit.getVisitNumber()),
                radItems,
                false,
                null
        );

        RadiologyDtos.OrderResponse created = radiologyService.createOrderForEncounter(radReq, visit.getEncounterId());
        String summary = req.items().stream().map(RadiologyItemInput::procedureName)
                .collect(Collectors.joining(", "));
        OpdOrderLinkResponse link = saveOrderLink(visitId, "RADIOLOGY", created.id(), created.orderNumber(), summary, visit.getDoctorName());
        auditService.record(MODULE, "ORDER_RADIOLOGY", VISIT_ENTITY, visitId,
                "Radiology order " + created.orderNumber() + " placed from OPD visit " + visit.getVisitNumber() + ": " + summary,
                null, link);
        return link;
    }

    public OpdOrderLinkResponse orderProcedures(Long visitId, CreateOpdProcedureOrderRequest req) {
        OpdVisit visit = requireVisit(visitId);
        if (opdProcedureService == null) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "OPD Procedure service is unavailable");
        }
        List<String> names = new java.util.ArrayList<>();
        String firstRef = null;
        Long firstId = null;
        for (ProcedureOrderItemInput item : req.items()) {
            var created = opdProcedureService.createOrder(new np.com.lims.opd.dto.OpdProcedureDtos.CreateProcedureOrderRequest(
                    visit.getId(),
                    visit.getPatientId(),
                    visit.getPatientName(),
                    visit.getPatientMrn(),
                    visit.getPatientPhone(),
                    item.procedureId(),
                    item.procedureName(),
                    item.category(),
                    visit.getDepartmentName(),
                    visit.getDoctorId(),
                    visit.getDoctorName(),
                    null,
                    item.quantity() != null && item.quantity() > 0 ? item.quantity() : 1,
                    item.unitPrice(),
                    BigDecimal.ZERO,
                    false,
                    null,
                    req.clinicalNotes() != null && !req.clinicalNotes().isBlank()
                            ? req.clinicalNotes() : ("Ordered from OPD " + visit.getVisitNumber())
            ));
            if (firstId == null) {
                firstId = created.id();
                firstRef = created.orderNumber();
            }
            names.add(created.procedureName());
        }
        String summary = String.join(", ", names);
        OpdOrderLinkResponse link = saveOrderLink(visitId, "PROCEDURE", firstId, firstRef, summary, visit.getDoctorName());
        auditService.record(MODULE, "ORDER_PROCEDURE", VISIT_ENTITY, visitId,
                "Minor procedure(s) ordered from OPD visit " + visit.getVisitNumber() + ": " + summary,
                null, link);
        return link;
    }

    public OpdOrderLinkResponse createPrescription(Long visitId, CreateOpdPrescriptionRequest req) {
        OpdVisit visit = requireVisit(visitId);
        OpdConsultation consult = consultationRepository.findByVisitId(visitId).orElse(null);

        String diagnosis = req.diagnosis();
        if ((diagnosis == null || diagnosis.isBlank()) && consult != null) {
            diagnosis = consult.getFinalDiagnosis() != null && !consult.getFinalDiagnosis().isBlank()
                    ? consult.getFinalDiagnosis()
                    : consult.getProvisionalDiagnosis();
        }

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
                visit.getDoctorNmc(),
                visit.getDepartmentName(),
                diagnosis,
                req.validUntil(),
                req.notes() != null ? req.notes() : ("OPD Consultation " + visit.getVisitNumber()),
                rxItems
        );

        PharmacyDtos.PrescriptionDto created = pharmacyPrescriptionService.createPrescriptionForEncounter(rxReq, visit.getEncounterId());
        String summary = created.items().stream()
                .map(it -> it.itemName() + " (" + it.dosage() + ")")
                .collect(Collectors.joining(", "));
        OpdOrderLinkResponse link = saveOrderLink(visitId, "PHARMACY_RX", created.id(), created.prescriptionNumber(), summary, visit.getDoctorName());
        auditService.record(MODULE, "ORDER_PHARMACY", VISIT_ENTITY, visitId,
                "Prescription " + created.prescriptionNumber() + " issued from OPD visit " + visit.getVisitNumber() + ": " + summary,
                null, link);
        return link;
    }

    public OpdOrderLinkResponse admitToIpd(Long visitId, AdmitFromOpdRequest req) {
        OpdVisit visit = requireVisit(visitId);
        Map<String, Object> before = visitSnapshot(visit);
        OpdVital latestVital = vitalRepository.findFirstByVisitIdOrderByRecordedAtDesc(visitId).orElse(null);

        String vitalSummary = null;
        if (latestVital != null) {
            vitalSummary = String.format("BP %s/%s, HR %s, SpO2 %s%%, Temp %sC",
                    latestVital.getBpSystolic() != null ? latestVital.getBpSystolic() : "--",
                    latestVital.getBpDiastolic() != null ? latestVital.getBpDiastolic() : "--",
                    latestVital.getPulseBpm() != null ? latestVital.getPulseBpm() : "--",
                    latestVital.getSpo2Percent() != null ? latestVital.getSpo2Percent() : "--",
                    latestVital.getTemperatureC() != null ? latestVital.getTemperatureC() : "--");
        }

        IpdDtos.AdmissionCreateRequest ipdReq = new IpdDtos.AdmissionCreateRequest(
                visit.getPatientId(),
                visit.getPatientName(),
                visit.getPatientMrn(),
                visit.getPatientPhone(),
                visit.getPatientAgeGender(),
                req.emergencyContactName(),
                req.emergencyContactPhone(),
                req.relationship(),
                visit.getDoctorId(),
                visit.getDoctorName(),
                null,
                visit.getDepartmentName(),
                req.admittingDiagnosis(),
                vitalSummary,
                req.triageLevel() != null ? req.triageLevel() : ("EMERGENCY".equals(visit.getTriagePriority()) ? "CRITICAL" : visit.getTriagePriority()),
                req.wardId(),
                req.bedId(),
                req.initialDepositAmount(),
                latestVital != null ? latestVital.getAllergies() : null,
                req.dietOrder(),
                "FULL_CODE",
                null,
                null,
                null,
                req.notes() != null ? req.notes() : ("Admitted directly from OPD " + visit.getVisitNumber())
        );

        IpdDtos.AdmissionResponse adm = ipdService.admit(ipdReq);
        visit.setStatus("ADMITTED_TO_IPD");
        visit.setLinkedIpdAdmissionId(adm.id());
        visit.setCompletedAt(appClock.instant());
        OpdVisit saved = visitRepository.save(visit);
        encounterService.closeIfPresent(saved.getEncounterId(), saved.getCompletedAt());

        String summary = adm.wardName() + " - Bed " + adm.bedNumber() + " (" + req.admittingDiagnosis() + ")";
        OpdOrderLinkResponse link = saveOrderLink(visitId, "IPD_ADMISSION", adm.id(), adm.admissionNumber(), summary, visit.getDoctorName());
        auditService.record(MODULE, "ADMIT_REFERRAL", VISIT_ENTITY, visitId,
                "OPD visit " + saved.getVisitNumber() + " admitted to IPD as " + adm.admissionNumber() + ": " + summary,
                before, visitSnapshot(saved));
        return link;
    }

    // ---- helpers -------------------------------------------------------

    private OpdVisit requireVisit(Long id) {
        return TenantGuard.owned(visitRepository.findById(id), OpdVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OPD Visit", id));
    }

    private OpdOrderLinkResponse saveOrderLink(Long visitId, String orderType, Long targetId, String targetRef, String summary, String doctorName) {
        OpdOrderLink link = new OpdOrderLink();
        link.setVisitId(visitId);
        link.setOrderType(orderType);
        link.setTargetId(targetId);
        link.setTargetReference(targetRef);
        link.setSummary(summary != null && summary.length() > 490 ? summary.substring(0, 490) : summary);
        link.setOrderedBy(doctorName != null ? doctorName : CurrentUser.username());
        link.setOrderedAt(appClock.instant());
        return toOrderLinkResponse(orderLinkRepository.save(link));
    }

    /**
     * The workflow-relevant slice of a visit for audit before/after snapshots. A map rather than
     * the full response so the log stays small and never carries free-text notes or the clinical
     * complaint; {@link LinkedHashMap} because {@code Map.of} rejects the nulls these fields hold
     * early in the visit.
     */
    private static Map<String, Object> visitSnapshot(OpdVisit v) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("visitNumber", v.getVisitNumber());
        snap.put("tokenDisplay", v.getTokenDisplay());
        snap.put("status", v.getStatus());
        snap.put("triagePriority", v.getTriagePriority());
        snap.put("doctorName", v.getDoctorName());
        snap.put("roomNumber", v.getRoomNumber());
        snap.put("paymentStatus", v.getPaymentStatus());
        snap.put("paidAmount", v.getPaidAmount());
        snap.put("netFee", v.getNetFee());
        snap.put("calledAt", v.getCalledAt());
        snap.put("completedAt", v.getCompletedAt());
        snap.put("linkedIpdAdmissionId", v.getLinkedIpdAdmissionId());
        return snap;
    }

    private Map<Long, OpdVitalResponse> loadLatestVitals(List<Long> visitIds) {
        Map<Long, OpdVitalResponse> map = new HashMap<>();
        if (visitIds.isEmpty()) return map;
        List<OpdVital> all = vitalRepository.findByVisitIdInOrderByRecordedAtDesc(visitIds);
        for (OpdVital v : all) {
            map.putIfAbsent(v.getVisitId(), toVitalResponse(v));
        }
        return map;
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

    private OpdVisitResponse toVisitResponse(OpdVisit v, OpdVitalResponse latestVital) {
        return new OpdVisitResponse(
                v.getId(), v.getVisitNumber(), v.getTokenNumber(), v.getTokenDisplay(), v.getVisitDate(),
                v.getPatientId(), v.getPatientName(), v.getPatientMrn(), v.getPatientPhone(), v.getPatientAgeGender(),
                v.getDoctorId(), v.getDoctorName(), v.getDoctorNmc(), v.getDepartmentName(), v.getRoomNumber(),
                v.getAppointmentId(), v.getVisitType(), v.getTriagePriority(), v.getStatus(), v.getChiefComplaint(),
                v.getConsultationFee(), v.getDiscountAmount(), v.getNetFee(), v.getPaidAmount(), v.getPaymentStatus(),
                v.getPaymentMethod(), v.getPaidAt(), v.getCheckedInAt(), v.getCalledAt(), v.getCompletedAt(),
                v.getFollowUpDate(), v.getLinkedIpdAdmissionId(), v.getInvoiceId(), v.getInvoiceNumber(), v.getNotes(), latestVital
        );
    }

    private OpdVitalResponse toVitalResponse(OpdVital v) {
        return new OpdVitalResponse(
                v.getId(), v.getVisitId(), v.getBpSystolic(), v.getBpDiastolic(), v.getPulseBpm(),
                v.getTemperatureC(), v.getSpo2Percent(), v.getRespiratoryRate(), v.getWeightKg(),
                v.getHeightCm(), v.getBmi(), v.getBloodSugarMgdl(), v.getPainScore(),
                v.getAllergies(), v.getTriageNotes(), v.getRecordedBy(), v.getRecordedAt()
        );
    }

    private OpdConsultationResponse toConsultationResponse(OpdConsultation c) {
        return new OpdConsultationResponse(
                c.getId(), c.getVisitId(), c.getChiefComplaint(), c.getHistoryOfPresentIllness(),
                c.getPastMedicalHistory(), c.getPhysicalExamination(), c.getProvisionalDiagnosis(),
                c.getFinalDiagnosis(), c.getIcd10Code(), c.getClinicalPlan(), c.getDietAndLifestyleAdvice(),
                c.getFollowUpDate(), c.getFollowUpNotes(), c.getReferredToDepartment(),
                c.getDoctorId(), c.getDoctorName(), c.getDoctorNmc(), c.getSignedAt()
        );
    }

    private OpdOrderLinkResponse toOrderLinkResponse(OpdOrderLink l) {
        return new OpdOrderLinkResponse(
                l.getId(), l.getVisitId(), l.getOrderType(), l.getTargetId(),
                l.getTargetReference(), l.getSummary(), l.getOrderedBy(), l.getOrderedAt()
        );
    }
}
