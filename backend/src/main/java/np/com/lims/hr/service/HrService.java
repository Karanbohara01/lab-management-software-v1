package np.com.lims.hr.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.hr.dto.HrDtos.*;
import np.com.lims.hr.entity.*;
import np.com.lims.hr.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class HrService {

    private static final String MODULE = "HR";

    private final HrEmployeeRepository employeeRepository;
    private final HrAttendanceRepository attendanceRepository;
    private final HrLeaveRequestRepository leaveRequestRepository;
    private final HrPayrollRunRepository payrollRunRepository;
    private final NepalPayrollCalculator calculator;
    private final AccountingBridgeService accountingBridgeService;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public HrService(
            HrEmployeeRepository employeeRepository,
            HrAttendanceRepository attendanceRepository,
            HrLeaveRequestRepository leaveRequestRepository,
            HrPayrollRunRepository payrollRunRepository,
            NepalPayrollCalculator calculator,
            AccountingBridgeService accountingBridgeService,
            SequenceService sequenceService,
            AuditService auditService) {
        this.employeeRepository = employeeRepository;
        this.attendanceRepository = attendanceRepository;
        this.leaveRequestRepository = leaveRequestRepository;
        this.payrollRunRepository = payrollRunRepository;
        this.calculator = calculator;
        this.accountingBridgeService = accountingBridgeService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public HrOverview overview() {
        List<HrEmployee> active = employeeRepository.findByStatusOrderByFullNameAsc(HrEmployee.Status.ACTIVE);
        long presentToday = attendanceRepository.countByAttendanceDateAndStatusIn(
                LocalDate.now(), List.of(HrAttendance.Status.PRESENT, HrAttendance.Status.LATE, HrAttendance.Status.HALF_DAY));
        long pendingLeaves = leaveRequestRepository.countByStatus(HrLeaveRequest.Status.PENDING);
        BigDecimal monthlyCommit = active.stream()
                .map(e -> e.getBasicSalary().add(e.getAllowances()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        PayrollRunSummary latest = payrollRunRepository.findAllByOrderByPayYearDescPayMonthDesc().stream()
                .findFirst().map(PayrollRunSummary::from).orElse(null);
        return new HrOverview(active.size(), presentToday, pendingLeaves, monthlyCommit, latest);
    }

    // --- Employees ---

    @Transactional(readOnly = true)
    public List<EmployeeResponse> listEmployees(HrEmployee.Status status) {
        List<HrEmployee> list = status != null
                ? employeeRepository.findByStatusOrderByFullNameAsc(status)
                : employeeRepository.findAllByOrderByFullNameAsc();
        return list.stream().map(EmployeeResponse::from).toList();
    }

    @Transactional
    public EmployeeResponse createEmployee(EmployeeRequest req) {
        String code = StringUtils.hasText(req.employeeCode())
                ? req.employeeCode().trim()
                : "EMP-%04d".formatted(sequenceService.nextOrCreate("HR_EMP"));
        if (employeeRepository.existsByEmployeeCode(code)) {
            throw ApiException.conflict("Employee code already exists: " + code);
        }
        HrEmployee e = new HrEmployee();
        e.setEmployeeCode(code);
        applyEmployee(e, req);
        HrEmployee saved = employeeRepository.save(e);
        auditService.record(MODULE, "EMPLOYEE_CREATE", "HrEmployee", saved.getId(),
                "Onboarded employee " + code + " — " + saved.getFullName(), null, EmployeeResponse.from(saved));
        return EmployeeResponse.from(saved);
    }

    @Transactional
    public EmployeeResponse updateEmployee(Long id, EmployeeRequest req) {
        HrEmployee e = employeeRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Employee", id));
        applyEmployee(e, req);
        auditService.record(MODULE, "EMPLOYEE_UPDATE", "HrEmployee", id,
                "Updated employee " + e.getEmployeeCode(), null, EmployeeResponse.from(e));
        return EmployeeResponse.from(e);
    }

    private void applyEmployee(HrEmployee e, EmployeeRequest req) {
        e.setFullName(req.fullName().trim());
        e.setEmail(trimToNull(req.email()));
        e.setPhone(trimToNull(req.phone()));
        e.setDepartmentName(trimToNull(req.departmentName()));
        e.setDesignation(req.designation().trim());
        e.setEmploymentType(req.employmentType() != null ? req.employmentType() : HrEmployee.EmploymentType.FULL_TIME);
        e.setStatus(req.status() != null ? req.status() : HrEmployee.Status.ACTIVE);
        e.setJoinDate(req.joinDate());
        e.setMaritalStatus(req.maritalStatus() != null ? req.maritalStatus() : HrEmployee.MaritalStatus.SINGLE);
        e.setPanNumber(trimToNull(req.panNumber()));
        e.setCitizenshipNumber(trimToNull(req.citizenshipNumber()));
        e.setSsfNumber(trimToNull(req.ssfNumber()));
        e.setBankName(trimToNull(req.bankName()));
        e.setBankAccountNumber(trimToNull(req.bankAccountNumber()));
        e.setBasicSalary(req.basicSalary());
        e.setAllowances(req.allowances() != null ? req.allowances() : BigDecimal.ZERO);
        e.setSsfEnrolled(req.ssfEnrolled());
        e.setUserId(req.userId());
        e.setDoctorId(req.doctorId());
    }

    // --- Attendance ---

    @Transactional(readOnly = true)
    public List<AttendanceResponse> listAttendance(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        return attendanceRepository.findByAttendanceDateOrderByEmployeeFullNameAsc(target)
                .stream().map(AttendanceResponse::from).toList();
    }

    @Transactional
    public AttendanceResponse markAttendance(AttendanceMarkRequest req) {
        HrEmployee emp = employeeRepository.findById(req.employeeId())
                .orElseThrow(() -> ApiException.notFound("Employee", req.employeeId()));
        HrAttendance att = attendanceRepository
                .findByEmployeeIdAndAttendanceDate(emp.getId(), req.attendanceDate())
                .orElseGet(() -> {
                    HrAttendance n = new HrAttendance();
                    n.setEmployee(emp);
                    n.setAttendanceDate(req.attendanceDate());
                    return n;
                });
        att.setStatus(req.status());
        att.setCheckInTime(trimToNull(req.checkInTime()));
        att.setCheckOutTime(trimToNull(req.checkOutTime()));
        att.setOvertimeHours(req.overtimeHours() != null ? req.overtimeHours() : BigDecimal.ZERO);
        att.setRemarks(trimToNull(req.remarks()));
        return AttendanceResponse.from(attendanceRepository.save(att));
    }

    // --- Leaves ---

    @Transactional(readOnly = true)
    public List<LeaveResponse> listLeaves(HrLeaveRequest.Status status) {
        List<HrLeaveRequest> list = status != null
                ? leaveRequestRepository.findByStatusOrderByCreatedAtDesc(status)
                : leaveRequestRepository.findAllByOrderByCreatedAtDesc();
        return list.stream().map(LeaveResponse::from).toList();
    }

    @Transactional
    public LeaveResponse createLeave(LeaveCreateRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw ApiException.badRequest("Leave end date must be on or after start date");
        }
        HrEmployee emp = employeeRepository.findById(req.employeeId())
                .orElseThrow(() -> ApiException.notFound("Employee", req.employeeId()));
        long calendarDays = ChronoUnit.DAYS.between(req.startDate(), req.endDate()) + 1;

        HrLeaveRequest leave = new HrLeaveRequest();
        leave.setEmployee(emp);
        leave.setLeaveType(req.leaveType());
        leave.setStartDate(req.startDate());
        leave.setEndDate(req.endDate());
        leave.setDaysCount(req.daysCount() != null ? req.daysCount() : BigDecimal.valueOf(calendarDays));
        leave.setReason(trimToNull(req.reason()));
        leave.setStatus(HrLeaveRequest.Status.PENDING);
        return LeaveResponse.from(leaveRequestRepository.save(leave));
    }

    @Transactional
    public LeaveResponse reviewLeave(Long id, LeaveReviewRequest req) {
        HrLeaveRequest leave = leaveRequestRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("LeaveRequest", id));
        if (leave.getStatus() != HrLeaveRequest.Status.PENDING) {
            throw ApiException.invalidTransition("Only PENDING leave requests can be reviewed");
        }
        leave.setStatus(req.status());
        leave.setReviewedBy(CurrentUser.username());
        leave.setReviewedAt(Instant.now());
        leave.setReviewNote(trimToNull(req.reviewNote()));
        return LeaveResponse.from(leave);
    }

    // --- Payroll Engine ---

    @Transactional(readOnly = true)
    public List<PayrollRunSummary> listPayrollRuns() {
        return payrollRunRepository.findAllByOrderByPayYearDescPayMonthDesc()
                .stream().map(PayrollRunSummary::from).toList();
    }

    @Transactional(readOnly = true)
    public PayrollRunDetail getPayrollRun(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        return PayrollRunDetail.from(run);
    }

    @Transactional
    public PayrollRunDetail generatePayroll(PayrollGenerateRequest req) {
        if (payrollRunRepository.findByPayYearAndPayMonth(req.payYear(), req.payMonth()).isPresent()) {
            throw ApiException.conflict("Payroll run already exists for " + req.payYear() + "-" + String.format("%02d", req.payMonth()));
        }
        List<HrEmployee> activeEmployees = employeeRepository.findByStatusOrderByFullNameAsc(HrEmployee.Status.ACTIVE);
        if (activeEmployees.isEmpty()) {
            throw ApiException.badRequest("No ACTIVE employees found to generate payroll");
        }

        YearMonth ym = YearMonth.of(req.payYear(), req.payMonth());
        int workingDays = ym.lengthOfMonth();
        List<HrAttendance> monthAtt = attendanceRepository.findByAttendanceDateBetween(ym.atDay(1), ym.atEndOfMonth());
        Map<Long, List<HrAttendance>> attByEmp = monthAtt.stream()
                .collect(Collectors.groupingBy(a -> a.getEmployee().getId()));

        long seq = sequenceService.nextOrCreate("HR_PAY:" + req.payYear());
        HrPayrollRun run = new HrPayrollRun();
        run.setRunNumber("PAY-%d-%02d-%03d".formatted(req.payYear(), req.payMonth(), seq));
        run.setPayYear(req.payYear());
        run.setPayMonth(req.payMonth());
        run.setPeriodLabel(StringUtils.hasText(req.periodLabel())
                ? req.periodLabel().trim()
                : ym.getMonth().name() + " " + req.payYear());
        run.setNotes(trimToNull(req.notes()));
        run.setStatus(HrPayrollRun.Status.DRAFT);

        BigDecimal totGross = BigDecimal.ZERO;
        BigDecimal totSsfEmp = BigDecimal.ZERO;
        BigDecimal totSsfEmpr = BigDecimal.ZERO;
        BigDecimal totTds = BigDecimal.ZERO;
        BigDecimal totOtherDed = BigDecimal.ZERO;
        BigDecimal totNet = BigDecimal.ZERO;

        for (HrEmployee emp : activeEmployees) {
            List<HrAttendance> recs = attByEmp.getOrDefault(emp.getId(), List.of());
            BigDecimal absentDays = BigDecimal.ZERO;
            BigDecimal leaveDays = BigDecimal.ZERO;
            BigDecimal otHours = BigDecimal.ZERO;
            for (HrAttendance a : recs) {
                if (a.getStatus() == HrAttendance.Status.ABSENT) absentDays = absentDays.add(BigDecimal.ONE);
                else if (a.getStatus() == HrAttendance.Status.HALF_DAY) absentDays = absentDays.add(new BigDecimal("0.5"));
                else if (a.getStatus() == HrAttendance.Status.ON_LEAVE) leaveDays = leaveDays.add(BigDecimal.ONE);
                if (a.getOvertimeHours() != null) otHours = otHours.add(a.getOvertimeHours());
            }
            BigDecimal presentDays = BigDecimal.valueOf(workingDays).subtract(absentDays).subtract(leaveDays).max(BigDecimal.ZERO);

            NepalPayrollCalculator.PayrollCalcResult calc = calculator.calculate(
                    emp.getBasicSalary(), emp.getAllowances(), emp.getMaritalStatus(), emp.isSsfEnrolled(),
                    workingDays, absentDays, otHours, BigDecimal.ZERO, BigDecimal.ZERO
            );

            HrPayrollItem item = new HrPayrollItem();
            item.setEmployee(emp);
            item.setEmployeeCode(emp.getEmployeeCode());
            item.setEmployeeName(emp.getFullName());
            item.setDesignation(emp.getDesignation());
            item.setDepartmentName(emp.getDepartmentName());
            item.setWorkingDays(workingDays);
            item.setPresentDays(presentDays);
            item.setAbsentDays(absentDays);
            item.setLeaveDays(leaveDays);
            item.setOvertimeHours(otHours);
            item.setBasicSalary(calc.proratedBasic());
            item.setAllowances(calc.proratedAllowances());
            item.setOvertimePay(calc.overtimePay());
            item.setBonus(BigDecimal.ZERO);
            item.setGrossSalary(calc.grossSalary());
            item.setSsfEmployee(calc.ssfEmployee());
            item.setSsfEmployer(calc.ssfEmployer());
            item.setTdsTax(calc.monthlyTds());
            item.setOtherDeductions(BigDecimal.ZERO);
            item.setNetSalary(calc.netSalary());
            item.setBankName(emp.getBankName());
            item.setBankAccountNumber(emp.getBankAccountNumber());
            run.addItem(item);

            totGross = totGross.add(calc.grossSalary());
            totSsfEmp = totSsfEmp.add(calc.ssfEmployee());
            totSsfEmpr = totSsfEmpr.add(calc.ssfEmployer());
            totTds = totTds.add(calc.monthlyTds());
            totNet = totNet.add(calc.netSalary());
        }

        run.setEmployeeCount(activeEmployees.size());
        run.setTotalGross(totGross);
        run.setTotalSsfEmployee(totSsfEmp);
        run.setTotalSsfEmployer(totSsfEmpr);
        run.setTotalTds(totTds);
        run.setTotalDeductions(totOtherDed);
        run.setTotalNetPay(totNet);

        HrPayrollRun saved = payrollRunRepository.save(run);
        auditService.record(MODULE, "PAYROLL_GENERATE", "HrPayrollRun", saved.getId(),
                "Generated payroll " + saved.getRunNumber() + " for " + saved.getEmployeeCount() + " staff", null, null);
        return PayrollRunDetail.from(saved);
    }

    @Transactional
    public PayrollRunDetail approvePayroll(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT payroll runs can be approved");
        }
        run.setStatus(HrPayrollRun.Status.APPROVED);
        run.setApprovedBy(CurrentUser.username());
        run.setApprovedAt(Instant.now());

        Long jeId = accountingBridgeService.onPayrollApproved(
                run.getId(), run.getRunNumber(), run.getPeriodLabel(),
                run.getTotalGross(), run.getTotalSsfEmployee(), run.getTotalSsfEmployer(),
                run.getTotalTds(), run.getTotalDeductions(), run.getTotalNetPay()
        );
        run.setJournalEntryId(jeId);
        auditService.record(MODULE, "PAYROLL_APPROVE", "HrPayrollRun", id,
                "Approved payroll " + run.getRunNumber() + " (JE #" + jeId + ")", null, null);
        return PayrollRunDetail.from(run);
    }

    @Transactional
    public PayrollRunDetail markPayrollPaid(Long id, PayrollPayRequest req) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.APPROVED) {
            throw ApiException.invalidTransition("Payroll must be APPROVED before disbursement");
        }
        run.setStatus(HrPayrollRun.Status.PAID);
        run.setPaidBy(CurrentUser.username());
        run.setPaidAt(Instant.now());

        accountingBridgeService.onPayrollPaid(
                run.getId(), run.getRunNumber(), run.getPeriodLabel(),
                run.getTotalNetPay(), req != null ? req.paymentAccountId() : null
        );
        auditService.record(MODULE, "PAYROLL_PAY", "HrPayrollRun", id,
                "Disbursed payroll " + run.getRunNumber() + " (" + run.getTotalNetPay() + ")", null, null);
        return PayrollRunDetail.from(run);
    }

    private static String trimToNull(String s) {
        return StringUtils.hasText(s) ? s.trim() : null;
    }
}
