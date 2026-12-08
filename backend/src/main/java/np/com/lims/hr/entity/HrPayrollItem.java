package np.com.lims.hr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "hr_payroll_item")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrPayrollItem extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "payroll_run_id", nullable = false)
    private HrPayrollRun payrollRun;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private HrEmployee employee;

    @Column(name = "employee_code", nullable = false, length = 30)
    private String employeeCode;

    @Column(name = "employee_name", nullable = false, length = 150)
    private String employeeName;

    @Column(nullable = false, length = 100)
    private String designation;

    @Column(name = "department_name", length = 100)
    private String departmentName;

    @Column(name = "department_code", length = 30)
    private String departmentCode;

    @Column(name = "pan_number", length = 30)
    private String panNumber;

    @Column(name = "ssf_number", length = 50)
    private String ssfNumber;

    @Column(name = "working_days", nullable = false)
    private int workingDays = 30;

    @Column(name = "present_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal presentDays = BigDecimal.valueOf(30);

    @Column(name = "absent_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal absentDays = BigDecimal.ZERO;

    @Column(name = "leave_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal leaveDays = BigDecimal.ZERO;

    @Column(name = "unpaid_leave_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal unpaidLeaveDays = BigDecimal.ZERO;

    @Column(name = "overtime_hours", nullable = false, precision = 6, scale = 2)
    private BigDecimal overtimeHours = BigDecimal.ZERO;

    @Column(name = "night_shifts_count", nullable = false)
    private int nightShiftsCount = 0;

    @Column(name = "basic_salary", nullable = false, precision = 14, scale = 2)
    private BigDecimal basicSalary = BigDecimal.ZERO;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal allowances = BigDecimal.ZERO;

    @Column(name = "overtime_pay", nullable = false, precision = 14, scale = 2)
    private BigDecimal overtimePay = BigDecimal.ZERO;

    @Column(name = "night_shift_allowance", nullable = false, precision = 14, scale = 2)
    private BigDecimal nightShiftAllowance = BigDecimal.ZERO;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal bonus = BigDecimal.ZERO;

    @Column(name = "festival_bonus", nullable = false, precision = 14, scale = 2)
    private BigDecimal festivalBonus = BigDecimal.ZERO;

    @Column(name = "gross_salary", nullable = false, precision = 14, scale = 2)
    private BigDecimal grossSalary = BigDecimal.ZERO;

    @Column(name = "ssf_employee", nullable = false, precision = 14, scale = 2)
    private BigDecimal ssfEmployee = BigDecimal.ZERO;

    @Column(name = "ssf_employer", nullable = false, precision = 14, scale = 2)
    private BigDecimal ssfEmployer = BigDecimal.ZERO;

    @Column(name = "pf_employee", nullable = false, precision = 14, scale = 2)
    private BigDecimal pfEmployee = BigDecimal.ZERO;

    @Column(name = "pf_employer", nullable = false, precision = 14, scale = 2)
    private BigDecimal pfEmployer = BigDecimal.ZERO;

    @Column(name = "cit_deduction", nullable = false, precision = 14, scale = 2)
    private BigDecimal citDeduction = BigDecimal.ZERO;

    @Column(name = "sst_tax", nullable = false, precision = 14, scale = 2)
    private BigDecimal sstTax = BigDecimal.ZERO;

    @Column(name = "income_tax_tds", nullable = false, precision = 14, scale = 2)
    private BigDecimal incomeTaxTds = BigDecimal.ZERO;

    @Column(name = "tds_tax", nullable = false, precision = 14, scale = 2)
    private BigDecimal tdsTax = BigDecimal.ZERO;

    @Column(name = "female_tax_rebate", nullable = false, precision = 14, scale = 2)
    private BigDecimal femaleTaxRebate = BigDecimal.ZERO;

    @Column(name = "annual_taxable_income", nullable = false, precision = 14, scale = 2)
    private BigDecimal annualTaxableIncome = BigDecimal.ZERO;

    @Column(name = "advance_recovery", nullable = false, precision = 14, scale = 2)
    private BigDecimal advanceRecovery = BigDecimal.ZERO;

    @Column(name = "other_deductions", nullable = false, precision = 14, scale = 2)
    private BigDecimal otherDeductions = BigDecimal.ZERO;

    @Column(name = "manual_tds_override", nullable = false)
    private boolean manualTdsOverride = false;

    @Column(name = "net_salary", nullable = false, precision = 14, scale = 2)
    private BigDecimal netSalary = BigDecimal.ZERO;

    @Column(name = "bank_name", length = 120)
    private String bankName;

    @Column(name = "bank_account_number", length = 60)
    private String bankAccountNumber;

    @Column(name = "adjustment_remarks", length = 300)
    private String adjustmentRemarks;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public HrPayrollRun getPayrollRun() { return payrollRun; }
    public void setPayrollRun(HrPayrollRun payrollRun) { this.payrollRun = payrollRun; }
    public HrEmployee getEmployee() { return employee; }
    public void setEmployee(HrEmployee employee) { this.employee = employee; }
    public String getEmployeeCode() { return employeeCode; }
    public void setEmployeeCode(String employeeCode) { this.employeeCode = employeeCode; }
    public String getEmployeeName() { return employeeName; }
    public void setEmployeeName(String employeeName) { this.employeeName = employeeName; }
    public String getDesignation() { return designation; }
    public void setDesignation(String designation) { this.designation = designation; }
    public String getDepartmentName() { return departmentName; }
    public void setDepartmentName(String departmentName) { this.departmentName = departmentName; }
    public String getDepartmentCode() { return departmentCode; }
    public void setDepartmentCode(String departmentCode) { this.departmentCode = departmentCode; }
    public String getPanNumber() { return panNumber; }
    public void setPanNumber(String panNumber) { this.panNumber = panNumber; }
    public String getSsfNumber() { return ssfNumber; }
    public void setSsfNumber(String ssfNumber) { this.ssfNumber = ssfNumber; }
    public int getWorkingDays() { return workingDays; }
    public void setWorkingDays(int workingDays) { this.workingDays = workingDays; }
    public BigDecimal getPresentDays() { return presentDays; }
    public void setPresentDays(BigDecimal presentDays) { this.presentDays = presentDays; }
    public BigDecimal getAbsentDays() { return absentDays; }
    public void setAbsentDays(BigDecimal absentDays) { this.absentDays = absentDays; }
    public BigDecimal getLeaveDays() { return leaveDays; }
    public void setLeaveDays(BigDecimal leaveDays) { this.leaveDays = leaveDays; }
    public BigDecimal getUnpaidLeaveDays() { return unpaidLeaveDays; }
    public void setUnpaidLeaveDays(BigDecimal unpaidLeaveDays) { this.unpaidLeaveDays = unpaidLeaveDays; }
    public BigDecimal getOvertimeHours() { return overtimeHours; }
    public void setOvertimeHours(BigDecimal overtimeHours) { this.overtimeHours = overtimeHours; }
    public int getNightShiftsCount() { return nightShiftsCount; }
    public void setNightShiftsCount(int nightShiftsCount) { this.nightShiftsCount = nightShiftsCount; }
    public BigDecimal getBasicSalary() { return basicSalary; }
    public void setBasicSalary(BigDecimal basicSalary) { this.basicSalary = basicSalary; }
    public BigDecimal getAllowances() { return allowances; }
    public void setAllowances(BigDecimal allowances) { this.allowances = allowances; }
    public BigDecimal getOvertimePay() { return overtimePay; }
    public void setOvertimePay(BigDecimal overtimePay) { this.overtimePay = overtimePay; }
    public BigDecimal getNightShiftAllowance() { return nightShiftAllowance; }
    public void setNightShiftAllowance(BigDecimal nightShiftAllowance) { this.nightShiftAllowance = nightShiftAllowance; }
    public BigDecimal getBonus() { return bonus; }
    public void setBonus(BigDecimal bonus) { this.bonus = bonus; }
    public BigDecimal getFestivalBonus() { return festivalBonus; }
    public void setFestivalBonus(BigDecimal festivalBonus) { this.festivalBonus = festivalBonus; }
    public BigDecimal getGrossSalary() { return grossSalary; }
    public void setGrossSalary(BigDecimal grossSalary) { this.grossSalary = grossSalary; }
    public BigDecimal getSsfEmployee() { return ssfEmployee; }
    public void setSsfEmployee(BigDecimal ssfEmployee) { this.ssfEmployee = ssfEmployee; }
    public BigDecimal getSsfEmployer() { return ssfEmployer; }
    public void setSsfEmployer(BigDecimal ssfEmployer) { this.ssfEmployer = ssfEmployer; }
    public BigDecimal getPfEmployee() { return pfEmployee; }
    public void setPfEmployee(BigDecimal pfEmployee) { this.pfEmployee = pfEmployee; }
    public BigDecimal getPfEmployer() { return pfEmployer; }
    public void setPfEmployer(BigDecimal pfEmployer) { this.pfEmployer = pfEmployer; }
    public BigDecimal getCitDeduction() { return citDeduction; }
    public void setCitDeduction(BigDecimal citDeduction) { this.citDeduction = citDeduction; }
    public BigDecimal getSstTax() { return sstTax; }
    public void setSstTax(BigDecimal sstTax) { this.sstTax = sstTax; }
    public BigDecimal getIncomeTaxTds() { return incomeTaxTds; }
    public void setIncomeTaxTds(BigDecimal incomeTaxTds) { this.incomeTaxTds = incomeTaxTds; }
    public BigDecimal getTdsTax() { return tdsTax; }
    public void setTdsTax(BigDecimal tdsTax) { this.tdsTax = tdsTax; }
    public BigDecimal getFemaleTaxRebate() { return femaleTaxRebate; }
    public void setFemaleTaxRebate(BigDecimal femaleTaxRebate) { this.femaleTaxRebate = femaleTaxRebate; }
    public BigDecimal getAnnualTaxableIncome() { return annualTaxableIncome; }
    public void setAnnualTaxableIncome(BigDecimal annualTaxableIncome) { this.annualTaxableIncome = annualTaxableIncome; }
    public BigDecimal getAdvanceRecovery() { return advanceRecovery; }
    public void setAdvanceRecovery(BigDecimal advanceRecovery) { this.advanceRecovery = advanceRecovery; }
    public BigDecimal getOtherDeductions() { return otherDeductions; }
    public void setOtherDeductions(BigDecimal otherDeductions) { this.otherDeductions = otherDeductions; }
    public boolean isManualTdsOverride() { return manualTdsOverride; }
    public void setManualTdsOverride(boolean manualTdsOverride) { this.manualTdsOverride = manualTdsOverride; }
    public BigDecimal getNetSalary() { return netSalary; }
    public void setNetSalary(BigDecimal netSalary) { this.netSalary = netSalary; }
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public String getBankAccountNumber() { return bankAccountNumber; }
    public void setBankAccountNumber(String bankAccountNumber) { this.bankAccountNumber = bankAccountNumber; }
    public String getAdjustmentRemarks() { return adjustmentRemarks; }
    public void setAdjustmentRemarks(String adjustmentRemarks) { this.adjustmentRemarks = adjustmentRemarks; }
}
