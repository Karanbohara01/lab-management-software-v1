package np.com.lims.accounting.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "acc_cashier_shift")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class CashierShift extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "shift_number", nullable = false, length = 40)
    private String shiftNumber;

    @Column(name = "counter_name", nullable = false, length = 80)
    private String counterName;

    @Column(name = "cashier_username", nullable = false, length = 100)
    private String cashierUsername;

    @Column(name = "cashier_name", nullable = false, length = 120)
    private String cashierName;

    @Column(name = "opened_at", nullable = false)
    private Instant openedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(nullable = false, length = 20)
    private String status = "OPEN"; // OPEN, CLOSED, VERIFIED

    @Column(name = "opening_float", nullable = false, precision = 14, scale = 2)
    private BigDecimal openingFloat = BigDecimal.ZERO;

    @Column(name = "expected_cash", nullable = false, precision = 14, scale = 2)
    private BigDecimal expectedCash = BigDecimal.ZERO;

    @Column(name = "expected_bank", nullable = false, precision = 14, scale = 2)
    private BigDecimal expectedBank = BigDecimal.ZERO;

    @Column(name = "expected_wallet", nullable = false, precision = 14, scale = 2)
    private BigDecimal expectedWallet = BigDecimal.ZERO;

    @Column(name = "counted_cash", precision = 14, scale = 2)
    private BigDecimal countedCash;

    @Column(name = "variance_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal varianceAmount = BigDecimal.ZERO;

    @Column(name = "denominations_json", columnDefinition = "TEXT")
    private String denominationsJson;

    @Column(name = "variance_journal_id")
    private Long varianceJournalId;

    @Column(name = "verified_by", length = 100)
    private String verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getShiftNumber() { return shiftNumber; }
    public void setShiftNumber(String shiftNumber) { this.shiftNumber = shiftNumber; }
    public String getCounterName() { return counterName; }
    public void setCounterName(String counterName) { this.counterName = counterName; }
    public String getCashierUsername() { return cashierUsername; }
    public void setCashierUsername(String cashierUsername) { this.cashierUsername = cashierUsername; }
    public String getCashierName() { return cashierName; }
    public void setCashierName(String cashierName) { this.cashierName = cashierName; }
    public Instant getOpenedAt() { return openedAt; }
    public void setOpenedAt(Instant openedAt) { this.openedAt = openedAt; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public BigDecimal getOpeningFloat() { return openingFloat; }
    public void setOpeningFloat(BigDecimal openingFloat) { this.openingFloat = openingFloat; }
    public BigDecimal getExpectedCash() { return expectedCash; }
    public void setExpectedCash(BigDecimal expectedCash) { this.expectedCash = expectedCash; }
    public BigDecimal getExpectedBank() { return expectedBank; }
    public void setExpectedBank(BigDecimal expectedBank) { this.expectedBank = expectedBank; }
    public BigDecimal getExpectedWallet() { return expectedWallet; }
    public void setExpectedWallet(BigDecimal expectedWallet) { this.expectedWallet = expectedWallet; }
    public BigDecimal getCountedCash() { return countedCash; }
    public void setCountedCash(BigDecimal countedCash) { this.countedCash = countedCash; }
    public BigDecimal getVarianceAmount() { return varianceAmount; }
    public void setVarianceAmount(BigDecimal varianceAmount) { this.varianceAmount = varianceAmount; }
    public String getDenominationsJson() { return denominationsJson; }
    public void setDenominationsJson(String denominationsJson) { this.denominationsJson = denominationsJson; }
    public Long getVarianceJournalId() { return varianceJournalId; }
    public void setVarianceJournalId(Long varianceJournalId) { this.varianceJournalId = varianceJournalId; }
    public String getVerifiedBy() { return verifiedBy; }
    public void setVerifiedBy(String verifiedBy) { this.verifiedBy = verifiedBy; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(Instant verifiedAt) { this.verifiedAt = verifiedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
