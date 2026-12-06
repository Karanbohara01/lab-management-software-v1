package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacyWardIndent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface PharmacyWardIndentRepository extends JpaRepository<PharmacyWardIndent, Long> {

    Optional<PharmacyWardIndent> findByIndentNumber(String indentNumber);

    @Query("SELECT wi FROM PharmacyWardIndent wi WHERE " +
           "(:status IS NULL OR wi.status = :status) AND " +
           "(:wardName IS NULL OR LOWER(wi.wardName) = LOWER(:wardName)) AND " +
           "(:urgency IS NULL OR wi.urgency = :urgency) AND " +
           "(:query IS NULL OR LOWER(wi.indentNumber) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           " LOWER(wi.patientName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           " LOWER(wi.patientMrn) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           " LOWER(wi.wardName) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "ORDER BY " +
           "CASE wi.urgency WHEN 'STAT_EMERGENCY' THEN 1 WHEN 'URGENT' THEN 2 ELSE 3 END, " +
           "wi.createdAt DESC")
    Page<PharmacyWardIndent> searchIndents(
            @Param("status") String status,
            @Param("wardName") String wardName,
            @Param("urgency") String urgency,
            @Param("query") String query,
            Pageable pageable);

    List<PharmacyWardIndent> findByStatusOrderByCreatedAtDesc(String status);

    /** Sum of bills for indents dispensed in {@code [from, to)} â€” computed in SQL so the summary does not load every dispensed indent ever. */
    @Query("select coalesce(sum(i.totalBillAmount), 0) from PharmacyWardIndent i " +
           "where i.status = 'DISPENSED' and i.dispensedAt >= :from and i.dispensedAt < :to")
    BigDecimal sumDispensedBillBetween(@Param("from") Instant from, @Param("to") Instant to);

    long countByStatus(String status);

    long countByUrgency(String urgency);
}
