package np.com.lims.accounting.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "acc_fixed_asset")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class FixedAsset extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "asset_code", nullable = false, length = 40)
    private String assetCode;

    @Column(nullable = false, length = 180)
    private String name;

    /** Nepal Income Tax Act Pools: POOL_A (5%), POOL_B (25%), POOL_C (20%), POOL_D (15% Medical/Lab/Dental Equipment). */
    @Column(name = "depreciation_pool", nullable = false, length = 20)
    private String depreciationPool = "POOL_D";

    @Column(name = "depreciation_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal depreciationRate = new BigDecimal("15.00");

    @Column(name = "purchase_date", nullable = false)
    private LocalDate purchaseDate;

    @Column(name = "purchase_cost", nullable = false, precision = 14, scale = 2)
    private BigDecimal purchaseCost;

    @Column(name = "salvage_value", nullable = false, precision = 14, scale = 2)
    private BigDecimal salvageValue = BigDecimal.ZERO;

    @Column(name = "accumulated_depreciation", nullable = false, precision = 14, scale = 2)
    private BigDecimal accumulatedDepreciation = BigDecimal.ZERO;

    @Column(name = "net_book_value", nullable = false, precision = 14, scale = 2)
    private BigDecimal netBookValue;

    @Column(name = "last_depreciation_date")
    private LocalDate lastDepreciationDate;

    @Column(name = "department_code", nullable = false, length = 40)
    private String departmentCode = "ADMIN";

    @Column(name = "vendor_name", length = 160)
    private String vendorName;

    @Column(name = "serial_number", length = 100)
    private String serialNumber;

    @Column(nullable = false, length = 25)
    private String status = "ACTIVE"; // ACTIVE, FULLY_DEPRECIATED, DISPOSED

    @Column(name = "disposed_date")
    private LocalDate disposedDate;

    @Column(name = "disposal_value", precision = 14, scale = 2)
    private BigDecimal disposalValue;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getAssetCode() { return assetCode; }
    public void setAssetCode(String assetCode) { this.assetCode = assetCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDepreciationPool() { return depreciationPool; }
    public void setDepreciationPool(String depreciationPool) { this.depreciationPool = depreciationPool; }
    public BigDecimal getDepreciationRate() { return depreciationRate; }
    public void setDepreciationRate(BigDecimal depreciationRate) { this.depreciationRate = depreciationRate; }
    public LocalDate getPurchaseDate() { return purchaseDate; }
    public void setPurchaseDate(LocalDate purchaseDate) { this.purchaseDate = purchaseDate; }
    public BigDecimal getPurchaseCost() { return purchaseCost; }
    public void setPurchaseCost(BigDecimal purchaseCost) { this.purchaseCost = purchaseCost; }
    public BigDecimal getSalvageValue() { return salvageValue; }
    public void setSalvageValue(BigDecimal salvageValue) { this.salvageValue = salvageValue; }
    public BigDecimal getAccumulatedDepreciation() { return accumulatedDepreciation; }
    public void setAccumulatedDepreciation(BigDecimal accumulatedDepreciation) { this.accumulatedDepreciation = accumulatedDepreciation; }
    public BigDecimal getNetBookValue() { return netBookValue; }
    public void setNetBookValue(BigDecimal netBookValue) { this.netBookValue = netBookValue; }
    public LocalDate getLastDepreciationDate() { return lastDepreciationDate; }
    public void setLastDepreciationDate(LocalDate lastDepreciationDate) { this.lastDepreciationDate = lastDepreciationDate; }
    public String getDepartmentCode() { return departmentCode; }
    public void setDepartmentCode(String departmentCode) { this.departmentCode = departmentCode; }
    public String getVendorName() { return vendorName; }
    public void setVendorName(String vendorName) { this.vendorName = vendorName; }
    public String getSerialNumber() { return serialNumber; }
    public void setSerialNumber(String serialNumber) { this.serialNumber = serialNumber; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDate getDisposedDate() { return disposedDate; }
    public void setDisposedDate(LocalDate disposedDate) { this.disposedDate = disposedDate; }
    public BigDecimal getDisposalValue() { return disposalValue; }
    public void setDisposalValue(BigDecimal disposalValue) { this.disposalValue = disposalValue; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
