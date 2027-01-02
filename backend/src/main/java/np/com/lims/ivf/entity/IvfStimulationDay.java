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
@Table(name = "ivf_stimulation_day")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IvfStimulationDay extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "cycle_id", nullable = false)
    private Long cycleId;

    @Column(name = "stim_day", nullable = false)
    private Integer stimDay;

    @Column(name = "monitor_date", nullable = false)
    private LocalDate monitorDate;

    @Column(name = "right_ovary_follicles", length = 255)
    private String rightOvaryFollicles;

    @Column(name = "left_ovary_follicles", length = 255)
    private String leftOvaryFollicles;

    @Column(name = "lead_follicle_mm", precision = 5, scale = 1)
    private BigDecimal leadFollicleMm;

    @Column(name = "endometrium_mm", precision = 4, scale = 1)
    private BigDecimal endometriumMm;

    @Column(name = "endometrium_pattern", length = 30)
    private String endometriumPattern = "TRILAMINAR";

    @Column(name = "estradiol_e2", precision = 10, scale = 2)
    private BigDecimal estradiolE2;

    @Column(name = "lh_level", precision = 8, scale = 2)
    private BigDecimal lhLevel;

    @Column(name = "progesterone_p4", precision = 8, scale = 2)
    private BigDecimal progesteroneP4;

    @Column(name = "medication_dose", length = 300)
    private String medicationDose;

    @Column(name = "notes", length = 500)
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
    public Integer getStimDay() { return stimDay; }
    public void setStimDay(Integer stimDay) { this.stimDay = stimDay; }
    public LocalDate getMonitorDate() { return monitorDate; }
    public void setMonitorDate(LocalDate monitorDate) { this.monitorDate = monitorDate; }
    public String getRightOvaryFollicles() { return rightOvaryFollicles; }
    public void setRightOvaryFollicles(String rightOvaryFollicles) { this.rightOvaryFollicles = rightOvaryFollicles; }
    public String getLeftOvaryFollicles() { return leftOvaryFollicles; }
    public void setLeftOvaryFollicles(String leftOvaryFollicles) { this.leftOvaryFollicles = leftOvaryFollicles; }
    public BigDecimal getLeadFollicleMm() { return leadFollicleMm; }
    public void setLeadFollicleMm(BigDecimal leadFollicleMm) { this.leadFollicleMm = leadFollicleMm; }
    public BigDecimal getEndometriumMm() { return endometriumMm; }
    public void setEndometriumMm(BigDecimal endometriumMm) { this.endometriumMm = endometriumMm; }
    public String getEndometriumPattern() { return endometriumPattern; }
    public void setEndometriumPattern(String endometriumPattern) { this.endometriumPattern = endometriumPattern; }
    public BigDecimal getEstradiolE2() { return estradiolE2; }
    public void setEstradiolE2(BigDecimal estradiolE2) { this.estradiolE2 = estradiolE2; }
    public BigDecimal getLhLevel() { return lhLevel; }
    public void setLhLevel(BigDecimal lhLevel) { this.lhLevel = lhLevel; }
    public BigDecimal getProgesteroneP4() { return progesteroneP4; }
    public void setProgesteroneP4(BigDecimal progesteroneP4) { this.progesteroneP4 = progesteroneP4; }
    public String getMedicationDose() { return medicationDose; }
    public void setMedicationDose(String medicationDose) { this.medicationDose = medicationDose; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
