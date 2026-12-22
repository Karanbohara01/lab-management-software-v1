package np.com.lims.ipd.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "ipd_admission")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdAdmission extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "admission_number", nullable = false, length = 60)
    private String admissionNumber;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 150)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "patient_phone", length = 50)
    private String patientPhone;

    @Column(name = "patient_age_gender", length = 50)
    private String patientAgeGender;

    @Column(name = "emergency_contact_name", length = 150)
    private String emergencyContactName;

    @Column(name = "emergency_contact_phone", length = 50)
    private String emergencyContactPhone;

    @Column(length = 60)
    private String relationship;

    /**
     * The episode of care this admission is part of — see {@code Encounter}. Nullable: every row
     * that predates V164 was backfilled, but the column has to tolerate an admission written by an
     * older deployment mid-rollout.
     */
    @Column(name = "encounter_id")
    private Long encounterId;

    @Column(name = "attending_doctor_id")
    private Long attendingDoctorId;

    @Column(name = "attending_doctor_name", nullable = false, length = 150)
    private String attendingDoctorName;

    @Column(name = "department_id")
    private Long departmentId;

    @Column(name = "department_name", length = 120)
    private String departmentName;

    @Column(name = "admitting_diagnosis", nullable = false, columnDefinition = "TEXT")
    private String admittingDiagnosis;

    @Column(name = "initial_vitals", length = 255)
    private String initialVitals;

    @Column(name = "triage_level", nullable = false, length = 30)
    private String triageLevel = "ROUTINE"; // ROUTINE, URGENT, CRITICAL

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ward_id", nullable = false)
    @JsonIgnore
    private IpdWard ward;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "bed_id", nullable = false)
    @JsonIgnore
    private IpdBed bed;

    @Column(name = "admission_date")
    private Instant admissionDate = Instant.now();

    @Column(name = "discharge_date")
    private Instant dischargeDate;

    @Column(name = "initial_deposit_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal initialDepositAmount = BigDecimal.ZERO;

    @Column(name = "running_charges_total", nullable = false, precision = 12, scale = 2)
    private BigDecimal runningChargesTotal = BigDecimal.ZERO;

    @Column(nullable = false, length = 40)
    private String status = "ADMITTED"; // ADMITTED, TRANSFERRED, DISCHARGED, DISCHARGED_ON_REQUEST_LAMA, ABSCONDED, DECEASED

    @Column(name = "discharge_type", length = 40)
    private String dischargeType;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(columnDefinition = "TEXT")
    private String allergies;

    @Column(name = "diet_order", length = 150)
    private String dietOrder = "Regular Diet";

    @Column(name = "code_status", nullable = false, length = 40)
    private String codeStatus = "FULL_CODE";

    @Column(name = "insurance_provider", length = 120)
    private String insuranceProvider;

    @Column(name = "insurance_policy_no", length = 80)
    private String insurancePolicyNo;

    @Column(name = "credit_limit", nullable = false, precision = 12, scale = 2)
    private BigDecimal creditLimit = BigDecimal.ZERO;

    @Column(name = "total_deposits_paid", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalDepositsPaid = BigDecimal.ZERO;

    @Column(name = "last_bed_charge_date")
    private LocalDate lastBedChargeDate;

    @Column(name = "discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "discount_reason", length = 255)
    private String discountReason;

    @Column(name = "billing_status", nullable = false, length = 30)
    private String billingStatus = "OPEN"; // OPEN, PARTIALLY_PAID, SETTLED, REFUND_DUE

    @Column(name = "final_bill_number", length = 60)
    private String finalBillNumber;

    @Column(name = "settled_at")
    private Instant settledAt;

    @Column(name = "settled_by", length = 120)
    private String settledBy;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            this.organizationId = TenantContext.require();
        }
        if (admissionDate == null) {
            this.admissionDate = Instant.now();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public String getAdmissionNumber() {
        return admissionNumber;
    }

    public void setAdmissionNumber(String admissionNumber) {
        this.admissionNumber = admissionNumber;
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

    public String getEmergencyContactName() {
        return emergencyContactName;
    }

    public void setEmergencyContactName(String emergencyContactName) {
        this.emergencyContactName = emergencyContactName;
    }

    public String getEmergencyContactPhone() {
        return emergencyContactPhone;
    }

    public void setEmergencyContactPhone(String emergencyContactPhone) {
        this.emergencyContactPhone = emergencyContactPhone;
    }

    public String getRelationship() {
        return relationship;
    }

    public void setRelationship(String relationship) {
        this.relationship = relationship;
    }

    public Long getAttendingDoctorId() {
        return attendingDoctorId;
    }

    public Long getEncounterId() { return encounterId; }

    public void setEncounterId(Long encounterId) { this.encounterId = encounterId; }

    public void setAttendingDoctorId(Long attendingDoctorId) {
        this.attendingDoctorId = attendingDoctorId;
    }

    public String getAttendingDoctorName() {
        return attendingDoctorName;
    }

    public void setAttendingDoctorName(String attendingDoctorName) {
        this.attendingDoctorName = attendingDoctorName;
    }

    public Long getDepartmentId() {
        return departmentId;
    }

    public void setDepartmentId(Long departmentId) {
        this.departmentId = departmentId;
    }

    public String getDepartmentName() {
        return departmentName;
    }

    public void setDepartmentName(String departmentName) {
        this.departmentName = departmentName;
    }

    public String getAdmittingDiagnosis() {
        return admittingDiagnosis;
    }

    public void setAdmittingDiagnosis(String admittingDiagnosis) {
        this.admittingDiagnosis = admittingDiagnosis;
    }

    public String getInitialVitals() {
        return initialVitals;
    }

    public void setInitialVitals(String initialVitals) {
        this.initialVitals = initialVitals;
    }

    public String getTriageLevel() {
        return triageLevel;
    }

    public void setTriageLevel(String triageLevel) {
        this.triageLevel = triageLevel;
    }

    public IpdWard getWard() {
        return ward;
    }

    public void setWard(IpdWard ward) {
        this.ward = ward;
    }

    public IpdBed getBed() {
        return bed;
    }

    public void setBed(IpdBed bed) {
        this.bed = bed;
    }

    public Instant getAdmissionDate() {
        return admissionDate;
    }

    public void setAdmissionDate(Instant admissionDate) {
        this.admissionDate = admissionDate;
    }

    public Instant getDischargeDate() {
        return dischargeDate;
    }

    public void setDischargeDate(Instant dischargeDate) {
        this.dischargeDate = dischargeDate;
    }

    public BigDecimal getInitialDepositAmount() {
        return initialDepositAmount;
    }

    public void setInitialDepositAmount(BigDecimal initialDepositAmount) {
        this.initialDepositAmount = initialDepositAmount;
    }

    public BigDecimal getRunningChargesTotal() {
        return runningChargesTotal;
    }

    public void setRunningChargesTotal(BigDecimal runningChargesTotal) {
        this.runningChargesTotal = runningChargesTotal;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getDischargeType() {
        return dischargeType;
    }

    public void setDischargeType(String dischargeType) {
        this.dischargeType = dischargeType;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getAllergies() { return allergies; }
    public void setAllergies(String allergies) { this.allergies = allergies; }
    public String getDietOrder() { return dietOrder; }
    public void setDietOrder(String dietOrder) { this.dietOrder = dietOrder; }
    public String getCodeStatus() { return codeStatus; }
    public void setCodeStatus(String codeStatus) { this.codeStatus = codeStatus; }
    public String getInsuranceProvider() { return insuranceProvider; }
    public void setInsuranceProvider(String insuranceProvider) { this.insuranceProvider = insuranceProvider; }
    public String getInsurancePolicyNo() { return insurancePolicyNo; }
    public void setInsurancePolicyNo(String insurancePolicyNo) { this.insurancePolicyNo = insurancePolicyNo; }
    public BigDecimal getCreditLimit() { return creditLimit; }
    public void setCreditLimit(BigDecimal creditLimit) { this.creditLimit = creditLimit; }
    public BigDecimal getTotalDepositsPaid() { return totalDepositsPaid; }
    public void setTotalDepositsPaid(BigDecimal totalDepositsPaid) { this.totalDepositsPaid = totalDepositsPaid; }
    public LocalDate getLastBedChargeDate() { return lastBedChargeDate; }
    public void setLastBedChargeDate(LocalDate lastBedChargeDate) { this.lastBedChargeDate = lastBedChargeDate; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public String getDiscountReason() { return discountReason; }
    public void setDiscountReason(String discountReason) { this.discountReason = discountReason; }
    public String getBillingStatus() { return billingStatus; }
    public void setBillingStatus(String billingStatus) { this.billingStatus = billingStatus; }
    public String getFinalBillNumber() { return finalBillNumber; }
    public void setFinalBillNumber(String finalBillNumber) { this.finalBillNumber = finalBillNumber; }
    public Instant getSettledAt() { return settledAt; }
    public void setSettledAt(Instant settledAt) { this.settledAt = settledAt; }
    public String getSettledBy() { return settledBy; }
    public void setSettledBy(String settledBy) { this.settledBy = settledBy; }
}
