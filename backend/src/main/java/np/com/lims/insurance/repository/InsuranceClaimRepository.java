package np.com.lims.insurance.repository;

import np.com.lims.insurance.entity.InsuranceClaim;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface InsuranceClaimRepository extends JpaRepository<InsuranceClaim, Long> {

    @Query("""
            SELECT c FROM InsuranceClaim c
            WHERE (:schemeType IS NULL OR :schemeType = '' OR c.schemeType = :schemeType)
              AND (:status IS NULL OR :status = '' OR c.status = :status)
              AND (:fromDate IS NULL OR c.serviceDate >= :fromDate)
              AND (:toDate IS NULL OR c.serviceDate <= :toDate)
              AND (:q IS NULL OR :q = ''
                   OR LOWER(c.claimNumber) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(c.patientName) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(COALESCE(c.patientMrn, '')) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(c.policyNumber) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(COALESCE(c.claimCode, '')) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(COALESCE(c.batchNumber, '')) LIKE LOWER(CONCAT('%', :q, '%')))
            ORDER BY c.serviceDate DESC, c.id DESC
            """)
    List<InsuranceClaim> search(
            @Param("schemeType") String schemeType,
            @Param("status") String status,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("q") String q);
}
