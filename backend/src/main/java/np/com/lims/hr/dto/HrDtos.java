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
            HrEmployee.Gender gender,
            String email,
            String phone,
            String departmentName,
            String departmentCode,
            @NotBlank String designation,
            HrEmployee.EmploymentType employmentType,
            HrEmployee.Status status,
            @NotNull LocalDate joinDate,
            LocalDate exitDate,
            LocalDate probationEndDate,
            LocalDate contractEndDate,
            HrEmployee.MaritalStatus maritalStatus,
            String panNumber,
            String citizenshipNumber,
            String ssfNumber,
            String licenseCouncil,
            String licenseNumber,
            LocalDate licenseExpiryDate,
            String bankName,
            String bankBranch,
            String bankAccountNumber,
            @NotNull @DecimalMin("0.00") BigDecimal basicSalary,
            @DecimalMin("0.00") BigDecimal allowances,
            boolean ssfEnrolled,
            boolean pfEnrolled,
            @DecimalMin("0.00") BigDecimal citMonthly,
            @DecimalMin("0.00") BigDecimal lifeInsuranceAnnual,
            @DecimalMin("0.00") BigDecimal medicalInsuranceAnnual,
            @DecimalMin("0.00") BigDecimal remoteAreaAllowance,
            boolean disabledExemption,
            @DecimalMin("0.00") BigDecimal consultantTdsRate,
            @DecimalMin("0.00") BigDecimal nightShiftAllowanceRate,
            HrEmployee.ShiftCode defaultShift,
            Long userId,
            Long doctorId,
            String revisionReason
    ) {}

    public record EmployeeResponse(
            Long id,
            String employeeCode,
            String fullName,
            HrEmployee.Gender gender,
            String email,
            String phone,
            String departmentName,
            String departmentCode,
            String designation,
            HrEmployee.EmploymentType employmentType,
            HrEmployee.Status status,
            LocalDate joinDate,
            LocalDate exitDate,
            LocalDate probationEndDate,
            LocalDate contractEndDate,
            HrEmployee.MaritalStatus maritalStatus,
            String panNumber,
            String citizenshipNumber,
            String ssfNumber,
            String licenseCouncil,
            String licenseNumber,
            LocalDate licenseExpiryDate,
            String bankName,
            String bankBranch,
            String bankAccountNumber,
            BigDecimal basicSalary,
            BigDecimal allowances,
            boolean ssfEnrolled,
            boolean pfEnrolled,
            BigDecimal citMonthly,
            BigDecimal lifeInsuranceAnnual,
            BigDecimal medicalInsuranceAnnual,
            BigDecimal remoteAreaAllowance,
            boolean disabledExemption,
            BigDecimal consultantTdsRate,
            BigDecimal nightShiftAllowanceRate,
            HrEmployee.ShiftCode defaultShift,
            Long userId,
            Long doctorId
    ) {
        public static EmployeeResponse from(HrEmployee e) {
            return new EmployeeResponse(
                    e.getId(), e.getEmployeeCode(), e.getFullName(), e.getGender(),
                    e.getEmail(), e.getPhone(), e.getDepartmentName(), e.getDepartmentCode(),
                    e.getDesignation(), e.getEmploymentType(), e.getStatus(),
                    e.getJoinDate(), e.getExitDate(), e.getProbationEndDate(), e.getContractEndDate(),
                    e.getMaritalStatus(), e.getPanNumber(), e.getCitizenshipNumber(), e.getSsfNumber(),
                    e.getLicenseCouncil(), e.getLicenseNumber(), e.getLicenseExpiryDate(),
                    e.getBankName(), e.getBankBranch(), e.getBankAccountNumber(),
                    e.getBasicSalary(), e.getAllowances(), e.isSsfEnrolled(), e.isPfEnrolled(),
                    e.getCitMonthly(), e.getLifeInsuranceAnnual(), e.getMedicalInsuranceAnnual(),
                    e.getRemoteAreaAllowance(), e.isDisabledExemption(), e.getConsultantTdsRate(),
                    e.getNightShiftAllowanceRate(), e.getDefaultShift(), e.getUserId(), e.getDoctorId()
            );
        }
    }

    public record SalaryRevisionResponse(
            Long id,
            Long employeeId,
            LocalDate effectiveDate,
            BigDecimal oldBasic,
            BigDecimal newBasic,
            BigDecimal oldAllowances,
            BigDecimal newAllowances,
            String oldDesignation,
            String newDesignation,
            String reason,
            String createdBy,
            Instant createdAt
    ) {
        public static SalaryRevisionResponse from(HrSalaryRevision r) {
            return new SalaryRevisionResponse(
                    r.getId(), r.getEmployee().getId(), r.getEffectiveDate(),
                    r.getOldBasic(), r.getNewBasic(), r.getOldAllowances(), r.getNewAllowances(),
                    r.getOldDesignation(), r.getNewDesignation(), r.getReason(),
                    r.getCreatedBy(), r.getCreatedAt()
            );
        }
    }

    public record HrComplianceAlert(
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String alertType, // LICENSE_EXPIRED, LICENSE_EXPIRING, PROBATION_ENDING, CONTRACT_EXPIRING
            String severity,  // CRITICAL, WARNING
            String detail,
            LocalDate dueDate,
            long daysRemaining
    ) {}

    public record AttendanceMarkRequest(
            @NotNull Long employeeId,
            @NotNull LocalDate attendanceDate,
            @NotNull HrAttendance.Status status,
            HrEmployee.ShiftCode shiftCode,
            Boolean nightShift,
            String checkInTime,
            String checkOutTime,
            BigDecimal overtimeHours,
            String remarks
    ) {}

    public record BulkAttendanceRequest(
            @NotNull LocalDate attendanceDate,
            @NotNull HrAttendance.Status status,
            HrEmployee.ShiftCode shiftCode,
            String checkInTime,
            String checkOutTime,
            List<Long> employeeIds,
            boolean overwriteExisting
    ) {}

    public record BiometricPunchRow(
            @NotBlank String employeeCode,
            @NotNull LocalDate attendanceDate,
            String checkInTime,
            String checkOutTime,
            HrAttendance.Status status,
            HrEmployee.ShiftCode shiftCode,
            BigDecimal overtimeHours,
            String remarks
    ) {}

    public record BiometricImportRequest(
            @NotNull List<BiometricPunchRow> rows
    ) {}

    public record BiometricImportResult(
            int importedCount,
            int skippedCount,
            List<String> errors
    ) {}

    public record AttendanceResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String departmentName,
            LocalDate attendanceDate,
            HrAttendance.Status status,
            HrEmployee.ShiftCode shiftCode,
            boolean nightShift,
            String checkInTime,
            String checkOutTime,
            BigDecimal overtimeHours,
            HrAttendance.Source source,
            String remarks
    ) {
        public static AttendanceResponse from(HrAttendance a) {
            return new AttendanceResponse(
                    a.getId(), a.getEmployee().getId(), a.getEmployee().getEmployeeCode(),
                    a.getEmployee().getFullName(), a.getEmployee().getDesignation(),
                    a.getEmployee().getDepartmentName(),
                    a.getAttendanceDate(), a.getStatus(), a.getShiftCode(), a.isNightShift(),
                    a.getCheckInTime(), a.getCheckOutTime(),
                    a.getOvertimeHours(), a.getSource(), a.getRemarks()
            );
        }
    }

    public record MonthlyAttendanceSummaryRow(
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String departmentName,
            int workingDays,
            int presentDays,
            int lateDays,
            int halfDays,
            int absentDays,
            int leaveDays,
            int holidayDays,
            int nightShifts,
            BigDecimal totalOvertimeHours
    ) {}

    public record LeaveBalanceResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String departmentName,
            int leaveYear,
            HrLeaveRequest.LeaveType leaveType,
            BigDecimal allocatedDays,
            BigDecimal carriedForwardDays,
            BigDecimal usedDays,
            BigDecimal remainingDays
    ) {
        public static LeaveBalanceResponse from(HrLeaveBalance b) {
            return new LeaveBalanceResponse(
                    b.getId(), b.getEmployee().getId(), b.getEmployee().getEmployeeCode(),
                    b.getEmployee().getFullName(), b.getEmployee().getDepartmentName(),
                    b.getLeaveYear(), b.getLeaveType(),
                    b.getAllocatedDays(), b.getCarriedForwardDays(),
                    b.getUsedDays(), b.getRemainingDays()
            );
        }
    }

    public record LeaveBalanceUpdateRequest(
            @NotNull @DecimalMin("0.0") BigDecimal allocatedDays,
            @NotNull @DecimalMin("0.0") BigDecimal carriedForwardDays
    ) {}

    public record LeaveCreateRequest(
            @NotNull Long employeeId,
            @NotNull HrLeaveRequest.LeaveType leaveType,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            BigDecimal daysCount,
            String reason
    ) {}

    public record SelfLeaveCreateRequest(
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

    public record SalaryAdvanceCreateRequest(
            @NotNull Long employeeId,
            LocalDate advanceDate,
            @NotNull @DecimalMin("1.00") BigDecimal principalAmount,
            @NotNull @DecimalMin("1.00") BigDecimal monthlyEmi,
            String reason
    ) {}

    public record SalaryAdvanceDisburseRequest(
            Long paymentAccountId
    ) {}

    public record SalaryAdvanceResponse(
            Long id,
            String advanceNumber,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            LocalDate advanceDate,
            BigDecimal principalAmount,
            BigDecimal monthlyEmi,
            BigDecimal recoveredAmount,
            BigDecimal remainingAmount,
            HrSalaryAdvance.Status status,
            String reason,
            Long paymentAccountId,
            Long journalEntryId,
            String disbursedBy,
            Instant disbursedAt
    ) {
        public static SalaryAdvanceResponse from(HrSalaryAdvance a) {
            return new SalaryAdvanceResponse(
                    a.getId(), a.getAdvanceNumber(), a.getEmployee().getId(),
                    a.getEmployee().getEmployeeCode(), a.getEmployee().getFullName(),
                    a.getEmployee().getDesignation(), a.getAdvanceDate(),
                    a.getPrincipalAmount(), a.getMonthlyEmi(), a.getRecoveredAmount(),
                    a.getRemainingAmount(), a.getStatus(), a.getReason(),
                    a.getPaymentAccountId(), a.getJournalEntryId(),
                    a.getDisbursedBy(), a.getDisbursedAt()
            );
        }
    }

    public record PayrollGenerateRequest(
            @Min(2020) @Max(2100) int payYear,
            @Min(1) @Max(12) int payMonth,
            String periodLabel,
            boolean includeFestivalBonus,
            String notes
    ) {}

    public record PayrollItemUpdateRequest(
            BigDecimal overtimeHours,
            BigDecimal nightShiftAllowance,
            BigDecimal bonus,
            BigDecimal festivalBonus,
            BigDecimal advanceRecovery,
            BigDecimal otherDeductions,
            BigDecimal manualTdsTax,
            boolean clearManualTds,
            String adjustmentRemarks
    ) {}

    public record PayrollPayRequest(
            Long paymentAccountId
    ) {}

    public record StatutoryRemitRequest(
            Long paymentAccountId,
            @NotBlank String voucherRef
    ) {}

    public record PayrollItemResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String departmentName,
            String departmentCode,
            String panNumber,
            String ssfNumber,
            int workingDays,
            BigDecimal presentDays,
            BigDecimal absentDays,
            BigDecimal leaveDays,
            BigDecimal unpaidLeaveDays,
            BigDecimal overtimeHours,
            int nightShiftsCount,
            BigDecimal basicSalary,
            BigDecimal allowances,
            BigDecimal overtimePay,
            BigDecimal nightShiftAllowance,
            BigDecimal bonus,
            BigDecimal festivalBonus,
            BigDecimal grossSalary,
            BigDecimal ssfEmployee,
            BigDecimal ssfEmployer,
            BigDecimal pfEmployee,
            BigDecimal pfEmployer,
            BigDecimal citDeduction,
            BigDecimal sstTax,
            BigDecimal incomeTaxTds,
            BigDecimal tdsTax,
            BigDecimal femaleTaxRebate,
            BigDecimal annualTaxableIncome,
            BigDecimal advanceRecovery,
            BigDecimal otherDeductions,
            boolean manualTdsOverride,
            BigDecimal netSalary,
            String bankName,
            String bankAccountNumber,
            String adjustmentRemarks
    ) {
        public static PayrollItemResponse from(HrPayrollItem i) {
            return new PayrollItemResponse(
                    i.getId(), i.getEmployee().getId(), i.getEmployeeCode(), i.getEmployeeName(),
                    i.getDesignation(), i.getDepartmentName(), i.getDepartmentCode(),
                    i.getPanNumber(), i.getSsfNumber(),
                    i.getWorkingDays(), i.getPresentDays(), i.getAbsentDays(),
                    i.getLeaveDays(), i.getUnpaidLeaveDays(),
                    i.getOvertimeHours(), i.getNightShiftsCount(),
                    i.getBasicSalary(), i.getAllowances(), i.getOvertimePay(), i.getNightShiftAllowance(),
                    i.getBonus(), i.getFestivalBonus(), i.getGrossSalary(),
                    i.getSsfEmployee(), i.getSsfEmployer(), i.getPfEmployee(), i.getPfEmployer(),
                    i.getCitDeduction(), i.getSstTax(), i.getIncomeTaxTds(), i.getTdsTax(),
                    i.getFemaleTaxRebate(), i.getAnnualTaxableIncome(),
                    i.getAdvanceRecovery(), i.getOtherDeductions(), i.isManualTdsOverride(),
                    i.getNetSalary(), i.getBankName(), i.getBankAccountNumber(), i.getAdjustmentRemarks()
            );
        }
    }

    public record PayrollRunSummary(
            Long id,
            String runNumber,
            int payYear,
            int payMonth,
            String periodLabel,
            boolean festivalRun,
            HrPayrollRun.Status status,
            int employeeCount,
            BigDecimal totalGross,
            BigDecimal totalBonus,
            BigDecimal totalSsfEmployee,
            BigDecimal totalSsfEmployer,
            BigDecimal totalPfEmployee,
            BigDecimal totalPfEmployer,
            BigDecimal totalCit,
            BigDecimal totalTds,
            BigDecimal totalAdvanceRecovery,
            BigDecimal totalDeductions,
            BigDecimal totalNetPay,
            Long journalEntryId,
            Long paymentAccountId,
            Long paymentJournalEntryId,
            String approvedBy,
            Instant approvedAt,
            String paidBy,
            Instant paidAt,
            boolean ssfRemitted,
            Instant ssfRemittedAt,
            String ssfRemittedBy,
            String ssfVoucherRef,
            Long ssfJournalEntryId,
            boolean tdsRemitted,
            Instant tdsRemittedAt,
            String tdsRemittedBy,
            String tdsVoucherRef,
            Long tdsJournalEntryId
    ) {
        public static PayrollRunSummary from(HrPayrollRun r) {
            return new PayrollRunSummary(
                    r.getId(), r.getRunNumber(), r.getPayYear(), r.getPayMonth(), r.getPeriodLabel(),
                    r.isFestivalRun(), r.getStatus(), r.getEmployeeCount(), r.getTotalGross(),
                    r.getTotalBonus(), r.getTotalSsfEmployee(), r.getTotalSsfEmployer(),
                    r.getTotalPfEmployee(), r.getTotalPfEmployer(), r.getTotalCit(),
                    r.getTotalTds(), r.getTotalAdvanceRecovery(),
                    r.getTotalDeductions(), r.getTotalNetPay(),
                    r.getJournalEntryId(), r.getPaymentAccountId(), r.getPaymentJournalEntryId(),
                    r.getApprovedBy(), r.getApprovedAt(), r.getPaidBy(), r.getPaidAt(),
                    r.isSsfRemitted(), r.getSsfRemittedAt(), r.getSsfRemittedBy(), r.getSsfVoucherRef(), r.getSsfJournalEntryId(),
                    r.isTdsRemitted(), r.getTdsRemittedAt(), r.getTdsRemittedBy(), r.getTdsVoucherRef(), r.getTdsJournalEntryId()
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

    public record MyPayslipEntry(
            PayrollRunSummary run,
            PayrollItemResponse item
    ) {}

    public record EmployeeSelfPortalResponse(
            boolean linked,
            EmployeeResponse employee,
            List<LeaveBalanceResponse> leaveBalances,
            List<LeaveResponse> leaves,
            List<MyPayslipEntry> payslips
    ) {}

    public record HrOverview(
            long activeEmployees,
            long presentToday,
            long pendingLeaves,
            long complianceAlertCount,
            BigDecimal outstandingAdvances,
            BigDecimal monthlyPayrollCommitment,
            PayrollRunSummary latestPayroll
    ) {}

    // --- 24/7 Duty Roster Planner ---

    public record DutyRosterAssignItem(
            @NotNull Long employeeId,
            @NotNull LocalDate rosterDate,
            @NotBlank String shiftCode,
            String wardOrStation,
            String notes
    ) {}

    public record DutyRosterBatchRequest(
            @NotNull List<DutyRosterAssignItem> entries
    ) {}

    public record DutyRosterResponse(
            Long id,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String departmentName,
            LocalDate rosterDate,
            String shiftCode,
            String wardOrStation,
            String notes
    ) {}

    public record RosterSyncResult(
            LocalDate date,
            int syncedCount,
            int skippedExisting
    ) {}

    // --- Nepal Public & Clinic Holidays ---

    public record HolidayRequest(
            @NotNull LocalDate holidayDate,
            @NotBlank String name,
            String holidayType,
            Boolean paidHoliday,
            String notes
    ) {}

    public record HolidayResponse(
            Long id,
            LocalDate holidayDate,
            String name,
            String holidayType,
            boolean paidHoliday,
            String notes
    ) {
        public static HolidayResponse from(HrHoliday h) {
            return new HolidayResponse(
                    h.getId(), h.getHolidayDate(), h.getName(),
                    h.getHolidayType(), h.isPaidHoliday(), h.getNotes()
            );
        }
    }

    // --- Full & Final (F&F) Exit Settlement ---

    public record ExitSettlementPreview(
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            LocalDate joinDate,
            LocalDate exitDate,
            long completedMonths,
            boolean ssfEnrolled,
            BigDecimal finalMonthSalary,
            BigDecimal unusedLeaveDays,
            BigDecimal leaveEncashmentAmount,
            BigDecimal gratuityAmount,
            BigDecimal outstandingAdvance,
            BigDecimal suggestedTds,
            BigDecimal netPayable
    ) {}

    public record ExitSettlementRequest(
            @NotNull Long employeeId,
            @NotNull LocalDate exitDate,
            String exitType,
            BigDecimal finalMonthSalary,
            BigDecimal unusedLeaveDays,
            BigDecimal leaveEncashmentAmount,
            BigDecimal gratuityAmount,
            BigDecimal otherDues,
            BigDecimal advanceDeduction,
            BigDecimal tdsDeduction,
            BigDecimal otherDeductions,
            String paymentMethod,
            Boolean settleImmediately,
            String notes
    ) {}

    public record ExitSettlementResponse(
            Long id,
            String settlementNumber,
            Long employeeId,
            String employeeCode,
            String employeeName,
            String designation,
            String departmentName,
            LocalDate exitDate,
            String exitType,
            BigDecimal finalMonthSalary,
            BigDecimal unusedLeaveDays,
            BigDecimal leaveEncashmentAmount,
            BigDecimal gratuityAmount,
            BigDecimal otherDues,
            BigDecimal advanceDeduction,
            BigDecimal tdsDeduction,
            BigDecimal otherDeductions,
            BigDecimal netPayable,
            String paymentMethod,
            String status,
            Instant settledAt,
            String settledBy,
            Long journalEntryId,
            String notes
    ) {}

    // --- Employee Self-Service Clock-In / Clock-Out ---

    public record SelfClockRequest(
            @NotBlank String action, // IN or OUT
            String remarks
    ) {}

    // --- HR & Payroll Analytics ---

    public record HrDepartmentCostPoint(
            String department,
            int headcount,
            BigDecimal monthlyPayroll,
            BigDecimal percent
    ) {}

    public record HrPayrollTrendPoint(
            String periodLabel,
            int headcount,
            BigDecimal grossSalary,
            BigDecimal netSalary,
            BigDecimal employerStatutory,
            BigDecimal totalCost
    ) {}

    public record HrEmploymentMixPoint(
            String employmentType,
            int count
    ) {}

    public record HrAnalyticsResponse(
            int activeHeadcount,
            int totalHeadcount,
            BigDecimal monthlyBasicTotal,
            BigDecimal monthlyAllowanceTotal,
            BigDecimal averageSalary,
            List<HrDepartmentCostPoint> departmentBreakdown,
            List<HrPayrollTrendPoint> payrollTrend,
            List<HrEmploymentMixPoint> employmentMix
    ) {}

    // --- Annual IRD Salary & Tax Withheld Certificate ---

    public record AnnualTaxCertificateMonthRow(
            String periodLabel,
            BigDecimal grossSalary,
            BigDecimal ssfOrPfEmployee,
            BigDecimal citDeduction,
            BigDecimal sstTax,
            BigDecimal incomeTaxTds,
            BigDecimal netSalary
    ) {}

    public record AnnualTaxCertificateResponse(
            int year,
            EmployeeResponse employee,
            int monthsPaid,
            BigDecimal totalBasic,
            BigDecimal totalAllowances,
            BigDecimal totalBonusAndOt,
            BigDecimal totalGross,
            BigDecimal totalSsfEmployee,
            BigDecimal totalSsfEmployer,
            BigDecimal totalPfEmployee,
            BigDecimal totalCit,
            BigDecimal totalSst,
            BigDecimal totalIncomeTax,
            BigDecimal totalTaxWithheld,
            BigDecimal totalNetPaid,
            List<AnnualTaxCertificateMonthRow> monthlyBreakdown
    ) {}
}
