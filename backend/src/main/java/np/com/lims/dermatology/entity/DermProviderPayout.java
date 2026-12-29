package np.com.lims.dermatology.entity;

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
@Table(name = "derm_provider_payout")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DermProviderPayout extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "payout_number", nullable = false, length = 60)
    private String payoutNumber;

    @Column(name = "provider_id")
    private Long providerId;

    @Column(name = "provider_name", nullable = false, length = 160)
    private String providerName;

    @Column(name = "provider_role", nullable = false, length = 40)
    private String providerRole = "DERMATOLOGIST";

    @Column(name = "period_from", nullable = false)
    private LocalDate periodFrom;

    @Column(name = "period_to", nullable = false)
    private LocalDate periodTo;

    @Column(name = "sessions_count", nullable = false)
    private int sessionsCount = 0;

    @Column(name = "gross_procedure_revenue", nullable = false, precision = 14, scale = 2)
    private BigDecimal grossProcedureRevenue = BigDecimal.ZERO;

    @Column(name = "consumable_deduction", nullable = false, precision = 14, scale = 2)
    private BigDecimal consumableDeduction = BigDecimal.ZERO;

    @Column(name = "net_commissionable_base", nullable = false, precision = 14, scale = 2)
    private BigDecimal netCommissionableBase = BigDecimal.ZERO;

    @Column(name = "commission_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal commissionPct = new BigDecimal("30.00");

    @Column(name = "payout_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal payoutAmount = BigDecimal.ZERO;

    @Column(name = "tds_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal tdsPct = BigDecimal.ZERO;

    @Column(name = "tds_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal tdsAmount = BigDecimal.ZERO;

    @Column(name = "net_payable_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal netPayableAmount = BigDecimal.ZERO;

    @Column(nullable = false, length = 24)
    private String status = "APPROVED";

    @Column(name = "payment_method", length = 32)
    private String paymentMethod;

    @Column(name = "paid_at")
    private Instant paidAt;

    @Column(name = "journal_entry_id")
    private Long journalEntryId;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getPayoutNumber() { return payoutNumber; }
    public void setPayoutNumber(String payoutNumber) { this.payoutNumber = payoutNumber; }
    public Long getProviderId() { return providerId; }
    public void setProviderId(Long providerId) { this.providerId = providerId; }
    public String getProviderName() { return providerName; }
    public void setProviderName(String providerName) { this.providerName = providerName; }
    public String getProviderRole() { return providerRole; }
    public void setProviderRole(String providerRole) { this.providerRole = providerRole; }
    public LocalDate getPeriodFrom() { return periodFrom; }
    public void setPeriodFrom(LocalDate periodFrom) { this.periodFrom = periodFrom; }
    public LocalDate getPeriodTo() { return periodTo; }
    public void setPeriodTo(LocalDate periodTo) { this.periodTo = periodTo; }
    public int getSessionsCount() { return sessionsCount; }
    public void setSessionsCount(int sessionsCount) { this.sessionsCount = sessionsCount; }
    public BigDecimal getGrossProcedureRevenue() { return grossProcedureRevenue; }
    public void setGrossProcedureRevenue(BigDecimal grossProcedureRevenue) { this.grossProcedureRevenue = grossProcedureRevenue; }
    public BigDecimal getConsumableDeduction() { return consumableDeduction; }
    public void setConsumableDeduction(BigDecimal consumableDeduction) { this.consumableDeduction = consumableDeduction; }
    public BigDecimal getNetCommissionableBase() { return netCommissionableBase; }
    public void setNetCommissionableBase(BigDecimal netCommissionableBase) { this.netCommissionableBase = netCommissionableBase; }
    public BigDecimal getCommissionPct() { return commissionPct; }
    public void setCommissionPct(BigDecimal commissionPct) { this.commissionPct = commissionPct; }
    public BigDecimal getPayoutAmount() { return payoutAmount; }
    public void setPayoutAmount(BigDecimal payoutAmount) { this.payoutAmount = payoutAmount; }
    public BigDecimal getTdsPct() { return tdsPct; }
    public void setTdsPct(BigDecimal tdsPct) { this.tdsPct = tdsPct; }
    public BigDecimal getTdsAmount() { return tdsAmount; }
    public void setTdsAmount(BigDecimal tdsAmount) { this.tdsAmount = tdsAmount; }
    public BigDecimal getNetPayableAmount() { return netPayableAmount; }
    public void setNetPayableAmount(BigDecimal netPayableAmount) { this.netPayableAmount = netPayableAmount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant paidAt) { this.paidAt = paidAt; }
    public Long getJournalEntryId() { return journalEntryId; }
    public void setJournalEntryId(Long journalEntryId) { this.journalEntryId = journalEntryId; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
