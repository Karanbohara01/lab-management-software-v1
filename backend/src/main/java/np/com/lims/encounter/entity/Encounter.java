package np.com.lims.encounter.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

/**
 * One episode of care: an outpatient consultation, an inpatient admission, an emergency
 * attendance, a walk-in lab order. The row every department's work can point at.
 *
 * <p><strong>Why this exists.</strong> The product began as a pathology LIMS, where
 * {@code patient + order} is the entire model, and grew into hospital management software without
 * ever gaining the row a hospital organises its record around. What grew instead was a mesh:
 * {@code OpdVisit.linkedIpdAdmissionId}, {@code RadiologyOrder.ipdAdmissionId}, and V106's
 * {@code ipd_admission_id} on {@code lab_order}, {@code pharmacy_sale} and {@code radiology_order}
 * — a nullable column per pairing, each one a correct local fix that could not generalize.
 * {@code Invoice} never got one at all, which is why a consolidated hospital bill spanning bed
 * charges, drugs, imaging and labs could only be reconstructed by guessing from patient id and
 * dates.
 *
 * <p><strong>What it deliberately is not.</strong> It does not replace the department tables. They
 * keep their own clinical detail and their own status vocabularies; an encounter carries only what
 * every department needs to agree on — who, when, what kind, still open? The three near-identical
 * visit tables ({@code opd_visit}, {@code dental_visit}, {@code derm_visit}) should eventually
 * collapse into this, but doing that at the same time as introducing it would be a rewrite of four
 * modules against a live schema with no test database available.
 *
 * <p>{@code originType}/{@code originId} record which existing row an encounter was backfilled
 * from, and are what make V164's backfill re-runnable — a property worth having when the migration
 * could not be executed before it shipped.
 */
@Entity
@Table(name = "encounter")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class Encounter extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "branch_id")
    private Long branchId;

    @Column(name = "encounter_number", nullable = false, updatable = false, length = 60)
    private String encounterNumber;

    @Column(name = "patient_id")
    private Long patientId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, updatable = false, length = 32)
    private EncounterType type;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EncounterStatus status;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Column(name = "attending_doctor_id")
    private Long attendingDoctorId;

    @Column(name = "department_id")
    private Long departmentId;

    @Column(name = "origin_type", updatable = false, length = 32)
    private String originType;

    @Column(name = "origin_id", updatable = false)
    private Long originId;

    protected Encounter() {
    }

    /**
     * Opens an episode of care for the current tenant.
     *
     * <p>{@code organizationId} comes from {@link TenantContext#require()} rather than being passed
     * in, so a caller cannot open an encounter in another clinic by supplying an id. The standing
     * audit rule is that a tenant-owned write never takes a raw fallback organization id, and 33
     * files were found doing exactly that.
     */
    public static Encounter open(String encounterNumber, EncounterType type, Long patientId,
                                 Instant startedAt, Long attendingDoctorId, Long departmentId,
                                 Long branchId) {
        Encounter e = new Encounter();
        e.organizationId = TenantContext.require();
        e.encounterNumber = encounterNumber;
        e.type = type;
        e.status = EncounterStatus.OPEN;
        e.patientId = patientId;
        e.startedAt = startedAt == null ? Instant.now() : startedAt;
        e.attendingDoctorId = attendingDoctorId;
        e.departmentId = departmentId;
        e.branchId = branchId;
        return e;
    }

    /**
     * Closes the episode. Idempotent on an already-closed encounter so a discharge recorded twice
     * does not move {@code endedAt} — the first close is when care actually ended, and a later
     * correction to a discharge record should not silently rewrite the clinical timeline.
     */
    public void close(Instant endedAt) {
        if (status == EncounterStatus.CANCELLED) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "This encounter was cancelled and cannot be closed.");
        }
        if (status == EncounterStatus.CLOSED) {
            return;
        }
        this.status = EncounterStatus.CLOSED;
        this.endedAt = endedAt == null ? Instant.now() : endedAt;
    }

    /**
     * Marks the episode as never having happened. Refused once it has closed: work was recorded
     * against it, and cancelling it then would strand charges and results on an episode the
     * reports no longer count.
     */
    public void cancel() {
        if (status == EncounterStatus.CLOSED) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "This encounter has already been closed and cannot be cancelled.");
        }
        this.status = EncounterStatus.CANCELLED;
    }

    public boolean isOpen() {
        return status == EncounterStatus.OPEN;
    }

    public Long getOrganizationId() { return organizationId; }
    public Long getBranchId() { return branchId; }
    public String getEncounterNumber() { return encounterNumber; }
    public Long getPatientId() { return patientId; }
    public EncounterType getType() { return type; }
    public EncounterStatus getStatus() { return status; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getEndedAt() { return endedAt; }
    public Long getAttendingDoctorId() { return attendingDoctorId; }
    public Long getDepartmentId() { return departmentId; }
    public String getOriginType() { return originType; }
    public Long getOriginId() { return originId; }

    public void setAttendingDoctorId(Long attendingDoctorId) { this.attendingDoctorId = attendingDoctorId; }
    public void setDepartmentId(Long departmentId) { this.departmentId = departmentId; }
}
