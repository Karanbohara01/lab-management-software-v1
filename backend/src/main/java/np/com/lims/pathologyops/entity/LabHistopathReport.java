package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "lab_histopath_report")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabHistopathReport extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    /**
     * The branch that owns this case. Nullable: rows predating V151 have none, and
     * {@code BranchScope.allows} keeps those visible rather than hiding live work.
     */
    @Column(name = "branch_id")
    private Long branchId;

    @Column(name = "case_number", nullable = false, length = 50)
    private String caseNumber;

    @Column(name = "report_category", nullable = false, length = 24)
    private String reportCategory = "HISTOPATHOLOGY";

    @Column(name = "accession_number", length = 80)
    private String accessionNumber;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_age_sex", length = 40)
    private String patientAgeSex;

    @Column(name = "referring_physician", length = 140)
    private String referringPhysician;

    @Column(name = "specimen_type", nullable = false, length = 200)
    private String specimenType;

    @Column(name = "block_id", length = 120)
    private String blockId;

    @Column(name = "fixation_info", length = 200)
    private String fixationInfo;

    @Column(name = "procedure_performed", length = 200)
    private String procedurePerformed;

    @Column(name = "panel_name", length = 200)
    private String panelName;

    @Column(name = "methodology", length = 240)
    private String methodology;

    @Column(name = "receipt_date")
    private LocalDate receiptDate;

    @Column(name = "dispatch_date")
    private LocalDate dispatchDate;

    @Column(name = "clinical_history", columnDefinition = "TEXT")
    private String clinicalHistory;

    @Column(name = "gross_examination", columnDefinition = "TEXT")
    private String grossExamination;

    @Column(columnDefinition = "TEXT")
    private String microscopy;

    @Column(name = "special_stains", columnDefinition = "TEXT")
    private String specialStains;

    @Column(name = "markers_json", columnDefinition = "MEDIUMTEXT")
    private String markersJson;

    @Column(name = "controls_note", columnDefinition = "TEXT")
    private String controlsNote;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String impression;

    @Column(name = "clinical_comment", columnDefinition = "TEXT")
    private String clinicalComment;

    @Column(name = "pathologist_name", length = 140)
    private String pathologistName;

    @Column(name = "pathologist_qualification", length = 160)
    private String pathologistQualification;

    @Column(name = "pathologist_council_no", length = 80)
    private String pathologistCouncilNo;

    @Column(nullable = false, length = 20)
    private String status = "DRAFT";

    @Column(name = "images_json", columnDefinition = "MEDIUMTEXT")
    private String imagesJson;

    @Column(name = "finalized_at")
    private Instant finalizedAt;

    @Column(name = "verification_token", length = 64, unique = true)
    private String verificationToken;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public Long getBranchId() { return branchId; }
    public void setBranchId(Long branchId) { this.branchId = branchId; }
    public String getCaseNumber() { return caseNumber; }
    public void setCaseNumber(String caseNumber) { this.caseNumber = caseNumber; }
    public String getReportCategory() { return reportCategory; }
    public void setReportCategory(String reportCategory) { this.reportCategory = reportCategory; }
    public String getAccessionNumber() { return accessionNumber; }
    public void setAccessionNumber(String accessionNumber) { this.accessionNumber = accessionNumber; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientAgeSex() { return patientAgeSex; }
    public void setPatientAgeSex(String patientAgeSex) { this.patientAgeSex = patientAgeSex; }
    public String getReferringPhysician() { return referringPhysician; }
    public void setReferringPhysician(String referringPhysician) { this.referringPhysician = referringPhysician; }
    public String getSpecimenType() { return specimenType; }
    public void setSpecimenType(String specimenType) { this.specimenType = specimenType; }
    public String getBlockId() { return blockId; }
    public void setBlockId(String blockId) { this.blockId = blockId; }
    public String getFixationInfo() { return fixationInfo; }
    public void setFixationInfo(String fixationInfo) { this.fixationInfo = fixationInfo; }
    public String getProcedurePerformed() { return procedurePerformed; }
    public void setProcedurePerformed(String procedurePerformed) { this.procedurePerformed = procedurePerformed; }
    public String getPanelName() { return panelName; }
    public void setPanelName(String panelName) { this.panelName = panelName; }
    public String getMethodology() { return methodology; }
    public void setMethodology(String methodology) { this.methodology = methodology; }
    public LocalDate getReceiptDate() { return receiptDate; }
    public void setReceiptDate(LocalDate receiptDate) { this.receiptDate = receiptDate; }
    public LocalDate getDispatchDate() { return dispatchDate; }
    public void setDispatchDate(LocalDate dispatchDate) { this.dispatchDate = dispatchDate; }
    public String getClinicalHistory() { return clinicalHistory; }
    public void setClinicalHistory(String clinicalHistory) { this.clinicalHistory = clinicalHistory; }
    public String getGrossExamination() { return grossExamination; }
    public void setGrossExamination(String grossExamination) { this.grossExamination = grossExamination; }
    public String getMicroscopy() { return microscopy; }
    public void setMicroscopy(String microscopy) { this.microscopy = microscopy; }
    public String getSpecialStains() { return specialStains; }
    public void setSpecialStains(String specialStains) { this.specialStains = specialStains; }
    public String getMarkersJson() { return markersJson; }
    public void setMarkersJson(String markersJson) { this.markersJson = markersJson; }
    public String getControlsNote() { return controlsNote; }
    public void setControlsNote(String controlsNote) { this.controlsNote = controlsNote; }
    public String getImpression() { return impression; }
    public void setImpression(String impression) { this.impression = impression; }
    public String getClinicalComment() { return clinicalComment; }
    public void setClinicalComment(String clinicalComment) { this.clinicalComment = clinicalComment; }
    public String getPathologistName() { return pathologistName; }
    public void setPathologistName(String pathologistName) { this.pathologistName = pathologistName; }
    public String getPathologistQualification() { return pathologistQualification; }
    public void setPathologistQualification(String pathologistQualification) { this.pathologistQualification = pathologistQualification; }
    public String getPathologistCouncilNo() { return pathologistCouncilNo; }
    public void setPathologistCouncilNo(String pathologistCouncilNo) { this.pathologistCouncilNo = pathologistCouncilNo; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getImagesJson() { return imagesJson; }
    public void setImagesJson(String imagesJson) { this.imagesJson = imagesJson; }
    public Instant getFinalizedAt() { return finalizedAt; }
    public void setFinalizedAt(Instant finalizedAt) { this.finalizedAt = finalizedAt; }
    public String getVerificationToken() { return verificationToken; }
    public void setVerificationToken(String verificationToken) { this.verificationToken = verificationToken; }
}
