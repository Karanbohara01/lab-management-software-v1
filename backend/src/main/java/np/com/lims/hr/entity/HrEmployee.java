package np.com.lims.hr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "hr_employee")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrEmployee extends BaseEntity {

    public enum EmploymentType { FULL_TIME, PART_TIME, CONTRACT, CONSULTANT }
    public enum Status { ACTIVE, ON_LEAVE, RESIGNED, TERMINATED }
    public enum MaritalStatus { SINGLE, MARRIED }
    public enum Gender { MALE, FEMALE, OTHER }
    public enum ShiftCode { MORNING, DAY, EVENING, NIGHT, ON_CALL }

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "employee_code", nullable = false, length = 30)
    private String employeeCode;

    @Column(name = "full_name", nullable = false, length = 150)
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Gender gender = Gender.MALE;

    @Column(length = 150)
    private String email;

    @Column(length = 40)
    private String phone;

    @Column(name = "department_name", length = 100)
    private String departmentName;

    @Column(name = "department_code", length = 30)
    private String departmentCode;

    @Column(nullable = false, length = 100)
    private String designation;

    @Enumerated(EnumType.STRING)
    @Column(name = "employment_type", nullable = false, length = 30)
    private EmploymentType employmentType = EmploymentType.FULL_TIME;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.ACTIVE;

    @Column(name = "join_date", nullable = false)
    private LocalDate joinDate;

    @Column(name = "exit_date")
    private LocalDate exitDate;

    @Column(name = "probation_end_date")
    private LocalDate probationEndDate;

    @Column(name = "contract_end_date")
    private LocalDate contractEndDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "marital_status", nullable = false, length = 20)
    private MaritalStatus maritalStatus = MaritalStatus.SINGLE;

    @Column(name = "pan_number", length = 30)
    private String panNumber;

    @Column(name = "citizenship_number", length = 50)
    private String citizenshipNumber;

    @Column(name = "ssf_number", length = 50)
    private String ssfNumber;

    @Column(name = "license_council", length = 30)
    private String licenseCouncil;

    @Column(name = "license_number", length = 60)
    private String licenseNumber;

    @Column(name = "license_expiry_date")
    private LocalDate licenseExpiryDate;

    @Column(name = "bank_name", length = 120)
    private String bankName;

    @Column(name = "bank_branch", length = 120)
    private String bankBranch;

    @Column(name = "bank_account_number", length = 60)
    private String bankAccountNumber;

    @Column(name = "basic_salary", nullable = false, precision = 14, scale = 2)
    private BigDecimal basicSalary = BigDecimal.ZERO;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal allowances = BigDecimal.ZERO;

    @Column(name = "ssf_enrolled", nullable = false)
    private boolean ssfEnrolled = true;

    @Column(name = "pf_enrolled", nullable = false)
    private boolean pfEnrolled = false;

    @Column(name = "cit_monthly", nullable = false, precision = 14, scale = 2)
    private BigDecimal citMonthly = BigDecimal.ZERO;

    @Column(name = "life_insurance_annual", nullable = false, precision = 14, scale = 2)
    private BigDecimal lifeInsuranceAnnual = BigDecimal.ZERO;

    @Column(name = "medical_insurance_annual", nullable = false, precision = 14, scale = 2)
    private BigDecimal medicalInsuranceAnnual = BigDecimal.ZERO;

    @Column(name = "remote_area_allowance", nullable = false, precision = 14, scale = 2)
    private BigDecimal remoteAreaAllowance = BigDecimal.ZERO;

    @Column(name = "disabled_exemption", nullable = false)
    private boolean disabledExemption = false;

    @Column(name = "consultant_tds_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal consultantTdsRate = new BigDecimal("15.00");

    @Column(name = "night_shift_allowance_rate", nullable = false, precision = 14, scale = 2)
    private BigDecimal nightShiftAllowanceRate = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "default_shift", nullable = false, length = 20)
    private ShiftCode defaultShift = ShiftCode.DAY;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "doctor_id")
    private Long doctorId;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getEmployeeCode() { return employeeCode; }
    public void setEmployeeCode(String employeeCode) { this.employeeCode = employeeCode; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public Gender getGender() { return gender; }
    public void setGender(Gender gender) { this.gender = gender; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getDepartmentName() { return departmentName; }
    public void setDepartmentName(String departmentName) { this.departmentName = departmentName; }
    public String getDepartmentCode() { return departmentCode; }
    public void setDepartmentCode(String departmentCode) { this.departmentCode = departmentCode; }
    public String getDesignation() { return designation; }
    public void setDesignation(String designation) { this.designation = designation; }
    public EmploymentType getEmploymentType() { return employmentType; }
    public void setEmploymentType(EmploymentType employmentType) { this.employmentType = employmentType; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public LocalDate getJoinDate() { return joinDate; }
    public void setJoinDate(LocalDate joinDate) { this.joinDate = joinDate; }
    public LocalDate getExitDate() { return exitDate; }
    public void setExitDate(LocalDate exitDate) { this.exitDate = exitDate; }
    public LocalDate getProbationEndDate() { return probationEndDate; }
    public void setProbationEndDate(LocalDate probationEndDate) { this.probationEndDate = probationEndDate; }
    public LocalDate getContractEndDate() { return contractEndDate; }
    public void setContractEndDate(LocalDate contractEndDate) { this.contractEndDate = contractEndDate; }
    public MaritalStatus getMaritalStatus() { return maritalStatus; }
    public void setMaritalStatus(MaritalStatus maritalStatus) { this.maritalStatus = maritalStatus; }
    public String getPanNumber() { return panNumber; }
    public void setPanNumber(String panNumber) { this.panNumber = panNumber; }
    public String getCitizenshipNumber() { return citizenshipNumber; }
    public void setCitizenshipNumber(String citizenshipNumber) { this.citizenshipNumber = citizenshipNumber; }
    public String getSsfNumber() { return ssfNumber; }
    public void setSsfNumber(String ssfNumber) { this.ssfNumber = ssfNumber; }
    public String getLicenseCouncil() { return licenseCouncil; }
    public void setLicenseCouncil(String licenseCouncil) { this.licenseCouncil = licenseCouncil; }
    public String getLicenseNumber() { return licenseNumber; }
    public void setLicenseNumber(String licenseNumber) { this.licenseNumber = licenseNumber; }
    public LocalDate getLicenseExpiryDate() { return licenseExpiryDate; }
    public void setLicenseExpiryDate(LocalDate licenseExpiryDate) { this.licenseExpiryDate = licenseExpiryDate; }
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public String getBankBranch() { return bankBranch; }
    public void setBankBranch(String bankBranch) { this.bankBranch = bankBranch; }
    public String getBankAccountNumber() { return bankAccountNumber; }
    public void setBankAccountNumber(String bankAccountNumber) { this.bankAccountNumber = bankAccountNumber; }
    public BigDecimal getBasicSalary() { return basicSalary; }
    public void setBasicSalary(BigDecimal basicSalary) { this.basicSalary = basicSalary; }
    public BigDecimal getAllowances() { return allowances; }
    public void setAllowances(BigDecimal allowances) { this.allowances = allowances; }
    public boolean isSsfEnrolled() { return ssfEnrolled; }
    public void setSsfEnrolled(boolean ssfEnrolled) { this.ssfEnrolled = ssfEnrolled; }
    public boolean isPfEnrolled() { return pfEnrolled; }
    public void setPfEnrolled(boolean pfEnrolled) { this.pfEnrolled = pfEnrolled; }
    public BigDecimal getCitMonthly() { return citMonthly; }
    public void setCitMonthly(BigDecimal citMonthly) { this.citMonthly = citMonthly; }
    public BigDecimal getLifeInsuranceAnnual() { return lifeInsuranceAnnual; }
    public void setLifeInsuranceAnnual(BigDecimal lifeInsuranceAnnual) { this.lifeInsuranceAnnual = lifeInsuranceAnnual; }
    public BigDecimal getMedicalInsuranceAnnual() { return medicalInsuranceAnnual; }
    public void setMedicalInsuranceAnnual(BigDecimal medicalInsuranceAnnual) { this.medicalInsuranceAnnual = medicalInsuranceAnnual; }
    public BigDecimal getRemoteAreaAllowance() { return remoteAreaAllowance; }
    public void setRemoteAreaAllowance(BigDecimal remoteAreaAllowance) { this.remoteAreaAllowance = remoteAreaAllowance; }
    public boolean isDisabledExemption() { return disabledExemption; }
    public void setDisabledExemption(boolean disabledExemption) { this.disabledExemption = disabledExemption; }
    public BigDecimal getConsultantTdsRate() { return consultantTdsRate; }
    public void setConsultantTdsRate(BigDecimal consultantTdsRate) { this.consultantTdsRate = consultantTdsRate; }
    public BigDecimal getNightShiftAllowanceRate() { return nightShiftAllowanceRate; }
    public void setNightShiftAllowanceRate(BigDecimal nightShiftAllowanceRate) { this.nightShiftAllowanceRate = nightShiftAllowanceRate; }
    public ShiftCode getDefaultShift() { return defaultShift; }
    public void setDefaultShift(ShiftCode defaultShift) { this.defaultShift = defaultShift; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getDoctorId() { return doctorId; }
    public void setDoctorId(Long doctorId) { this.doctorId = doctorId; }
}
