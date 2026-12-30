package np.com.lims.appointment;

import np.com.lims.appointment.dto.AppointmentDtos.Detail;
import np.com.lims.appointment.dto.AppointmentDtos.ItemRequest;
import np.com.lims.appointment.dto.AppointmentDtos.ListItem;
import np.com.lims.appointment.dto.AppointmentDtos.SaveRequest;
import np.com.lims.appointment.dto.AppointmentDtos.Summary;
import np.com.lims.appointment.entity.Appointment;
import np.com.lims.appointment.entity.AppointmentStatus;
import np.com.lims.branch.BranchRepository;
import np.com.lims.branch.entity.Branch;
import np.com.lims.catalog.LabTestService;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.notification.NotificationService;
import np.com.lims.notification.entity.Notification;
import np.com.lims.opd.dto.OpdDtos;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.opd.service.OpdService;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.physiotherapy.entity.PhysioVisit;
import np.com.lims.physiotherapy.repository.PhysioVisitRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class AppointmentService {

    private static final String MODULE = "APPOINTMENT";
    private static final String APPOINTMENT_SEQUENCE = "APPOINTMENT_NUMBER";
    private static final java.util.Set<String> SORTABLE = java.util.Set.of(
            "scheduledAt", "appointmentNumber", "status", "createdAt"
    );

    private final AppointmentRepository appointmentRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final BranchRepository branchRepository;
    private final LabOrderRepository labOrderRepository;
    private final LabTestService labTestService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final NotificationService notificationService;
    private final SmsAutomationTriggerService smsAutomationTriggerService;
    private final PhysioVisitRepository physioVisitRepository;
    private final DentalVisitRepository dentalVisitRepository;
    private final DermVisitRepository dermVisitRepository;
    private final OpdVisitRepository opdVisitRepository;
    private final OpdService opdService;

    public AppointmentService(AppointmentRepository appointmentRepository,
                              PatientRepository patientRepository,
                              DoctorRepository doctorRepository,
                              BranchRepository branchRepository,
                              LabOrderRepository labOrderRepository,
                              LabTestService labTestService,
                              SequenceService sequenceService,
                              AuditService auditService,
                              NotificationService notificationService,
                              SmsAutomationTriggerService smsAutomationTriggerService,
                              PhysioVisitRepository physioVisitRepository,
                              DentalVisitRepository dentalVisitRepository,
                              DermVisitRepository dermVisitRepository,
                              OpdVisitRepository opdVisitRepository,
                              OpdService opdService) {
        this.appointmentRepository = appointmentRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.branchRepository = branchRepository;
        this.labOrderRepository = labOrderRepository;
        this.labTestService = labTestService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.notificationService = notificationService;
        this.smsAutomationTriggerService = smsAutomationTriggerService;
        this.physioVisitRepository = physioVisitRepository;
        this.dentalVisitRepository = dentalVisitRepository;
        this.dermVisitRepository = dermVisitRepository;
        this.opdVisitRepository = opdVisitRepository;
        this.opdService = opdService;
    }

    @Transactional(readOnly = true)
    public Page<ListItem> search(Long patientId, AppointmentStatus status, Long branchId, Long requestedDoctorId,
                                 Instant scheduledFrom, Instant scheduledTo, String query, Pageable pageable) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        Long scopedDoctor = CurrentUser.doctorId();
        Long effectiveDoctorId = scopedDoctor != null ? scopedDoctor : requestedDoctorId;
        return appointmentRepository.search(patientId, status, effectiveBranchId, effectiveDoctorId, scheduledFrom,
                scheduledTo, normalized, np.com.lims.common.api.SortGuard.apply(pageable, SORTABLE)).map(ListItem::from);
    }

    @Transactional(readOnly = true)
    public Summary summary(Long branchId, Long requestedDoctorId) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        Long scopedDoctor = CurrentUser.doctorId();
        Long effectiveDoctorId = scopedDoctor != null ? scopedDoctor : requestedDoctorId;
        java.time.ZoneId zone = java.time.ZoneId.systemDefault();
        java.time.LocalDate today = java.time.LocalDate.now(zone);
        Instant todayStart = today.atStartOfDay(zone).toInstant();
        Instant tomorrowStart = today.plusDays(1).atStartOfDay(zone).toInstant();
        Instant dayAfterStart = today.plusDays(2).atStartOfDay(zone).toInstant();
        Instant monthStart = today.withDayOfMonth(1).atStartOfDay(zone).toInstant();
        Instant nextMonthStart = today.withDayOfMonth(1).plusMonths(1).atStartOfDay(zone).toInstant();
        List<Object[]> rows = appointmentRepository.summarize(
                effectiveBranchId, effectiveDoctorId, todayStart, tomorrowStart, dayAfterStart, monthStart, nextMonthStart);
        if (rows.isEmpty() || rows.get(0) == null) {
            return new Summary(0, 0, 0, 0, 0, 0, 0, 0, 0);
        }
        Object[] r = rows.get(0);
        return new Summary(
                asLong(r[0]), asLong(r[1]), asLong(r[2]), asLong(r[3]),
                asLong(r[4]), asLong(r[5]), asLong(r[6]), asLong(r[7]), asLong(r[8]));
    }

    private static long asLong(Object val) {
        return val instanceof Number n ? n.longValue() : 0L;
    }

    @Transactional(readOnly = true)
    public List<ListItem> forPatient(Long patientId) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return appointmentRepository.findByPatientIdOrderByScheduledAtDesc(patientId)
                .stream()
                .filter(a -> effectiveBranchId == null || a.getBranch() == null
                        || effectiveBranchId.equals(a.getBranch().getId()))
                .map(ListItem::from).toList();
    }

    @Transactional(readOnly = true)
    public Detail get(Long id) {
        Appointment a = guardDoctorScope(load(id));
        return toEnrichedDetail(a);
    }

    @Transactional
    public Detail create(SaveRequest request) {
        Patient patient = patientRepository.findWithDoctorById(request.patientId())
                .orElseThrow(() -> ApiException.notFound("Patient", request.patientId()));
        if (!patient.isActive()) {
            throw ApiException.conflict("Patient " + patient.getMrn() + " is inactive");
        }
        Doctor doctor = resolveDoctor(request.referringDoctorId(), patient);
        Branch branch = resolveBranch(request.branchId());

        String number = sequenceService.nextFormatted(APPOINTMENT_SEQUENCE, "APT", 6);
        Appointment appointment = Appointment.open(number, patient, doctor, branch, request.scheduledAt(),
                trimToNull(request.reason()));
        applyItems(appointment, request.items());

        Appointment saved = appointmentRepository.save(appointment);
        auditService.record(MODULE, "CREATE", "Appointment", saved.getId(),
                "Booked appointment " + number + " for " + patient.getFullName(), null, Detail.from(saved));
        smsAutomationTriggerService.appointmentBooked(saved);
        return Detail.from(saved);
    }

    @Transactional
    public Detail update(Long id, SaveRequest request) {
        Appointment appointment = load(id);
        Detail before = Detail.from(appointment);

        Doctor doctor = resolveDoctor(request.referringDoctorId(), appointment.getPatient());
        Branch branch = resolveBranch(request.branchId());
        appointment.reschedule(doctor, branch, request.scheduledAt(), trimToNull(request.reason()));
        applyItems(appointment, request.items());

        auditService.record(MODULE, "UPDATE", "Appointment", id,
                "Rescheduled appointment " + appointment.getAppointmentNumber(), before, Detail.from(appointment));
        smsAutomationTriggerService.appointmentRescheduled(appointment);
        return Detail.from(appointment);
    }

    @Transactional
    public Detail checkIn(Long id) {
        Appointment appointment = load(id);
        appointment.checkIn();
        Map<String, Object> q = dispatchToDepartmentQueue(appointment, null);
        Detail detail = q != null
                ? Detail.from(appointment, (String) q.get("department"), (String) q.get("visitNumber"), (String) q.get("route"))
                : Detail.from(appointment);
        auditService.record(MODULE, "CHECK_IN", "Appointment", id,
                "Checked in " + appointment.getAppointmentNumber(), null, detail);
        return detail;
    }

    private Detail toEnrichedDetail(Appointment a) {
        String dept = resolveQueueDepartment(a, null);
        if (dept == null || a.getPatient() == null) {
            return Detail.from(a);
        }
        LocalDate today = LocalDate.now();
        LocalDate schedDate = a.getScheduledAt() != null
                ? a.getScheduledAt().atZone(java.time.ZoneId.systemDefault()).toLocalDate()
                : today;
        Long pid = a.getPatient().getId();
        return switch (dept) {
            case "PHYSIOTHERAPY" -> physioVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(pid)
                    .stream()
                    .filter(v -> (today.equals(v.getVisitDate()) || schedDate.equals(v.getVisitDate()))
                            && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                    .findFirst()
                    .map(v -> Detail.from(a, "PHYSIOTHERAPY", v.getVisitNumber(), "/app/physiotherapy"))
                    .orElseGet(() -> Detail.from(a));
            case "DENTAL" -> dentalVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(pid)
                    .stream()
                    .filter(v -> (today.equals(v.getVisitDate()) || schedDate.equals(v.getVisitDate()))
                            && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                    .findFirst()
                    .map(v -> Detail.from(a, "DENTAL", v.getVisitNumber(), "/app/dental"))
                    .orElseGet(() -> Detail.from(a));
            case "DERMATOLOGY" -> dermVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(pid)
                    .stream()
                    .filter(v -> (today.equals(v.getVisitDate()) || schedDate.equals(v.getVisitDate()))
                            && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                    .findFirst()
                    .map(v -> Detail.from(a, "DERMATOLOGY", v.getVisitNumber(), "/app/dermatology"))
                    .orElseGet(() -> Detail.from(a));
            case "OPD" -> opdVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(pid)
                    .stream()
                    .filter(v -> (today.equals(v.getVisitDate()) || schedDate.equals(v.getVisitDate()))
                            && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                    .findFirst()
                    .map(v -> Detail.from(a, "OPD", v.getVisitNumber(), "/app/opd"))
                    .orElseGet(() -> Detail.from(a));
            default -> Detail.from(a);
        };
    }

    /**
     * Dispatches a checked-in (or scheduled) appointment into the clinic's live department queue
     * (Physio Desk & Queue, Dental Desk, Dermatology Queue, or OPD Queue). Idempotent per patient+date.
     */
    @Transactional
    public Map<String, Object> sendToQueue(Long id, String requestedDepartment) {
        Appointment appointment = load(id);
        if (appointment.getStatus() == AppointmentStatus.SCHEDULED) {
            appointment.checkIn();
        }
        Map<String, Object> result = dispatchToDepartmentQueue(appointment, requestedDepartment);
        if (result == null) {
            throw ApiException.badRequest("No clinical queue module (Physiotherapy, Dental, Dermatology, or OPD) is enabled for this account.");
        }
        auditService.record(MODULE, "SEND_TO_QUEUE", "Appointment", id,
                "Dispatched " + appointment.getAppointmentNumber() + " to " + result.get("department") + " queue (" + result.get("visitNumber") + ")",
                null, result);
        return result;
    }

    private Map<String, Object> dispatchToDepartmentQueue(Appointment appointment, String requestedDepartment) {
        String dept = resolveQueueDepartment(appointment, requestedDepartment);
        if (dept == null) return null;

        Patient p = appointment.getPatient();
        Doctor d = appointment.getReferringDoctor();
        LocalDate today = LocalDate.now();
        Integer ageY = p.getDateOfBirth() != null ? Period.between(p.getDateOfBirth(), today).getYears() : null;
        String ageGender = (ageY != null ? ageY + "Y" : "") + (p.getGender() != null ? " / " + p.getGender() : "");
        String doctorName = d != null ? d.getFullName() : switch (dept) {
            case "PHYSIOTHERAPY" -> "Physiotherapist";
            case "DENTAL" -> "Dentist";
            case "DERMATOLOGY" -> "Dermatologist";
            default -> "OPD Doctor";
        };
        BigDecimal consultFee = (d != null && d.getConsultationFee() != null && d.getConsultationFee().signum() > 0)
                ? d.getConsultationFee()
                : switch (dept) {
                    case "PHYSIOTHERAPY" -> new BigDecimal("600.00");
                    case "DENTAL" -> new BigDecimal("500.00");
                    case "DERMATOLOGY" -> new BigDecimal("800.00");
                    default -> new BigDecimal("500.00");
                };
        String reason = appointment.getReason();

        return switch (dept) {
            case "PHYSIOTHERAPY" -> {
                PhysioVisit existing = physioVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(p.getId())
                        .stream()
                        .filter(v -> today.equals(v.getVisitDate()) && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                        .findFirst().orElse(null);
                if (existing != null) {
                    yield Map.of("department", "PHYSIOTHERAPY", "visitNumber", existing.getVisitNumber(), "route", "/app/physiotherapy", "alreadyQueued", true);
                }
                PhysioVisit v = new PhysioVisit();
                v.setVisitNumber("PHYS-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_VISIT")));
                v.setVisitDate(today);
                Integer maxToken = physioVisitRepository.findMaxTokenForDate(today);
                v.setTokenNumber((maxToken != null ? maxToken : 0) + 1);
                v.setPatientId(p.getId());
                v.setPatientName(p.getFullName());
                v.setPatientMrn(p.getMrn());
                v.setPatientPhone(p.getPhone());
                v.setPatientAgeGender(ageGender);
                v.setDoctorId(d != null ? d.getId() : null);
                v.setDoctorName(doctorName);
                v.setStatus("WAITING");
                v.setVisitType("NEW_CONSULTATION");
                v.setChiefComplaint(reason);
                v.setConsultationFee(consultFee);
                v.setDiscountAmount(BigDecimal.ZERO);
                v.setNetFee(consultFee);
                v.setPaidAmount(BigDecimal.ZERO);
                v.setPaymentStatus("UNPAID");
                physioVisitRepository.save(v);
                yield Map.of("department", "PHYSIOTHERAPY", "visitNumber", v.getVisitNumber(), "route", "/app/physiotherapy", "alreadyQueued", false);
            }
            case "DENTAL" -> {
                DentalVisit existing = dentalVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(p.getId())
                        .stream()
                        .filter(v -> today.equals(v.getVisitDate()) && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                        .findFirst().orElse(null);
                if (existing != null) {
                    yield Map.of("department", "DENTAL", "visitNumber", existing.getVisitNumber(), "route", "/app/dental", "alreadyQueued", true);
                }
                DentalVisit v = new DentalVisit();
                v.setVisitNumber("DENT-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("DENTAL_VISIT")));
                v.setVisitDate(today);
                v.setPatientId(p.getId());
                v.setPatientName(p.getFullName());
                v.setPatientMrn(p.getMrn());
                v.setPatientPhone(p.getPhone());
                v.setPatientAgeGender(ageGender);
                v.setDoctorId(d != null ? d.getId() : null);
                v.setDoctorName(doctorName);
                v.setStatus("CHECKED_IN");
                v.setVisitType("CONSULTATION");
                v.setChiefComplaint(reason);
                v.setConsultationFee(consultFee);
                v.setPaidAmount(BigDecimal.ZERO);
                v.setPaymentStatus("UNPAID");
                dentalVisitRepository.save(v);
                yield Map.of("department", "DENTAL", "visitNumber", v.getVisitNumber(), "route", "/app/dental", "alreadyQueued", false);
            }
            case "DERMATOLOGY" -> {
                DermVisit existing = dermVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(p.getId())
                        .stream()
                        .filter(v -> today.equals(v.getVisitDate()) && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                        .findFirst().orElse(null);
                if (existing != null) {
                    yield Map.of("department", "DERMATOLOGY", "visitNumber", existing.getVisitNumber(), "route", "/app/dermatology", "alreadyQueued", true);
                }
                DermVisit v = new DermVisit();
                v.setVisitNumber("DERM-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("DERM_VISIT")));
                v.setVisitDate(today);
                v.setPatientId(p.getId());
                v.setPatientName(p.getFullName());
                v.setPatientMrn(p.getMrn());
                v.setPatientPhone(p.getPhone());
                v.setPatientAgeGender(ageGender);
                v.setDoctorId(d != null ? d.getId() : null);
                v.setDoctorName(doctorName);
                v.setStatus("CHECKED_IN");
                v.setVisitType("CONSULTATION");
                v.setChiefComplaint(reason);
                v.setConsultationFee(consultFee);
                v.setPaidAmount(BigDecimal.ZERO);
                v.setPaymentStatus("UNPAID");
                dermVisitRepository.save(v);
                yield Map.of("department", "DERMATOLOGY", "visitNumber", v.getVisitNumber(), "route", "/app/dermatology", "alreadyQueued", false);
            }
            case "OPD" -> {
                var existing = opdVisitRepository.findByPatientIdOrderByVisitDateDescIdDesc(p.getId())
                        .stream()
                        .filter(v -> today.equals(v.getVisitDate()) && !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                        .findFirst().orElse(null);
                if (existing != null) {
                    yield Map.of("department", "OPD", "visitNumber", existing.getVisitNumber(), "route", "/app/opd", "alreadyQueued", true);
                }
                OpdDtos.OpdVisitResponse created = opdService.createVisit(new OpdDtos.CreateVisitRequest(
                        p.getId(),
                        p.getFullName(),
                        p.getMrn(),
                        p.getPhone(),
                        ageGender,
                        d != null ? d.getId() : null,
                        doctorName,
                        d != null ? d.getNmcNumber() : null,
                        d != null && StringUtils.hasText(d.getSpecialization()) ? d.getSpecialization() : "OPD",
                        null,
                        null,
                        "NEW",
                        "ROUTINE",
                        reason,
                        consultFee,
                        BigDecimal.ZERO,
                        false,
                        null,
                        "Checked in from " + appointment.getAppointmentNumber()
                ));
                yield Map.of("department", "OPD", "visitNumber", created.visitNumber(), "route", "/app/opd", "alreadyQueued", false);
            }
            default -> null;
        };
    }

    private String resolveQueueDepartment(Appointment appointment, String requestedDepartment) {
        if (StringUtils.hasText(requestedDepartment)) {
            String req = requestedDepartment.trim().toUpperCase();
            if (Set.of("PHYSIOTHERAPY", "DENTAL", "DERMATOLOGY", "OPD").contains(req)) {
                return req;
            }
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        Set<String> perms = auth == null ? Set.of() : auth.getAuthorities().stream()
                .map(a -> a.getAuthority())
                .collect(Collectors.toSet());
        boolean hasPhysio = perms.contains("PERM_PHYSIO_READ");
        boolean hasDental = perms.contains("PERM_DENTAL_READ");
        boolean hasDerm = perms.contains("PERM_DERMATOLOGY_READ");
        boolean hasOpd = perms.contains("PERM_OPD_READ");

        String hints = ((appointment.getReferringDoctor() != null && appointment.getReferringDoctor().getSpecialization() != null
                ? appointment.getReferringDoctor().getSpecialization() : "") + " "
                + (appointment.getReason() != null ? appointment.getReason() : "")).toLowerCase();

        if (hasPhysio && (hints.contains("physio") || hints.contains("rehab") || hints.contains("traction") || hints.contains("ift") || hints.contains("ust"))) {
            return "PHYSIOTHERAPY";
        }
        if (hasDental && (hints.contains("dent") || hints.contains("tooth") || hints.contains("root canal") || hints.contains("ortho") || hints.contains("scaling"))) {
            return "DENTAL";
        }
        if (hasDerm && (hints.contains("derm") || hints.contains("skin") || hints.contains("hair") || hints.contains("laser") || hints.contains("acne"))) {
            return "DERMATOLOGY";
        }

        if (hasPhysio && !hasOpd && !hasDental && !hasDerm) return "PHYSIOTHERAPY";
        if (hasDental && !hasOpd && !hasPhysio && !hasDerm) return "DENTAL";
        if (hasDerm && !hasOpd && !hasPhysio && !hasDental) return "DERMATOLOGY";
        if (hasOpd) return "OPD";
        if (hasPhysio) return "PHYSIOTHERAPY";
        if (hasDental) return "DENTAL";
        if (hasDerm) return "DERMATOLOGY";
        return null;
    }

    @Transactional
    public Detail cancel(Long id, String reason) {
        Appointment appointment = load(id);
        appointment.cancel(trimToNull(reason));
        auditService.record(MODULE, "CANCEL", "Appointment", id,
                "Cancelled appointment " + appointment.getAppointmentNumber()
                        + (reason == null ? "" : " – " + reason.trim()), null, Detail.from(appointment));
        notificationService.publish(Notification.Type.APPOINTMENT_CANCELLED, Notification.Severity.INFO,
                "Appointment cancelled",
                appointment.getAppointmentNumber() + " for " + appointment.getPatient().getFullName() + " was cancelled",
                "/appointments/" + id, "APPOINTMENT_READ", "appointment:" + id);
        smsAutomationTriggerService.appointmentCancelled(appointment);
        return Detail.from(appointment);
    }

    @Transactional
    public Detail markNoShow(Long id) {
        Appointment appointment = load(id);
        appointment.markNoShow();
        auditService.record(MODULE, "NO_SHOW", "Appointment", id,
                "Marked " + appointment.getAppointmentNumber() + " as no-show", null, Detail.from(appointment));
        return Detail.from(appointment);
    }

    /**
     * Thin status-only mutation — the real order is built through the existing, already-proven
     * order-creation flow (OrderBuilderPage, LabOrderService), never here. This keeps the two
     * modules fully decoupled: an appointment just records which order it turned into.
     */
    @Transactional
    public Detail markConverted(Long id, Long orderId) {
        Appointment appointment = load(id);
        LabOrder order = TenantGuard.owned(labOrderRepository.findById(orderId), LabOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Order", orderId));
        appointment.convert(order);
        auditService.record(MODULE, "CONVERT", "Appointment", id,
                "Converted " + appointment.getAppointmentNumber() + " to order " + order.getOrderNumber(),
                null, Detail.from(appointment));
        return Detail.from(appointment);
    }

    // ----- helpers ----------------------------------------------------

    /**
     * Replaces the appointment's expected tests. Validation is the same strictness as an order's
     * (LabTestService.requireActiveTests, duplicate ids rejected) — but note what is NOT here:
     * no pricing of any kind. Totals are only ever computed live via the order preview.
     */
    private void applyItems(Appointment appointment, List<ItemRequest> items) {
        List<ItemRequest> requested = items == null ? List.of() : items;
        Map<Long, ItemRequest> byTest = new LinkedHashMap<>();
        for (ItemRequest item : requested) {
            if (byTest.putIfAbsent(item.testId(), item) != null) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED,
                        "Test " + item.testId() + " is listed more than once – increase the quantity instead");
            }
        }
        appointment.clearItems();
        if (byTest.isEmpty()) {
            return;
        }
        List<Long> testIds = List.copyOf(byTest.keySet());
        Map<Long, LabTest> tests = new LinkedHashMap<>();
        labTestService.requireActiveTests(testIds).forEach(t -> tests.put(t.getId(), t));
        for (Long testId : testIds) {
            appointment.addItem(tests.get(testId), byTest.get(testId).quantity());
        }
    }

    private Doctor resolveDoctor(Long doctorId, Patient patient) {
        if (doctorId == null) {
            return patient.getReferringDoctor();
        }
        return TenantGuard.owned(doctorRepository.findById(doctorId), Doctor::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Doctor", doctorId));
    }

    /**
     * Explicit request branch wins; otherwise the acting user's home branch; otherwise (HQ user,
     * no branch chosen) the first active branch — same fallback chain as LabOrderService.
     */
    private Branch resolveBranch(Long requestedBranchId) {
        if (requestedBranchId != null) {
            // A branch-restricted user must not be able to plant a record in someone else's
            // branch by naming it. The read path has refused this since ff5d779; creation never
            // did, and a misfiled record is worse than one that was merely visible.
            np.com.lims.common.web.BranchScope.assertVisible(requestedBranchId, "Branch", requestedBranchId);
            return TenantGuard.owned(branchRepository.findById(requestedBranchId), Branch::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Branch", requestedBranchId));
        }
        Long working = np.com.lims.common.web.ActiveBranch.current();
        if (working != null) {
            return TenantGuard.owned(branchRepository.findById(working), Branch::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Branch", working));
        }
        // Last resort, and only right for a single-branch lab: a multi-branch head-office user who
        // has selected nothing would otherwise have every record silently stamped with whichever
        // branch happens to have the lowest id.
        return branchRepository.findFirstByActiveTrueOrderByIdAsc()
                .orElseThrow(() -> new ApiException(ErrorCode.INTERNAL_ERROR, "No active branch is configured"));
    }

    private Appointment load(Long id) {
        Appointment loaded = appointmentRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Appointment", id));
        np.com.lims.common.web.BranchScope.assertVisible(
                loaded.getBranch() == null ? null : loaded.getBranch().getId(), "Appointment", id);
        return loaded;
    }

    /**
     * A DOCTOR-role login must never fetch an appointment by id outside their own referrals,
     * mirroring LabOrderService.guardDoctorScope — reported as 404, not 403.
     */
    private Appointment guardDoctorScope(Appointment appointment) {
        Long doctorId = CurrentUser.doctorId();
        if (doctorId != null
                && (appointment.getReferringDoctor() == null
                        || !doctorId.equals(appointment.getReferringDoctor().getId()))) {
            throw ApiException.notFound("Appointment", appointment.getId());
        }
        return appointment;
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
