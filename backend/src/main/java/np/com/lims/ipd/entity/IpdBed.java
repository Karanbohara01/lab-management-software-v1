package np.com.lims.ipd.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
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

@Entity
@Table(name = "ipd_bed")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdBed extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ward_id", nullable = false)
    @JsonIgnore
    private IpdWard ward;

    @Column(name = "bed_number", nullable = false, length = 40)
    private String bedNumber;

    @Column(name = "room_number", length = 50)
    private String roomNumber;

    @Column(name = "bed_type", nullable = false, length = 50)
    private String bedType = "STANDARD"; // STANDARD, FOWLER, ICU_VENTILATOR, OXYGEN_ATTACHED, ELECTRIC_CABIN

    @Column(name = "daily_rate", nullable = false, precision = 10, scale = 2)
    private BigDecimal dailyRate = BigDecimal.ZERO;

    @Column(nullable = false, length = 40)
    private String status = "VACANT"; // VACANT, OCCUPIED, CLEANING_MAINTENANCE, RESERVED

    @Column(name = "current_admission_id")
    private Long currentAdmissionId;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public IpdWard getWard() {
        return ward;
    }

    public void setWard(IpdWard ward) {
        this.ward = ward;
    }

    public String getBedNumber() {
        return bedNumber;
    }

    public void setBedNumber(String bedNumber) {
        this.bedNumber = bedNumber;
    }

    public String getRoomNumber() {
        return roomNumber;
    }

    public void setRoomNumber(String roomNumber) {
        this.roomNumber = roomNumber;
    }

    public String getBedType() {
        return bedType;
    }

    public void setBedType(String bedType) {
        this.bedType = bedType;
    }

    public BigDecimal getDailyRate() {
        return dailyRate;
    }

    public void setDailyRate(BigDecimal dailyRate) {
        this.dailyRate = dailyRate;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Long getCurrentAdmissionId() {
        return currentAdmissionId;
    }

    public void setCurrentAdmissionId(Long currentAdmissionId) {
        this.currentAdmissionId = currentAdmissionId;
    }

    public Boolean getIsActive() {
        return isActive;
    }

    public void setIsActive(Boolean isActive) {
        this.isActive = isActive;
    }
}
