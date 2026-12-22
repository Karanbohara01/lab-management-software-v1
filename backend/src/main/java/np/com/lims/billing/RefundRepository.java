package np.com.lims.billing;

import np.com.lims.billing.entity.Refund;
import np.com.lims.billing.entity.RefundStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface RefundRepository extends JpaRepository<Refund, Long> {

    @EntityGraph(attributePaths = {"invoice", "invoice.patient", "payment"})
    Optional<Refund> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"invoice", "invoice.patient"})
    Page<Refund> findByStatusOrderByRequestedAtDesc(RefundStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"invoice", "invoice.patient"})
    Page<Refund> findAllByOrderByRequestedAtDesc(Pageable pageable);

    @EntityGraph(attributePaths = {"invoice", "invoice.patient"})
    @Query("""
            SELECT r FROM Refund r
            LEFT JOIN r.invoice i LEFT JOIN i.order o
            WHERE (:status IS NULL OR r.status = :status)
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
            ORDER BY r.requestedAt DESC
            """)
    Page<Refund> search(@Param("status") RefundStatus status,
                        @Param("branchId") Long branchId,
                        Pageable pageable);
}
