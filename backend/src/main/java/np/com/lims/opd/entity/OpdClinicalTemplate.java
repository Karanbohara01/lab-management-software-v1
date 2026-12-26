package np.com.lims.opd.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

@Entity
@Table(name = "opd_clinical_template")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class OpdClinicalTemplate extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, length = 100)
    private String specialty = "General Medicine";

    @Column(name = "chief_complaint", columnDefinition = "TEXT")
    private String chiefComplaint;

    @Column(name = "history_of_present_illness", columnDefinition = "TEXT")
    private String historyOfPresentIllness;

    @Column(name = "physical_examination", columnDefinition = "TEXT")
    private String physicalExamination;

    @Column(name = "provisional_diagnosis", columnDefinition = "TEXT")
    private String provisionalDiagnosis;

    @Column(name = "final_diagnosis", columnDefinition = "TEXT")
    private String finalDiagnosis;

    @Column(name = "icd10_code", length = 60)
    private String icd10Code;

    @Column(name = "clinical_plan", columnDefinition = "TEXT")
    private String clinicalPlan;

    @Column(name = "diet_and_lifestyle_advice", columnDefinition = "TEXT")
    private String dietAndLifestyleAdvice;

    @Column(name = "default_follow_up_days")
    private Integer defaultFollowUpDays;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSpecialty() { return specialty; }
    public void setSpecialty(String specialty) { this.specialty = specialty; }
    public String getChiefComplaint() { return chiefComplaint; }
    public void setChiefComplaint(String chiefComplaint) { this.chiefComplaint = chiefComplaint; }
    public String getHistoryOfPresentIllness() { return historyOfPresentIllness; }
    public void setHistoryOfPresentIllness(String historyOfPresentIllness) { this.historyOfPresentIllness = historyOfPresentIllness; }
    public String getPhysicalExamination() { return physicalExamination; }
    public void setPhysicalExamination(String physicalExamination) { this.physicalExamination = physicalExamination; }
    public String getProvisionalDiagnosis() { return provisionalDiagnosis; }
    public void setProvisionalDiagnosis(String provisionalDiagnosis) { this.provisionalDiagnosis = provisionalDiagnosis; }
    public String getFinalDiagnosis() { return finalDiagnosis; }
    public void setFinalDiagnosis(String finalDiagnosis) { this.finalDiagnosis = finalDiagnosis; }
    public String getIcd10Code() { return icd10Code; }
    public void setIcd10Code(String icd10Code) { this.icd10Code = icd10Code; }
    public String getClinicalPlan() { return clinicalPlan; }
    public void setClinicalPlan(String clinicalPlan) { this.clinicalPlan = clinicalPlan; }
    public String getDietAndLifestyleAdvice() { return dietAndLifestyleAdvice; }
    public void setDietAndLifestyleAdvice(String dietAndLifestyleAdvice) { this.dietAndLifestyleAdvice = dietAndLifestyleAdvice; }
    public Integer getDefaultFollowUpDays() { return defaultFollowUpDays; }
    public void setDefaultFollowUpDays(Integer defaultFollowUpDays) { this.defaultFollowUpDays = defaultFollowUpDays; }
}
