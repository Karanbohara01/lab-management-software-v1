package np.com.lims.ipd.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "ipd_discharge_summary")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdDischargeSummary extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "admission_id", nullable = false, unique = true)
    private Long admissionId;

    @Column(name = "discharge_number", nullable = false, length = 60)
    private String dischargeNumber;

    @Column(name = "discharge_date")
    private Instant dischargeDate = Instant.now();

    @Column(name = "discharge_type", nullable = false, length = 40)
    private String dischargeType = "PLANNED_RECOVERY"; // PLANNED_RECOVERY, LAMA, DOR, REFERRED_HIGHER_CENTER, DEATH

    @Column(name = "final_diagnosis", nullable = false, columnDefinition = "TEXT")
    private String finalDiagnosis;

    @Column(name = "icd10_code", length = 50)
    private String icd10Code;

    @Column(name = "clinical_summary", nullable = false, columnDefinition = "LONGTEXT")
    private String clinicalSummary;

    @Column(name = "hospital_course", nullable = false, columnDefinition = "LONGTEXT")
    private String hospitalCourse;

    @Column(name = "procedures_performed", columnDefinition = "TEXT")
    private String proceduresPerformed;

    @Column(name = "condition_at_discharge", nullable = false, length = 255)
    private String conditionAtDischarge;

    @Column(name = "lab_investigations_summary", columnDefinition = "TEXT")
    private String labInvestigationsSummary;

    @Column(name = "radiology_summary", columnDefinition = "TEXT")
    private String radiologySummary;

    @Column(name = "discharge_medications", columnDefinition = "LONGTEXT")
    private String dischargeMedications;

    @Column(name = "follow_up_instructions", columnDefinition = "TEXT")
    private String followUpInstructions;

    @Column(name = "warning_signs", columnDefinition = "TEXT")
    private String warningSigns;

    @Column(name = "verified_by_doctor", nullable = false, length = 150)
    private String verifiedByDoctor;

    @Column(name = "verified_at")
    private Instant verifiedAt = Instant.now();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
        if (dischargeDate == null) {
            this.dischargeDate = Instant.now();
        }
        if (verifiedAt == null) {
            this.verifiedAt = Instant.now();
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

    public String getDischargeNumber() {
        return dischargeNumber;
    }

    public void setDischargeNumber(String dischargeNumber) {
        this.dischargeNumber = dischargeNumber;
    }

    public Instant getDischargeDate() {
        return dischargeDate;
    }

    public void setDischargeDate(Instant dischargeDate) {
        this.dischargeDate = dischargeDate;
    }

    public String getDischargeType() {
        return dischargeType;
    }

    public void setDischargeType(String dischargeType) {
        this.dischargeType = dischargeType;
    }

    public String getFinalDiagnosis() {
        return finalDiagnosis;
    }

    public void setFinalDiagnosis(String finalDiagnosis) {
        this.finalDiagnosis = finalDiagnosis;
    }

    public String getIcd10Code() {
        return icd10Code;
    }

    public void setIcd10Code(String icd10Code) {
        this.icd10Code = icd10Code;
    }

    public String getClinicalSummary() {
        return clinicalSummary;
    }

    public void setClinicalSummary(String clinicalSummary) {
        this.clinicalSummary = clinicalSummary;
    }

    public String getHospitalCourse() {
        return hospitalCourse;
    }

    public void setHospitalCourse(String hospitalCourse) {
        this.hospitalCourse = hospitalCourse;
    }

    public String getProceduresPerformed() {
        return proceduresPerformed;
    }

    public void setProceduresPerformed(String proceduresPerformed) {
        this.proceduresPerformed = proceduresPerformed;
    }

    public String getConditionAtDischarge() {
        return conditionAtDischarge;
    }

    public void setConditionAtDischarge(String conditionAtDischarge) {
        this.conditionAtDischarge = conditionAtDischarge;
    }

    public String getLabInvestigationsSummary() {
        return labInvestigationsSummary;
    }

    public void setLabInvestigationsSummary(String labInvestigationsSummary) {
        this.labInvestigationsSummary = labInvestigationsSummary;
    }

    public String getRadiologySummary() {
        return radiologySummary;
    }

    public void setRadiologySummary(String radiologySummary) {
        this.radiologySummary = radiologySummary;
    }

    public String getDischargeMedications() {
        return dischargeMedications;
    }

    public void setDischargeMedications(String dischargeMedications) {
        this.dischargeMedications = dischargeMedications;
    }

    public String getFollowUpInstructions() {
        return followUpInstructions;
    }

    public void setFollowUpInstructions(String followUpInstructions) {
        this.followUpInstructions = followUpInstructions;
    }

    public String getWarningSigns() {
        return warningSigns;
    }

    public void setWarningSigns(String warningSigns) {
        this.warningSigns = warningSigns;
    }

    public String getVerifiedByDoctor() {
        return verifiedByDoctor;
    }

    public void setVerifiedByDoctor(String verifiedByDoctor) {
        this.verifiedByDoctor = verifiedByDoctor;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }
}
