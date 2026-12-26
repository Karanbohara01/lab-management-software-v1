package np.com.lims.hr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "hr_exit_settlement")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrExitSettlement extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "settlement_number", nullable = false, length = 40)
    private String settlementNumber;

    @Column(name = "employee_id", nullable = false)
    private Long employeeId;

    @Column(name = "exit_date", nullable = false)
    private LocalDate exitDate;

    @Column(name = "exit_type", nullable = false, length = 30)
    private String exitType = "RESIGNATION";

    @Column(name = "final_month_salary", nullable = false, precision = 14, scale = 2)
    private BigDecimal finalMonthSalary = BigDecimal.ZERO;

    @Column(name = "unused_leave_days", nullable = false, precision = 6, scale = 2)
    private BigDecimal unusedLeaveDays = BigDecimal.ZERO;

    @Column(name = "leave_encashment_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal leaveEncashmentAmount = BigDecimal.ZERO;

    @Column(name = "gratuity_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal gratuityAmount = BigDecimal.ZERO;

    @Column(name = "other_dues", nullable = false, precision = 14, scale = 2)
    private BigDecimal otherDues = BigDecimal.ZERO;

    @Column(name = "advance_deduction", nullable = false, precision = 14, scale = 2)
    private BigDecimal advanceDeduction = BigDecimal.ZERO;

    @Column(name = "tds_deduction", nullable = false, precision = 14, scale = 2)
    private BigDecimal tdsDeduction = BigDecimal.ZERO;

    @Column(name = "other_deductions", nullable = false, precision = 14, scale = 2)
    private BigDecimal otherDeductions = BigDecimal.ZERO;

    @Column(name = "net_payable", nullable = false, precision = 14, scale = 2)
    private BigDecimal netPayable = BigDecimal.ZERO;

    @Column(name = "payment_method", length = 30)
    private String paymentMethod;

    @Column(nullable = false, length = 20)
    private String status = "DRAFT"; // DRAFT, SETTLED

    @Column(name = "settled_at")
    private Instant settledAt;

    @Column(name = "settled_by", length = 100)
    private String settledBy;

    @Column(name = "journal_entry_id")
    private Long journalEntryId;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getSettlementNumber() { return settlementNumber; }
    public void setSettlementNumber(String settlementNumber) { this.settlementNumber = settlementNumber; }
    public Long getEmployeeId() { return employeeId; }
    public void setEmployeeId(Long employeeId) { this.employeeId = employeeId; }
    public LocalDate getExitDate() { return exitDate; }
    public void setExitDate(LocalDate exitDate) { this.exitDate = exitDate; }
    public String getExitType() { return exitType; }
    public void setExitType(String exitType) { this.exitType = exitType; }
    public BigDecimal getFinalMonthSalary() { return finalMonthSalary; }
    public void setFinalMonthSalary(BigDecimal finalMonthSalary) { this.finalMonthSalary = finalMonthSalary; }
    public BigDecimal getUnusedLeaveDays() { return unusedLeaveDays; }
    public void setUnusedLeaveDays(BigDecimal unusedLeaveDays) { this.unusedLeaveDays = unusedLeaveDays; }
    public BigDecimal getLeaveEncashmentAmount() { return leaveEncashmentAmount; }
    public void setLeaveEncashmentAmount(BigDecimal leaveEncashmentAmount) { this.leaveEncashmentAmount = leaveEncashmentAmount; }
    public BigDecimal getGratuityAmount() { return gratuityAmount; }
    public void setGratuityAmount(BigDecimal gratuityAmount) { this.gratuityAmount = gratuityAmount; }
    public BigDecimal getOtherDues() { return otherDues; }
    public void setOtherDues(BigDecimal otherDues) { this.otherDues = otherDues; }
    public BigDecimal getAdvanceDeduction() { return advanceDeduction; }
    public void setAdvanceDeduction(BigDecimal advanceDeduction) { this.advanceDeduction = advanceDeduction; }
    public BigDecimal getTdsDeduction() { return tdsDeduction; }
    public void setTdsDeduction(BigDecimal tdsDeduction) { this.tdsDeduction = tdsDeduction; }
    public BigDecimal getOtherDeductions() { return otherDeductions; }
    public void setOtherDeductions(BigDecimal otherDeductions) { this.otherDeductions = otherDeductions; }
    public BigDecimal getNetPayable() { return netPayable; }
    public void setNetPayable(BigDecimal netPayable) { this.netPayable = netPayable; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getSettledAt() { return settledAt; }
    public void setSettledAt(Instant settledAt) { this.settledAt = settledAt; }
    public String getSettledBy() { return settledBy; }
    public void setSettledBy(String settledBy) { this.settledBy = settledBy; }
    public Long getJournalEntryId() { return journalEntryId; }
    public void setJournalEntryId(Long journalEntryId) { this.journalEntryId = journalEntryId; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
