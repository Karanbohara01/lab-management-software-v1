package np.com.lims.physiotherapy.repository;

import np.com.lims.physiotherapy.entity.PhysioVisit;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface PhysioVisitRepository extends JpaRepository<PhysioVisit, Long> {

    List<PhysioVisit> findByVisitDateOrderByTokenNumberAscIdDesc(LocalDate visitDate);

    List<PhysioVisit> findByVisitDateBetween(LocalDate from, LocalDate to);

    List<PhysioVisit> findTop100ByOrderByVisitDateDescIdDesc();

    List<PhysioVisit> findByPatientIdOrderByVisitDateDescIdDesc(Long patientId);

    @Query("SELECT COALESCE(MAX(v.tokenNumber), 0) FROM PhysioVisit v WHERE v.visitDate = :date")
    Integer findMaxTokenForDate(@Param("date") LocalDate date);

    @Query("""
            SELECT v FROM PhysioVisit v
            WHERE v.status <> 'CANCELLED'
              AND v.paymentStatus IN ('UNPAID', 'PARTIAL')
              AND v.netFee > v.paidAmount
              AND (:search IS NULL OR LOWER(v.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(v.visitNumber) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY v.visitDate DESC, v.id DESC
            """)
    List<PhysioVisit> findUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
