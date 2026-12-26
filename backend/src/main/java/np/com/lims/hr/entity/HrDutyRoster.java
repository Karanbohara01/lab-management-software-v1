package np.com.lims.hr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.LocalDate;

@Entity
@Table(name = "hr_duty_roster")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrDutyRoster extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "employee_id", nullable = false)
    private Long employeeId;

    @Column(name = "roster_date", nullable = false)
    private LocalDate rosterDate;

    /** MORNING, DAY, EVENING, NIGHT, ON_CALL, WEEK_OFF */
    @Column(name = "shift_code", nullable = false, length = 20)
    private String shiftCode = "DAY";

    @Column(name = "ward_or_station", length = 80)
    private String wardOrStation;

    @Column(length = 250)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public Long getEmployeeId() { return employeeId; }
    public void setEmployeeId(Long employeeId) { this.employeeId = employeeId; }
    public LocalDate getRosterDate() { return rosterDate; }
    public void setRosterDate(LocalDate rosterDate) { this.rosterDate = rosterDate; }
    public String getShiftCode() { return shiftCode; }
    public void setShiftCode(String shiftCode) { this.shiftCode = shiftCode; }
    public String getWardOrStation() { return wardOrStation; }
    public void setWardOrStation(String wardOrStation) { this.wardOrStation = wardOrStation; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
