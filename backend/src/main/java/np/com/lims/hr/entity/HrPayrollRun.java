package np.com.lims.hr.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "hr_payroll_run")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrPayrollRun extends BaseEntity {

    public enum Status { DRAFT, APPROVED, PAID, CANCELLED }

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "run_number", nullable = false, length = 50)
    private String runNumber;

    @Column(name = "pay_year", nullable = false)
    private int payYear;

    @Column(name = "pay_month", nullable = false)
    private int payMonth;

    @Column(name = "period_label", nullable = false, length = 50)
    private String periodLabel;

    @Column(name = "is_festival_run", nullable = false)
    private boolean festivalRun = false;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.DRAFT;

    @Column(name = "employee_count", nullable = false)
    private int employeeCount = 0;

    @Column(name = "total_gross", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalGross = BigDecimal.ZERO;

    @Column(name = "total_bonus", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalBonus = BigDecimal.ZERO;

    @Column(name = "total_ssf_employee", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalSsfEmployee = BigDecimal.ZERO;

    @Column(name = "total_ssf_employer", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalSsfEmployer = BigDecimal.ZERO;

    @Column(name = "total_pf_employee", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalPfEmployee = BigDecimal.ZERO;

    @Column(name = "total_pf_employer", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalPfEmployer = BigDecimal.ZERO;

    @Column(name = "total_cit", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalCit = BigDecimal.ZERO;

    @Column(name = "total_tds", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalTds = BigDecimal.ZERO;

    @Column(name = "total_advance_recovery", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalAdvanceRecovery = BigDecimal.ZERO;

    @Column(name = "total_deductions", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalDeductions = BigDecimal.ZERO;

    @Column(name = "total_net_pay", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalNetPay = BigDecimal.ZERO;

    @Column(name = "journal_entry_id")
    private Long journalEntryId;

    @Column(name = "payment_account_id")
    private Long paymentAccountId;

    @Column(name = "payment_journal_entry_id")
    private Long paymentJournalEntryId;

    @Column(name = "approved_by", length = 100)
    private String approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "paid_by", length = 100)
    private String paidBy;

    @Column(name = "paid_at")
    private Instant paidAt;

    @Column(name = "ssf_remitted", nullable = false)
    private boolean ssfRemitted = false;

    @Column(name = "ssf_remitted_at")
    private Instant ssfRemittedAt;

    @Column(name = "ssf_remitted_by", length = 100)
    private String ssfRemittedBy;

    @Column(name = "ssf_voucher_ref", length = 100)
    private String ssfVoucherRef;

    @Column(name = "ssf_journal_entry_id")
    private Long ssfJournalEntryId;

    @Column(name = "tds_remitted", nullable = false)
    private boolean tdsRemitted = false;

    @Column(name = "tds_remitted_at")
    private Instant tdsRemittedAt;

    @Column(name = "tds_remitted_by", length = 100)
    private String tdsRemittedBy;

    @Column(name = "tds_voucher_ref", length = 100)
    private String tdsVoucherRef;

    @Column(name = "tds_journal_entry_id")
    private Long tdsJournalEntryId;

    @Column(length = 500)
    private String notes;

    @OneToMany(mappedBy = "payrollRun", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("employeeCode ASC")
    private List<HrPayrollItem> items = new ArrayList<>();

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public void addItem(HrPayrollItem item) {
        item.setPayrollRun(this);
        this.items.add(item);
    }

    public void recomputeTotals() {
        BigDecimal gross = BigDecimal.ZERO;
        BigDecimal bonus = BigDecimal.ZERO;
        BigDecimal ssfEmp = BigDecimal.ZERO;
        BigDecimal ssfEmpr = BigDecimal.ZERO;
        BigDecimal pfEmp = BigDecimal.ZERO;
        BigDecimal pfEmpr = BigDecimal.ZERO;
        BigDecimal cit = BigDecimal.ZERO;
        BigDecimal tds = BigDecimal.ZERO;
        BigDecimal adv = BigDecimal.ZERO;
        BigDecimal otherDed = BigDecimal.ZERO;
        BigDecimal net = BigDecimal.ZERO;

        for (HrPayrollItem i : items) {
            gross = gross.add(nvl(i.getGrossSalary()));
            bonus = bonus.add(nvl(i.getBonus())).add(nvl(i.getFestivalBonus()));
            ssfEmp = ssfEmp.add(nvl(i.getSsfEmployee()));
            ssfEmpr = ssfEmpr.add(nvl(i.getSsfEmployer()));
            pfEmp = pfEmp.add(nvl(i.getPfEmployee()));
            pfEmpr = pfEmpr.add(nvl(i.getPfEmployer()));
            cit = cit.add(nvl(i.getCitDeduction()));
            tds = tds.add(nvl(i.getTdsTax()));
            adv = adv.add(nvl(i.getAdvanceRecovery()));
            otherDed = otherDed.add(nvl(i.getOtherDeductions()));
            net = net.add(nvl(i.getNetSalary()));
        }
        this.employeeCount = items.size();
        this.totalGross = gross;
        this.totalBonus = bonus;
        this.totalSsfEmployee = ssfEmp;
        this.totalSsfEmployer = ssfEmpr;
        this.totalPfEmployee = pfEmp;
        this.totalPfEmployer = pfEmpr;
        this.totalCit = cit;
        this.totalTds = tds;
        this.totalAdvanceRecovery = adv;
        this.totalDeductions = otherDed;
        this.totalNetPay = net;
    }

    private static BigDecimal nvl(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    public Long getOrganizationId() { return organizationId; }
    public String getRunNumber() { return runNumber; }
    public void setRunNumber(String runNumber) { this.runNumber = runNumber; }
    public int getPayYear() { return payYear; }
    public void setPayYear(int payYear) { this.payYear = payYear; }
    public int getPayMonth() { return payMonth; }
    public void setPayMonth(int payMonth) { this.payMonth = payMonth; }
    public String getPeriodLabel() { return periodLabel; }
    public void setPeriodLabel(String periodLabel) { this.periodLabel = periodLabel; }
    public boolean isFestivalRun() { return festivalRun; }
    public void setFestivalRun(boolean festivalRun) { this.festivalRun = festivalRun; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public int getEmployeeCount() { return employeeCount; }
    public void setEmployeeCount(int employeeCount) { this.employeeCount = employeeCount; }
    public BigDecimal getTotalGross() { return totalGross; }
    public void setTotalGross(BigDecimal totalGross) { this.totalGross = totalGross; }
    public BigDecimal getTotalBonus() { return totalBonus; }
    public void setTotalBonus(BigDecimal totalBonus) { this.totalBonus = totalBonus; }
    public BigDecimal getTotalSsfEmployee() { return totalSsfEmployee; }
    public void setTotalSsfEmployee(BigDecimal totalSsfEmployee) { this.totalSsfEmployee = totalSsfEmployee; }
    public BigDecimal getTotalSsfEmployer() { return totalSsfEmployer; }
    public void setTotalSsfEmployer(BigDecimal totalSsfEmployer) { this.totalSsfEmployer = totalSsfEmployer; }
    public BigDecimal getTotalPfEmployee() { return totalPfEmployee; }
    public void setTotalPfEmployee(BigDecimal totalPfEmployee) { this.totalPfEmployee = totalPfEmployee; }
    public BigDecimal getTotalPfEmployer() { return totalPfEmployer; }
    public void setTotalPfEmployer(BigDecimal totalPfEmployer) { this.totalPfEmployer = totalPfEmployer; }
    public BigDecimal getTotalCit() { return totalCit; }
    public void setTotalCit(BigDecimal totalCit) { this.totalCit = totalCit; }
    public BigDecimal getTotalTds() { return totalTds; }
    public void setTotalTds(BigDecimal totalTds) { this.totalTds = totalTds; }
    public BigDecimal getTotalAdvanceRecovery() { return totalAdvanceRecovery; }
    public void setTotalAdvanceRecovery(BigDecimal totalAdvanceRecovery) { this.totalAdvanceRecovery = totalAdvanceRecovery; }
    public BigDecimal getTotalDeductions() { return totalDeductions; }
    public void setTotalDeductions(BigDecimal totalDeductions) { this.totalDeductions = totalDeductions; }
    public BigDecimal getTotalNetPay() { return totalNetPay; }
    public void setTotalNetPay(BigDecimal totalNetPay) { this.totalNetPay = totalNetPay; }
    public Long getJournalEntryId() { return journalEntryId; }
    public void setJournalEntryId(Long journalEntryId) { this.journalEntryId = journalEntryId; }
    public Long getPaymentAccountId() { return paymentAccountId; }
    public void setPaymentAccountId(Long paymentAccountId) { this.paymentAccountId = paymentAccountId; }
    public Long getPaymentJournalEntryId() { return paymentJournalEntryId; }
    public void setPaymentJournalEntryId(Long paymentJournalEntryId) { this.paymentJournalEntryId = paymentJournalEntryId; }
    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
    public String getPaidBy() { return paidBy; }
    public void setPaidBy(String paidBy) { this.paidBy = paidBy; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant paidAt) { this.paidAt = paidAt; }
    public boolean isSsfRemitted() { return ssfRemitted; }
    public void setSsfRemitted(boolean ssfRemitted) { this.ssfRemitted = ssfRemitted; }
    public Instant getSsfRemittedAt() { return ssfRemittedAt; }
    public void setSsfRemittedAt(Instant ssfRemittedAt) { this.ssfRemittedAt = ssfRemittedAt; }
    public String getSsfRemittedBy() { return ssfRemittedBy; }
    public void setSsfRemittedBy(String ssfRemittedBy) { this.ssfRemittedBy = ssfRemittedBy; }
    public String getSsfVoucherRef() { return ssfVoucherRef; }
    public void setSsfVoucherRef(String ssfVoucherRef) { this.ssfVoucherRef = ssfVoucherRef; }
    public Long getSsfJournalEntryId() { return ssfJournalEntryId; }
    public void setSsfJournalEntryId(Long ssfJournalEntryId) { this.ssfJournalEntryId = ssfJournalEntryId; }
    public boolean isTdsRemitted() { return tdsRemitted; }
    public void setTdsRemitted(boolean tdsRemitted) { this.tdsRemitted = tdsRemitted; }
    public Instant getTdsRemittedAt() { return tdsRemittedAt; }
    public void setTdsRemittedAt(Instant tdsRemittedAt) { this.tdsRemittedAt = tdsRemittedAt; }
    public String getTdsRemittedBy() { return tdsRemittedBy; }
    public void setTdsRemittedBy(String tdsRemittedBy) { this.tdsRemittedBy = tdsRemittedBy; }
    public String getTdsVoucherRef() { return tdsVoucherRef; }
    public void setTdsVoucherRef(String tdsVoucherRef) { this.tdsVoucherRef = tdsVoucherRef; }
    public Long getTdsJournalEntryId() { return tdsJournalEntryId; }
    public void setTdsJournalEntryId(Long tdsJournalEntryId) { this.tdsJournalEntryId = tdsJournalEntryId; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public List<HrPayrollItem> getItems() { return items; }
}
