package np.com.lims.physiotherapy.web;

import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.physiotherapy.dto.PhysioDtos.*;
import np.com.lims.physiotherapy.service.PhysioService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/physiotherapy")
public class PhysioController {

    private final PhysioService physioService;

    public PhysioController(PhysioService physioService) {
        this.physioService = physioService;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public DashboardStats stats() {
        return physioService.getStats();
    }

    // ---- Catalog (P1-P6 Rate Card) ----

    @GetMapping("/catalog")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public List<ModalityDto> listCatalog(@RequestParam(defaultValue = "false") boolean includeInactive) {
        return physioService.listCatalog(includeInactive);
    }

    @PostMapping("/catalog")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public ModalityDto createModality(@RequestBody ModalityUpsertRequest req) {
        return physioService.saveModality(null, req);
    }

    @PutMapping("/catalog/{id}")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public ModalityDto updateModality(@PathVariable Long id, @RequestBody ModalityUpsertRequest req) {
        return physioService.saveModality(id, req);
    }

    @PostMapping("/catalog/seed-standard")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public List<ModalityDto> seedStandardRateCard() {
        return physioService.seedStandardRateCard();
    }

    // ---- Visits ----

    @GetMapping("/visits")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public List<VisitDto> listVisits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return physioService.listVisits(date);
    }

    @GetMapping("/visits/{id}")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public VisitDto getVisit(@PathVariable Long id) {
        return physioService.getVisit(id);
    }

    @PostMapping("/visits")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_WRITE')")
    public VisitDto createVisit(@RequestBody CreateVisitRequest req) {
        return physioService.createVisit(req);
    }

    @PutMapping("/visits/{id}/clinical")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_CLINICAL')")
    public VisitDto updateVisitClinical(@PathVariable Long id, @RequestBody UpdateVisitClinicalRequest req) {
        return physioService.updateVisitClinical(id, req);
    }

    @PostMapping("/visits/{id}/pay")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public VisitDto collectVisitPayment(@PathVariable Long id, @RequestBody CollectPaymentRequest req) {
        return physioService.collectVisitPayment(id, req);
    }

    @PostMapping("/visits/{id}/invoice")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public BillingDtos.Detail issueVisitInvoice(@PathVariable Long id) {
        return physioService.issueVisitInvoice(id);
    }

    // ---- Treatment Plans ----

    @GetMapping("/plans")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public List<TreatmentPlanDto> listPlans(@RequestParam(required = false) String status) {
        return physioService.listPlans(status);
    }

    @PostMapping("/plans")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_WRITE')")
    public TreatmentPlanDto createPlan(@RequestBody CreatePlanRequest req) {
        return physioService.createPlan(req);
    }

    @PatchMapping("/plans/{id}/status")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_WRITE')")
    public TreatmentPlanDto updatePlanStatus(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return physioService.updatePlanStatus(id, body.get("status"));
    }

    @PostMapping("/plans/{id}/pay")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public TreatmentPlanDto collectPlanPayment(@PathVariable Long id, @RequestBody CollectPaymentRequest req) {
        return physioService.collectPlanPayment(id, req);
    }

    @PostMapping("/plans/{id}/invoice")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public BillingDtos.Detail issuePlanInvoice(@PathVariable Long id) {
        return physioService.issuePlanInvoice(id);
    }

    // ---- Therapist Productivity & Commission Payouts ----

    @GetMapping("/therapist-payouts")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public TherapistPayoutSummary therapistPayouts(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return physioService.getTherapistPayouts(from, to);
    }

    @GetMapping("/therapist-payouts/history")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public List<SettledPayoutDto> settledPayoutHistory() {
        return physioService.listSettledPayouts();
    }

    @PostMapping("/therapist-payouts/settle")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public SettledPayoutDto settleTherapistPayout(@RequestBody SettlePayoutRequest req) {
        return physioService.settleTherapistPayout(req);
    }

    // ---- Therapy Sessions ----

    @GetMapping("/sessions")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_READ')")
    public List<SessionDto> listSessions(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) Long planId) {
        return physioService.listSessions(date, planId);
    }

    @PostMapping("/sessions")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_WRITE')")
    public SessionDto createSession(@RequestBody CreateSessionRequest req) {
        return physioService.createSession(req);
    }

    @PostMapping("/sessions/{id}/pay")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public SessionDto collectSessionPayment(@PathVariable Long id, @RequestBody CollectPaymentRequest req) {
        return physioService.collectSessionPayment(id, req);
    }

    @PostMapping("/sessions/{id}/invoice")
    @PreAuthorize("hasAuthority('PERM_PHYSIO_BILLING')")
    public BillingDtos.Detail issueSessionInvoice(@PathVariable Long id) {
        return physioService.issueSessionInvoice(id);
    }
}
