package np.com.lims.billing.entity;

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
@Table(name = "billing_counter_shift")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class BillingCounterShift extends BaseEntity {

    public static final String STATUS_OPEN = "OPEN";
    public static final String STATUS_CLOSED = "CLOSED";

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "branch_id")
    private Long branchId;

    @Column(name = "counter_name", nullable = false, length = 60)
    private String counterName;

    @Column(name = "cashier_username", nullable = false, length = 100)
    private String cashierUsername;

    @Column(name = "cashier_name", nullable = false, length = 140)
    private String cashierName;

    @Column(nullable = false, length = 20)
    private String status = STATUS_OPEN;

    @Column(name = "opened_at", nullable = false)
    private Instant openedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "opening_float", nullable = false, precision = 12, scale = 2)
    private BigDecimal openingFloat = BigDecimal.ZERO;

    @Column(name = "total_cash_collected", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalCashCollected = BigDecimal.ZERO;

    @Column(name = "total_card_collected", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalCardCollected = BigDecimal.ZERO;

    @Column(name = "total_wallet_collected", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalWalletCollected = BigDecimal.ZERO;

    @Column(name = "total_bank_collected", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalBankCollected = BigDecimal.ZERO;

    @Column(name = "total_cheque_collected", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalChequeCollected = BigDecimal.ZERO;

    @Column(name = "total_refunds", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalRefunds = BigDecimal.ZERO;

    @Column(name = "expected_cash", nullable = false, precision = 12, scale = 2)
    private BigDecimal expectedCash = BigDecimal.ZERO;

    @Column(name = "counted_cash", precision = 12, scale = 2)
    private BigDecimal countedCash;

    @Column(name = "cash_variance", precision = 12, scale = 2)
    private BigDecimal cashVariance;

    @Column(name = "transaction_count", nullable = false)
    private int transactionCount = 0;

    @Column(name = "denomination_json", columnDefinition = "TEXT")
    private String denominationJson;

    @Column(name = "closing_notes", length = 500)
    private String closingNotes;

    protected BillingCounterShift() {
    }

    public static BillingCounterShift open(Long branchId, String counterName, String cashierUsername,
                                           String cashierName, BigDecimal openingFloat, Instant now) {
        BillingCounterShift s = new BillingCounterShift();
        s.branchId = branchId;
        s.counterName = counterName;
        s.cashierUsername = cashierUsername;
        s.cashierName = cashierName;
        s.status = STATUS_OPEN;
        s.openedAt = now;
        s.openingFloat = openingFloat != null ? openingFloat : BigDecimal.ZERO;
        s.expectedCash = s.openingFloat;
        return s;
    }

    public void close(BigDecimal cash, BigDecimal card, BigDecimal wallet, BigDecimal bank,
                      BigDecimal cheque, BigDecimal refunds, int txCount,
                      BigDecimal countedCash, String denominationJson, String closingNotes, Instant now) {
        this.totalCashCollected = nvl(cash);
        this.totalCardCollected = nvl(card);
        this.totalWalletCollected = nvl(wallet);
        this.totalBankCollected = nvl(bank);
        this.totalChequeCollected = nvl(cheque);
        this.totalRefunds = nvl(refunds);
        this.transactionCount = txCount;
        this.expectedCash = nvl(this.openingFloat).add(this.totalCashCollected).subtract(this.totalRefunds);
        this.countedCash = countedCash != null ? countedCash : this.expectedCash;
        this.cashVariance = this.countedCash.subtract(this.expectedCash);
        this.denominationJson = denominationJson;
        this.closingNotes = closingNotes;
        this.status = STATUS_CLOSED;
        this.closedAt = now;
    }

    private static BigDecimal nvl(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public Long getBranchId() { return branchId; }
    public String getCounterName() { return counterName; }
    public String getCashierUsername() { return cashierUsername; }
    public String getCashierName() { return cashierName; }
    public String getStatus() { return status; }
    public Instant getOpenedAt() { return openedAt; }
    public Instant getClosedAt() { return closedAt; }
    public BigDecimal getOpeningFloat() { return openingFloat; }
    public BigDecimal getTotalCashCollected() { return totalCashCollected; }
    public BigDecimal getTotalCardCollected() { return totalCardCollected; }
    public BigDecimal getTotalWalletCollected() { return totalWalletCollected; }
    public BigDecimal getTotalBankCollected() { return totalBankCollected; }
    public BigDecimal getTotalChequeCollected() { return totalChequeCollected; }
    public BigDecimal getTotalRefunds() { return totalRefunds; }
    public BigDecimal getExpectedCash() { return expectedCash; }
    public BigDecimal getCountedCash() { return countedCash; }
    public BigDecimal getCashVariance() { return cashVariance; }
    public int getTransactionCount() { return transactionCount; }
    public String getDenominationJson() { return denominationJson; }
    public String getClosingNotes() { return closingNotes; }
}
