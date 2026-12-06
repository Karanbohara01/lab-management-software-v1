package np.com.lims.communication;

import np.com.lims.appointment.entity.Appointment;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.communication.entity.SmsAutomationEvent;
import np.com.lims.communication.entity.SmsAutomationRule;
import np.com.lims.communication.entity.SmsCategory;
import np.com.lims.communication.entity.SmsTemplate;
import np.com.lims.ipd.entity.IpdAdmission;
import np.com.lims.ipd.entity.IpdDeposit;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.entity.PharmacyPrescription;
import np.com.lims.pharmacy.entity.PharmacyRefillSchedule;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.entity.RadiologyReport;
import np.com.lims.report.entity.Report;
import np.com.lims.settings.LaboratoryProfileService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * The single collaborator every other service calls into for automated SMS — this codebase has
 * no event bus (see the architecture notes on {@code TenantContext}/{@code AuditService}), so
 * every cross-cutting concern is an explicit, direct method call from the triggering action,
 * right alongside its existing {@code auditService.record(...)} call. Every method here is a
 * one-line addition at each of those call sites: {@code PatientService#register},
 * {@code AppointmentService#book/#reschedule/#cancel}, {@code LabOrderService#confirm},
 * {@code ReportService#release}, {@code InvoiceService#recordPayment} (only once the balance
 * reaches zero — see {@link #paymentCompleted}).
 *
 * <p>Never throws: a missing phone number, a disabled or unconfigured rule, or even an
 * unexpected failure inside the send pipeline must never block the real action (registering a
 * patient, confirming an order, releasing a report) it's attached to. Anything unexpected is
 * logged and swallowed here, not propagated — the one deliberate exception already built into
 * {@code SmsMessageService#send} is that it runs in its own transaction, so this can never poison
 * the caller's.
 *
 * <p>Class-level {@code @Transactional} so every trigger has a transaction to hang its
 * after-commit hook on. Most callers already run inside one (the rule lookup and the send are
 * deferred to {@code afterCommit} precisely so the {@code REQUIRES_NEW} send never reads rows the
 * caller has not committed yet); for a caller that does not, the method used to fire inline with
 * no transaction at all — the rule lookup ran auto-commit and a half-written triggering action
 * could still be texted about. With this annotation that path instead gets its own transaction
 * and the same "only after commit" guarantee. No method here is read-only: each one ends in a
 * send, so there are no {@code readOnly = true} overrides.
 */
@Service
@Transactional
public class SmsAutomationTriggerService {

    private static final Logger log = LoggerFactory.getLogger(SmsAutomationTriggerService.class);

    private final SmsAutomationRuleRepository ruleRepository;
    private final SmsMessageService messageService;
    private final LaboratoryProfileService laboratoryProfileService;

    public SmsAutomationTriggerService(SmsAutomationRuleRepository ruleRepository, SmsMessageService messageService,
                                       LaboratoryProfileService laboratoryProfileService) {
        this.ruleRepository = ruleRepository;
        this.messageService = messageService;
        this.laboratoryProfileService = laboratoryProfileService;
    }

    public void patientRegistered(Patient patient) {
        fire(SmsAutomationEvent.PATIENT_REGISTERED, patient, SmsCategory.REGISTRATION, Map.of());
    }

    public void appointmentBooked(Appointment appointment) {
        fire(SmsAutomationEvent.APPOINTMENT_BOOKED, appointment.getPatient(), SmsCategory.APPOINTMENT,
                appointmentPlaceholders(appointment));
    }

    public void appointmentRescheduled(Appointment appointment) {
        fire(SmsAutomationEvent.APPOINTMENT_RESCHEDULED, appointment.getPatient(), SmsCategory.APPOINTMENT,
                appointmentPlaceholders(appointment));
    }

    public void appointmentCancelled(Appointment appointment) {
        fire(SmsAutomationEvent.APPOINTMENT_CANCELLED, appointment.getPatient(), SmsCategory.APPOINTMENT,
                appointmentPlaceholders(appointment));
    }

    /** Fired by {@code SmsReminderSweep}, not from a direct action — see that class for the due-window query. */
    public void appointmentReminderDue(Appointment appointment) {
        fire(SmsAutomationEvent.APPOINTMENT_REMINDER, appointment.getPatient(), SmsCategory.APPOINTMENT,
                appointmentPlaceholders(appointment));
    }

    /** Fired by {@code SmsReminderSweep}, not from a direct action — see that class for the due-window query. */
    public void followUpDue(Patient patient, java.time.LocalDate dueDate, String reason) {
        Map<String, String> extra = new HashMap<>();
        extra.put("dueDate", dueDate.toString());
        if (reason != null && !reason.isBlank()) {
            extra.put("reason", reason);
        } else {
            extra.put("reason", "Routine follow-up");
        }
        fire(SmsAutomationEvent.FOLLOW_UP_DUE, patient, SmsCategory.FOLLOW_UP, extra);
    }

    public void labOrderConfirmed(LabOrder order) {
        fire(SmsAutomationEvent.LAB_ORDER_CONFIRMED, order.getPatient(), SmsCategory.LABORATORY,
                Map.of("orderNumber", order.getOrderNumber()));
    }

    public void reportReady(Report report) {
        fire(SmsAutomationEvent.REPORT_READY, report.getPatient(), SmsCategory.REPORT_READY,
                Map.of("reportNumber", report.getReportNumber()));
    }

    /** Only call once the invoice's balance has actually reached zero — never on a partial payment. */
    public void paymentCompleted(Invoice invoice) {
        fire(SmsAutomationEvent.PAYMENT_COMPLETED, invoice.getPatient(), SmsCategory.PAYMENT,
                Map.of("invoiceNumber", invoice.getInvoiceNumber(), "amount", invoice.getTotalAmount().toPlainString()));
    }

    public void ipdAdmitted(IpdAdmission admission) {
        if (admission == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("admissionNumber", safe(admission.getAdmissionNumber()));
        extra.put("wardName", admission.getWard() != null ? safe(admission.getWard().getName()) : "");
        extra.put("bedNumber", admission.getBed() != null ? safe(admission.getBed().getBedNumber()) : "");
        extra.put("doctorName", safe(admission.getAttendingDoctorName()));
        fireDirect(SmsAutomationEvent.IPD_ADMITTED, admission.getPatientId(), admission.getPatientPhone(),
                admission.getPatientName(), admission.getPatientMrn(), SmsCategory.IPD, extra);
    }

    public void ipdDepositReceived(IpdAdmission admission, IpdDeposit deposit) {
        if (admission == null || deposit == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("admissionNumber", safe(admission.getAdmissionNumber()));
        extra.put("receiptNumber", safe(deposit.getReceiptNumber()));
        extra.put("amount", deposit.getAmount() != null ? deposit.getAmount().toPlainString() : "0");
        extra.put("paymentMethod", safe(deposit.getPaymentMethod()));
        fireDirect(SmsAutomationEvent.IPD_DEPOSIT_RECEIVED, admission.getPatientId(), admission.getPatientPhone(),
                admission.getPatientName(), admission.getPatientMrn(), SmsCategory.IPD, extra);
    }

    public void ipdDischarged(IpdAdmission admission) {
        if (admission == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("admissionNumber", safe(admission.getAdmissionNumber()));
        extra.put("doctorName", safe(admission.getAttendingDoctorName()));
        fireDirect(SmsAutomationEvent.IPD_DISCHARGED, admission.getPatientId(), admission.getPatientPhone(),
                admission.getPatientName(), admission.getPatientMrn(), SmsCategory.IPD, extra);
    }

    public void radiologyReportReady(RadiologyOrder order, RadiologyReport report) {
        if (order == null || report == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("orderNumber", safe(order.getOrderNumber()));
        extra.put("reportNumber", safe(report.getReportNumber()));
        fireDirect(SmsAutomationEvent.RADIOLOGY_REPORT_READY, order.getPatientId(), order.getPatientPhone(),
                order.getPatientName(), order.getPatientMrn(), SmsCategory.RADIOLOGY, extra);
    }

    public void radiologyCriticalAlert(RadiologyOrder order, RadiologyReport report) {
        if (order == null || report == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("orderNumber", safe(order.getOrderNumber()));
        extra.put("reportNumber", safe(report.getReportNumber()));
        fireDirect(SmsAutomationEvent.RADIOLOGY_CRITICAL_ALERT, order.getPatientId(), order.getPatientPhone(),
                order.getPatientName(), order.getPatientMrn(), SmsCategory.RADIOLOGY, extra);
    }

    public void pharmacyPrescriptionCreated(PharmacyPrescription prescription) {
        if (prescription == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("prescriptionNumber", safe(prescription.getPrescriptionNumber()));
        extra.put("doctorName", safe(prescription.getDoctorName()));
        extra.put("itemCount", String.valueOf(prescription.getItems() != null ? prescription.getItems().size() : 0));
        fireDirect(SmsAutomationEvent.PHARMACY_RX_CREATED, prescription.getPatientId(), prescription.getPatientPhone(),
                prescription.getPatientName(), prescription.getPatientMrn(), SmsCategory.PHARMACY, extra);
    }

    public void pharmacyRefillReminder(PharmacyRefillSchedule refill) {
        if (refill == null) return;
        Map<String, String> extra = new HashMap<>();
        extra.put("medicineName", safe(refill.getItemName()));
        extra.put("dosage", refill.getDosageInstruction() != null && !refill.getDosageInstruction().isBlank()
                ? refill.getDosageInstruction() : "As prescribed");
        extra.put("dueDate", refill.getRefillDueDate() != null ? refill.getRefillDueDate().toString() : "");
        fireDirect(SmsAutomationEvent.PHARMACY_REFILL_REMINDER, refill.getPatientId(), refill.getPatientPhone(),
                refill.getPatientName(), "", SmsCategory.PHARMACY, extra);
    }

    private static String safe(String s) {
        return s != null ? s : "";
    }

    private Map<String, String> appointmentPlaceholders(Appointment appointment) {
        DateTimeFormatter dateFmt = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH).withZone(ZoneId.of("Asia/Kathmandu"));
        DateTimeFormatter timeFmt = DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH).withZone(ZoneId.of("Asia/Kathmandu"));
        Map<String, String> placeholders = new HashMap<>();
        placeholders.put("appointmentDate", dateFmt.format(appointment.getScheduledAt()));
        placeholders.put("appointmentTime", timeFmt.format(appointment.getScheduledAt()));
        if (appointment.getReferringDoctor() != null) {
            placeholders.put("doctorName", appointment.getReferringDoctor().getFullName());
        }
        return placeholders;
    }

    private void fire(SmsAutomationEvent event, Patient patient, SmsCategory category, Map<String, String> extra) {
        if (patient == null || patient.getPhone() == null || patient.getPhone().isBlank()) {
            return;
        }
        fireDirect(event, patient.getId(), patient.getPhone(), patient.getFullName(), patient.getMrn(), category, extra);
    }

    private void fireDirect(SmsAutomationEvent event, Long patientId, String phone, String patientName, String mrn,
                            SmsCategory category, Map<String, String> extra) {
        if (phone == null || phone.isBlank()) {
            return;
        }
        Map<String, String> snapshotExtra = Map.copyOf(extra);
        String resolvedName = patientName != null && !patientName.isBlank() ? patientName : "Patient";
        String resolvedMrn = mrn != null ? mrn : "";

        // If an outer transaction is currently active (e.g. PatientService.register, LabOrderService.confirm,
        // ReportService.release, IpdService, RadiologyService), we MUST wait until that transaction commits
        // before sending the SMS so SmsMessageService's REQUIRES_NEW transaction never hits uncommitted rows.
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    doFireDirect(event, patientId, phone, resolvedName, resolvedMrn, category, snapshotExtra);
                }
            });
        } else {
            doFireDirect(event, patientId, phone, resolvedName, resolvedMrn, category, snapshotExtra);
        }
    }

    private void doFireDirect(SmsAutomationEvent event, Long patientId, String phone, String patientName, String mrn,
                              SmsCategory category, Map<String, String> extra) {
        try {
            SmsAutomationRule rule = ruleRepository.findByEventType(event).orElse(null);
            if (rule == null || !rule.isEnabled()) {
                return;
            }
            SmsTemplate template = rule.getTemplate();
            if (template == null || !template.isActive()) {
                log.warn("Automation rule for {} is enabled but has no active template — nothing sent", event);
                return;
            }
            Map<String, String> placeholders = new HashMap<>(extra);
            placeholders.put("patientName", patientName);
            placeholders.put("mrn", mrn);
            placeholders.put("labName", laboratoryProfileService.require().getName());

            String body = SmsPlaceholderResolver.resolve(template.getBody(), placeholders);
            messageService.send(SmsMessageService.SendCommand.automated(
                    patientId, phone, patientName, category, body, rule));
        } catch (RuntimeException e) {
            log.error("Automated SMS for event {} failed unexpectedly — the triggering action was not affected", event, e);
        }
    }
}
