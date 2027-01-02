package np.com.lims.ivf.entity;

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
@Table(name = "ivf_couple")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IvfCouple extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "couple_code", nullable = false, length = 40)
    private String coupleCode;

    @Column(name = "female_patient_id")
    private Long femalePatientId;

    @Column(name = "female_name", nullable = false, length = 160)
    private String femaleName;

    @Column(name = "female_mrn", length = 60)
    private String femaleMrn;

    @Column(name = "female_age")
    private Integer femaleAge;

    @Column(name = "female_phone", length = 40)
    private String femalePhone;

    @Column(name = "female_amh", precision = 6, scale = 2)
    private BigDecimal femaleAmh;

    @Column(name = "female_afc")
    private Integer femaleAfc;

    @Column(name = "male_patient_id")
    private Long malePatientId;

    @Column(name = "male_name", length = 160)
    private String maleName;

    @Column(name = "male_mrn", length = 60)
    private String maleMrn;

    @Column(name = "male_age")
    private Integer maleAge;

    @Column(name = "male_phone", length = 40)
    private String malePhone;

    @Column(name = "infertility_type", nullable = false, length = 30)
    private String infertilityType = "PRIMARY";

    @Column(name = "duration_years", precision = 4, scale = 1)
    private BigDecimal durationYears;

    @Column(name = "primary_factor", nullable = false, length = 40)
    private String primaryFactor = "UNEXPLAINED";

    @Column(name = "assigned_specialist", length = 160)
    private String assignedSpecialist;

    @Column(name = "referring_doctor", length = 160)
    private String referringDoctor;

    @Column(name = "female_consent_sig", columnDefinition = "MEDIUMTEXT")
    private String femaleConsentSig;

    @Column(name = "male_consent_sig", columnDefinition = "MEDIUMTEXT")
    private String maleConsentSig;

    @Column(name = "witness_name", length = 160)
    private String witnessName;

    @Column(name = "consent_signed_at")
    private Instant consentSignedAt;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "status", nullable = false, length = 30)
    private String status = "ACTIVE";

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public String getCoupleCode() { return coupleCode; }
    public void setCoupleCode(String coupleCode) { this.coupleCode = coupleCode; }
    public Long getFemalePatientId() { return femalePatientId; }
    public void setFemalePatientId(Long femalePatientId) { this.femalePatientId = femalePatientId; }
    public String getFemaleName() { return femaleName; }
    public void setFemaleName(String femaleName) { this.femaleName = femaleName; }
    public String getFemaleMrn() { return femaleMrn; }
    public void setFemaleMrn(String femaleMrn) { this.femaleMrn = femaleMrn; }
    public Integer getFemaleAge() { return femaleAge; }
    public void setFemaleAge(Integer femaleAge) { this.femaleAge = femaleAge; }
    public String getFemalePhone() { return femalePhone; }
    public void setFemalePhone(String femalePhone) { this.femalePhone = femalePhone; }
    public BigDecimal getFemaleAmh() { return femaleAmh; }
    public void setFemaleAmh(BigDecimal femaleAmh) { this.femaleAmh = femaleAmh; }
    public Integer getFemaleAfc() { return femaleAfc; }
    public void setFemaleAfc(Integer femaleAfc) { this.femaleAfc = femaleAfc; }
    public Long getMalePatientId() { return malePatientId; }
    public void setMalePatientId(Long malePatientId) { this.malePatientId = malePatientId; }
    public String getMaleName() { return maleName; }
    public void setMaleName(String maleName) { this.maleName = maleName; }
    public String getMaleMrn() { return maleMrn; }
    public void setMaleMrn(String maleMrn) { this.maleMrn = maleMrn; }
    public Integer getMaleAge() { return maleAge; }
    public void setMaleAge(Integer maleAge) { this.maleAge = maleAge; }
    public String getMalePhone() { return malePhone; }
    public void setMalePhone(String malePhone) { this.malePhone = malePhone; }
    public String getInfertilityType() { return infertilityType; }
    public void setInfertilityType(String infertilityType) { this.infertilityType = infertilityType; }
    public BigDecimal getDurationYears() { return durationYears; }
    public void setDurationYears(BigDecimal durationYears) { this.durationYears = durationYears; }
    public String getPrimaryFactor() { return primaryFactor; }
    public void setPrimaryFactor(String primaryFactor) { this.primaryFactor = primaryFactor; }
    public String getAssignedSpecialist() { return assignedSpecialist; }
    public void setAssignedSpecialist(String assignedSpecialist) { this.assignedSpecialist = assignedSpecialist; }
    public String getReferringDoctor() { return referringDoctor; }
    public void setReferringDoctor(String referringDoctor) { this.referringDoctor = referringDoctor; }
    public String getFemaleConsentSig() { return femaleConsentSig; }
    public void setFemaleConsentSig(String femaleConsentSig) { this.femaleConsentSig = femaleConsentSig; }
    public String getMaleConsentSig() { return maleConsentSig; }
    public void setMaleConsentSig(String maleConsentSig) { this.maleConsentSig = maleConsentSig; }
    public String getWitnessName() { return witnessName; }
    public void setWitnessName(String witnessName) { this.witnessName = witnessName; }
    public Instant getConsentSignedAt() { return consentSignedAt; }
    public void setConsentSignedAt(Instant consentSignedAt) { this.consentSignedAt = consentSignedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
