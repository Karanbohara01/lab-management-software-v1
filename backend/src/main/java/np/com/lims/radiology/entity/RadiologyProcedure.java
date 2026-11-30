package np.com.lims.radiology.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "radiology_procedure")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class RadiologyProcedure extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 50)
    private String code;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "modality_code", nullable = false, length = 30)
    private String modalityCode;

    @Column(name = "body_part", nullable = false, length = 100)
    private String bodyPart;

    @Column(name = "preparation_notes", columnDefinition = "TEXT")
    private String preparationNotes;

    @Column(name = "is_contrast_required", nullable = false)
    private Boolean isContrastRequired = false;

    @Column(name = "estimated_radiation_dose", length = 60)
    private String estimatedRadiationDose;

    @Column(name = "standard_duration_minutes")
    private Integer standardDurationMinutes = 15;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price = BigDecimal.ZERO;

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

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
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

    public String getPreparationNotes() {
        return preparationNotes;
    }

    public void setPreparationNotes(String preparationNotes) {
        this.preparationNotes = preparationNotes;
    }

    public Boolean getIsContrastRequired() {
        return isContrastRequired;
    }

    public void setIsContrastRequired(Boolean isContrastRequired) {
        this.isContrastRequired = isContrastRequired;
    }

    public String getEstimatedRadiationDose() {
        return estimatedRadiationDose;
    }

    public void setEstimatedRadiationDose(String estimatedRadiationDose) {
        this.estimatedRadiationDose = estimatedRadiationDose;
    }

    public Integer getStandardDurationMinutes() {
        return standardDurationMinutes;
    }

    public void setStandardDurationMinutes(Integer standardDurationMinutes) {
        this.standardDurationMinutes = standardDurationMinutes;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public void setPrice(BigDecimal price) {
        this.price = price;
    }

    public Boolean getIsActive() {
        return isActive;
    }

    public void setIsActive(Boolean isActive) {
        this.isActive = isActive;
    }
}
