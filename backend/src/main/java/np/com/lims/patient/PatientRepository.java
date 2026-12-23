package np.com.lims.patient;

import np.com.lims.patient.entity.Patient;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Long> {

    @EntityGraph(attributePaths = "referringDoctor")
    Optional<Patient> findWithDoctorById(Long id);

    /**
     * Portal lookup runs unauthenticated (no tenant filter enabled — see
     * TenantFilterInterceptor), so this deliberately searches across every organization; the
     * 128-bit random token is globally unique and IS the authorization, the same trust model
     * {@code ReportRepository.findByVerificationToken} already uses.
     */
    Optional<Patient> findByPortalToken(String portalToken);

    long countByCreatedAtGreaterThanEqual(java.time.Instant from);

    @Query("""
            SELECT COUNT(p) FROM Patient p
            WHERE p.createdAt >= :from
              AND p.mergedIntoId IS NULL
              AND (:branchId IS NULL
                   OR p.branch.id = :branchId
                   OR EXISTS (SELECT 1 FROM LabOrder o WHERE o.patient = p AND o.branch.id = :branchId))
            """)
    long countCreatedSince(@Param("from") java.time.Instant from,
                           @Param("branchId") Long branchId);

    @Query("""
            SELECT CASE WHEN COUNT(p) > 0 THEN TRUE ELSE FALSE END FROM Patient p
            WHERE p.id = :patientId
              AND (p.branch.id = :branchId
                   OR EXISTS (SELECT 1 FROM LabOrder o WHERE o.patient = p AND o.branch.id = :branchId)
                   OR EXISTS (SELECT 1 FROM Appointment a WHERE a.patient = p AND a.branch.id = :branchId))
            """)
    boolean isVisibleToBranch(@Param("patientId") Long patientId,
                              @Param("branchId") Long branchId);

    @Query("""
            SELECT p FROM Patient p
            WHERE (:search IS NULL
                   OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(p.mrn) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.externalMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.email, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR p.phone LIKE CONCAT('%', :search, '%')
                   OR (:digits <> '' AND COALESCE(p.phoneDigits, '') LIKE CONCAT('%', :digits, '%')))
              AND (:activeOnly = FALSE OR p.active = TRUE)
              AND (:category IS NULL OR p.category = :category)
              AND (:includeConfidential = TRUE OR p.confidential = FALSE)
              AND (:branchId IS NULL
                   OR p.branch.id = :branchId
                   OR EXISTS (SELECT 1 FROM LabOrder o WHERE o.patient = p AND o.branch.id = :branchId)
                   OR EXISTS (SELECT 1 FROM Appointment a WHERE a.patient = p AND a.branch.id = :branchId))
              AND p.mergedIntoId IS NULL
            """)
    Page<Patient> search(@Param("search") String search,
                         @Param("digits") String digits,
                         @Param("activeOnly") boolean activeOnly,
                         @Param("category") np.com.lims.patient.entity.PatientCategory category,
                         @Param("includeConfidential") boolean includeConfidential,
                         @Param("branchId") Long branchId,
                         Pageable pageable);

    @EntityGraph(attributePaths = {"referringDoctor", "branch"})
    @Query("""
            SELECT p FROM Patient p
            WHERE (:search IS NULL
                   OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(p.mrn) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.externalMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.email, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR p.phone LIKE CONCAT('%', :search, '%')
                   OR (:digits <> '' AND COALESCE(p.phoneDigits, '') LIKE CONCAT('%', :digits, '%')))
              AND (:activeOnly = FALSE OR p.active = TRUE)
              AND (:status IS NULL
                   OR (:status = 'ACTIVE' AND p.active = TRUE AND p.deceased = FALSE)
                   OR (:status = 'INACTIVE' AND p.active = FALSE AND p.deceased = FALSE)
                   OR (:status = 'DECEASED' AND p.deceased = TRUE))
              AND (:category IS NULL OR p.category = :category)
              AND (:gender IS NULL OR p.gender = :gender)
              AND (:vipOnly = FALSE OR p.vip = TRUE)
              AND (:missingPhoneOnly = FALSE OR p.phone IS NULL OR p.phone = '')
              AND (:from IS NULL OR p.createdAt >= :from)
              AND (:to IS NULL OR p.createdAt < :to)
              AND (:includeConfidential = TRUE OR p.confidential = FALSE)
              AND (:branchId IS NULL
                   OR p.branch.id = :branchId
                   OR EXISTS (SELECT 1 FROM LabOrder o WHERE o.patient = p AND o.branch.id = :branchId)
                   OR EXISTS (SELECT 1 FROM Appointment a WHERE a.patient = p AND a.branch.id = :branchId))
              AND p.mergedIntoId IS NULL
            """)
    Page<Patient> searchFiltered(@Param("search") String search,
                                 @Param("digits") String digits,
                                 @Param("activeOnly") boolean activeOnly,
                                 @Param("status") String status,
                                 @Param("category") np.com.lims.patient.entity.PatientCategory category,
                                 @Param("gender") np.com.lims.patient.entity.Gender gender,
                                 @Param("vipOnly") boolean vipOnly,
                                 @Param("missingPhoneOnly") boolean missingPhoneOnly,
                                 @Param("from") java.time.Instant from,
                                 @Param("to") java.time.Instant to,
                                 @Param("includeConfidential") boolean includeConfidential,
                                 @Param("branchId") Long branchId,
                                 Pageable pageable);

    @Query("""
            SELECT COUNT(p),
                   COALESCE(SUM(CASE WHEN p.active = TRUE AND p.deceased = FALSE THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.active = FALSE AND p.deceased = FALSE THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.deceased = TRUE THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.createdAt >= :startOfToday THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.createdAt >= :startOfMonth THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.gender = np.com.lims.patient.entity.Gender.MALE THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.gender = np.com.lims.patient.entity.Gender.FEMALE THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.gender = np.com.lims.patient.entity.Gender.OTHER THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.vip = TRUE THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN p.phone IS NOT NULL AND p.phone <> '' THEN 1 ELSE 0 END), 0)
            FROM Patient p
            WHERE p.mergedIntoId IS NULL
              AND (:includeConfidential = TRUE OR p.confidential = FALSE)
              AND (:branchId IS NULL
                   OR p.branch.id = :branchId
                   OR EXISTS (SELECT 1 FROM LabOrder o WHERE o.patient = p AND o.branch.id = :branchId)
                   OR EXISTS (SELECT 1 FROM Appointment a WHERE a.patient = p AND a.branch.id = :branchId))
            """)
    List<Object[]> summarize(@Param("startOfToday") java.time.Instant startOfToday,
                             @Param("startOfMonth") java.time.Instant startOfMonth,
                             @Param("includeConfidential") boolean includeConfidential,
                             @Param("branchId") Long branchId);

    /**
     * A loose candidate pool for duplicate detection — anything sharing the normalised phone,
     * the longest name token, or the exact date of birth. Final scoring is done in the service.
     */
    @Query("""
            SELECT p FROM Patient p
            WHERE ((:phoneDigits IS NOT NULL AND p.phoneDigits = :phoneDigits)
               OR (:nameToken IS NOT NULL AND LOWER(p.fullName) LIKE :nameToken)
               OR (:dob IS NOT NULL AND p.dateOfBirth = :dob))
              AND (:branchId IS NULL
                   OR p.branch.id = :branchId
                   OR EXISTS (SELECT 1 FROM LabOrder o WHERE o.patient = p AND o.branch.id = :branchId)
                   OR EXISTS (SELECT 1 FROM Appointment a WHERE a.patient = p AND a.branch.id = :branchId))
            """)
    List<Patient> findMatchPool(@Param("phoneDigits") String phoneDigits,
                                @Param("nameToken") String nameToken,
                                @Param("dob") LocalDate dob,
                                @Param("branchId") Long branchId,
                                Pageable limit);

    /*
     * Bulk duplicate lookups for the patient import. One query per key over a whole batch of
     * spreadsheet rows, rather than the per-row scoring the registration desk uses — that does a
     * leading-wildcard LIKE which cannot use an index and would dominate a large migration.
     *
     * Each names its organization explicitly: the import runs on a background thread where the
     * request-scoped tenant filter is not enabled. Merged-away records are excluded, since pointing
     * an administrator at a retired record would be no help.
     */

    @Query("""
            SELECT p FROM Patient p
            WHERE p.organizationId = :orgId AND p.mergedIntoId IS NULL
              AND LOWER(p.externalMrn) IN :externalMrns
            """)
    List<Patient> findForImportMatchByExternalMrn(@Param("orgId") Long orgId,
                                                  @Param("externalMrns") java.util.Collection<String> externalMrns);

    @Query("""
            SELECT p FROM Patient p
            WHERE p.organizationId = :orgId AND p.mergedIntoId IS NULL
              AND p.phoneDigits IN :phoneDigits
            """)
    List<Patient> findForImportMatchByPhone(@Param("orgId") Long orgId,
                                            @Param("phoneDigits") java.util.Collection<String> phoneDigits);

    @Query("""
            SELECT p FROM Patient p
            WHERE p.organizationId = :orgId AND p.mergedIntoId IS NULL
              AND p.fullName IN :names
            """)
    List<Patient> findForImportMatchByName(@Param("orgId") Long orgId,
                                           @Param("names") java.util.Collection<String> names);

    // ----- Communication Hub: bulk SMS recipient resolution ---------------------------------
    // Each excludes merged-away records and anyone with no phone on file; all are capped by the
    // caller's Pageable (SmsRecipientQueryService) rather than running unbounded.

    @Query("""
            SELECT p FROM Patient p
            WHERE p.active = TRUE AND p.mergedIntoId IS NULL AND p.phone IS NOT NULL AND p.phone <> ''
            ORDER BY p.id
            """)
    List<Patient> findRecipientsAll(Pageable limit);

    @Query("""
            SELECT p FROM Patient p
            WHERE p.active = TRUE AND p.mergedIntoId IS NULL AND p.phone IS NOT NULL AND p.phone <> ''
              AND p.createdAt >= :from AND p.createdAt <= :to
            ORDER BY p.id
            """)
    List<Patient> findRecipientsRegisteredBetween(@Param("from") java.time.Instant from,
                                                   @Param("to") java.time.Instant to, Pageable limit);

    @Query("""
            SELECT DISTINCT p FROM Patient p JOIN LabOrder o ON o.patient = p
            WHERE p.active = TRUE AND p.mergedIntoId IS NULL AND p.phone IS NOT NULL AND p.phone <> ''
              AND o.orderedAt >= :from AND o.orderedAt <= :to
            ORDER BY p.id
            """)
    List<Patient> findRecipientsVisitedBetween(@Param("from") java.time.Instant from,
                                               @Param("to") java.time.Instant to, Pageable limit);

    @Query("""
            SELECT p FROM Patient p
            WHERE p.active = TRUE AND p.mergedIntoId IS NULL AND p.phone IS NOT NULL AND p.phone <> ''
              AND p.id NOT IN (SELECT DISTINCT o.patient.id FROM LabOrder o WHERE o.orderedAt >= :since)
            ORDER BY p.id
            """)
    List<Patient> findRecipientsNotVisitedSince(@Param("since") java.time.Instant since, Pageable limit);

    @Query("""
            SELECT DISTINCT p FROM Patient p JOIN LabOrder o ON o.patient = p JOIN o.items i
            WHERE p.active = TRUE AND p.mergedIntoId IS NULL AND p.phone IS NOT NULL AND p.phone <> ''
              AND i.departmentName = :departmentName
              AND (:from IS NULL OR o.orderedAt >= :from) AND (:to IS NULL OR o.orderedAt <= :to)
            ORDER BY p.id
            """)
    List<Patient> findRecipientsByDepartment(@Param("departmentName") String departmentName,
                                             @Param("from") java.time.Instant from,
                                             @Param("to") java.time.Instant to, Pageable limit);

    List<Patient> findByIdInAndActiveTrueAndMergedIntoIdIsNull(java.util.Collection<Long> ids);
}
