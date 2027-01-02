package np.com.lims.ivf.entity;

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
@Table(name = "ivf_cryo_straw")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IvfCryoStraw extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "couple_id", nullable = false)
    private Long coupleId;

    @Column(name = "cycle_id")
    private Long cycleId;

    @Column(name = "straw_code", nullable = false, length = 50)
    private String strawCode;

    @Column(name = "specimen_type", nullable = false, length = 20)
    private String specimenType = "EMBRYO";

    @Column(name = "tank_code", nullable = false, length = 40)
    private String tankCode = "TANK-A";

    @Column(name = "canister_no", nullable = false, length = 20)
    private String canisterNo = "C1";

    @Column(name = "cane_code", nullable = false, length = 30)
    private String caneCode = "A1";

    @Column(name = "goblet_color", nullable = false, length = 20)
    private String gobletColor = "BLUE";

    @Column(name = "grade_summary", length = 200)
    private String gradeSummary;

    @Column(name = "freeze_date", nullable = false)
    private LocalDate freezeDate;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    @Column(name = "status", nullable = false, length = 30)
    private String status = "STORED";

    @Column(name = "annual_fee_npr", nullable = false, precision = 10, scale = 2)
    private BigDecimal annualFeeNpr = new BigDecimal("15000.00");

    @Column(name = "notes", length = 400)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public Long getCoupleId() { return coupleId; }
    public void setCoupleId(Long coupleId) { this.coupleId = coupleId; }
    public Long getCycleId() { return cycleId; }
    public void setCycleId(Long cycleId) { this.cycleId = cycleId; }
    public String getStrawCode() { return strawCode; }
    public void setStrawCode(String strawCode) { this.strawCode = strawCode; }
    public String getSpecimenType() { return specimenType; }
    public void setSpecimenType(String specimenType) { this.specimenType = specimenType; }
    public String getTankCode() { return tankCode; }
    public void setTankCode(String tankCode) { this.tankCode = tankCode; }
    public String getCanisterNo() { return canisterNo; }
    public void setCanisterNo(String canisterNo) { this.canisterNo = canisterNo; }
    public String getCaneCode() { return caneCode; }
    public void setCaneCode(String caneCode) { this.caneCode = caneCode; }
    public String getGobletColor() { return gobletColor; }
    public void setGobletColor(String gobletColor) { this.gobletColor = gobletColor; }
    public String getGradeSummary() { return gradeSummary; }
    public void setGradeSummary(String gradeSummary) { this.gradeSummary = gradeSummary; }
    public LocalDate getFreezeDate() { return freezeDate; }
    public void setFreezeDate(LocalDate freezeDate) { this.freezeDate = freezeDate; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public void setExpiryDate(LocalDate expiryDate) { this.expiryDate = expiryDate; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public BigDecimal getAnnualFeeNpr() { return annualFeeNpr; }
    public void setAnnualFeeNpr(BigDecimal annualFeeNpr) { this.annualFeeNpr = annualFeeNpr; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
