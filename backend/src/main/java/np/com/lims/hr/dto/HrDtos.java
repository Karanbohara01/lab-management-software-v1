package np.com.lims.hr.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import np.com.lims.hr.entity.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class HrDtos {

    private HrDtos() {}

    public record EmployeeRequest(
            String employeeCode,
            @NotBlank String fullName,
            String email,
            String phone,
            String departmentName,
            @NotBlank String designation,
            HrEmployee.EmploymentType employmentType,
            HrEmployee.Status status,
            @NotNull LocalDate joinDate,
            HrEmployee.MaritalStatus maritalStatus,
            String panNumber,
            String citizenshipNumber,
            String ssfNumber,
            String bankName,
            String bankAccountNumber,
            @NotNull @DecimalMin("0.00") BigDecimal basicSalary,
            @DecimalMin("0.00") BigDecimal allowances,
            boolean ssfEnrolled,
            Long userId,
            Long doctorId
    ) {}

    public record EmployeeResponse(
            Long id,
            String employeeCode,
            String fullName,
            String email,
            String phone,
            String departmentName,
            String designation,
            HrEmployee.EmploymentType employmentType,
            HrEmployee.Status status,
            LocalDate joinDate,
            HrEmployee.MaritalStatus maritalStatus,
            String panNumber,
            String citizenshipNumber,
            String ssfNumber,
            String bankName,
            String bankAccountNumber,
            BigDecimal basicSalary,
            BigDecimal allowances,
            boolean ssfEnrolled,
            Long userId,
            Long doctorId
    ) {
        public static EmployeeResponse from(HrEmployee e) {
            return new EmployeeResponse(
                    e.getId(), e.getEmployeeCode(), e.getFullName(), e.getEmail(), e.getPhone(),
                    e.getDepartmentName(), e.getDesignation(), e.getEmploymentType(), e.getStatus(),
                    e.getJoinDate(), e.getMaritalStatus(), e.getPanNumber(), e.getCitizenshipNumber(),
                    e.getSsfNumber(), e.getBankName(), e.getBankAccountNumber(),
                    e.getBasicSalary(), e.getAllowances(), e.isSsfEnrolled(), e.getUserId(), e.getDoctorId()
            );
        }
    }

    public record AttendanceMarkRequest(
            @NotNull Long employeeId,
            @NotNull LocalDate attendanceDate,
            @NotNull HrAttendance.Status status,
            String checkInTime,
            String checkOutTime,
            BigDecimal overtimeHours,
            String remarks
    ) {}

    public record AttendanceResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            LocalDate attendanceDate,
            HrAttendance.Status status,
            String checkInTime,
            String checkOutTime,
            BigDecimal overtimeHours,
            String remarks
    ) {
        public static AttendanceResponse from(HrAttendance a) {
            return new AttendanceResponse(
                    a.getId(), a.getEmployee().getId(), a.getEmployee().getEmployeeCode(),
                    a.getEmployee().getFullName(), a.getEmployee().getDesignation(),
                    a.getAttendanceDate(), a.getStatus(), a.getCheckInTime(), a.getCheckOutTime(),
                    a.getOvertimeHours(), a.getRemarks()
            );
        }
    }

    public record LeaveCreateRequest(
            @NotNull Long employeeId,
            @NotNull HrLeaveRequest.LeaveType leaveType,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            BigDecimal daysCount,
            String reason
    ) {}

    public record LeaveReviewRequest(
            @NotNull HrLeaveRequest.Status status,
            String reviewNote
    ) {}

    public record LeaveResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String departmentName,
            HrLeaveRequest.LeaveType leaveType,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal daysCount,
            String reason,
            HrLeaveRequest.Status status,
            String reviewedBy,
            Instant reviewedAt,
            String reviewNote
    ) {
        public static LeaveResponse from(HrLeaveRequest l) {
            return new LeaveResponse(
                    l.getId(), l.getEmployee().getId(), l.getEmployee().getEmployeeCode(),
                    l.getEmployee().getFullName(), l.getEmployee().getDepartmentName(),
                    l.getLeaveType(), l.getStartDate(), l.getEndDate(), l.getDaysCount(),
                    l.getReason(), l.getStatus(), l.getReviewedBy(), l.getReviewedAt(), l.getReviewNote()
            );
        }
    }

    public record PayrollGenerateRequest(
            @Min(2020) @Max(2100) int payYear,
            @Min(1) @Max(12) int payMonth,
            String periodLabel,
            String notes
    ) {}

    public record PayrollPayRequest(
            Long paymentAccountId
    ) {}

    public record PayrollItemResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String departmentName,
            int workingDays,
            BigDecimal presentDays,
            BigDecimal absentDays,
            BigDecimal leaveDays,
            BigDecimal overtimeHours,
            BigDecimal basicSalary,
            BigDecimal allowances,
            BigDecimal overtimePay,
            BigDecimal bonus,
            BigDecimal grossSalary,
            BigDecimal ssfEmployee,
            BigDecimal ssfEmployer,
            BigDecimal tdsTax,
            BigDecimal otherDeductions,
            BigDecimal netSalary,
            String bankName,
            String bankAccountNumber
    ) {
        public static PayrollItemResponse from(HrPayrollItem i) {
            return new PayrollItemResponse(
                    i.getId(), i.getEmployee().getId(), i.getEmployeeCode(), i.getEmployeeName(),
                    i.getDesignation(), i.getDepartmentName(), i.getWorkingDays(),
                    i.getPresentDays(), i.getAbsentDays(), i.getLeaveDays(), i.getOvertimeHours(),
                    i.getBasicSalary(), i.getAllowances(), i.getOvertimePay(), i.getBonus(),
                    i.getGrossSalary(), i.getSsfEmployee(), i.getSsfEmployer(),
                    i.getTdsTax(), i.getOtherDeductions(), i.getNetSalary(),
                    i.getBankName(), i.getBankAccountNumber()
            );
        }
    }

    public record PayrollRunSummary(
            Long id,
            String runNumber,
            int payYear,
            int payMonth,
            String periodLabel,
            HrPayrollRun.Status status,
            int employeeCount,
            BigDecimal totalGross,
            BigDecimal totalSsfEmployee,
            BigDecimal totalSsfEmployer,
            BigDecimal totalTds,
            BigDecimal totalDeductions,
            BigDecimal totalNetPay,
            Long journalEntryId,
            String approvedBy,
            Instant approvedAt,
            String paidBy,
            Instant paidAt
    ) {
        public static PayrollRunSummary from(HrPayrollRun r) {
            return new PayrollRunSummary(
                    r.getId(), r.getRunNumber(), r.getPayYear(), r.getPayMonth(), r.getPeriodLabel(),
                    r.getStatus(), r.getEmployeeCount(), r.getTotalGross(),
                    r.getTotalSsfEmployee(), r.getTotalSsfEmployer(), r.getTotalTds(),
                    r.getTotalDeductions(), r.getTotalNetPay(), r.getJournalEntryId(),
                    r.getApprovedBy(), r.getApprovedAt(), r.getPaidBy(), r.getPaidAt()
            );
        }
    }

    public record PayrollRunDetail(
            PayrollRunSummary summary,
            List<PayrollItemResponse> items
    ) {
        public static PayrollRunDetail from(HrPayrollRun r) {
            return new PayrollRunDetail(
                    PayrollRunSummary.from(r),
                    r.getItems().stream().map(PayrollItemResponse::from).toList()
            );
        }
    }

    public record HrOverview(
            long activeEmployees,
            long presentToday,
            long pendingLeaves,
            BigDecimal monthlyPayrollCommitment,
            PayrollRunSummary latestPayroll
    ) {}
}
