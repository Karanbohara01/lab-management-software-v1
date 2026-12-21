package np.com.lims.communication;

import jakarta.persistence.EntityManager;
import np.com.lims.appointment.AppointmentRepository;
import np.com.lims.appointment.entity.Appointment;
import np.com.lims.appointment.entity.AppointmentStatus;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantFilterSession;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.communication.entity.FollowUpStatus;
import np.com.lims.communication.entity.PatientFollowUp;
import np.com.lims.communication.entity.SmsAutomationEvent;
import np.com.lims.communication.entity.SmsAutomationRule;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.platform.entity.ModuleName;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Fires the two automation events that have no single "the moment this becomes true" action to
 * hang a direct call off of: {@code APPOINTMENT_REMINDER} (a point in time before a scheduled
 * visit) and {@code FOLLOW_UP_DUE} (a date arriving). Built on {@code NotificationSweeper}'s own
 * documented pattern — looping organizations with {@link TenantContext} set explicitly per one,
 * calling through the injected self-proxy into a {@code REQUIRES_NEW} transaction so one
 * organization's failure can never roll back another's — for the same reason that sweeper gives:
 * a shared transaction across organizations was tried elsewhere in this codebase and found to
 * silently discard every other organization's work when one threw.
 *
 * <p>Scoped to only the organizations that actually have each rule enabled
 * ({@code SmsAutomationRuleRepository#findEnabledOrganizationIds}, which bypasses the Hibernate
 * tenant filter deliberately — see that repository) rather than looping every organization and
 * checking inside, since most won't have either rule turned on.
 *
 * <p>Two guarantees the first version lacked. (1) Exclusivity: the whole run sits under
 * {@link SchedulerLock}, because this sweep sends real SMS — a second backend instance (or a
 * slow run overlapping the next cron tick) would text every due patient twice. (2) Isolation:
 * each per-organization transaction enables the Hibernate tenant filter
 * ({@link TenantFilterSession}); without it the due-window finders returned EVERY clinic's
 * appointments and follow-ups inside each clinic's loop iteration, so the first clinic's gateway
 * texted the others' patients and marked their reminders sent. "Today" for the follow-up cutoff
 * comes from {@link AppClock}, not the container's UTC clock, so a follow-up due on the 15th is
 * not reminded at 05:45 the previous evening.
 */
@Component
public class SmsReminderSweep {

    private static final Logger log = LoggerFactory.getLogger(SmsReminderSweep.class);
    private static final String LOCK_NAME = "sms-reminder-sweep";
    private static final Duration LOCK_TTL = Duration.ofMinutes(10);

    private final SmsAutomationRuleRepository ruleRepository;
    private final AppointmentRepository appointmentRepository;
    private final PatientFollowUpRepository followUpRepository;
    private final PatientRepository patientRepository;
    private final SmsAutomationTriggerService triggerService;
    private final SchedulerLock schedulerLock;
    private final AppClock appClock;
    private final EntityManager entityManager;
    private final ModuleEntitlementService moduleEntitlementService;
    private final SmsReminderSweep self;

    public SmsReminderSweep(SmsAutomationRuleRepository ruleRepository, AppointmentRepository appointmentRepository,
                            PatientFollowUpRepository followUpRepository, PatientRepository patientRepository,
                            SmsAutomationTriggerService triggerService, SchedulerLock schedulerLock, AppClock appClock,
                            EntityManager entityManager, ModuleEntitlementService moduleEntitlementService,
                            @Lazy SmsReminderSweep self) {
        this.ruleRepository = ruleRepository;
        this.appointmentRepository = appointmentRepository;
        this.followUpRepository = followUpRepository;
        this.patientRepository = patientRepository;
        this.triggerService = triggerService;
        this.schedulerLock = schedulerLock;
        this.appClock = appClock;
        this.entityManager = entityManager;
        this.moduleEntitlementService = moduleEntitlementService;
        this.self = self;
    }

    @Scheduled(cron = "${lims.sms.reminder-sweep-cron:0 */15 * * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public void sweep() {
        schedulerLock.runExclusive(LOCK_NAME, LOCK_TTL, () -> {
            sweepAppointmentReminders();
            sweepFollowUps();
        });
    }

    /**
     * Whether this clinic is still entitled to {@link ModuleName#COMMUNICATION}, asked once per
     * clinic per run at the top of each loop below.
     *
     * <p><strong>Why a scheduled job needs its own guard.</strong> Entitlement is enforced where
     * permissions are checked, and a cron thread authenticates nobody — it never builds an
     * {@code AppUserDetails}, so no {@code @PreAuthorize} and no permission intersection ever
     * sees it. Without this check a clinic that switched COMMUNICATION off keeps being texted
     * and keeps being billed by the gateway for every message, which is the version a customer
     * disputes an invoice over. That — spending the clinic's money — is the whole reason this job
     * is gated while the token-authenticated portals and the LIS bridge deliberately are not:
     * entitlement governs access, not retention, so a patient holding an SMS report link must not
     * start failing because of an admin toggle, but nobody's retained access depends on this
     * sweep continuing to send.
     *
     * <p>A clinic that fails this check is <em>skipped quietly</em> and the loop moves on; it is
     * never an exception, which would be indistinguishable from a real failure and would stop the
     * remaining clinics from being swept at all. The call itself sits <em>inside</em> each loop's
     * per-clinic {@code try}, because {@code resolve} is not infallible — on a cache miss or after
     * its TTL it queries {@code organization_module}, and a {@code DataAccessException} raised
     * there would otherwise escape the loop and abort the run for every clinic behind this one,
     * which is the exact failure mode these loops were built to contain. Entitlement is cached per
     * organization inside {@link ModuleEntitlementService}, so one call per clinic per run costs
     * nothing.
     */
    public boolean shouldRunFor(Long organizationId) {
        return moduleEntitlementService.resolve(organizationId).enabled().contains(ModuleName.COMMUNICATION);
    }

    private void sweepAppointmentReminders() {
        for (Long orgId : ruleRepository.findEnabledOrganizationIds(SmsAutomationEvent.APPOINTMENT_REMINDER.name())) {
            try {
                // Gated where the token portals deliberately are not: this sweep spends the clinic's money.
                // Inside the try on purpose: resolve() queries on a cache miss, and a DataAccessException
                // there must stay this clinic's problem, exactly like a failure of the sweep itself.
                if (!shouldRunFor(orgId)) {
                    continue;
                }
                TenantContext.set(orgId);
                self.sweepAppointmentRemindersForOrg(orgId);
            } catch (RuntimeException e) {
                log.warn("Appointment reminder sweep failed for organization {}: {}", orgId, e.toString());
            } finally {
                TenantContext.clear();
            }
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void sweepAppointmentRemindersForOrg(Long orgId) {
        TenantFilterSession.enable(entityManager);
        SmsAutomationRule rule = ruleRepository.findByOrganizationIdAndEventType(orgId, SmsAutomationEvent.APPOINTMENT_REMINDER).orElse(null);
        if (rule == null || !rule.isEnabled() || rule.getTemplate() == null) {
            return;
        }
        int offsetHours = rule.getReminderOffsetHours() == null ? 24 : rule.getReminderOffsetHours();
        Instant now = appClock.instant();
        List<Appointment> due = appointmentRepository.findByStatusInAndScheduledAtBetweenAndReminderSentAtIsNull(
                List.of(AppointmentStatus.SCHEDULED, AppointmentStatus.CHECKED_IN), now, now.plus(offsetHours, ChronoUnit.HOURS));
        for (Appointment appointment : due) {
            triggerService.appointmentReminderDue(appointment);
            appointment.markReminderSent();
            appointmentRepository.save(appointment);
        }
    }

    private void sweepFollowUps() {
        for (Long orgId : ruleRepository.findEnabledOrganizationIds(SmsAutomationEvent.FOLLOW_UP_DUE.name())) {
            try {
                // Gated where the token portals deliberately are not: this sweep spends the clinic's money.
                // Inside the try on purpose: resolve() queries on a cache miss, and a DataAccessException
                // there must stay this clinic's problem, exactly like a failure of the sweep itself.
                if (!shouldRunFor(orgId)) {
                    continue;
                }
                TenantContext.set(orgId);
                self.sweepFollowUpsForOrg(orgId);
            } catch (RuntimeException e) {
                log.warn("Follow-up reminder sweep failed for organization {}: {}", orgId, e.toString());
            } finally {
                TenantContext.clear();
            }
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void sweepFollowUpsForOrg(Long orgId) {
        TenantFilterSession.enable(entityManager);
        SmsAutomationRule rule = ruleRepository.findByOrganizationIdAndEventType(orgId, SmsAutomationEvent.FOLLOW_UP_DUE).orElse(null);
        if (rule == null || !rule.isEnabled() || rule.getTemplate() == null) {
            return;
        }
        List<PatientFollowUp> due = followUpRepository.findByStatusAndDueDateLessThanEqualAndReminderSentAtIsNull(
                FollowUpStatus.PENDING, appClock.today());
        for (PatientFollowUp followUp : due) {
            Patient patient = TenantGuard.owned(patientRepository.findById(followUp.getPatientId()), Patient::getOrganizationId)
                    .orElse(null);
            if (patient != null) {
                triggerService.followUpDue(patient, followUp.getDueDate(), followUp.getReason());
            }
            followUp.markReminderSent();
            followUpRepository.save(followUp);
        }
    }
}
