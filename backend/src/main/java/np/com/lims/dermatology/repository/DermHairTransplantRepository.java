package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermHairTransplant;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface DermHairTransplantRepository extends JpaRepository<DermHairTransplant, Long> {
    List<DermHairTransplant> findAllByOrderByProcedureDateDescIdDesc();
    List<DermHairTransplant> findByPatientIdOrderByProcedureDateDescIdDesc(Long patientId);
    List<DermHairTransplant> findByProcedureDateBetweenOrderByProcedureDateDescIdDesc(LocalDate from, LocalDate to);

    @Query("""
            SELECT h FROM DermHairTransplant h
            WHERE h.status <> 'CANCELLED'
              AND h.invoiceId IS NULL
              AND h.paymentStatus <> 'PAID'
              AND (h.packageFee - h.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(h.caseNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(h.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(h.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(h.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY h.procedureDate DESC, h.id DESC
            """)
    List<DermHairTransplant> findUnbilledUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
