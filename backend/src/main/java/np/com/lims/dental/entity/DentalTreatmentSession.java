package np.com.lims.dental.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Lob;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "dental_treatment_session")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DentalTreatmentSession extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "session_number", nullable = false, length = 60)
    private String sessionNumber;

    @Column(name = "visit_id")
    private Long visitId;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "procedure_id")
    private Long procedureId;

    @Column(name = "procedure_name", nullable = false, length = 180)
    private String procedureName;

    @Column(nullable = false, length = 40)
    private String category = "RESTORATIVE";

    @Column(name = "package_code", length = 60)
    private String packageCode;

    @Column(name = "session_index", nullable = false)
    private Integer sessionIndex = 1;

    @Column(name = "total_sessions", nullable = false)
    private Integer totalSessions = 1;

    @Column(name = "tooth_numbers", length = 120)
    private String toothNumbers;

    @Column(name = "tooth_surfaces", length = 60)
    private String toothSurfaces;

    @Column(length = 30)
    private String arch;

    @Column(name = "scheduled_date", nullable = false)
    private LocalDate scheduledDate;

    @Column(name = "performed_at")
    private Instant performedAt;

    @Column(name = "performed_by", length = 160)
    private String performedBy;

    @Column(nullable = false, length = 30)
    private String status = "SCHEDULED";

    @Column(name = "anesthesia_used", length = 140)
    private String anesthesiaUsed;

    @Column(name = "clinical_notes", columnDefinition = "TEXT")
    private String clinicalNotes;

    @Column(name = "post_op_instructions", columnDefinition = "TEXT")
    private String postOpInstructions;

    @Column(length = 300)
    private String complications;

    @Column(name = "consent_signed", nullable = false)
    private boolean consentSigned = false;

    @Lob
    @Column(name = "consent_signature_data", columnDefinition = "LONGTEXT")
    private String consentSignatureData;

    @Column(name = "consent_signed_at")
    private Instant consentSignedAt;

    @Column(name = "consent_signed_by", length = 160)
    private String consentSignedBy;

    @Column(name = "consent_template_type", length = 40)
    private String consentTemplateType;

    @Column(name = "consumable_item_id")
    private Long consumableItemId;

    @Column(name = "consumable_qty", precision = 10, scale = 2)
    private BigDecimal consumableQty;

    @Column(name = "consumable_deducted", nullable = false)
    private boolean consumableDeducted = false;

    @Column(name = "fee_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal feeAmount = BigDecimal.ZERO;

    @Column(name = "discount_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "paid_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    @Column(name = "payment_status", nullable = false, length = 20)
    private String paymentStatus = "UNPAID";

    @Column(name = "payment_method", length = 30)
    private String paymentMethod;

    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "invoice_number", length = 32)
    private String invoiceNumber;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getSessionNumber() { return sessionNumber; }
    public void setSessionNumber(String sessionNumber) { this.sessionNumber = sessionNumber; }
    public Long getVisitId() { return visitId; }
    public void setVisitId(Long visitId) { this.visitId = visitId; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public Long getProcedureId() { return procedureId; }
    public void setProcedureId(Long procedureId) { this.procedureId = procedureId; }
    public String getProcedureName() { return procedureName; }
    public void setProcedureName(String procedureName) { this.procedureName = procedureName; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getPackageCode() { return packageCode; }
    public void setPackageCode(String packageCode) { this.packageCode = packageCode; }
    public Integer getSessionIndex() { return sessionIndex; }
    public void setSessionIndex(Integer sessionIndex) { this.sessionIndex = sessionIndex; }
    public Integer getTotalSessions() { return totalSessions; }
    public void setTotalSessions(Integer totalSessions) { this.totalSessions = totalSessions; }
    public String getToothNumbers() { return toothNumbers; }
    public void setToothNumbers(String toothNumbers) { this.toothNumbers = toothNumbers; }
    public String getToothSurfaces() { return toothSurfaces; }
    public void setToothSurfaces(String toothSurfaces) { this.toothSurfaces = toothSurfaces; }
    public String getArch() { return arch; }
    public void setArch(String arch) { this.arch = arch; }
    public LocalDate getScheduledDate() { return scheduledDate; }
    public void setScheduledDate(LocalDate scheduledDate) { this.scheduledDate = scheduledDate; }
    public Instant getPerformedAt() { return performedAt; }
    public void setPerformedAt(Instant performedAt) { this.performedAt = performedAt; }
    public String getPerformedBy() { return performedBy; }
    public void setPerformedBy(String performedBy) { this.performedBy = performedBy; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getAnesthesiaUsed() { return anesthesiaUsed; }
    public void setAnesthesiaUsed(String anesthesiaUsed) { this.anesthesiaUsed = anesthesiaUsed; }
    public String getClinicalNotes() { return clinicalNotes; }
    public void setClinicalNotes(String clinicalNotes) { this.clinicalNotes = clinicalNotes; }
    public String getPostOpInstructions() { return postOpInstructions; }
    public void setPostOpInstructions(String postOpInstructions) { this.postOpInstructions = postOpInstructions; }
    public String getComplications() { return complications; }
    public void setComplications(String complications) { this.complications = complications; }
    public boolean isConsentSigned() { return consentSigned; }
    public void setConsentSigned(boolean consentSigned) { this.consentSigned = consentSigned; }
    public String getConsentSignatureData() { return consentSignatureData; }
    public void setConsentSignatureData(String consentSignatureData) { this.consentSignatureData = consentSignatureData; }
    public Instant getConsentSignedAt() { return consentSignedAt; }
    public void setConsentSignedAt(Instant consentSignedAt) { this.consentSignedAt = consentSignedAt; }
    public String getConsentSignedBy() { return consentSignedBy; }
    public void setConsentSignedBy(String consentSignedBy) { this.consentSignedBy = consentSignedBy; }
    public String getConsentTemplateType() { return consentTemplateType; }
    public void setConsentTemplateType(String consentTemplateType) { this.consentTemplateType = consentTemplateType; }
    public Long getConsumableItemId() { return consumableItemId; }
    public void setConsumableItemId(Long consumableItemId) { this.consumableItemId = consumableItemId; }
    public BigDecimal getConsumableQty() { return consumableQty; }
    public void setConsumableQty(BigDecimal consumableQty) { this.consumableQty = consumableQty; }
    public boolean isConsumableDeducted() { return consumableDeducted; }
    public void setConsumableDeducted(boolean consumableDeducted) { this.consumableDeducted = consumableDeducted; }
    public BigDecimal getFeeAmount() { return feeAmount; }
    public void setFeeAmount(BigDecimal feeAmount) { this.feeAmount = feeAmount; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public void setPaidAmount(BigDecimal paidAmount) { this.paidAmount = paidAmount; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public Long getInvoiceId() { return invoiceId; }
    public void setInvoiceId(Long invoiceId) { this.invoiceId = invoiceId; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
}
