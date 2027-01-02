package np.com.lims.ivf.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

@Entity
@Table(name = "ivf_embryo")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IvfEmbryo extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "cycle_id", nullable = false)
    private Long cycleId;

    @Column(name = "couple_id", nullable = false)
    private Long coupleId;

    @Column(name = "embryo_code", nullable = false, length = 30)
    private String embryoCode;

    @Column(name = "fertilization_method", nullable = false, length = 20)
    private String fertilizationMethod = "ICSI";

    @Column(name = "day0_maturity", length = 20)
    private String day0Maturity = "MII";

    @Column(name = "day1_pn", length = 20)
    private String day1Pn = "2PN";

    @Column(name = "day3_cells", length = 40)
    private String day3Cells;

    @Column(name = "day5_grade", length = 30)
    private String day5Grade;

    @Column(name = "day6_grade", length = 30)
    private String day6Grade;

    @Column(name = "disposition", nullable = false, length = 30)
    private String disposition = "CULTURING";

    @Column(name = "cryo_straw_id")
    private Long cryoStrawId;

    @Column(name = "embryologist_name", length = 120)
    private String embryologistName;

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
    public Long getCycleId() { return cycleId; }
    public void setCycleId(Long cycleId) { this.cycleId = cycleId; }
    public Long getCoupleId() { return coupleId; }
    public void setCoupleId(Long coupleId) { this.coupleId = coupleId; }
    public String getEmbryoCode() { return embryoCode; }
    public void setEmbryoCode(String embryoCode) { this.embryoCode = embryoCode; }
    public String getFertilizationMethod() { return fertilizationMethod; }
    public void setFertilizationMethod(String fertilizationMethod) { this.fertilizationMethod = fertilizationMethod; }
    public String getDay0Maturity() { return day0Maturity; }
    public void setDay0Maturity(String day0Maturity) { this.day0Maturity = day0Maturity; }
    public String getDay1Pn() { return day1Pn; }
    public void setDay1Pn(String day1Pn) { this.day1Pn = day1Pn; }
    public String getDay3Cells() { return day3Cells; }
    public void setDay3Cells(String day3Cells) { this.day3Cells = day3Cells; }
    public String getDay5Grade() { return day5Grade; }
    public void setDay5Grade(String day5Grade) { this.day5Grade = day5Grade; }
    public String getDay6Grade() { return day6Grade; }
    public void setDay6Grade(String day6Grade) { this.day6Grade = day6Grade; }
    public String getDisposition() { return disposition; }
    public void setDisposition(String disposition) { this.disposition = disposition; }
    public Long getCryoStrawId() { return cryoStrawId; }
    public void setCryoStrawId(Long cryoStrawId) { this.cryoStrawId = cryoStrawId; }
    public String getEmbryologistName() { return embryologistName; }
    public void setEmbryologistName(String embryologistName) { this.embryologistName = embryologistName; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
