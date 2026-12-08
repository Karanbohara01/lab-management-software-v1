package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

@Entity
@Table(name = "inventory_test_bom")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class InventoryTestBom extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "lab_test_id", nullable = false)
    private LabTest labTest;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "inventory_item_id", nullable = false)
    private InventoryItem item;

    @Column(name = "quantity_per_test", nullable = false, precision = 14, scale = 4)
    private BigDecimal quantityPerTest;

    @Column(name = "auto_deduct_on_verify", nullable = false)
    private boolean autoDeductOnVerify = true;

    @Column(length = 300)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public LabTest getLabTest() { return labTest; }
    public void setLabTest(LabTest labTest) { this.labTest = labTest; }
    public InventoryItem getItem() { return item; }
    public void setItem(InventoryItem item) { this.item = item; }
    public BigDecimal getQuantityPerTest() { return quantityPerTest; }
    public void setQuantityPerTest(BigDecimal quantityPerTest) { this.quantityPerTest = quantityPerTest; }
    public boolean isAutoDeductOnVerify() { return autoDeductOnVerify; }
    public void setAutoDeductOnVerify(boolean autoDeductOnVerify) { this.autoDeductOnVerify = autoDeductOnVerify; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
