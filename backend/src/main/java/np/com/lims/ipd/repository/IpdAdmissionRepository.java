package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdAdmission;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IpdAdmissionRepository extends JpaRepository<IpdAdmission, Long> {
    Optional<IpdAdmission> findByAdmissionNumber(String admissionNumber);
    List<IpdAdmission> findByStatus(String status);
    List<IpdAdmission> findByWard_IdAndStatus(Long wardId, String status);
    List<IpdAdmission> findByPatientIdOrderByAdmissionDateDesc(Long patientId);

    List<IpdAdmission> findByAdmissionDateBetween(java.time.Instant from, java.time.Instant to);

    Optional<IpdAdmission> findFirstByEncounterId(Long encounterId);

    @Query("SELECT a FROM IpdAdmission a WHERE " +
           "(:status IS NULL OR a.status = :status) AND " +
           "(:wardId IS NULL OR a.ward.id = :wardId) AND " +
           "(:search IS NULL OR LOWER(a.patientName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(a.admissionNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(a.patientMrn) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(a.attendingDoctorName) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY a.admissionDate DESC")
    Page<IpdAdmission> searchAdmissions(@Param("status") String status,
                                        @Param("wardId") Long wardId,
                                        @Param("search") String search,
                                        Pageable pageable);

    long countByStatus(String status);

    /**
     * Admissions of ONE organization, by explicit id rather than relying on the Hibernate tenantFilter.
     * The filter is enabled on the Session only by {@code TenantFilterInterceptor} for HTTP requests; on a
     * scheduler thread (the midnight bed-charge job) {@code findByStatus} returns every clinic's inpatients
     * no matter what {@code TenantContext} holds, which is exactly how bed charges used to land on the
     * wrong organization. Job code must use this finder.
     */
    List<IpdAdmission> findByOrganizationIdAndStatus(Long organizationId, String status);

    /**
     * Every organization that currently has at least one admission in {@code status} — the per-tenant
     * iteration list for the bed-charge job. Deliberately NOT filtered by tenant: it is only meaningful
     * from a scheduler thread where no filter is active, and it returns ids, never rows.
     */
    @Query("SELECT DISTINCT a.organizationId FROM IpdAdmission a WHERE a.status = :status")
    List<Long> findDistinctOrganizationIdsByStatus(@Param("status") String status);

    @Query("""
            SELECT a FROM IpdAdmission a
            WHERE a.status <> 'CANCELLED'
              AND (a.runningChargesTotal - a.discountAmount - a.totalDepositsPaid) > 0
              AND (:search IS NULL
                   OR LOWER(a.admissionNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(a.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(a.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(a.attendingDoctorName, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY a.admissionDate DESC, a.id DESC
            """)
    List<IpdAdmission> findUnpaidForCounter(@Param("search") String search, Pageable pageable);
}

