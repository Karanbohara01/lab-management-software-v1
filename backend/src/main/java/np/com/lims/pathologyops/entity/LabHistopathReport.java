package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "lab_histopath_report")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabHistopathReport extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "case_number", nullable = false, length = 50)
    private String caseNumber;

    @Column(name = "accession_number", length = 80)
    private String accessionNumber;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_age_sex", length = 40)
    private String patientAgeSex;

    @Column(name = "specimen_type", nullable = false, length = 200)
    private String specimenType;

    @Column(name = "clinical_history", columnDefinition = "TEXT")
    private String clinicalHistory;

    @Column(name = "gross_examination", columnDefinition = "TEXT")
    private String grossExamination;

    @Column(columnDefinition = "TEXT")
    private String microscopy;

    @Column(name = "special_stains", columnDefinition = "TEXT")
    private String specialStains;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String impression;

    @Column(name = "pathologist_name", length = 140)
    private String pathologistName;

    @Column(nullable = false, length = 20)
    private String status = "DRAFT";

    @Column(name = "images_json", columnDefinition = "MEDIUMTEXT")
    private String imagesJson;

    @Column(name = "finalized_at")
    private Instant finalizedAt;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getCaseNumber() { return caseNumber; }
    public void setCaseNumber(String caseNumber) { this.caseNumber = caseNumber; }
    public String getAccessionNumber() { return accessionNumber; }
    public void setAccessionNumber(String accessionNumber) { this.accessionNumber = accessionNumber; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientAgeSex() { return patientAgeSex; }
    public void setPatientAgeSex(String patientAgeSex) { this.patientAgeSex = patientAgeSex; }
    public String getSpecimenType() { return specimenType; }
    public void setSpecimenType(String specimenType) { this.specimenType = specimenType; }
    public String getClinicalHistory() { return clinicalHistory; }
    public void setClinicalHistory(String clinicalHistory) { this.clinicalHistory = clinicalHistory; }
    public String getGrossExamination() { return grossExamination; }
    public void setGrossExamination(String grossExamination) { this.grossExamination = grossExamination; }
    public String getMicroscopy() { return microscopy; }
    public void setMicroscopy(String microscopy) { this.microscopy = microscopy; }
    public String getSpecialStains() { return specialStains; }
    public void setSpecialStains(String specialStains) { this.specialStains = specialStains; }
    public String getImpression() { return impression; }
    public void setImpression(String impression) { this.impression = impression; }
    public String getPathologistName() { return pathologistName; }
    public void setPathologistName(String pathologistName) { this.pathologistName = pathologistName; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getImagesJson() { return imagesJson; }
    public void setImagesJson(String imagesJson) { this.imagesJson = imagesJson; }
    public Instant getFinalizedAt() { return finalizedAt; }
    public void setFinalizedAt(Instant finalizedAt) { this.finalizedAt = finalizedAt; }
}
