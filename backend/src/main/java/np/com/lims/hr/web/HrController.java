package np.com.lims.hr.web;

import jakarta.validation.Valid;
import np.com.lims.hr.dto.HrDtos.*;
import np.com.lims.hr.entity.HrEmployee;
import np.com.lims.hr.entity.HrLeaveRequest;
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

    public HrController(HrService service) {
        this.service = service;
    }

    @GetMapping("/overview")
    @PreAuthorize("hasAuthority('PERM_HR_READ')")
    public HrOverview overview() {
        return service.overview();
    }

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
}
