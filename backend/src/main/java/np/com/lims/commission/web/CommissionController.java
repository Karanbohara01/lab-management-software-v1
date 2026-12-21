package np.com.lims.commission.web;

import jakarta.validation.Valid;
import np.com.lims.commission.CommissionService;
import np.com.lims.commission.dto.CommissionDtos.AdjustmentRequest;
import np.com.lims.commission.dto.CommissionDtos.BulkCatalogRatesRequest;
import np.com.lims.commission.dto.CommissionDtos.CatalogTestCommissionRow;
import np.com.lims.commission.dto.CommissionDtos.CommissionRuleRequest;
import np.com.lims.commission.dto.CommissionDtos.CommissionRuleRow;
import np.com.lims.commission.dto.CommissionDtos.DoctorPortalView;
import np.com.lims.commission.dto.CommissionDtos.DoctorSummary;
import np.com.lims.commission.dto.CommissionDtos.DoctorTestRateRequest;
import np.com.lims.commission.dto.CommissionDtos.DoctorTestRateRow;
import np.com.lims.commission.dto.CommissionDtos.EntryRow;
import np.com.lims.commission.dto.CommissionDtos.PayoutRequest;
import np.com.lims.commission.dto.CommissionDtos.PayoutRow;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/commissions")
public class CommissionController {

    private final CommissionService service;

    public CommissionController(CommissionService service) {
        this.service = service;
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<DoctorSummary> summary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.summary(fromDate, toDate);
    }

    @GetMapping("/doctors/{doctorId}/entries")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<EntryRow> entries(
            @PathVariable Long doctorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.entriesForDoctor(doctorId, fromDate, toDate);
    }

    @GetMapping("/doctors/{doctorId}/payouts")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<PayoutRow> payouts(
            @PathVariable Long doctorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.payoutsForDoctor(doctorId, fromDate, toDate);
    }

    @GetMapping("/payouts")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<PayoutRow> allPayouts(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.listAllPayouts(fromDate, toDate);
    }

    @PostMapping("/payouts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public PayoutRow recordPayout(@Valid @RequestBody PayoutRequest request) {
        return service.recordPayout(request);
    }

    @PostMapping("/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public EntryRow createAdjustment(@Valid @RequestBody AdjustmentRequest request) {
        return service.createManualAdjustment(request);
    }

    @GetMapping("/rules")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<CommissionRuleRow> listRules() {
        return service.listRules();
    }

    @PostMapping("/rules")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public CommissionRuleRow createRule(@Valid @RequestBody CommissionRuleRequest request) {
        return service.createRule(request);
    }

    @PutMapping("/rules/{id}")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public CommissionRuleRow updateRule(@PathVariable Long id, @Valid @RequestBody CommissionRuleRequest request) {
        return service.updateRule(id, request);
    }

    @DeleteMapping("/rules/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public void deleteRule(@PathVariable Long id) {
        service.deleteRule(id);
    }

    @GetMapping("/catalog-rates")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<CatalogTestCommissionRow> catalogRates() {
        return service.listCatalogRates();
    }

    @PutMapping("/catalog-rates/bulk")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public List<CatalogTestCommissionRow> bulkUpdateCatalogRates(@Valid @RequestBody BulkCatalogRatesRequest request) {
        return service.bulkUpdateCatalogRates(request);
    }

    // The four per-doctor rate endpoints below are reached from two places — the Commission screen
    // and the commission block inside the doctor modal (DoctorFormModal.tsx) — and used to accept
    // PERM_DOCTOR_WRITE as well, so that "can edit a doctor" implied "can edit that doctor's rates".
    // That made entitlement a no-op here: DOCTOR_WRITE belongs to ModuleName.CORE, which
    // ModuleEntitlement.allows permits unconditionally, so a clinic with COMMISSION unticked could
    // still read and rewrite every doctor's commission rate while the sidebar entry was gone — a
    // menu that is not there rather than a door that is locked. Gated on COMMISSION alone now; the
    // doctor-modal path is unaffected because every role holding DOCTOR_WRITE (LAB_ADMINISTRATOR,
    // PATHOLOGY_ADMIN, SUPER_ADMIN) also holds COMMISSION_READ and COMMISSION_MANAGE.
    // PreAuthorizeModuleBoundaryTest keeps every disjunction in the codebase inside one module.
    @GetMapping("/doctors/{doctorId}/test-rates")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_READ')")
    public List<DoctorTestRateRow> doctorTestRates(@PathVariable Long doctorId) {
        return service.listDoctorTestRates(doctorId);
    }

    @PutMapping("/doctors/{doctorId}/test-rates")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public DoctorTestRateRow upsertDoctorTestRate(@PathVariable Long doctorId,
                                                  @Valid @RequestBody DoctorTestRateRequest request) {
        return service.upsertDoctorTestRate(doctorId, request);
    }

    @DeleteMapping("/doctors/{doctorId}/test-rates/{labTestId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public void deleteDoctorTestRate(@PathVariable Long doctorId, @PathVariable Long labTestId) {
        service.deleteDoctorTestRate(doctorId, labTestId);
    }

    @PutMapping("/doctors/{doctorId}/test-rates/bulk")
    @PreAuthorize("hasAuthority('PERM_COMMISSION_MANAGE')")
    public List<DoctorTestRateRow> bulkUpdateDoctorTestRates(@PathVariable Long doctorId,
                                                             @Valid @RequestBody BulkCatalogRatesRequest request) {
        return service.bulkUpdateDoctorTestRates(doctorId, request);
    }

    @GetMapping("/my-portal")
    @PreAuthorize("isAuthenticated()")
    public DoctorPortalView myPortal(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.myPortal(fromDate, toDate);
    }
}
