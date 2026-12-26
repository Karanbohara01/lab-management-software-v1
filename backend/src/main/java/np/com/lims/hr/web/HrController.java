package np.com.lims.hr.web;

import jakarta.validation.Valid;
import np.com.lims.hr.dto.HrDtos.*;
import np.com.lims.hr.entity.HrEmployee;
import np.com.lims.hr.entity.HrLeaveRequest;
import np.com.lims.hr.service.HrEnterpriseService;
import np.com.lims.hr.service.HrService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/hr")
public class HrController {

    private final HrService service;
    private final HrEnterpriseService enterpriseService;

    public HrController(HrService service, HrEnterpriseService enterpriseService) {
        this.service = service;
        this.enterpriseService = enterpriseService;
    }

    @GetMapping("/overview")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public HrOverview overview() {
        return service.overview();
    }

    @GetMapping("/alerts")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<HrComplianceAlert> complianceAlerts() {
        return service.getComplianceAlerts();
    }

    // --- Employee Self-Service (ESS) ---

    @GetMapping("/my-portal")
    @PreAuthorize("isAuthenticated()")
    public EmployeeSelfPortalResponse myPortal() {
        return service.myPortal();
    }

    @PostMapping("/my-portal/leaves")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public LeaveResponse createMyLeave(@Valid @RequestBody SelfLeaveCreateRequest req) {
        return service.createMyLeave(req);
    }

    @PostMapping("/my-portal/clock")
    @PreAuthorize("isAuthenticated()")
    public AttendanceResponse selfClock(@Valid @RequestBody SelfClockRequest req) {
        return enterpriseService.selfClock(req);
    }

    @GetMapping("/analytics")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public HrAnalyticsResponse analytics() {
        return enterpriseService.getAnalytics();
    }

    @GetMapping("/employees/{id}/tax-certificate")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public AnnualTaxCertificateResponse annualTaxCertificate(
            @PathVariable Long id,
            @RequestParam(required = false) Integer year) {
        return enterpriseService.getAnnualTaxCertificate(id, year);
    }

    // --- Employees & Salary History ---

    @GetMapping("/employees")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<EmployeeResponse> listEmployees(@RequestParam(required = false) HrEmployee.Status status) {
        return service.listEmployees(status);
    }

    @PostMapping("/employees")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public EmployeeResponse createEmployee(@Valid @RequestBody EmployeeRequest req) {
        return service.createEmployee(req);
    }

    @PutMapping("/employees/{id}")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public EmployeeResponse updateEmployee(@PathVariable Long id, @Valid @RequestBody EmployeeRequest req) {
        return service.updateEmployee(id, req);
    }

    @GetMapping("/employees/{id}/revisions")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<SalaryRevisionResponse> listSalaryRevisions(@PathVariable Long id) {
        return service.listSalaryRevisions(id);
    }

    // --- Attendance, Shifts & Biometric ---

    @GetMapping("/attendance")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<AttendanceResponse> listAttendance(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.listAttendance(date);
    }

    @PostMapping("/attendance")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public AttendanceResponse markAttendance(@Valid @RequestBody AttendanceMarkRequest req) {
        return service.markAttendance(req);
    }

    @PostMapping("/attendance/bulk")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public List<AttendanceResponse> markBulkAttendance(@Valid @RequestBody BulkAttendanceRequest req) {
        return service.markBulkAttendance(req);
    }

    @PostMapping("/attendance/import-biometric")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public BiometricImportResult importBiometricAttendance(@Valid @RequestBody BiometricImportRequest req) {
        return service.importBiometricAttendance(req);
    }

    @GetMapping("/attendance/monthly")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<MonthlyAttendanceSummaryRow> monthlyAttendanceSummary(
            @RequestParam int year,
            @RequestParam int month) {
        return service.monthlyAttendanceSummary(year, month);
    }

    // --- Leave Balances & Requests ---

    @GetMapping("/leave-balances")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<LeaveBalanceResponse> listLeaveBalances(
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Long employeeId) {
        return service.listLeaveBalances(year, employeeId);
    }

    @PutMapping("/leave-balances/{id}")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public LeaveBalanceResponse updateLeaveBalance(
            @PathVariable Long id,
            @Valid @RequestBody LeaveBalanceUpdateRequest req) {
        return service.updateLeaveBalance(id, req);
    }

    @GetMapping("/leaves")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<LeaveResponse> listLeaves(@RequestParam(required = false) HrLeaveRequest.Status status) {
        return service.listLeaves(status);
    }

    @PostMapping("/leaves")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public LeaveResponse createLeave(@Valid @RequestBody LeaveCreateRequest req) {
        return service.createLeave(req);
    }

    @PostMapping("/leaves/{id}/review")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public LeaveResponse reviewLeave(@PathVariable Long id, @Valid @RequestBody LeaveReviewRequest req) {
        return service.reviewLeave(id, req);
    }

    @PostMapping("/leaves/{id}/cancel")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public LeaveResponse cancelLeave(@PathVariable Long id) {
        return service.cancelLeave(id);
    }

    // --- Salary Advances & Staff Loans ---

    @GetMapping("/advances")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<SalaryAdvanceResponse> listAdvances() {
        return service.listAdvances();
    }

    @PostMapping("/advances")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public SalaryAdvanceResponse createAdvance(@Valid @RequestBody SalaryAdvanceCreateRequest req) {
        return service.createAdvance(req);
    }

