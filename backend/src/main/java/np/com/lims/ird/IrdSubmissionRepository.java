package np.com.lims.ird;

import np.com.lims.ird.entity.IrdStatus;
import np.com.lims.ird.entity.IrdSubmission;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface IrdSubmissionRepository extends JpaRepository<IrdSubmission, Long> {

    @EntityGraph(attributePaths = {"invoice", "invoice.patient", "attempts"})
    Optional<IrdSubmission> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"invoice", "invoice.patient", "attempts"})
    Optional<IrdSubmission> findByInvoiceId(Long invoiceId);

    boolean existsByInvoiceId(Long invoiceId);

    /** Batch lookup for building reports (e.g. the master-bill report) without one query per invoice. */
    List<IrdSubmission> findByInvoiceIdIn(List<Long> invoiceIds);

    long countByStatus(IrdStatus status);

    @Query("""
            SELECT COUNT(s) FROM IrdSubmission s
            LEFT JOIN s.invoice i LEFT JOIN i.order o
            WHERE s.status = :status
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
            """)
    long countByStatusAndBranch(@Param("status") IrdStatus status, @Param("branchId") Long branchId);

    /**
     * For the auto-retry sweep — deliberately NOT tenant-filtered (there is no request/tenant
     * context in a scheduled job), so the sweep itself must set {@code TenantContext} per row
     * before acting on it. See {@code IrdSubmissionService#autoRetrySweep}.
     */
    @EntityGraph(attributePaths = {"invoice", "attempts"})
    List<IrdSubmission> findByStatus(IrdStatus status);

    @Query("""
            SELECT s FROM IrdSubmission s
            LEFT JOIN s.invoice i LEFT JOIN i.order o
            WHERE (:status IS NULL OR s.status = :status)
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
              AND (:search IS NULL
                   OR LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(i.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(i.patient.mrn) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<IrdSubmission> search(@Param("status") IrdStatus status,
                               @Param("branchId") Long branchId,
                               @Param("search") String search,
                               Pageable pageable);

    @Query("""
            SELECT s.status AS status, COUNT(s) AS count FROM IrdSubmission s
            LEFT JOIN s.invoice i LEFT JOIN i.order o
            WHERE (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
            GROUP BY s.status
            """)
    List<StatusCount> countByStatus(@Param("branchId") Long branchId);

    interface StatusCount {
        IrdStatus getStatus();
        long getCount();
    }
}
