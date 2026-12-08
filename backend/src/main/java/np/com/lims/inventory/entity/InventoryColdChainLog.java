package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "inventory_cold_chain_log")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class InventoryColdChainLog extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "equipment_name", nullable = false, length = 120)
    private String equipmentName;

    @Enumerated(EnumType.STRING)
    @Column(name = "storage_condition", nullable = false, length = 32)
    private StorageCondition storageCondition = StorageCondition.COLD_2_8;

    @Column(name = "min_temp_c", nullable = false, precision = 5, scale = 2)
    private BigDecimal minTempC = new BigDecimal("2.00");

    @Column(name = "max_temp_c", nullable = false, precision = 5, scale = 2)
    private BigDecimal maxTempC = new BigDecimal("8.00");

    @Column(name = "recorded_temp_c", nullable = false, precision = 5, scale = 2)
    private BigDecimal recordedTempC;

    @Column(name = "in_range", nullable = false)
    private boolean inRange = true;

    @Column(name = "corrective_action", length = 400)
    private String correctiveAction;

    @Column(name = "recorded_by", nullable = false, length = 100)
    private String recordedBy;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt = Instant.now();

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getEquipmentName() { return equipmentName; }
    public void setEquipmentName(String equipmentName) { this.equipmentName = equipmentName; }
    public StorageCondition getStorageCondition() { return storageCondition; }
    public void setStorageCondition(StorageCondition storageCondition) { this.storageCondition = storageCondition; }
    public BigDecimal getMinTempC() { return minTempC; }
    public void setMinTempC(BigDecimal minTempC) { this.minTempC = minTempC; }
    public BigDecimal getMaxTempC() { return maxTempC; }
    public void setMaxTempC(BigDecimal maxTempC) { this.maxTempC = maxTempC; }
    public BigDecimal getRecordedTempC() { return recordedTempC; }
    public void setRecordedTempC(BigDecimal recordedTempC) { this.recordedTempC = recordedTempC; }
    public boolean isInRange() { return inRange; }
    public void setInRange(boolean inRange) { this.inRange = inRange; }
    public String getCorrectiveAction() { return correctiveAction; }
    public void setCorrectiveAction(String correctiveAction) { this.correctiveAction = correctiveAction; }
    public String getRecordedBy() { return recordedBy; }
    public void setRecordedBy(String recordedBy) { this.recordedBy = recordedBy; }
    public Instant getRecordedAt() { return recordedAt; }
    public void setRecordedAt(Instant recordedAt) { this.recordedAt = recordedAt; }
}
