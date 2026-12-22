package np.com.lims.encounter.repository;

import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.entity.EncounterStatus;
import np.com.lims.encounter.entity.EncounterType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * Reads of the encounter spine.
 *
 * <p>Every method here relies on the Hibernate {@code tenantFilter} being enabled for the request,
 * which is the invariant {@code TenantFilterInterceptor} establishes and which holds for any
 * authenticated non-{@code /platform/**} request. That is a property of the <em>caller</em>, not of
 * the query shape — see {@code UserRepository.findByUsernameIgnoreCase}'s javadoc, which previously
 * claimed the opposite and was wrong. Anything calling into here from a {@code @Scheduled} job or a
 * {@code REQUIRES_NEW} transaction must enable the filter itself via
 * {@code TenantFilterSession.enable}, or it will read every tenant's episodes.
 *
 * <p>{@code findById} is the documented exception: Hibernate may serve a primary-key load from the
 * persistence context and does not filter it even when the filter IS enabled, so single-record
 * reads go through {@code TenantGuard.owned} in {@code EncounterService}.
 */
public interface EncounterRepository extends JpaRepository<Encounter, Long> {

    Optional<Encounter> findByEncounterNumber(String encounterNumber);

    /** The patient's episodes, newest first — the cross-department history nothing could assemble before. */
    Page<Encounter> findByPatientIdOrderByStartedAtDesc(Long patientId, Pageable pageable);

    List<Encounter> findByPatientIdAndStatusOrderByStartedAtDesc(Long patientId, EncounterStatus status);

    /**
     * Whether this patient already has an open episode of this kind.
     *
     * <p>Used to stop a second admission being opened for a patient who is already an inpatient,
     * which the previous model could not express at all: with no encounter row, "is this patient
     * currently admitted?" meant scanning {@code ipd_admission} for a status that happens to mean
     * open, and nothing equivalent existed for the other departments.
     */
    Optional<Encounter> findFirstByPatientIdAndTypeAndStatusOrderByStartedAtDesc(
            Long patientId, EncounterType type, EncounterStatus status);

    /** Backfill provenance: the encounter V164 created from a given source row, if any. */
    Optional<Encounter> findByOriginTypeAndOriginId(String originType, Long originId);

    @Query("""
            SELECT e FROM Encounter e
            WHERE (:type IS NULL OR e.type = :type)
              AND (:status IS NULL OR e.status = :status)
              AND (:patientId IS NULL OR e.patientId = :patientId)
            ORDER BY e.startedAt DESC
            """)
    Page<Encounter> search(@Param("type") EncounterType type,
                           @Param("status") EncounterStatus status,
                           @Param("patientId") Long patientId,
                           Pageable pageable);
}
