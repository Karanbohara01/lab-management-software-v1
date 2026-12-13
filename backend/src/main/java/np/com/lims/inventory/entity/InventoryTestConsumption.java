package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * What one verified result consumed of one reagent — and what it could not.
 *
 * <p>Doing double duty on purpose. It is the once-only key: a result that is sent back for
 * correction and verified again finds its own row here and takes nothing further. And it is the
 * record of a shortfall, which nothing else can hold — a line that finds no usable stock writes no
 * {@link StockTransaction} at all, so without this row the attempt would leave no trace.
 */
@Entity
@Table(name = "inventory_test_consumption")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class InventoryTestConsumption extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "test_result_id", nullable = false, updatable = false)
    private Long testResultId;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "lab_test_id", nullable = false)
    private LabTest labTest;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "inventory_item_id", nullable = false)
    private InventoryItem item;

    @Column(name = "inventory_test_bom_id")
    private Long bomId;

    @Column(name = "requested_qty", nullable = false, precision = 14, scale = 4)
    private BigDecimal requestedQty;

    @Column(name = "issued_qty", nullable = false, precision = 14, scale = 4)
    private BigDecimal issuedQty = BigDecimal.ZERO;

    @Column(name = "shortfall_qty", nullable = false, precision = 14, scale = 4)
    private BigDecimal shortfallQty = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ConsumptionStatus status = ConsumptionStatus.UNAVAILABLE;

    @Column(name = "cost_amount", precision = 14, scale = 2)
    private BigDecimal costAmount;

    @Column(name = "stock_transaction_id")
    private Long stockTransactionId;

    /** Denormalised so the shortfall queue reads without joining back to the order. */
    @Column(name = "accession_number", length = 40)
    private String accessionNumber;

    @Column(name = "test_code", length = 40)
    private String testCode;

    @Column(name = "department_name", length = 100)
    private String departmentName;

    @Column(length = 300)
    private String message;

    @Column(name = "consumed_at", nullable = false)
    private Instant consumedAt = Instant.now();

    protected InventoryTestConsumption() {
    }

    public InventoryTestConsumption(Long testResultId, LabTest labTest, InventoryItem item, Long bomId,
                                    BigDecimal requestedQty, String accessionNumber, String testCode,
                                    String departmentName) {
        this.testResultId = testResultId;
        this.labTest = labTest;
        this.item = item;
        this.bomId = bomId;
        this.requestedQty = requestedQty;
        this.accessionNumber = accessionNumber;
        this.testCode = testCode;
        this.departmentName = departmentName;
    }

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
        if (consumedAt == null) {
            consumedAt = Instant.now();
        }
    }

    /** Records the outcome once the stock draw has been attempted. */
    public void settle(BigDecimal issued, BigDecimal shortfall, BigDecimal costAmount,
                       Long stockTransactionId, String message) {
        this.issuedQty = issued;
        this.shortfallQty = shortfall;
        this.costAmount = costAmount;
        this.stockTransactionId = stockTransactionId;
        this.message = message;
        this.status = shortfall.signum() <= 0
                ? ConsumptionStatus.FULL
                : (issued.signum() > 0 ? ConsumptionStatus.PARTIAL : ConsumptionStatus.UNAVAILABLE);
    }

    public Long getOrganizationId() { return organizationId; }
    public Long getTestResultId() { return testResultId; }
    public LabTest getLabTest() { return labTest; }
    public InventoryItem getItem() { return item; }
    public Long getBomId() { return bomId; }
    public BigDecimal getRequestedQty() { return requestedQty; }
    public BigDecimal getIssuedQty() { return issuedQty; }
    public BigDecimal getShortfallQty() { return shortfallQty; }
    public ConsumptionStatus getStatus() { return status; }
    public BigDecimal getCostAmount() { return costAmount; }
    public Long getStockTransactionId() { return stockTransactionId; }
    public String getAccessionNumber() { return accessionNumber; }
    public String getTestCode() { return testCode; }
    public String getDepartmentName() { return departmentName; }
    public String getMessage() { return message; }
    public Instant getConsumedAt() { return consumedAt; }
}
