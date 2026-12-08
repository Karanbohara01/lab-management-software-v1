package np.com.lims.hr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "hr_leave_balance")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrLeaveBalance extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private HrEmployee employee;

    @Column(name = "leave_year", nullable = false)
    private int leaveYear;

    @Enumerated(EnumType.STRING)
    @Column(name = "leave_type", nullable = false, length = 20)
    private HrLeaveRequest.LeaveType leaveType;

    @Column(name = "allocated_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal allocatedDays = BigDecimal.ZERO;

    @Column(name = "carried_forward_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal carriedForwardDays = BigDecimal.ZERO;

    @Column(name = "used_days", nullable = false, precision = 5, scale = 1)
    private BigDecimal usedDays = BigDecimal.ZERO;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public BigDecimal getRemainingDays() {
        return allocatedDays.add(carriedForwardDays).subtract(usedDays).max(BigDecimal.ZERO);
    }

    public Long getOrganizationId() { return organizationId; }
    public HrEmployee getEmployee() { return employee; }
    public void setEmployee(HrEmployee employee) { this.employee = employee; }
    public int getLeaveYear() { return leaveYear; }
    public void setLeaveYear(int leaveYear) { this.leaveYear = leaveYear; }
    public HrLeaveRequest.LeaveType getLeaveType() { return leaveType; }
    public void setLeaveType(HrLeaveRequest.LeaveType leaveType) { this.leaveType = leaveType; }
    public BigDecimal getAllocatedDays() { return allocatedDays; }
    public void setAllocatedDays(BigDecimal allocatedDays) { this.allocatedDays = allocatedDays; }
    public BigDecimal getCarriedForwardDays() { return carriedForwardDays; }
    public void setCarriedForwardDays(BigDecimal carriedForwardDays) { this.carriedForwardDays = carriedForwardDays; }
    public BigDecimal getUsedDays() { return usedDays; }
    public void setUsedDays(BigDecimal usedDays) { this.usedDays = usedDays; }
}
