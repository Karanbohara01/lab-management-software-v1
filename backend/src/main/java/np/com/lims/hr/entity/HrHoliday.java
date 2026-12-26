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
@Table(name = "hr_holiday")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HrHoliday extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "holiday_date", nullable = false)
    private LocalDate holidayDate;

    @Column(nullable = false, length = 150)
    private String name;

    /** NATIONAL, FESTIVAL, CLINIC */
    @Column(name = "holiday_type", nullable = false, length = 20)
    private String holidayType = "NATIONAL";

    @Column(name = "paid_holiday", nullable = false)
    private boolean paidHoliday = true;

    @Column(length = 250)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public LocalDate getHolidayDate() { return holidayDate; }
    public void setHolidayDate(LocalDate holidayDate) { this.holidayDate = holidayDate; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getHolidayType() { return holidayType; }
    public void setHolidayType(String holidayType) { this.holidayType = holidayType; }
    public boolean isPaidHoliday() { return paidHoliday; }
    public void setPaidHoliday(boolean paidHoliday) { this.paidHoliday = paidHoliday; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
