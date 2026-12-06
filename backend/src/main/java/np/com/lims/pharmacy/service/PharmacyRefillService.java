package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.entity.PharmacyRefillSchedule;
import np.com.lims.pharmacy.repository.PharmacyRefillScheduleRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class PharmacyRefillService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyRefillScheduleRepository refillRepository;
    private final SmsAutomationTriggerService smsTriggerService;
    private final AuditService auditService;
    private final AppClock appClock;

    public PharmacyRefillService(
            PharmacyRefillScheduleRepository refillRepository,
            SmsAutomationTriggerService smsTriggerService,
            AuditService auditService,
            AppClock appClock) {
        this.refillRepository = refillRepository;
        this.smsTriggerService = smsTriggerService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    public Page<RefillScheduleDto> searchRefills(String status, String query, Pageable pageable) {
        String queryParam = (query != null && !query.isBlank()) ? query.trim() : null;
        String statusParam = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) ? status.trim() : null;

        return refillRepository.searchRefills(statusParam, queryParam, pageable)
                .map(this::toDto);
    }

    public RefillStatsDto getStats() {
        LocalDate today = appClock.today();
        LocalDate weekEnd = today.plusDays(7);

        long total = refillRepository.count();
        long overdue = refillRepository.countOverdue(today);
        long dueThisWeek = refillRepository.countDueBetween(today, weekEnd);
        long remindersSent = refillRepository.countByStatus("REMINDER_SENT");
        long completed = refillRepository.countByStatus("REFILLED");

        return new RefillStatsDto(total, overdue, dueThisWeek, remindersSent, completed);
    }

    @Transactional
    public RefillScheduleDto createSchedule(CreateRefillRequest req) {
        PharmacyRefillSchedule entity = new PharmacyRefillSchedule();
        entity.setOrganizationId(TenantContext.require());
        entity.setPatientId(req.patientId());
        entity.setPatientName(req.patientName());
        entity.setPatientPhone(req.patientPhone());
        entity.setSaleId(req.saleId());
        entity.setInvoiceNumber(req.invoiceNumber());
        entity.setItemId(req.itemId());
        entity.setItemName(req.itemName());
        entity.setDispensedQuantity(req.dispensedQuantity() != null ? req.dispensedQuantity() : 1);
        entity.setUnitType(req.unitType() != null ? req.unitType() : "UNIT");
        entity.setDosageInstruction(req.dosageInstruction());

        LocalDate dispensed = appClock.today();
        int days = req.courseDays() != null && req.courseDays() > 0 ? req.courseDays() : 30;
        entity.setDispensedDate(dispensed);
        entity.setCourseDays(days);
        // Alert 3 days before supply runs out
        entity.setRefillDueDate(dispensed.plusDays(Math.max(1, days - 3)));
        entity.setStatus("SCHEDULED");
        entity.setNotes(req.notes());

        PharmacyRefillSchedule saved = refillRepository.save(entity);
        auditService.record(MODULE, "REFILL_SCHEDULE", "PharmacyRefillSchedule", saved.getId(),
                "Scheduled refill of " + saved.getItemName() + " for " + saved.getPatientName()
                        + " (invoice " + saved.getInvoiceNumber() + ") due " + saved.getRefillDueDate(),
                null, snapshot(saved));
        return toDto(saved);
    }

    @Transactional
    public RefillScheduleDto sendSmsReminder(Long refillId) {
        PharmacyRefillSchedule entity = load(refillId);
        Map<String, Object> before = snapshot(entity);

        // Rows inserted before the column default existed can carry a null counter.
        int remindersSoFar = entity.getReminderCount() != null ? entity.getReminderCount() : 0;
        entity.setReminderCount(remindersSoFar + 1);
        entity.setLastReminderSentAt(appClock.now());
        entity.setStatus("REMINDER_SENT");

        PharmacyRefillSchedule saved = refillRepository.save(entity);
        auditService.record(MODULE, "REFILL_REMINDER", "PharmacyRefillSchedule", saved.getId(),
                "Sent refill reminder #" + saved.getReminderCount() + " for " + saved.getItemName()
                        + " to " + saved.getPatientName(),
                before, snapshot(saved));
        smsTriggerService.pharmacyRefillReminder(saved);
        return toDto(saved);
    }

    @Transactional
    public RefillScheduleDto markRefilled(Long refillId) {
        PharmacyRefillSchedule entity = load(refillId);
        Map<String, Object> before = snapshot(entity);

        entity.setStatus("REFILLED");
        PharmacyRefillSchedule saved = refillRepository.save(entity);
        auditService.record(MODULE, "REFILL", "PharmacyRefillSchedule", saved.getId(),
                "Marked refill of " + saved.getItemName() + " for " + saved.getPatientName() + " as refilled",
                before, snapshot(saved));
        return toDto(saved);
    }

    /** Primary-key loads bypass the Hibernate tenant filter, so every one goes through the guard. */
    private PharmacyRefillSchedule load(Long refillId) {
        return TenantGuard.owned(refillRepository.findById(refillId), PharmacyRefillSchedule::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Refill schedule", refillId));
    }

    private static Map<String, Object> snapshot(PharmacyRefillSchedule r) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("status", r.getStatus());
        snap.put("refillDueDate", r.getRefillDueDate());
        snap.put("reminderCount", r.getReminderCount());
        snap.put("lastReminderSentAt", r.getLastReminderSentAt());
        return snap;
    }

    private RefillScheduleDto toDto(PharmacyRefillSchedule r) {
        boolean isOverdue = r.getRefillDueDate().isBefore(appClock.today()) && !"REFILLED".equals(r.getStatus());
        return new RefillScheduleDto(
                r.getId(),
                r.getPatientId(),
                r.getPatientName(),
                r.getPatientPhone(),
                r.getSaleId(),
                r.getInvoiceNumber(),
                r.getItemId(),
                r.getItemName(),
                r.getDispensedQuantity(),
                r.getUnitType(),
                r.getDosageInstruction(),
                r.getDispensedDate(),
                r.getCourseDays(),
                r.getRefillDueDate(),
                r.getStatus(),
                r.getLastReminderSentAt(),
                r.getReminderCount(),
                r.getNotes(),
                isOverdue
        );
    }
}
