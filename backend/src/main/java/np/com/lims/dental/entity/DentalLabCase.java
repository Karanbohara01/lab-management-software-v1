package np.com.lims.dental.entity;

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
@Table(name = "dental_lab_case")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DentalLabCase extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "case_number", nullable = false, length = 60)
    private String caseNumber;

    @Column(name = "visit_id")
    private Long visitId;

    @Column(name = "treatment_session_id")
    private Long treatmentSessionId;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "doctor_name", nullable = false, length = 160)
    private String doctorName;

    @Column(name = "lab_name", nullable = false, length = 160)
    private String labName;

    @Column(name = "lab_contact", length = 80)
    private String labContact;

    @Column(name = "prosthesis_type", nullable = false, length = 40)
    private String prosthesisType = "CROWN";

    @Column(name = "material", nullable = false, length = 40)
    private String material = "ZIRCONIA";

    @Column(name = "shade", length = 24)
    private String shade;

    @Column(name = "tooth_numbers", length = 120)
    private String toothNumbers;

    @Column(name = "arch", length = 40)
    private String arch;

    @Column(name = "stage", nullable = false, length = 30)
    private String stage = "IMPRESSION_TAKEN";

    @Column(name = "sent_date")
    private LocalDate sentDate;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "received_date")
    private LocalDate receivedDate;

    @Column(name = "seated_date")
    private LocalDate seatedDate;

    @Column(name = "lab_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal labCost = BigDecimal.ZERO;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getCaseNumber() { return caseNumber; }
    public void setCaseNumber(String caseNumber) { this.caseNumber = caseNumber; }
    public Long getVisitId() { return visitId; }
    public void setVisitId(Long visitId) { this.visitId = visitId; }
    public Long getTreatmentSessionId() { return treatmentSessionId; }
    public void setTreatmentSessionId(Long treatmentSessionId) { this.treatmentSessionId = treatmentSessionId; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public String getDoctorName() { return doctorName; }
    public void setDoctorName(String doctorName) { this.doctorName = doctorName; }
    public String getLabName() { return labName; }
    public void setLabName(String labName) { this.labName = labName; }
    public String getLabContact() { return labContact; }
    public void setLabContact(String labContact) { this.labContact = labContact; }
    public String getProsthesisType() { return prosthesisType; }
    public void setProsthesisType(String prosthesisType) { this.prosthesisType = prosthesisType; }
    public String getMaterial() { return material; }
    public void setMaterial(String material) { this.material = material; }
    public String getShade() { return shade; }
    public void setShade(String shade) { this.shade = shade; }
    public String getToothNumbers() { return toothNumbers; }
    public void setToothNumbers(String toothNumbers) { this.toothNumbers = toothNumbers; }
    public String getArch() { return arch; }
    public void setArch(String arch) { this.arch = arch; }
    public String getStage() { return stage; }
    public void setStage(String stage) { this.stage = stage; }
    public LocalDate getSentDate() { return sentDate; }
    public void setSentDate(LocalDate sentDate) { this.sentDate = sentDate; }
    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }
    public LocalDate getReceivedDate() { return receivedDate; }
    public void setReceivedDate(LocalDate receivedDate) { this.receivedDate = receivedDate; }
    public LocalDate getSeatedDate() { return seatedDate; }
    public void setSeatedDate(LocalDate seatedDate) { this.seatedDate = seatedDate; }
    public BigDecimal getLabCost() { return labCost; }
    public void setLabCost(BigDecimal labCost) { this.labCost = labCost; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
