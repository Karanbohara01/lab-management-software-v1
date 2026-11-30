package np.com.lims.ipd.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "ipd_vital_sign")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdVitalSign extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "admission_id", nullable = false)
    private Long admissionId;

    @Column(name = "temperature_c", precision = 4, scale = 1)
    private BigDecimal temperatureC;

    @Column(name = "pulse_bpm")
    private Integer pulseBpm;

    @Column(name = "bp_systolic")
    private Integer bpSystolic;

    @Column(name = "bp_diastolic")
    private Integer bpDiastolic;

    @Column(name = "spo2_percent")
    private Integer spo2Percent;

    @Column(name = "respiratory_rate")
    private Integer respiratoryRate;

    @Column(name = "blood_glucose_mgdl")
    private Integer bloodGlucoseMgdl;

    @Column(name = "pain_score")
    private Integer painScore = 0;

    @Column(name = "gcs_score")
    private Integer gcsScore = 15;

    @Column(name = "iv_intake_ml")
    private Integer ivIntakeMl = 0;

    @Column(name = "oral_intake_ml")
    private Integer oralIntakeMl = 0;

    @Column(name = "urine_output_ml")
    private Integer urineOutputMl = 0;

    @Column(name = "drain_output_ml")
    private Integer drainOutputMl = 0;

    @Column(name = "is_abnormal", nullable = false)
    private Boolean isAbnormal = false;

    @Column(name = "recorded_by", nullable = false, length = 120)
    private String recordedBy;

    @Column(name = "recorded_at")
    private Instant recordedAt = Instant.now();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
        if (recordedAt == null) {
            this.recordedAt = Instant.now();
        }
        // Auto-flag abnormal vitals (Temp > 38.0 or < 36.0, HR > 100 or < 55, SpO2 < 93, SBP > 140 or < 90)
        if (isAbnormal == null || !isAbnormal) {
            if ((temperatureC != null && (temperatureC.compareTo(new BigDecimal("38.0")) > 0 || temperatureC.compareTo(new BigDecimal("36.0")) < 0)) ||
                (pulseBpm != null && (pulseBpm > 105 || pulseBpm < 55)) ||
                (spo2Percent != null && spo2Percent < 93) ||
                (bpSystolic != null && (bpSystolic > 145 || bpSystolic < 90))) {
                this.isAbnormal = true;
            }
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public Long getAdmissionId() {
        return admissionId;
    }

    public void setAdmissionId(Long admissionId) {
        this.admissionId = admissionId;
    }

    public BigDecimal getTemperatureC() {
        return temperatureC;
    }

    public void setTemperatureC(BigDecimal temperatureC) {
        this.temperatureC = temperatureC;
    }

    public Integer getPulseBpm() {
        return pulseBpm;
    }

    public void setPulseBpm(Integer pulseBpm) {
        this.pulseBpm = pulseBpm;
    }

    public Integer getBpSystolic() {
        return bpSystolic;
    }

    public void setBpSystolic(Integer bpSystolic) {
        this.bpSystolic = bpSystolic;
    }

    public Integer getBpDiastolic() {
        return bpDiastolic;
    }

    public void setBpDiastolic(Integer bpDiastolic) {
        this.bpDiastolic = bpDiastolic;
    }

    public Integer getSpo2Percent() {
        return spo2Percent;
    }

    public void setSpo2Percent(Integer spo2Percent) {
        this.spo2Percent = spo2Percent;
    }

    public Integer getRespiratoryRate() {
        return respiratoryRate;
    }

    public void setRespiratoryRate(Integer respiratoryRate) {
        this.respiratoryRate = respiratoryRate;
    }

    public Integer getBloodGlucoseMgdl() {
        return bloodGlucoseMgdl;
    }

    public void setBloodGlucoseMgdl(Integer bloodGlucoseMgdl) {
        this.bloodGlucoseMgdl = bloodGlucoseMgdl;
    }

    public Integer getPainScore() {
        return painScore;
    }

    public void setPainScore(Integer painScore) {
        this.painScore = painScore;
    }

    public Integer getGcsScore() {
        return gcsScore;
    }

    public void setGcsScore(Integer gcsScore) {
        this.gcsScore = gcsScore;
    }

    public Integer getIvIntakeMl() {
        return ivIntakeMl;
    }

    public void setIvIntakeMl(Integer ivIntakeMl) {
        this.ivIntakeMl = ivIntakeMl;
    }

    public Integer getOralIntakeMl() {
        return oralIntakeMl;
    }

    public void setOralIntakeMl(Integer oralIntakeMl) {
        this.oralIntakeMl = oralIntakeMl;
    }

    public Integer getUrineOutputMl() {
        return urineOutputMl;
    }

    public void setUrineOutputMl(Integer urineOutputMl) {
        this.urineOutputMl = urineOutputMl;
    }

    public Integer getDrainOutputMl() {
        return drainOutputMl;
    }

    public void setDrainOutputMl(Integer drainOutputMl) {
        this.drainOutputMl = drainOutputMl;
    }

    public Boolean getIsAbnormal() {
        return isAbnormal;
    }

    public void setIsAbnormal(Boolean isAbnormal) {
        this.isAbnormal = isAbnormal;
    }

    public String getRecordedBy() {
        return recordedBy;
    }

    public void setRecordedBy(String recordedBy) {
        this.recordedBy = recordedBy;
    }

    public Instant getRecordedAt() {
        return recordedAt;
    }

    public void setRecordedAt(Instant recordedAt) {
        this.recordedAt = recordedAt;
    }
}
