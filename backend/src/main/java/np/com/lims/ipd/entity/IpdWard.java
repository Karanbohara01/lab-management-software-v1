package np.com.lims.ipd.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "ipd_ward")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdWard extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 50)
    private String category; // ICU, CCU, NICU, GENERAL_MALE, GENERAL_FEMALE, SEMI_PRIVATE, DELUXE_CABIN, POST_OP, EMERGENCY_OBSERVATION

    @Column(name = "floor_number", length = 30)
    private String floorNumber;

    @Column(name = "in_charge_nurse", length = 120)
    private String inChargeNurse;

    @Column(name = "contact_ext", length = 40)
    private String contactExt;

    @Column(name = "total_beds", nullable = false)
    private Integer totalBeds = 0;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @org.hibernate.annotations.BatchSize(size = 50)
    @OneToMany(mappedBy = "ward", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<IpdBed> beds = new ArrayList<>();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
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

    public String getFloorNumber() {
        return floorNumber;
    }

    public void setFloorNumber(String floorNumber) {
        this.floorNumber = floorNumber;
    }

    public String getInChargeNurse() {
        return inChargeNurse;
    }

    public void setInChargeNurse(String inChargeNurse) {
        this.inChargeNurse = inChargeNurse;
    }

    public String getContactExt() {
        return contactExt;
    }

    public void setContactExt(String contactExt) {
        this.contactExt = contactExt;
    }

    public Integer getTotalBeds() {
        return totalBeds;
    }

    public void setTotalBeds(Integer totalBeds) {
        this.totalBeds = totalBeds;
    }

    public Boolean getIsActive() {
        return isActive;
    }

    public void setIsActive(Boolean isActive) {
        this.isActive = isActive;
    }

    public List<IpdBed> getBeds() {
        return beds;
    }

    public void setBeds(List<IpdBed> beds) {
        this.beds = beds;
    }
}
