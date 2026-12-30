package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdProcedureOrder;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface OpdProcedureOrderRepository extends JpaRepository<OpdProcedureOrder, Long> {
    List<OpdProcedureOrder> findAllByOrderByOrderDateDescIdDesc();
    List<OpdProcedureOrder> findByOrderDateOrderByIdDesc(LocalDate orderDate);

    List<OpdProcedureOrder> findByOrderDateBetween(LocalDate from, LocalDate to);

    @Query("""
            SELECT p FROM OpdProcedureOrder p
            WHERE p.status <> 'CANCELLED'
              AND p.invoiceId IS NULL
              AND p.paymentStatus <> 'PAID'
              AND (p.netAmount - p.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(p.orderNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(p.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(p.procedureName) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY p.orderDate DESC, p.id DESC
            """)
    List<OpdProcedureOrder> findUnbilledUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
