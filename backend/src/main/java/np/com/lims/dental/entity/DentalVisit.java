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
import java.time.LocalDate;

@Entity
@Table(name = "dental_visit")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DentalVisit extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "visit_number", nullable = false, length = 60)
    private String visitNumber;

    @Column(name = "visit_date", nullable = false)
    private LocalDate visitDate;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "patient_phone", length = 50)
    private String patientPhone;

    @Column(name = "patient_age_gender", length = 60)
    private String patientAgeGender;

    @Column(name = "doctor_id")
    private Long doctorId;

    @Column(name = "doctor_name", nullable = false, length = 160)
    private String doctorName;

    @Column(nullable = false, length = 30)
    private String status = "CHECKED_IN";

    @Column(name = "visit_type", nullable = false, length = 30)
    private String visitType = "CONSULTATION";

    @Column(name = "chair_name", length = 40)
    private String chairName;

    @Column(name = "scheduled_time", length = 16)
    private String scheduledTime;

    @Column(name = "chief_complaint", length = 500)
    private String chiefComplaint;

    @Column(name = "medical_alerts", length = 400)
    private String medicalAlerts;

    @Column(name = "oral_hygiene_status", length = 60)
    private String oralHygieneStatus;

    @Column(name = "periodontal_notes", columnDefinition = "TEXT")
    private String periodontalNotes;

    @Column(name = "occlusion_type", length = 60)
    private String occlusionType;

    @Column(length = 500)
    private String diagnosis;

    @Column(name = "treatment_plan", columnDefinition = "TEXT")
    private String treatmentPlan;

    @Lob
    @Column(name = "treatment_quote_json", columnDefinition = "LONGTEXT")
    private String treatmentQuoteJson;

    @Lob
    @Column(name = "odontogram_json", columnDefinition = "LONGTEXT")
    private String odontogramJson;

    @Lob
    @Column(name = "perio_chart_json", columnDefinition = "LONGTEXT")
    private String perioChartJson;

    @Column(name = "home_care_advice", columnDefinition = "TEXT")
    private String homeCareAdvice;

    @Column(name = "follow_up_date")
    private LocalDate followUpDate;

    @Column(name = "consultation_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal consultationFee = new BigDecimal("600.00");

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

    @Column(name = "encounter_id")
    private Long encounterId;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getVisitNumber() { return visitNumber; }
    public void setVisitNumber(String visitNumber) { this.visitNumber = visitNumber; }
    public LocalDate getVisitDate() { return visitDate; }
    public void setVisitDate(LocalDate visitDate) { this.visitDate = visitDate; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public String getPatientAgeGender() { return patientAgeGender; }
    public void setPatientAgeGender(String patientAgeGender) { this.patientAgeGender = patientAgeGender; }
    public Long getDoctorId() { return doctorId; }
    public void setDoctorId(Long doctorId) { this.doctorId = doctorId; }
    public String getDoctorName() { return doctorName; }
    public void setDoctorName(String doctorName) { this.doctorName = doctorName; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getVisitType() { return visitType; }
    public void setVisitType(String visitType) { this.visitType = visitType; }
    public String getChairName() { return chairName; }
    public void setChairName(String chairName) { this.chairName = chairName; }
    public String getScheduledTime() { return scheduledTime; }
    public void setScheduledTime(String scheduledTime) { this.scheduledTime = scheduledTime; }
    public String getChiefComplaint() { return chiefComplaint; }
    public void setChiefComplaint(String chiefComplaint) { this.chiefComplaint = chiefComplaint; }
    public String getMedicalAlerts() { return medicalAlerts; }
    public void setMedicalAlerts(String medicalAlerts) { this.medicalAlerts = medicalAlerts; }
    public String getOralHygieneStatus() { return oralHygieneStatus; }
    public void setOralHygieneStatus(String oralHygieneStatus) { this.oralHygieneStatus = oralHygieneStatus; }
    public String getPeriodontalNotes() { return periodontalNotes; }
    public void setPeriodontalNotes(String periodontalNotes) { this.periodontalNotes = periodontalNotes; }
    public String getOcclusionType() { return occlusionType; }
    public void setOcclusionType(String occlusionType) { this.occlusionType = occlusionType; }
    public String getDiagnosis() { return diagnosis; }
    public void setDiagnosis(String diagnosis) { this.diagnosis = diagnosis; }
    public String getTreatmentPlan() { return treatmentPlan; }
    public void setTreatmentPlan(String treatmentPlan) { this.treatmentPlan = treatmentPlan; }
    public String getTreatmentQuoteJson() { return treatmentQuoteJson; }
    public void setTreatmentQuoteJson(String treatmentQuoteJson) { this.treatmentQuoteJson = treatmentQuoteJson; }
    public String getOdontogramJson() { return odontogramJson; }
    public void setOdontogramJson(String odontogramJson) { this.odontogramJson = odontogramJson; }
    public String getPerioChartJson() { return perioChartJson; }
    public void setPerioChartJson(String perioChartJson) { this.perioChartJson = perioChartJson; }
    public String getHomeCareAdvice() { return homeCareAdvice; }
    public void setHomeCareAdvice(String homeCareAdvice) { this.homeCareAdvice = homeCareAdvice; }
    public LocalDate getFollowUpDate() { return followUpDate; }
    public void setFollowUpDate(LocalDate followUpDate) { this.followUpDate = followUpDate; }
    public BigDecimal getConsultationFee() { return consultationFee; }
    public void setConsultationFee(BigDecimal consultationFee) { this.consultationFee = consultationFee; }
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
    public Long getEncounterId() { return encounterId; }
    public void setEncounterId(Long encounterId) { this.encounterId = encounterId; }
}
