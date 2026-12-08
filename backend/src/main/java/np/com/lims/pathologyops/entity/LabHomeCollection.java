package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "lab_home_collection")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabHomeCollection extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "booking_number", nullable = false, length = 50)
    private String bookingNumber;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_phone", nullable = false, length = 40)
    private String patientPhone;

    @Column(nullable = false, length = 300)
    private String address;

    @Column(length = 150)
    private String landmark;

    @Column(name = "scheduled_date", nullable = false)
    private LocalDate scheduledDate;

    @Column(name = "time_slot", nullable = false, length = 40)
    private String timeSlot;

    @Column(name = "requested_tests", nullable = false, length = 500)
    private String requestedTests;

    @Column(name = "phlebotomist_name", length = 120)
    private String phlebotomistName;

    @Column(name = "visit_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal visitFee = BigDecimal.ZERO;

    @Column(nullable = false, length = 25)
    private String status = "BOOKED";

    @Column(name = "collected_at")
    private Instant collectedAt;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getBookingNumber() { return bookingNumber; }
    public void setBookingNumber(String bookingNumber) { this.bookingNumber = bookingNumber; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getLandmark() { return landmark; }
    public void setLandmark(String landmark) { this.landmark = landmark; }
    public LocalDate getScheduledDate() { return scheduledDate; }
    public void setScheduledDate(LocalDate scheduledDate) { this.scheduledDate = scheduledDate; }
    public String getTimeSlot() { return timeSlot; }
    public void setTimeSlot(String timeSlot) { this.timeSlot = timeSlot; }
    public String getRequestedTests() { return requestedTests; }
    public void setRequestedTests(String requestedTests) { this.requestedTests = requestedTests; }
    public String getPhlebotomistName() { return phlebotomistName; }
    public void setPhlebotomistName(String phlebotomistName) { this.phlebotomistName = phlebotomistName; }
    public BigDecimal getVisitFee() { return visitFee; }
    public void setVisitFee(BigDecimal visitFee) { this.visitFee = visitFee; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCollectedAt() { return collectedAt; }
    public void setCollectedAt(Instant collectedAt) { this.collectedAt = collectedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
