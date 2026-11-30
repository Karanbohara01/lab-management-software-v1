package np.com.lims.ipd.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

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

    @OneToMany(mappedBy = "admission", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<IpdVitalSign> vitals = new ArrayList<>();

    @OneToMany(mappedBy = "admission", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<IpdClinicalNote> clinicalNotes = new ArrayList<>();

    @OneToMany(mappedBy = "admission", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<IpdMedicationAdmin> medications = new ArrayList<>();

    @OneToMany(mappedBy = "admission", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<IpdCharge> charges = new ArrayList<>();

    @OneToOne(mappedBy = "admission", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private IpdDischargeSummary dischargeSummary;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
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

    public List<IpdVitalSign> getVitals() {
        return vitals;
    }

    public void setVitals(List<IpdVitalSign> vitals) {
        this.vitals = vitals;
    }

    public List<IpdClinicalNote> getClinicalNotes() {
        return clinicalNotes;
    }

    public void setClinicalNotes(List<IpdClinicalNote> clinicalNotes) {
        this.clinicalNotes = clinicalNotes;
    }

    public List<IpdMedicationAdmin> getMedications() {
        return medications;
    }

    public void setMedications(List<IpdMedicationAdmin> medications) {
        this.medications = medications;
    }

    public List<IpdCharge> getCharges() {
        return charges;
    }

    public void setCharges(List<IpdCharge> charges) {
        this.charges = charges;
    }

    public IpdDischargeSummary getDischargeSummary() {
        return dischargeSummary;
    }

    public void setDischargeSummary(IpdDischargeSummary dischargeSummary) {
        this.dischargeSummary = dischargeSummary;
    }
}
