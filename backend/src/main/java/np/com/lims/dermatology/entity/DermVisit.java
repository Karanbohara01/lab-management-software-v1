package np.com.lims.dermatology.entity;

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
@Table(name = "derm_visit")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DermVisit extends BaseEntity {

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

    @Column(name = "fitzpatrick_type", length = 20)
    private String fitzpatrickType;

    @Column(name = "skin_type", length = 40)
    private String skinType;

    @Column(name = "hair_scalp_type", length = 60)
    private String hairScalpType;

    @Column(name = "chief_complaint", length = 500)
    private String chiefComplaint;

    @Column(name = "lesion_location", length = 250)
    private String lesionLocation;

    @Column(name = "lesion_morphology", length = 250)
    private String lesionMorphology;

    @Column(name = "dermoscopy_findings", columnDefinition = "TEXT")
    private String dermoscopyFindings;

    @Column(length = 500)
    private String diagnosis;

    @Column(name = "treatment_plan", columnDefinition = "TEXT")
    private String treatmentPlan;

    @Column(name = "home_care_regimen", columnDefinition = "TEXT")
    private String homeCareRegimen;

    @Column(name = "sunscreen_advice", length = 300)
    private String sunscreenAdvice;

    @Column(name = "follow_up_date")
    private LocalDate followUpDate;

    @Column(name = "consultation_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal consultationFee = new BigDecimal("800.00");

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

    public Long getOrganizationId() {
        return organizationId;
    }

    public String getVisitNumber() {
        return visitNumber;
    }

    public void setVisitNumber(String visitNumber) {
        this.visitNumber = visitNumber;
    }

    public LocalDate getVisitDate() {
        return visitDate;
    }

    public void setVisitDate(LocalDate visitDate) {
        this.visitDate = visitDate;
    }

    public Long getPatientId() {
        return patientId;
    }

    public void setPatientId(Long patientId) {
        this.patientId = patientId;
    }

    public String getPatientName() {
        return patientName;
    }

    public void setPatientName(String patientName) {
        this.patientName = patientName;
    }

    public String getPatientMrn() {
        return patientMrn;
    }

    public void setPatientMrn(String patientMrn) {
        this.patientMrn = patientMrn;
    }

    public String getPatientPhone() {
        return patientPhone;
    }

    public void setPatientPhone(String patientPhone) {
        this.patientPhone = patientPhone;
    }

    public String getPatientAgeGender() {
        return patientAgeGender;
    }

    public void setPatientAgeGender(String patientAgeGender) {
        this.patientAgeGender = patientAgeGender;
    }

    public Long getDoctorId() {
        return doctorId;
    }

    public void setDoctorId(Long doctorId) {
        this.doctorId = doctorId;
    }

    public String getDoctorName() {
        return doctorName;
    }

    public void setDoctorName(String doctorName) {
        this.doctorName = doctorName;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getVisitType() {
        return visitType;
    }

    public void setVisitType(String visitType) {
        this.visitType = visitType;
    }

    public String getFitzpatrickType() {
        return fitzpatrickType;
    }

    public void setFitzpatrickType(String fitzpatrickType) {
        this.fitzpatrickType = fitzpatrickType;
    }

    public String getSkinType() {
        return skinType;
    }

    public void setSkinType(String skinType) {
        this.skinType = skinType;
    }

    public String getHairScalpType() {
        return hairScalpType;
    }

    public void setHairScalpType(String hairScalpType) {
        this.hairScalpType = hairScalpType;
    }

    public String getChiefComplaint() {
        return chiefComplaint;
    }

    public void setChiefComplaint(String chiefComplaint) {
        this.chiefComplaint = chiefComplaint;
    }

    public String getLesionLocation() {
        return lesionLocation;
    }

    public void setLesionLocation(String lesionLocation) {
        this.lesionLocation = lesionLocation;
    }

    public String getLesionMorphology() {
        return lesionMorphology;
    }

    public void setLesionMorphology(String lesionMorphology) {
        this.lesionMorphology = lesionMorphology;
    }

    public String getDermoscopyFindings() {
        return dermoscopyFindings;
    }

    public void setDermoscopyFindings(String dermoscopyFindings) {
        this.dermoscopyFindings = dermoscopyFindings;
    }

    public String getDiagnosis() {
        return diagnosis;
    }

    public void setDiagnosis(String diagnosis) {
        this.diagnosis = diagnosis;
    }

    public String getTreatmentPlan() {
        return treatmentPlan;
    }

    public void setTreatmentPlan(String treatmentPlan) {
        this.treatmentPlan = treatmentPlan;
    }

    public String getHomeCareRegimen() {
        return homeCareRegimen;
    }

    public void setHomeCareRegimen(String homeCareRegimen) {
        this.homeCareRegimen = homeCareRegimen;
    }

    public String getSunscreenAdvice() {
        return sunscreenAdvice;
    }

    public void setSunscreenAdvice(String sunscreenAdvice) {
        this.sunscreenAdvice = sunscreenAdvice;
    }

    public LocalDate getFollowUpDate() {
        return followUpDate;
    }

    public void setFollowUpDate(LocalDate followUpDate) {
        this.followUpDate = followUpDate;
    }

    public BigDecimal getConsultationFee() {
        return consultationFee;
    }

    public void setConsultationFee(BigDecimal consultationFee) {
        this.consultationFee = consultationFee;
    }

    public BigDecimal getPaidAmount() {
        return paidAmount;
    }

    public void setPaidAmount(BigDecimal paidAmount) {
        this.paidAmount = paidAmount;
    }

    public String getPaymentStatus() {
        return paymentStatus;
    }

    public void setPaymentStatus(String paymentStatus) {
        this.paymentStatus = paymentStatus;
    }

    public String getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(String paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public Long getInvoiceId() {
        return invoiceId;
    }

    public void setInvoiceId(Long invoiceId) {
        this.invoiceId = invoiceId;
    }

    public String getInvoiceNumber() {
        return invoiceNumber;
    }

    public void setInvoiceNumber(String invoiceNumber) {
        this.invoiceNumber = invoiceNumber;
    }

    public Long getEncounterId() {
        return encounterId;
    }

    public void setEncounterId(Long encounterId) {
        this.encounterId = encounterId;
    }
}
