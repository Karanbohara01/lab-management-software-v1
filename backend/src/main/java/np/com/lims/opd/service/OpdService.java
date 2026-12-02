package np.com.lims.opd.service;

import np.com.lims.appointment.AppointmentRepository;
import np.com.lims.appointment.entity.Appointment;
import np.com.lims.appointment.entity.AppointmentStatus;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.model.Priority;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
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
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class OpdService {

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
            IpdService ipdService) {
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
    }

    @Transactional(readOnly = true)
    public OpdStatsResponse getStats(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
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
        LocalDate target = date != null ? date : LocalDate.now();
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
        TenantContext.require();
        LocalDate today = LocalDate.now();
        int nextToken = visitRepository.findMaxTokenForDate(today) + 1;
        String tokenDisplay = String.format("OPD-%03d", nextToken);
        String visitNumber = String.format("OPD-%s-%03d", today.format(DateTimeFormatter.BASIC_ISO_DATE), nextToken);

        OpdVisit visit = new OpdVisit();
        visit.setVisitNumber(visitNumber);
        visit.setTokenNumber(nextToken);
        visit.setTokenDisplay(tokenDisplay);
        visit.setVisitDate(today);
        visit.setCheckedInAt(Instant.now());

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            visit.setPatientId(p.getId());
            visit.setPatientName(p.getFullName());
            visit.setPatientMrn(p.getMrn());
            visit.setPatientPhone(p.getPhone());
            visit.setPatientAgeGender(formatAgeGender(p));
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
            visit.setPaidAt(Instant.now());
        } else if (net.compareTo(BigDecimal.ZERO) == 0) {
            visit.setPaidAmount(BigDecimal.ZERO);
            visit.setPaymentStatus("PAID");
            visit.setPaidAt(Instant.now());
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

        return toVisitResponse(visitRepository.save(visit), null);
    }

    public OpdVisitResponse updateStatus(Long id, UpdateVisitStatusRequest req) {
        OpdVisit visit = requireVisit(id);
        String nextStatus = req.status().trim().toUpperCase();
        visit.setStatus(nextStatus);
        if ("IN_CONSULTATION".equals(nextStatus) && visit.getCalledAt() == null) {
            visit.setCalledAt(Instant.now());
        } else if ("COMPLETED".equals(nextStatus)) {
            visit.setCompletedAt(Instant.now());
        }
        if (req.roomNumber() != null && !req.roomNumber().isBlank()) {
            visit.setRoomNumber(req.roomNumber().trim());
        }
        if (req.notes() != null) {
            visit.setNotes(req.notes());
        }
        OpdVisit saved = visitRepository.save(visit);
        OpdVitalResponse latest = vitalRepository.findFirstByVisitIdOrderByRecordedAtDesc(id).map(this::toVitalResponse).orElse(null);
        return toVisitResponse(saved, latest);
    }

    public OpdVisitResponse collectFee(Long id, CollectFeeRequest req) {
        OpdVisit visit = requireVisit(id);
        BigDecimal totalPaid = visit.getPaidAmount().add(req.amount());
        if (totalPaid.compareTo(visit.getNetFee()) > 0) {
            totalPaid = visit.getNetFee();
        }
        visit.setPaidAmount(totalPaid);
        visit.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : "CASH");
        visit.setPaidAt(Instant.now());
        if (totalPaid.compareTo(visit.getNetFee()) >= 0) {
            visit.setPaymentStatus("PAID");
        } else if (totalPaid.compareTo(BigDecimal.ZERO) > 0) {
            visit.setPaymentStatus("PARTIAL");
        }
        OpdVisit saved = visitRepository.save(visit);
        OpdVitalResponse latest = vitalRepository.findFirstByVisitIdOrderByRecordedAtDesc(id).map(this::toVitalResponse).orElse(null);
        return toVisitResponse(saved, latest);
    }

    public OpdVitalResponse recordVitals(Long visitId, RecordVitalsRequest req) {
        OpdVisit visit = requireVisit(visitId);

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
        vital.setRecordedAt(Instant.now());

        if (req.triagePriority() != null && !req.triagePriority().isBlank()) {
            visit.setTriagePriority(req.triagePriority().trim().toUpperCase());
        }
        if ("WAITING".equals(visit.getStatus())) {
            visit.setStatus("VITALS_DONE");
        }
        visitRepository.save(visit);
        return toVitalResponse(vitalRepository.save(vital));
    }

    public OpdConsultationResponse saveConsultation(Long visitId, SaveConsultationRequest req) {
        OpdVisit visit = requireVisit(visitId);
        OpdConsultation consult = consultationRepository.findByVisitId(visitId).orElseGet(() -> {
            OpdConsultation c = new OpdConsultation();
            c.setVisitId(visitId);
            return c;
        });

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
        consult.setSignedAt(Instant.now());

        if (req.chiefComplaint() != null && !req.chiefComplaint().isBlank()) {
            visit.setChiefComplaint(req.chiefComplaint());
        }
        if (req.followUpDate() != null) {
            visit.setFollowUpDate(req.followUpDate());
        }
        if (Boolean.TRUE.equals(req.completeVisit())) {
            visit.setStatus("COMPLETED");
            visit.setCompletedAt(Instant.now());
        } else if ("WAITING".equals(visit.getStatus()) || "VITALS_DONE".equals(visit.getStatus())) {
            visit.setStatus("IN_CONSULTATION");
            if (visit.getCalledAt() == null) {
                visit.setCalledAt(Instant.now());
            }
        }
        visitRepository.save(visit);
        return toConsultationResponse(consultationRepository.save(consult));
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

        OrderDtos.Detail created = labOrderService.create(orderReq);
        String summary = created.items().stream().map(OrderDtos.ItemResponse::testName)
                .collect(java.util.stream.Collectors.joining(", "));
        return saveOrderLink(visitId, "LAB", created.id(), created.orderNumber(), summary, visit.getDoctorName());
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

        RadiologyDtos.OrderResponse created = radiologyService.createOrder(radReq);
        String summary = req.items().stream().map(RadiologyItemInput::procedureName)
                .collect(java.util.stream.Collectors.joining(", "));
        return saveOrderLink(visitId, "RADIOLOGY", created.id(), created.orderNumber(), summary, visit.getDoctorName());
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

        PharmacyDtos.PrescriptionDto created = pharmacyPrescriptionService.createPrescription(rxReq);
        String summary = created.items().stream()
                .map(it -> it.itemName() + " (" + it.dosage() + ")")
                .collect(java.util.stream.Collectors.joining(", "));
        return saveOrderLink(visitId, "PHARMACY_RX", created.id(), created.prescriptionNumber(), summary, visit.getDoctorName());
    }

    public OpdOrderLinkResponse admitToIpd(Long visitId, AdmitFromOpdRequest req) {
        OpdVisit visit = requireVisit(visitId);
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
        visit.setCompletedAt(Instant.now());
        visitRepository.save(visit);

        String summary = adm.wardName() + " - Bed " + adm.bedNumber() + " (" + req.admittingDiagnosis() + ")";
        return saveOrderLink(visitId, "IPD_ADMISSION", adm.id(), adm.admissionNumber(), summary, visit.getDoctorName());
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
        link.setOrderedAt(Instant.now());
        return toOrderLinkResponse(orderLinkRepository.save(link));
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

    private OpdVisitResponse toVisitResponse(OpdVisit v, OpdVitalResponse latestVital) {
        return new OpdVisitResponse(
                v.getId(), v.getVisitNumber(), v.getTokenNumber(), v.getTokenDisplay(), v.getVisitDate(),
                v.getPatientId(), v.getPatientName(), v.getPatientMrn(), v.getPatientPhone(), v.getPatientAgeGender(),
                v.getDoctorId(), v.getDoctorName(), v.getDoctorNmc(), v.getDepartmentName(), v.getRoomNumber(),
                v.getAppointmentId(), v.getVisitType(), v.getTriagePriority(), v.getStatus(), v.getChiefComplaint(),
                v.getConsultationFee(), v.getDiscountAmount(), v.getNetFee(), v.getPaidAmount(), v.getPaymentStatus(),
                v.getPaymentMethod(), v.getPaidAt(), v.getCheckedInAt(), v.getCalledAt(), v.getCompletedAt(),
                v.getFollowUpDate(), v.getLinkedIpdAdmissionId(), v.getNotes(), latestVital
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
