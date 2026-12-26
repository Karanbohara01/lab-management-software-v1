package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

/** Immutable stock movement. {@code quantity} is signed: positive adds stock, negative removes it. */
@Entity
@Table(name = "stock_transaction")
public class StockTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inventory_item_id", nullable = false)
    private InventoryItem item;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "inventory_batch_id")
    private InventoryBatch batch;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private StockTransactionType type;

    @Column(nullable = false, precision = 14, scale = 3)
    private BigDecimal quantity;

    @Column(name = "balance_after", nullable = false, precision = 14, scale = 3)
    private BigDecimal balanceAfter;

    @Column(name = "unit_cost", precision = 12, scale = 2)
    private BigDecimal unitCost;

    @Column(name = "total_cost", precision = 14, scale = 2)
    private BigDecimal totalCost;

    @Column(name = "discount_type", length = 16)
    private String discountType;

    @Column(name = "discount_value", precision = 12, scale = 2)
    private BigDecimal discountValue;

    @Column(name = "discount_amount", precision = 14, scale = 2)
    private BigDecimal discountAmount;

    @Column(name = "vat_rate", precision = 5, scale = 2)
    private BigDecimal vatRate;

    @Column(name = "vat_amount", precision = 14, scale = 2)
    private BigDecimal vatAmount;

    @Column(length = 300)
    private String reason;

    @Column(length = 120)
    private String reference;

    /**
     * What caused this movement, typed — {@code ("TEST_RESULT", resultId)} for a reagent consumed
     * by verifying a result. The free-text {@code reference} above carries the accession for
     * humans; that one covers every test on a specimen, so it can identify a movement's paperwork
     * but never the single result behind it.
     */
    @Column(name = "reference_type", length = 32)
    private String referenceType;

    @Column(name = "reference_id")
    private Long referenceId;

    @Column(name = "department_name", length = 100)
    private String departmentName;

    @Column(name = "performed_by", nullable = false, length = 100)
    private String performedBy;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected StockTransaction() {
    }

    public StockTransaction(InventoryItem item, InventoryBatch batch, StockTransactionType type, BigDecimal quantity,
                            BigDecimal balanceAfter, String reason, String reference, String performedBy) {
        this.item = item;
        this.batch = batch;
        this.type = type;
        this.quantity = quantity;
        this.balanceAfter = balanceAfter;
        this.reason = reason;
        this.reference = reference;
        this.performedBy = performedBy;
        this.occurredAt = Instant.now();
        this.departmentName = item != null && item.getDepartment() != null ? item.getDepartment().getName() : null;
        if (batch != null && batch.getUnitCost() != null && quantity != null) {
            this.unitCost = batch.getUnitCost();
            this.totalCost = quantity.abs().multiply(batch.getUnitCost()).setScale(2, RoundingMode.HALF_UP);
        }
    }

    public void setReference(String referenceType, Long referenceId) {
        this.referenceType = referenceType;
        this.referenceId = referenceId;
    }

    public void setPricingMetadata(String discountType, BigDecimal discountValue, BigDecimal discountAmount,
                                   BigDecimal vatRate, BigDecimal vatAmount) {
        this.discountType = discountType;
        this.discountValue = discountValue;
        this.discountAmount = discountAmount;
        this.vatRate = vatRate;
        this.vatAmount = vatAmount;
    }

    public String getReferenceType() {
        return referenceType;
    }

    public Long getReferenceId() {
        return referenceId;
    }

    public void setDepartmentName(String departmentName) {
        this.departmentName = departmentName;
    }

    public Long getId() { return id; }
    public InventoryItem getItem() { return item; }
    public InventoryBatch getBatch() { return batch; }
    public StockTransactionType getType() { return type; }
    public BigDecimal getQuantity() { return quantity; }
    public BigDecimal getBalanceAfter() { return balanceAfter; }
    public BigDecimal getUnitCost() { return unitCost; }
    public BigDecimal getTotalCost() { return totalCost; }
    public String getDiscountType() { return discountType; }
    public BigDecimal getDiscountValue() { return discountValue; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public BigDecimal getVatRate() { return vatRate; }
    public BigDecimal getVatAmount() { return vatAmount; }
    public String getReason() { return reason; }
    public String getReference() { return reference; }
    public String getDepartmentName() { return departmentName; }
    public String getPerformedBy() { return performedBy; }
    public Instant getOccurredAt() { return occurredAt; }
}
