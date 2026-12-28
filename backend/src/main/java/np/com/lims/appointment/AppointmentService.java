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
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.notification.NotificationService;
import np.com.lims.notification.entity.Notification;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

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

    public AppointmentService(AppointmentRepository appointmentRepository,
                              PatientRepository patientRepository,
                              DoctorRepository doctorRepository,
                              BranchRepository branchRepository,
                              LabOrderRepository labOrderRepository,
                              LabTestService labTestService,
                              SequenceService sequenceService,
                              AuditService auditService,
                              NotificationService notificationService,
                              SmsAutomationTriggerService smsAutomationTriggerService) {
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
        return Detail.from(guardDoctorScope(load(id)));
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
        auditService.record(MODULE, "CHECK_IN", "Appointment", id,
                "Checked in " + appointment.getAppointmentNumber(), null, Detail.from(appointment));
        return Detail.from(appointment);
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
