package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyOrder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RadiologyOrderRepository extends JpaRepository<RadiologyOrder, Long> {
    Optional<RadiologyOrder> findByOrderNumber(String orderNumber);

    List<RadiologyOrder> findByPatientIdOrderByCreatedAtDesc(Long patientId);

    List<RadiologyOrder> findByEncounterIdOrderByCreatedAtDesc(Long encounterId);

    List<RadiologyOrder> findByCreatedAtBetween(java.time.Instant from, java.time.Instant to);

    @Query("SELECT o FROM RadiologyOrder o WHERE " +
           "(:status IS NULL OR o.status = :status) AND " +
           "(:urgency IS NULL OR o.urgency = :urgency) AND " +
           "(:search IS NULL OR LOWER(o.patientName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(o.patientMrn) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY o.createdAt DESC")
    Page<RadiologyOrder> searchOrders(@Param("status") String status,
                                      @Param("urgency") String urgency,
                                      @Param("search") String search,
                                      Pageable pageable);

    long countByStatus(String status);

    @Query("""
            SELECT o FROM RadiologyOrder o
            WHERE o.status <> 'CANCELLED'
              AND o.paymentStatus IN ('UNPAID', 'PARTIAL')
              AND (o.totalAmount - o.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(o.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(o.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(o.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(o.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY o.createdAt DESC, o.id DESC
            """)
    List<RadiologyOrder> findUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
