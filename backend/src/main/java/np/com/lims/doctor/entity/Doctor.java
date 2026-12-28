package np.com.lims.doctor.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

@Entity
@Table(name = "doctor")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class Doctor extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "referrer_type", nullable = false, length = 24)
    private ReferrerType referrerType = ReferrerType.DOCTOR;

    @Column(name = "full_name", nullable = false, length = 160)
    private String fullName;

    @Column(name = "contact_person", length = 160)
    private String contactPerson;

    @Column(length = 120)
    private String specialization;

    @Column(length = 160)
    private String qualification;

    @Column(name = "nmc_number", length = 40)
    private String nmcNumber;

    @Column(name = "pan_number", length = 20)
    private String panNumber;

    @Column(length = 32)
    private String phone;

    @Column(length = 160)
    private String email;

    @Column(name = "affiliated_organization", length = 200)
    private String affiliatedOrganization;

    /**
     * The institutional client (lab_b2b_partner) this referrer bills through, if any.
     *
     * <p>Deliberately only a pricing hint: commission still accrues to this referrer personally
     * through {@code commission_rule.doctor_id}, because who is billed and who earns commission
     * vary independently — a client-billed order may carry no commission at all, and a self-paying
     * walk-in may still have earned one. Held as a plain id rather than a {@code @ManyToOne} to
     * keep the doctor module free of a dependency on the pathology-ops module, matching how
     * {@code LabB2bPartnerRate} already references {@code labTestId}.
     */
    @Column(name = "b2b_partner_id")
    private Long b2bPartnerId;

    /** Percentage (0-100) of an invoice's taxable amount owed to this doctor for orders they referred. Null/zero = no commission. */
    @Column(name = "commission_rate", precision = 5, scale = 2)
    private java.math.BigDecimal commissionRate;

    @Column(name = "consultation_fee", precision = 12, scale = 2)
    private java.math.BigDecimal consultationFee;

    @Column(name = "follow_up_fee", precision = 12, scale = 2)
    private java.math.BigDecimal followUpFee;

    /** Nepal IRD Section 88 Commission TDS withholding rate (default 15.00% for individuals, 1.50% for VAT firms, or 0%). */
    @Column(name = "tds_rate", nullable = false, precision = 5, scale = 2)
    private java.math.BigDecimal tdsRate = new java.math.BigDecimal("15.00");

    @Column(name = "bank_name", length = 120)
    private String bankName;

    @Column(name = "bank_account_number", length = 64)
    private String bankAccountNumber;

    /** When true, outsourced/referral tests (lab_test.is_referral = true) earn 0% default commission unless an explicit rule overrides. */
    @Column(name = "exclude_referral_tests", nullable = false)
    private boolean excludeReferralTests = true;

    @Column(nullable = false)
    private boolean active = true;

    protected Doctor() {
    }

    public static Doctor create(String fullName) {
        Doctor d = new Doctor();
        d.fullName = fullName;
        d.active = true;
        return d;
    }

    public void updateProfile(ReferrerType referrerType, String fullName, String contactPerson,
                              String specialization, String qualification, String nmcNumber,
                              String phone, String email, String affiliatedOrganization,
                              java.math.BigDecimal commissionRate) {
        if (referrerType != null) {
            this.referrerType = referrerType;
        }
        this.fullName = fullName;
        this.contactPerson = contactPerson;
        this.specialization = specialization;
        this.qualification = qualification;
        this.nmcNumber = nmcNumber;
        this.phone = phone;
        this.email = email;
        this.affiliatedOrganization = affiliatedOrganization;
        this.commissionRate = commissionRate;
    }

    public void update(String fullName, String specialization, String qualification, String nmcNumber,
                       String phone, String email, String affiliatedOrganization, java.math.BigDecimal commissionRate) {
        updateProfile(this.referrerType, fullName, this.contactPerson, specialization, qualification,
                nmcNumber, phone, email, affiliatedOrganization, commissionRate);
    }

    public void updateFinancialProfile(String panNumber, java.math.BigDecimal tdsRate, String bankName,
                                       String bankAccountNumber, Boolean excludeReferralTests) {
        this.panNumber = panNumber;
        if (tdsRate != null) {
            this.tdsRate = tdsRate;
        }
        this.bankName = bankName;
        this.bankAccountNumber = bankAccountNumber;
        if (excludeReferralTests != null) {
            this.excludeReferralTests = excludeReferralTests;
        }
    }

    public void updateFees(java.math.BigDecimal consultationFee, java.math.BigDecimal followUpFee) {
        this.consultationFee = consultationFee;
        this.followUpFee = followUpFee;
    }

    public java.math.BigDecimal getConsultationFee() {
        return consultationFee;
    }

    public java.math.BigDecimal getFollowUpFee() {
        return followUpFee;
    }

    /** Null detaches the referrer from any client, putting their orders back on catalogue pricing. */
    public void assignClient(Long b2bPartnerId) {
        this.b2bPartnerId = b2bPartnerId;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public ReferrerType getReferrerType() {
        return referrerType != null ? referrerType : ReferrerType.DOCTOR;
    }

    public String getFullName() {
        return fullName;
    }

    public String getContactPerson() {
        return contactPerson;
    }

    public String getSpecialization() {
        return specialization;
    }

    public String getQualification() {
        return qualification;
    }

    public String getNmcNumber() {
        return nmcNumber;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }

    public String getAffiliatedOrganization() {
        return affiliatedOrganization;
    }

    public Long getB2bPartnerId() {
        return b2bPartnerId;
    }

    public java.math.BigDecimal getCommissionRate() {
        return commissionRate;
    }

    public String getPanNumber() {
        return panNumber;
    }

    public java.math.BigDecimal getTdsRate() {
        return tdsRate;
    }

    public String getBankName() {
        return bankName;
    }

    public String getBankAccountNumber() {
        return bankAccountNumber;
    }

    public boolean isExcludeReferralTests() {
        return excludeReferralTests;
    }

    public boolean isActive() {
        return active;
    }
}
