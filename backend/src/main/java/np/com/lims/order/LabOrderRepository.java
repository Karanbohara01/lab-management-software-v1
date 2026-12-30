package np.com.lims.order;

import jakarta.persistence.LockModeType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.OrderStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface LabOrderRepository extends JpaRepository<LabOrder, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM LabOrder o WHERE o.id = :id")
    Optional<LabOrder> findWithLockById(@Param("id") Long id);

    @EntityGraph(attributePaths = {"patient", "referringDoctor", "items"})
    Optional<LabOrder> findDetailedById(Long id);

    @Query("""
            SELECT o FROM LabOrder o
            WHERE (:patientId IS NULL OR o.patient.id = :patientId)
              AND (:status IS NULL OR o.status = :status)
              AND (:branchId IS NULL OR o.branch.id = :branchId)
              AND (:doctorId IS NULL OR o.referringDoctor.id = :doctorId)
              AND (:search IS NULL
                   OR LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(o.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(o.patient.mrn) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY CASE o.priority WHEN 'STAT' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END
            """)
    Page<LabOrder> search(@Param("patientId") Long patientId,
                          @Param("status") OrderStatus status,
                          @Param("branchId") Long branchId,
                          @Param("doctorId") Long doctorId,
                          @Param("search") String search,
                          Pageable pageable);

    List<LabOrder> findByPatientIdOrderByOrderedAtDesc(Long patientId);

    @EntityGraph(attributePaths = {"items"})
    List<LabOrder> findByEncounterIdOrderByOrderedAtDesc(Long encounterId);

    @EntityGraph(attributePaths = {"patient", "items"})
    List<LabOrder> findByBillToPartnerIdOrderByOrderedAtDesc(Long billToPartnerId);

    long countByOrderedAtGreaterThanEqual(java.time.Instant from);

    @EntityGraph(attributePaths = {"patient", "items"})
    List<LabOrder> findByOrderedAtBetween(java.time.Instant from, java.time.Instant to);

    @Query("""
            SELECT COUNT(o) FROM LabOrder o
            WHERE o.orderedAt >= :from
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            """)
    long countOrderedSince(@Param("from") java.time.Instant from, @Param("branchId") Long branchId);

    @Query("""
            SELECT o.referringDoctor.fullName, COUNT(o)
            FROM LabOrder o
            WHERE o.referringDoctor IS NOT NULL AND o.orderedAt >= :from
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            GROUP BY o.referringDoctor.fullName ORDER BY COUNT(o) DESC
            """)
    java.util.List<Object[]> topReferrersSince(@Param("from") java.time.Instant from,
                                               @Param("branchId") Long branchId,
                                               org.springframework.data.domain.Pageable pageable);

    @Query("""
            SELECT o.status AS status, COUNT(o) AS count
            FROM LabOrder o
            WHERE (:branchId IS NULL OR o.branch.id = :branchId)
              AND (:doctorId IS NULL OR o.referringDoctor.id = :doctorId)
            GROUP BY o.status
            """)
    List<StatusCount> countByStatus(@Param("branchId") Long branchId, @Param("doctorId") Long doctorId);

    @Query("""
            SELECT COUNT(o) FROM LabOrder o
            WHERE o.status <> 'CANCELLED'
              AND o.priority <> 'ROUTINE'
              AND (:branchId IS NULL OR o.branch.id = :branchId)
              AND (:doctorId IS NULL OR o.referringDoctor.id = :doctorId)
            """)
    long countUrgentActive(@Param("branchId") Long branchId, @Param("doctorId") Long doctorId);

    /** Unbilled patient LabOrders (DRAFT or CONFIRMED without an active issued invoice) for the Billing Counter queue. */
    @EntityGraph(attributePaths = {"patient", "referringDoctor", "items"})
    @Query("""
            SELECT o FROM LabOrder o
            WHERE o.status IN ('DRAFT', 'CONFIRMED')
              AND o.billToPartnerId IS NULL
              AND o.totalAmount > 0
              AND NOT EXISTS (
                  SELECT 1 FROM Invoice i
                  WHERE i.order = o AND i.status = 'ISSUED'
              )
              AND (:search IS NULL
                   OR LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(o.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(o.patient.mrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(o.patient.phone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY o.orderedAt DESC, o.id DESC
            """)
    List<LabOrder> findUnbilledForCounter(@Param("search") String search, Pageable pageable);

    interface StatusCount {
        OrderStatus getStatus();
        long getCount();
    }
}
