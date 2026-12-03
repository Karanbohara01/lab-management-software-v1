package np.com.lims.dermatology.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "derm_procedure_catalog")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DermProcedureCatalog extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(nullable = false, length = 40)
    private String category = "LASER";

    @Column(name = "default_sessions", nullable = false)
    private Integer defaultSessions = 1;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes = 30;

    @Column(name = "unit_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal unitPrice = BigDecimal.ZERO;

    @Column(name = "package_price", precision = 10, scale = 2)
    private BigDecimal packagePrice;

    @Column(name = "device_name", length = 140)
    private String deviceName;

    @Column(name = "wavelength_nm", length = 60)
    private String wavelengthNm;

    @Column(columnDefinition = "TEXT")
    private String contraindications;

    @Column(name = "consumable_item_id")
    private Long consumableItemId;

    @Column(name = "consumable_qty", precision = 10, scale = 2)
    private BigDecimal consumableQty;

    @Column(nullable = false)
    private boolean active = true;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public Integer getDefaultSessions() {
        return defaultSessions;
    }

    public void setDefaultSessions(Integer defaultSessions) {
        this.defaultSessions = defaultSessions;
    }

    public Integer getDurationMinutes() {
        return durationMinutes;
    }

    public void setDurationMinutes(Integer durationMinutes) {
        this.durationMinutes = durationMinutes;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public BigDecimal getPackagePrice() {
        return packagePrice;
    }

    public void setPackagePrice(BigDecimal packagePrice) {
        this.packagePrice = packagePrice;
    }

    public String getDeviceName() {
        return deviceName;
    }

    public void setDeviceName(String deviceName) {
        this.deviceName = deviceName;
    }

    public String getWavelengthNm() {
        return wavelengthNm;
    }

    public void setWavelengthNm(String wavelengthNm) {
        this.wavelengthNm = wavelengthNm;
    }

    public String getContraindications() {
        return contraindications;
    }

    public void setContraindications(String contraindications) {
        this.contraindications = contraindications;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Long getConsumableItemId() {
        return consumableItemId;
    }

    public void setConsumableItemId(Long consumableItemId) {
        this.consumableItemId = consumableItemId;
    }

    public BigDecimal getConsumableQty() {
        return consumableQty;
    }

    public void setConsumableQty(BigDecimal consumableQty) {
        this.consumableQty = consumableQty;
    }
}
