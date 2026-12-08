package np.com.lims.hr.entity;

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
import java.time.LocalDate;

@Entity
@Table(name = "hr_salary_revision")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrSalaryRevision extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private HrEmployee employee;

    @Column(name = "effective_date", nullable = false)
    private LocalDate effectiveDate;

    @Column(name = "old_basic", nullable = false, precision = 14, scale = 2)
    private BigDecimal oldBasic = BigDecimal.ZERO;

    @Column(name = "new_basic", nullable = false, precision = 14, scale = 2)
    private BigDecimal newBasic = BigDecimal.ZERO;

    @Column(name = "old_allowances", nullable = false, precision = 14, scale = 2)
    private BigDecimal oldAllowances = BigDecimal.ZERO;

    @Column(name = "new_allowances", nullable = false, precision = 14, scale = 2)
    private BigDecimal newAllowances = BigDecimal.ZERO;

    @Column(name = "old_designation", length = 100)
    private String oldDesignation;

    @Column(name = "new_designation", length = 100)
    private String newDesignation;

    @Column(length = 300)
    private String reason;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public HrEmployee getEmployee() { return employee; }
    public void setEmployee(HrEmployee employee) { this.employee = employee; }
    public LocalDate getEffectiveDate() { return effectiveDate; }
    public void setEffectiveDate(LocalDate effectiveDate) { this.effectiveDate = effectiveDate; }
    public BigDecimal getOldBasic() { return oldBasic; }
    public void setOldBasic(BigDecimal oldBasic) { this.oldBasic = oldBasic; }
    public BigDecimal getNewBasic() { return newBasic; }
    public void setNewBasic(BigDecimal newBasic) { this.newBasic = newBasic; }
    public BigDecimal getOldAllowances() { return oldAllowances; }
    public void setOldAllowances(BigDecimal oldAllowances) { this.oldAllowances = oldAllowances; }
    public BigDecimal getNewAllowances() { return newAllowances; }
    public void setNewAllowances(BigDecimal newAllowances) { this.newAllowances = newAllowances; }
    public String getOldDesignation() { return oldDesignation; }
    public void setOldDesignation(String oldDesignation) { this.oldDesignation = oldDesignation; }
    public String getNewDesignation() { return newDesignation; }
    public void setNewDesignation(String newDesignation) { this.newDesignation = newDesignation; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
