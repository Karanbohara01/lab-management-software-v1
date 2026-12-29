package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacySale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface PharmacySaleRepository extends JpaRepository<PharmacySale, Long> {

    Optional<PharmacySale> findByInvoiceNumber(String invoiceNumber);

    Page<PharmacySale> findAllByOrderByCreatedAtDesc(Pageable pageable);

    List<PharmacySale> findByPatientIdOrderByCreatedAtDesc(Long patientId);

    List<PharmacySale> findByEncounterIdOrderByCreatedAtDesc(Long encounterId);

    @Query("SELECT s FROM PharmacySale s WHERE " +
           "(:search IS NULL OR LOWER(s.invoiceNumber) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(s.customerName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "OR LOWER(COALESCE(s.customerPhone, '')) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "AND (:unpaidOnly = FALSE OR (s.status <> 'BILLED_TO_IPD' AND s.netTotal > s.paidAmount)) " +
           "ORDER BY s.createdAt DESC")
    Page<PharmacySale> searchSales(@Param("search") String search,
                                   @Param("unpaidOnly") boolean unpaidOnly,
                                   Pageable pageable);

    @Query("SELECT s FROM PharmacySale s WHERE s.createdAt >= :from AND s.createdAt <= :to ORDER BY s.createdAt DESC")
    List<PharmacySale> findSalesBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query("""
            SELECT s FROM PharmacySale s
            WHERE s.status <> 'BILLED_TO_IPD'
              AND s.status <> 'CANCELLED'
              AND (s.netTotal - s.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(s.invoiceNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.customerName, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.customerPhone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY s.createdAt DESC, s.id DESC
            """)
    List<PharmacySale> findUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
