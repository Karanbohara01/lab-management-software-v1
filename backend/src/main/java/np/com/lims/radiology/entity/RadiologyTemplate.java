package np.com.lims.radiology.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

@Entity
@Table(name = "radiology_template")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class RadiologyTemplate extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "template_name", nullable = false, length = 150)
    private String templateName;

    @Column(name = "modality_code", nullable = false, length = 30)
    private String modalityCode;

    @Column(name = "body_part", nullable = false, length = 100)
    private String bodyPart;

    @Column(name = "clinical_history_template", columnDefinition = "TEXT")
    private String clinicalHistoryTemplate;

    @Column(name = "technique_template", columnDefinition = "TEXT")
    private String techniqueTemplate;

    @Column(name = "findings_template", nullable = false, columnDefinition = "LONGTEXT")
    private String findingsTemplate;

    @Column(name = "impression_template", nullable = false, columnDefinition = "LONGTEXT")
    private String impressionTemplate;

    @Column(name = "recommendations_template", columnDefinition = "TEXT")
    private String recommendationsTemplate;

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

    public String getTemplateName() {
        return templateName;
    }

    public void setTemplateName(String templateName) {
        this.templateName = templateName;
    }

    public String getModalityCode() {
        return modalityCode;
    }

    public void setModalityCode(String modalityCode) {
        this.modalityCode = modalityCode;
    }

    public String getBodyPart() {
        return bodyPart;
    }

    public void setBodyPart(String bodyPart) {
        this.bodyPart = bodyPart;
    }

    public String getClinicalHistoryTemplate() {
        return clinicalHistoryTemplate;
    }

    public void setClinicalHistoryTemplate(String clinicalHistoryTemplate) {
        this.clinicalHistoryTemplate = clinicalHistoryTemplate;
    }

    public String getTechniqueTemplate() {
        return techniqueTemplate;
    }

    public void setTechniqueTemplate(String techniqueTemplate) {
        this.techniqueTemplate = techniqueTemplate;
    }

    public String getFindingsTemplate() {
        return findingsTemplate;
    }

    public void setFindingsTemplate(String findingsTemplate) {
        this.findingsTemplate = findingsTemplate;
    }

    public String getImpressionTemplate() {
        return impressionTemplate;
    }

    public void setImpressionTemplate(String impressionTemplate) {
        this.impressionTemplate = impressionTemplate;
    }

    public String getRecommendationsTemplate() {
        return recommendationsTemplate;
    }

    public void setRecommendationsTemplate(String recommendationsTemplate) {
        this.recommendationsTemplate = recommendationsTemplate;
    }

    public Boolean getIsActive() {
        return isActive;
    }

    public void setIsActive(Boolean isActive) {
        this.isActive = isActive;
    }
}
