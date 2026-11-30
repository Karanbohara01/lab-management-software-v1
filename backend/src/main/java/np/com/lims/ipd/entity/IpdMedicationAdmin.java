package np.com.lims.ipd.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "ipd_medication_admin")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdMedicationAdmin extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "admission_id", nullable = false)
    private Long admissionId;

    @Column(name = "medication_name", nullable = false, length = 200)
    private String medicationName;

    @Column(nullable = false, length = 60)
    private String dose;

    @Column(nullable = false, length = 50)
    private String route = "IV_BOLUS"; // ORAL, IV_INFUSION, IV_BOLUS, IM, SC, TOPICAL, NEBULIZATION

    @Column(nullable = false, length = 50)
    private String frequency = "TDS"; // OD, BD, TDS, QID, SOS, STAT

    @Column(name = "scheduled_time", nullable = false)
    private Instant scheduledTime;

    @Column(name = "administered_time")
    private Instant administeredTime;

    @Column(nullable = false, length = 30)
    private String status = "SCHEDULED"; // SCHEDULED, GIVEN, WITHHELD, REFUSED, MISSED

    @Column(name = "administered_by", length = 120)
    private String administeredBy;

    @Column(length = 255)
    private String notes;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
        if (scheduledTime == null) {
            this.scheduledTime = Instant.now();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public Long getAdmissionId() {
        return admissionId;
    }

    public void setAdmissionId(Long admissionId) {
        this.admissionId = admissionId;
    }

    public String getMedicationName() {
        return medicationName;
    }

    public void setMedicationName(String medicationName) {
        this.medicationName = medicationName;
    }

    public String getDose() {
        return dose;
    }

    public void setDose(String dose) {
        this.dose = dose;
    }

    public String getRoute() {
        return route;
    }

    public void setRoute(String route) {
        this.route = route;
    }

    public String getFrequency() {
        return frequency;
    }

    public void setFrequency(String frequency) {
        this.frequency = frequency;
    }

    public Instant getScheduledTime() {
        return scheduledTime;
    }

    public void setScheduledTime(Instant scheduledTime) {
        this.scheduledTime = scheduledTime;
    }

    public Instant getAdministeredTime() {
        return administeredTime;
    }

    public void setAdministeredTime(Instant administeredTime) {
        this.administeredTime = administeredTime;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getAdministeredBy() {
        return administeredBy;
    }

    public void setAdministeredBy(String administeredBy) {
        this.administeredBy = administeredBy;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }
}
