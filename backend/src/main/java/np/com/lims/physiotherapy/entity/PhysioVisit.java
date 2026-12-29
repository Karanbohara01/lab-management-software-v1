package np.com.lims.physiotherapy.entity;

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
@Table(name = "physio_visit")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class PhysioVisit extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "visit_number", nullable = false, length = 60)
    private String visitNumber;

    @Column(name = "visit_date", nullable = false)
    private LocalDate visitDate;

    @Column(name = "token_number")
    private Integer tokenNumber;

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

    @Column(name = "status", nullable = false, length = 30)
    private String status = "WAITING";

    @Column(name = "visit_type", nullable = false, length = 30)
    private String visitType = "NEW_CONSULTATION";

    @Column(name = "concession_type", nullable = false, length = 30)
    private String concessionType = "NONE";

    @Column(name = "concession_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal concessionPercent = BigDecimal.ZERO;

    @Column(name = "chief_complaint", length = 500)
    private String chiefComplaint;

    @Column(name = "body_region", length = 160)
    private String bodyRegion;

    @Column(name = "body_pain_map_json", columnDefinition = "TEXT")
    private String bodyPainMapJson;

    @Column(name = "contraindications_json", length = 500)
    private String contraindicationsJson;

    @Column(name = "clinical_template", length = 80)
    private String clinicalTemplate;

    @Column(name = "diagnosis", length = 500)
    private String diagnosis;

    @Column(name = "vas_pain_score")
    private Integer vasPainScore;

    @Column(name = "rom_notes", columnDefinition = "TEXT")
    private String romNotes;

    @Column(name = "mmt_grade", length = 120)
    private String mmtGrade;

    @Column(name = "clinical_notes", columnDefinition = "TEXT")
    private String clinicalNotes;

    @Column(name = "home_exercise_plan", columnDefinition = "TEXT")
    private String homeExercisePlan;

    @Column(name = "outcome_scale", length = 30)
    private String outcomeScale;

    @Column(name = "outcome_score", precision = 5, scale = 2)
    private BigDecimal outcomeScore;

    @Column(name = "outcome_interpretation", length = 100)
    private String outcomeInterpretation;

    @Column(name = "outcome_answers_json", columnDefinition = "TEXT")
    private String outcomeAnswersJson;

    @Column(name = "consent_signed", nullable = false)
    private boolean consentSigned = false;

    @Column(name = "consent_procedure", length = 160)
    private String consentProcedure;

    @Column(name = "consent_signer_name", length = 120)
    private String consentSignerName;

    @Column(name = "consent_signed_at")
    private Instant consentSignedAt;

    @Column(name = "consent_signature_data", columnDefinition = "MEDIUMTEXT")
    private String consentSignatureData;

    @Column(name = "follow_up_date")
    private LocalDate followUpDate;

    @Column(name = "consultation_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal consultationFee = new BigDecimal("600.00");

    @Column(name = "discount_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "net_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal netFee = new BigDecimal("600.00");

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
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public String getVisitNumber() { return visitNumber; }
    public void setVisitNumber(String visitNumber) { this.visitNumber = visitNumber; }
    public LocalDate getVisitDate() { return visitDate; }
    public void setVisitDate(LocalDate visitDate) { this.visitDate = visitDate; }
    public Integer getTokenNumber() { return tokenNumber; }
    public void setTokenNumber(Integer tokenNumber) { this.tokenNumber = tokenNumber; }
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
    public String getConcessionType() { return concessionType; }
    public void setConcessionType(String concessionType) { this.concessionType = concessionType; }
    public BigDecimal getConcessionPercent() { return concessionPercent; }
    public void setConcessionPercent(BigDecimal concessionPercent) { this.concessionPercent = concessionPercent; }
    public String getChiefComplaint() { return chiefComplaint; }
    public void setChiefComplaint(String chiefComplaint) { this.chiefComplaint = chiefComplaint; }
    public String getBodyRegion() { return bodyRegion; }
    public void setBodyRegion(String bodyRegion) { this.bodyRegion = bodyRegion; }
    public String getBodyPainMapJson() { return bodyPainMapJson; }
    public void setBodyPainMapJson(String bodyPainMapJson) { this.bodyPainMapJson = bodyPainMapJson; }
    public String getContraindicationsJson() { return contraindicationsJson; }
    public void setContraindicationsJson(String contraindicationsJson) { this.contraindicationsJson = contraindicationsJson; }
    public String getClinicalTemplate() { return clinicalTemplate; }
    public void setClinicalTemplate(String clinicalTemplate) { this.clinicalTemplate = clinicalTemplate; }
    public String getDiagnosis() { return diagnosis; }
    public void setDiagnosis(String diagnosis) { this.diagnosis = diagnosis; }
    public Integer getVasPainScore() { return vasPainScore; }
    public void setVasPainScore(Integer vasPainScore) { this.vasPainScore = vasPainScore; }
    public String getRomNotes() { return romNotes; }
    public void setRomNotes(String romNotes) { this.romNotes = romNotes; }
    public String getMmtGrade() { return mmtGrade; }
    public void setMmtGrade(String mmtGrade) { this.mmtGrade = mmtGrade; }
    public String getClinicalNotes() { return clinicalNotes; }
    public void setClinicalNotes(String clinicalNotes) { this.clinicalNotes = clinicalNotes; }
    public String getHomeExercisePlan() { return homeExercisePlan; }
    public void setHomeExercisePlan(String homeExercisePlan) { this.homeExercisePlan = homeExercisePlan; }
    public String getOutcomeScale() { return outcomeScale; }
    public void setOutcomeScale(String outcomeScale) { this.outcomeScale = outcomeScale; }
    public BigDecimal getOutcomeScore() { return outcomeScore; }
    public void setOutcomeScore(BigDecimal outcomeScore) { this.outcomeScore = outcomeScore; }
    public String getOutcomeInterpretation() { return outcomeInterpretation; }
    public void setOutcomeInterpretation(String outcomeInterpretation) { this.outcomeInterpretation = outcomeInterpretation; }
    public String getOutcomeAnswersJson() { return outcomeAnswersJson; }
    public void setOutcomeAnswersJson(String outcomeAnswersJson) { this.outcomeAnswersJson = outcomeAnswersJson; }
    public boolean isConsentSigned() { return consentSigned; }
    public void setConsentSigned(boolean consentSigned) { this.consentSigned = consentSigned; }
    public String getConsentProcedure() { return consentProcedure; }
    public void setConsentProcedure(String consentProcedure) { this.consentProcedure = consentProcedure; }
    public String getConsentSignerName() { return consentSignerName; }
    public void setConsentSignerName(String consentSignerName) { this.consentSignerName = consentSignerName; }
    public Instant getConsentSignedAt() { return consentSignedAt; }
    public void setConsentSignedAt(Instant consentSignedAt) { this.consentSignedAt = consentSignedAt; }
    public String getConsentSignatureData() { return consentSignatureData; }
    public void setConsentSignatureData(String consentSignatureData) { this.consentSignatureData = consentSignatureData; }
    public LocalDate getFollowUpDate() { return followUpDate; }
    public void setFollowUpDate(LocalDate followUpDate) { this.followUpDate = followUpDate; }
    public BigDecimal getConsultationFee() { return consultationFee; }
    public void setConsultationFee(BigDecimal consultationFee) { this.consultationFee = consultationFee; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public BigDecimal getNetFee() { return netFee; }
    public void setNetFee(BigDecimal netFee) { this.netFee = netFee; }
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
