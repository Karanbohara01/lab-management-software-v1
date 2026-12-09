package np.com.lims.commission.entity;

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

/**
 * Tiered referring-doctor commission rule.
 * Precedence during invoice calculation:
 *   1. Doctor + LabTest
 *   2. Doctor + Department
 *   3. Organization-wide (doctorId = null) + LabTest
 *   4. Organization-wide (doctorId = null) + Department
 *   5. Doctor's fallback default commissionRate
 */
@Entity
@Table(name = "commission_rule")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class CommissionRule extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "doctor_id")
    private Long doctorId;

    @Column(name = "department_id")
    private Long departmentId;

    @Column(name = "lab_test_id")
    private Long labTestId;

    @Enumerated(EnumType.STRING)
    @Column(name = "calc_type", nullable = false, length = 16)
    private CommissionCalcType calcType = CommissionCalcType.PERCENTAGE;

    @Column(name = "rate_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal rateValue = BigDecimal.ZERO;

    @Column(name = "applies_to_referral_tests", nullable = false)
    private boolean appliesToReferralTests = false;

    @Column(nullable = false)
    private boolean active = true;

    @Column(length = 300)
    private String notes;

    protected CommissionRule() {
    }

    public static CommissionRule create(Long doctorId, Long departmentId, Long labTestId,
                                        CommissionCalcType calcType, BigDecimal rateValue,
                                        boolean appliesToReferralTests, String notes) {
        CommissionRule r = new CommissionRule();
        r.doctorId = doctorId;
        r.departmentId = departmentId;
        r.labTestId = labTestId;
        r.calcType = calcType != null ? calcType : CommissionCalcType.PERCENTAGE;
        r.rateValue = rateValue != null ? rateValue : BigDecimal.ZERO;
        r.appliesToReferralTests = appliesToReferralTests;
        r.active = true;
        r.notes = notes;
        return r;
    }

    public void update(Long doctorId, Long departmentId, Long labTestId,
                       CommissionCalcType calcType, BigDecimal rateValue,
                       boolean appliesToReferralTests, boolean active, String notes) {
        this.doctorId = doctorId;
        this.departmentId = departmentId;
        this.labTestId = labTestId;
        this.calcType = calcType != null ? calcType : CommissionCalcType.PERCENTAGE;
        this.rateValue = rateValue != null ? rateValue : BigDecimal.ZERO;
        this.appliesToReferralTests = appliesToReferralTests;
        this.active = active;
        this.notes = notes;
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

    public Long getDoctorId() {
        return doctorId;
    }

    public Long getDepartmentId() {
        return departmentId;
    }

    public Long getLabTestId() {
        return labTestId;
    }

    public CommissionCalcType getCalcType() {
        return calcType;
    }

    public BigDecimal getRateValue() {
        return rateValue;
    }

    public boolean isAppliesToReferralTests() {
        return appliesToReferralTests;
    }

    public boolean isActive() {
        return active;
    }

    public String getNotes() {
        return notes;
    }
}
