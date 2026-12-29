package np.com.lims.physiotherapy.entity;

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
@Table(name = "physio_treatment_plan")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class PhysioTreatmentPlan extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "plan_number", nullable = false, length = 60)
    private String planNumber;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "patient_phone", length = 50)
    private String patientPhone;

    @Column(name = "visit_id")
    private Long visitId;

    @Column(name = "therapist_id")
    private Long therapistId;

    @Column(name = "therapist_name", nullable = false, length = 160)
    private String therapistName;

    @Column(name = "diagnosis", nullable = false, length = 500)
    private String diagnosis;

    @Column(name = "body_region", length = 160)
    private String bodyRegion;

    @Column(name = "recommended_modalities", length = 500)
    private String recommendedModalities;

    @Column(name = "planned_sessions", nullable = false)
    private int plannedSessions = 10;

    @Column(name = "completed_sessions", nullable = false)
    private int completedSessions = 0;

    @Column(name = "frequency", nullable = false, length = 40)
    private String frequency = "DAILY";

    @Column(name = "billing_mode", nullable = false, length = 20)
    private String billingMode = "PER_SESSION";

    @Column(name = "package_gross_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal packageGrossAmount = BigDecimal.ZERO;

    @Column(name = "package_discount_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal packageDiscountAmount = BigDecimal.ZERO;

    @Column(name = "package_net_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal packageNetAmount = BigDecimal.ZERO;

    @Column(name = "package_paid_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal packagePaidAmount = BigDecimal.ZERO;

    @Column(name = "package_payment_status", nullable = false, length = 20)
    private String packagePaymentStatus = "NA";

    @Column(name = "package_payment_method", length = 30)
    private String packagePaymentMethod;

    @Column(name = "package_invoice_id")
    private Long packageInvoiceId;

    @Column(name = "package_invoice_number", length = 32)
    private String packageInvoiceNumber;

    @Column(name = "concession_type", nullable = false, length = 30)
    private String concessionType = "NONE";

    @Column(name = "concession_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal concessionPercent = BigDecimal.ZERO;

    @Column(name = "baseline_vas_pain")
    private Integer baselineVasPain;

    @Column(name = "latest_vas_pain")
    private Integer latestVasPain;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "status", nullable = false, length = 30)
    private String status = "ACTIVE";

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public String getPlanNumber() { return planNumber; }
    public void setPlanNumber(String planNumber) { this.planNumber = planNumber; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public Long getVisitId() { return visitId; }
    public void setVisitId(Long visitId) { this.visitId = visitId; }
    public Long getTherapistId() { return therapistId; }
    public void setTherapistId(Long therapistId) { this.therapistId = therapistId; }
    public String getTherapistName() { return therapistName; }
    public void setTherapistName(String therapistName) { this.therapistName = therapistName; }
    public String getDiagnosis() { return diagnosis; }
    public void setDiagnosis(String diagnosis) { this.diagnosis = diagnosis; }
    public String getBodyRegion() { return bodyRegion; }
    public void setBodyRegion(String bodyRegion) { this.bodyRegion = bodyRegion; }
    public String getRecommendedModalities() { return recommendedModalities; }
    public void setRecommendedModalities(String recommendedModalities) { this.recommendedModalities = recommendedModalities; }
    public int getPlannedSessions() { return plannedSessions; }
    public void setPlannedSessions(int plannedSessions) { this.plannedSessions = plannedSessions; }
    public int getCompletedSessions() { return completedSessions; }
    public void setCompletedSessions(int completedSessions) { this.completedSessions = completedSessions; }
    public String getFrequency() { return frequency; }
    public void setFrequency(String frequency) { this.frequency = frequency; }
    public String getBillingMode() { return billingMode; }
    public void setBillingMode(String billingMode) { this.billingMode = billingMode; }
    public BigDecimal getPackageGrossAmount() { return packageGrossAmount; }
    public void setPackageGrossAmount(BigDecimal packageGrossAmount) { this.packageGrossAmount = packageGrossAmount; }
    public BigDecimal getPackageDiscountAmount() { return packageDiscountAmount; }
    public void setPackageDiscountAmount(BigDecimal packageDiscountAmount) { this.packageDiscountAmount = packageDiscountAmount; }
    public BigDecimal getPackageNetAmount() { return packageNetAmount; }
    public void setPackageNetAmount(BigDecimal packageNetAmount) { this.packageNetAmount = packageNetAmount; }
    public BigDecimal getPackagePaidAmount() { return packagePaidAmount; }
    public void setPackagePaidAmount(BigDecimal packagePaidAmount) { this.packagePaidAmount = packagePaidAmount; }
    public String getPackagePaymentStatus() { return packagePaymentStatus; }
    public void setPackagePaymentStatus(String packagePaymentStatus) { this.packagePaymentStatus = packagePaymentStatus; }
    public String getPackagePaymentMethod() { return packagePaymentMethod; }
    public void setPackagePaymentMethod(String packagePaymentMethod) { this.packagePaymentMethod = packagePaymentMethod; }
    public Long getPackageInvoiceId() { return packageInvoiceId; }
    public void setPackageInvoiceId(Long packageInvoiceId) { this.packageInvoiceId = packageInvoiceId; }
    public String getPackageInvoiceNumber() { return packageInvoiceNumber; }
    public void setPackageInvoiceNumber(String packageInvoiceNumber) { this.packageInvoiceNumber = packageInvoiceNumber; }
    public String getConcessionType() { return concessionType; }
    public void setConcessionType(String concessionType) { this.concessionType = concessionType; }
    public BigDecimal getConcessionPercent() { return concessionPercent; }
    public void setConcessionPercent(BigDecimal concessionPercent) { this.concessionPercent = concessionPercent; }
    public Integer getBaselineVasPain() { return baselineVasPain; }
    public void setBaselineVasPain(Integer baselineVasPain) { this.baselineVasPain = baselineVasPain; }
    public Integer getLatestVasPain() { return latestVasPain; }
    public void setLatestVasPain(Integer latestVasPain) { this.latestVasPain = latestVasPain; }
    public LocalDate getStartDate() { return startDate; }
    public void setStartDate(LocalDate startDate) { this.startDate = startDate; }
    public LocalDate getEndDate() { return endDate; }
    public void setEndDate(LocalDate endDate) { this.endDate = endDate; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
