package np.com.lims.physiotherapy.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "physio_modality_catalog")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class PhysioModalityCatalog extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "code", nullable = false, length = 40)
    private String code;

    @Column(name = "name", nullable = false, length = 180)
    private String name;

    @Column(name = "category", nullable = false, length = 40)
    private String category = "ELECTROTHERAPY";

    @Column(name = "description", length = 500)
    private String description;

    @Column(name = "has_tiers", nullable = false)
    private boolean hasTiers = false;

    @Column(name = "price_p1", nullable = false, precision = 10, scale = 2)
    private BigDecimal priceP1 = BigDecimal.ZERO;

    @Column(name = "price_p2", precision = 10, scale = 2)
    private BigDecimal priceP2;

    @Column(name = "price_p3", precision = 10, scale = 2)
    private BigDecimal priceP3;

    @Column(name = "price_p4", precision = 10, scale = 2)
    private BigDecimal priceP4;

    @Column(name = "price_p5", precision = 10, scale = 2)
    private BigDecimal priceP5;

    @Column(name = "price_p6", precision = 10, scale = 2)
    private BigDecimal priceP6;

    @Column(name = "default_duration_min", nullable = false)
    private int defaultDurationMin = 20;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 100;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public BigDecimal priceForTier(String tierCode) {
        if (tierCode == null) return priceP1;
        return switch (tierCode.toUpperCase()) {
            case "P2" -> priceP2 != null ? priceP2 : priceP1;
            case "P3" -> priceP3 != null ? priceP3 : priceP1;
            case "P4" -> priceP4 != null ? priceP4 : priceP1;
            case "P5" -> priceP5 != null ? priceP5 : priceP1;
            case "P6" -> priceP6 != null ? priceP6 : priceP1;
            default -> priceP1;
        };
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public boolean isHasTiers() { return hasTiers; }
    public void setHasTiers(boolean hasTiers) { this.hasTiers = hasTiers; }
    public BigDecimal getPriceP1() { return priceP1; }
    public void setPriceP1(BigDecimal priceP1) { this.priceP1 = priceP1; }
    public BigDecimal getPriceP2() { return priceP2; }
    public void setPriceP2(BigDecimal priceP2) { this.priceP2 = priceP2; }
    public BigDecimal getPriceP3() { return priceP3; }
    public void setPriceP3(BigDecimal priceP3) { this.priceP3 = priceP3; }
    public BigDecimal getPriceP4() { return priceP4; }
    public void setPriceP4(BigDecimal priceP4) { this.priceP4 = priceP4; }
    public BigDecimal getPriceP5() { return priceP5; }
    public void setPriceP5(BigDecimal priceP5) { this.priceP5 = priceP5; }
    public BigDecimal getPriceP6() { return priceP6; }
    public void setPriceP6(BigDecimal priceP6) { this.priceP6 = priceP6; }
    public int getDefaultDurationMin() { return defaultDurationMin; }
    public void setDefaultDurationMin(int defaultDurationMin) { this.defaultDurationMin = defaultDurationMin; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
