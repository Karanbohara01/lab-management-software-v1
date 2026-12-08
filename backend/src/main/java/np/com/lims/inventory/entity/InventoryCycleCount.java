package np.com.lims.inventory.entity;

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
import java.time.LocalDate;

@Entity
@Table(name = "inventory_cycle_count")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class InventoryCycleCount extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "audit_number", nullable = false, length = 40)
    private String auditNumber;

    @Column(name = "audit_date", nullable = false)
    private LocalDate auditDate;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "inventory_item_id", nullable = false)
    private InventoryItem item;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inventory_batch_id", nullable = false)
    private InventoryBatch batch;

    @Column(name = "batch_number", nullable = false, length = 80)
    private String batchNumber;

    @Column(name = "system_qty", nullable = false, precision = 14, scale = 3)
    private BigDecimal systemQty;

    @Column(name = "counted_qty", nullable = false, precision = 14, scale = 3)
    private BigDecimal countedQty;

    @Column(name = "variance_qty", nullable = false, precision = 14, scale = 3)
    private BigDecimal varianceQty;

    @Column(name = "variance_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal varianceCost = BigDecimal.ZERO;

    @Column(length = 300)
    private String reason;

    @Column(name = "counted_by", nullable = false, length = 100)
    private String countedBy;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getAuditNumber() { return auditNumber; }
    public void setAuditNumber(String auditNumber) { this.auditNumber = auditNumber; }
    public LocalDate getAuditDate() { return auditDate; }
    public void setAuditDate(LocalDate auditDate) { this.auditDate = auditDate; }
    public InventoryItem getItem() { return item; }
    public void setItem(InventoryItem item) { this.item = item; }
    public InventoryBatch getBatch() { return batch; }
    public void setBatch(InventoryBatch batch) { this.batch = batch; }
    public String getBatchNumber() { return batchNumber; }
    public void setBatchNumber(String batchNumber) { this.batchNumber = batchNumber; }
    public BigDecimal getSystemQty() { return systemQty; }
    public void setSystemQty(BigDecimal systemQty) { this.systemQty = systemQty; }
    public BigDecimal getCountedQty() { return countedQty; }
    public void setCountedQty(BigDecimal countedQty) { this.countedQty = countedQty; }
    public BigDecimal getVarianceQty() { return varianceQty; }
    public void setVarianceQty(BigDecimal varianceQty) { this.varianceQty = varianceQty; }
    public BigDecimal getVarianceCost() { return varianceCost; }
    public void setVarianceCost(BigDecimal varianceCost) { this.varianceCost = varianceCost; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getCountedBy() { return countedBy; }
    public void setCountedBy(String countedBy) { this.countedBy = countedBy; }
}