    @PostMapping("/advances/{id}/disburse")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public SalaryAdvanceResponse disburseAdvance(
            @PathVariable Long id,
            @RequestBody(required = false) SalaryAdvanceDisburseRequest req) {
        return service.disburseAdvance(id, req);
    }

    @PostMapping("/advances/{id}/cancel")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public SalaryAdvanceResponse cancelAdvance(@PathVariable Long id) {
        return service.cancelAdvance(id);
    }

    // --- Payroll Runs & Statutory Remittances ---

    @GetMapping("/payroll")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<PayrollRunSummary> listPayrollRuns() {
        return service.listPayrollRuns();
    }

    @GetMapping("/payroll/{id}")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public PayrollRunDetail getPayrollRun(@PathVariable Long id) {
        return service.getPayrollRun(id);
    }

    @PostMapping("/payroll/generate")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail generatePayroll(@Valid @RequestBody PayrollGenerateRequest req) {
        return service.generatePayroll(req);
    }

    @PostMapping("/payroll/{id}/recalculate")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail recalculatePayroll(@PathVariable Long id) {
        return service.recalculatePayroll(id);
    }

    @DeleteMapping("/payroll/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public void deleteDraftPayroll(@PathVariable Long id) {
        service.deleteDraftPayroll(id);
    }

    @PostMapping("/payroll/{id}/apply-festival-bonus")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail applyFestivalBonus(@PathVariable Long id) {
        return service.applyFestivalBonus(id);
    }

    @PutMapping("/payroll/{runId}/items/{itemId}")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail updatePayrollItem(
            @PathVariable Long runId,
            @PathVariable Long itemId,
            @Valid @RequestBody PayrollItemUpdateRequest req) {
        return service.updatePayrollItem(runId, itemId, req);
    }

    @PostMapping("/payroll/{id}/approve")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail approvePayroll(@PathVariable Long id) {
        return service.approvePayroll(id);
    }

    @PostMapping("/payroll/{id}/pay")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail markPayrollPaid(@PathVariable Long id, @RequestBody(required = false) PayrollPayRequest req) {
        return service.markPayrollPaid(id, req);
    }

    @PostMapping("/payroll/{id}/remit-ssf")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail remitSsf(@PathVariable Long id, @Valid @RequestBody StatutoryRemitRequest req) {
        return service.remitSsf(id, req);
    }

    @PostMapping("/payroll/{id}/remit-tds")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public PayrollRunDetail remitTds(@PathVariable Long id, @Valid @RequestBody StatutoryRemitRequest req) {
        return service.remitTds(id, req);
    }

    // --- 24/7 Duty Roster Planner ---

    @GetMapping("/roster")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<DutyRosterResponse> listRoster(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return enterpriseService.listRoster(fromDate, toDate);
    }

    @PostMapping("/roster/assign")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public List<DutyRosterResponse> assignRosterBatch(@Valid @RequestBody DutyRosterBatchRequest req) {
        return enterpriseService.assignRosterBatch(req);
    }

    @PostMapping("/roster/copy-previous-week")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public List<DutyRosterResponse> copyPreviousWeekRoster(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate targetWeekStart) {
        return enterpriseService.copyPreviousWeekRoster(targetWeekStart);
    }

    @PostMapping("/roster/sync-attendance")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public RosterSyncResult syncRosterToAttendance(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return enterpriseService.syncRosterToAttendance(date);
    }

    // --- Nepal Public & Clinic Holiday Calendar ---

    @GetMapping("/holidays")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<HolidayResponse> listHolidays(@RequestParam(required = false) Integer year) {
        return enterpriseService.listHolidays(year);
    }

    @PostMapping("/holidays")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public HolidayResponse saveHoliday(@Valid @RequestBody HolidayRequest req) {
        return enterpriseService.saveHoliday(req);
    }

    @PostMapping("/holidays/seed-nepal")
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public List<HolidayResponse> seedNepalHolidays(@RequestParam(required = false) Integer year) {
        return enterpriseService.seedNepalHolidays(year);
    }

    @DeleteMapping("/holidays/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_HR_WRITE')")
    public void deleteHoliday(@PathVariable Long id) {
        enterpriseService.deleteHoliday(id);
    }

    // --- Full & Final (F&F) Exit Settlements ---

    @GetMapping("/exit-settlements")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public List<ExitSettlementResponse> listExitSettlements() {
        return enterpriseService.listExitSettlements();
    }

    @GetMapping("/exit-settlements/preview")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public ExitSettlementPreview previewExitSettlement(
            @RequestParam Long employeeId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate exitDate) {
        return enterpriseService.previewExitSettlement(employeeId, exitDate);
    }

    @PostMapping("/exit-settlements")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public ExitSettlementResponse createExitSettlement(@Valid @RequestBody ExitSettlementRequest req) {
        return enterpriseService.createExitSettlement(req);
    }

    @PostMapping("/exit-settlements/{id}/settle")
    @PreAuthorize("hasAuthority('PERM_HR_PAYROLL_MANAGE')")
    public ExitSettlementResponse settleExitSettlement(
            @PathVariable Long id,
            @RequestParam(required = false) String paymentMethod) {
        return enterpriseService.settleExitSettlement(id, paymentMethod);
    }
}
