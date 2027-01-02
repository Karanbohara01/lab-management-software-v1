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
@Table(name = "ivf_cycle")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IvfCycle extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "couple_id", nullable = false)
    private Long coupleId;

    @Column(name = "cycle_number", nullable = false, length = 40)
    private String cycleNumber;

    @Column(name = "cycle_type", nullable = false, length = 30)
    private String cycleType = "IVF_ICSI";

    @Column(name = "protocol_type", nullable = false, length = 40)
    private String protocolType = "ANTAGONIST";

    @Column(name = "lmp_date")
    private LocalDate lmpDate;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "trigger_date")
    private LocalDate triggerDate;

    @Column(name = "trigger_drug", length = 160)
    private String triggerDrug;

    @Column(name = "opu_date")
    private LocalDate opuDate;

    @Column(name = "et_date")
    private LocalDate etDate;

    @Column(name = "beta_hcg_date")
    private LocalDate betaHcgDate;

    @Column(name = "beta_hcg_value", precision = 10, scale = 2)
    private BigDecimal betaHcgValue;

    @Column(name = "oocytes_retrieved")
    private Integer oocytesRetrieved = 0;

    @Column(name = "mii_count")
    private Integer miiCount = 0;

    @Column(name = "mi_count")
    private Integer miCount = 0;

    @Column(name = "gv_count")
    private Integer gvCount = 0;

    @Column(name = "fertilized_2pn")
    private Integer fertilized2pn = 0;

    @Column(name = "embryos_transferred")
    private Integer embryosTransferred = 0;

    @Column(name = "embryos_frozen")
    private Integer embryosFrozen = 0;

    @Column(name = "status", nullable = false, length = 30)
    private String status = "STIMULATION";

    @Column(name = "outcome", nullable = false, length = 30)
    private String outcome = "ONGOING";

    @Column(name = "package_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal packageAmount = BigDecimal.ZERO;

    @Column(name = "paid_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    @Column(name = "notes", columnDefinition = "TEXT")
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
    public String getCycleNumber() { return cycleNumber; }
    public void setCycleNumber(String cycleNumber) { this.cycleNumber = cycleNumber; }
    public String getCycleType() { return cycleType; }
    public void setCycleType(String cycleType) { this.cycleType = cycleType; }
    public String getProtocolType() { return protocolType; }
    public void setProtocolType(String protocolType) { this.protocolType = protocolType; }
    public LocalDate getLmpDate() { return lmpDate; }
    public void setLmpDate(LocalDate lmpDate) { this.lmpDate = lmpDate; }
    public LocalDate getStartDate() { return startDate; }
    public void setStartDate(LocalDate startDate) { this.startDate = startDate; }
    public LocalDate getTriggerDate() { return triggerDate; }
    public void setTriggerDate(LocalDate triggerDate) { this.triggerDate = triggerDate; }
    public String getTriggerDrug() { return triggerDrug; }
    public void setTriggerDrug(String triggerDrug) { this.triggerDrug = triggerDrug; }
    public LocalDate getOpuDate() { return opuDate; }
    public void setOpuDate(LocalDate opuDate) { this.opuDate = opuDate; }
    public LocalDate getEtDate() { return etDate; }
    public void setEtDate(LocalDate etDate) { this.etDate = etDate; }
    public LocalDate getBetaHcgDate() { return betaHcgDate; }
    public void setBetaHcgDate(LocalDate betaHcgDate) { this.betaHcgDate = betaHcgDate; }
    public BigDecimal getBetaHcgValue() { return betaHcgValue; }
    public void setBetaHcgValue(BigDecimal betaHcgValue) { this.betaHcgValue = betaHcgValue; }
    public Integer getOocytesRetrieved() { return oocytesRetrieved; }
    public void setOocytesRetrieved(Integer oocytesRetrieved) { this.oocytesRetrieved = oocytesRetrieved; }
    public Integer getMiiCount() { return miiCount; }
    public void setMiiCount(Integer miiCount) { this.miiCount = miiCount; }
    public Integer getMiCount() { return miCount; }
    public void setMiCount(Integer miCount) { this.miCount = miCount; }
    public Integer getGvCount() { return gvCount; }
    public void setGvCount(Integer gvCount) { this.gvCount = gvCount; }
    public Integer getFertilized2pn() { return fertilized2pn; }
    public void setFertilized2pn(Integer fertilized2pn) { this.fertilized2pn = fertilized2pn; }
    public Integer getEmbryosTransferred() { return embryosTransferred; }
    public void setEmbryosTransferred(Integer embryosTransferred) { this.embryosTransferred = embryosTransferred; }
    public Integer getEmbryosFrozen() { return embryosFrozen; }
    public void setEmbryosFrozen(Integer embryosFrozen) { this.embryosFrozen = embryosFrozen; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getOutcome() { return outcome; }
    public void setOutcome(String outcome) { this.outcome = outcome; }
    public BigDecimal getPackageAmount() { return packageAmount; }
    public void setPackageAmount(BigDecimal packageAmount) { this.packageAmount = packageAmount; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public void setPaidAmount(BigDecimal paidAmount) { this.paidAmount = paidAmount; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
