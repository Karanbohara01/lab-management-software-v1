package np.com.lims.insurance.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "insurance_claim")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class InsuranceClaim extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "claim_number", nullable = false, length = 40)
    private String claimNumber;

    @Column(name = "scheme_type", nullable = false, length = 30)
    private String schemeType = "HIB"; // HIB, SSF, PRIVATE_INSURANCE

    @Column(name = "policy_number", nullable = false, length = 80)
    private String policyNumber;

    @Column(name = "claim_code", length = 80)
    private String claimCode;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "patient_phone", length = 40)
    private String patientPhone;

    @Column(name = "service_date", nullable = false)
    private LocalDate serviceDate;

    @Column(nullable = false, length = 40)
    private String department = "OPD";

    @Column(name = "diagnosis_code", length = 30)
    private String diagnosisCode;

    @Column(name = "diagnosis_name", length = 255)
    private String diagnosisName;

    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "invoice_number", length = 40)
    private String invoiceNumber;

    @Column(name = "total_billed", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalBilled = BigDecimal.ZERO;

    @Column(name = "copay_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal copayPercent = new BigDecimal("10.00");

    @Column(name = "patient_copay_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal patientCopayAmount = BigDecimal.ZERO;

    @Column(name = "claimed_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal claimedAmount = BigDecimal.ZERO;

    @Column(name = "approved_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal approvedAmount = BigDecimal.ZERO;

    @Column(name = "settled_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal settledAmount = BigDecimal.ZERO;

    @Column(nullable = false, length = 30)
    private String status = "DRAFT"; // DRAFT, SUBMITTED, APPROVED, PARTIALLY_APPROVED, REJECTED, SETTLED

    @Column(name = "batch_number", length = 60)
    private String batchNumber;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "settled_at")
    private Instant settledAt;

    @Column(name = "settlement_reference", length = 120)
    private String settlementReference;

    @Column(name = "rejection_reason", length = 500)
    private String rejectionReason;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getClaimNumber() { return claimNumber; }
    public void setClaimNumber(String claimNumber) { this.claimNumber = claimNumber; }
    public String getSchemeType() { return schemeType; }
    public void setSchemeType(String schemeType) { this.schemeType = schemeType; }
    public String getPolicyNumber() { return policyNumber; }
    public void setPolicyNumber(String policyNumber) { this.policyNumber = policyNumber; }
    public String getClaimCode() { return claimCode; }
    public void setClaimCode(String claimCode) { this.claimCode = claimCode; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public LocalDate getServiceDate() { return serviceDate; }
    public void setServiceDate(LocalDate serviceDate) { this.serviceDate = serviceDate; }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }
    public String getDiagnosisCode() { return diagnosisCode; }
    public void setDiagnosisCode(String diagnosisCode) { this.diagnosisCode = diagnosisCode; }
    public String getDiagnosisName() { return diagnosisName; }
    public void setDiagnosisName(String diagnosisName) { this.diagnosisName = diagnosisName; }
    public Long getInvoiceId() { return invoiceId; }
    public void setInvoiceId(Long invoiceId) { this.invoiceId = invoiceId; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public BigDecimal getTotalBilled() { return totalBilled; }
    public void setTotalBilled(BigDecimal totalBilled) { this.totalBilled = totalBilled; }
    public BigDecimal getCopayPercent() { return copayPercent; }
    public void setCopayPercent(BigDecimal copayPercent) { this.copayPercent = copayPercent; }
    public BigDecimal getPatientCopayAmount() { return patientCopayAmount; }
    public void setPatientCopayAmount(BigDecimal patientCopayAmount) { this.patientCopayAmount = patientCopayAmount; }
    public BigDecimal getClaimedAmount() { return claimedAmount; }
    public void setClaimedAmount(BigDecimal claimedAmount) { this.claimedAmount = claimedAmount; }
    public BigDecimal getApprovedAmount() { return approvedAmount; }
    public void setApprovedAmount(BigDecimal approvedAmount) { this.approvedAmount = approvedAmount; }
    public BigDecimal getSettledAmount() { return settledAmount; }
    public void setSettledAmount(BigDecimal settledAmount) { this.settledAmount = settledAmount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getBatchNumber() { return batchNumber; }
    public void setBatchNumber(String batchNumber) { this.batchNumber = batchNumber; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Instant getSettledAt() { return settledAt; }
    public void setSettledAt(Instant settledAt) { this.settledAt = settledAt; }
    public String getSettlementReference() { return settlementReference; }
    public void setSettlementReference(String settlementReference) { this.settlementReference = settlementReference; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
