package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermVisit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface DermVisitRepository extends JpaRepository<DermVisit, Long> {

    List<DermVisit> findByVisitDate(LocalDate visitDate);

    List<DermVisit> findByVisitDateBetween(LocalDate from, LocalDate to);

    List<DermVisit> findByPatientIdOrderByVisitDateDescIdDesc(Long patientId);

    java.util.Optional<DermVisit> findFirstByEncounterId(Long encounterId);

    @Query("SELECT v FROM DermVisit v WHERE " +
           "(:visitDate IS NULL OR v.visitDate = :visitDate) AND " +
           "(:status IS NULL OR :status = '' OR v.status = :status) AND " +
           "(:search IS NULL OR :search = '' OR LOWER(v.patientName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(v.visitNumber) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(v.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(v.diagnosis, '')) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(v.doctorName) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY v.visitDate DESC, v.id DESC")
    Page<DermVisit> searchVisits(
            @Param("visitDate") LocalDate visitDate,
            @Param("status") String status,
            @Param("search") String search,
            Pageable pageable);

    @Query("""
            SELECT v FROM DermVisit v
            WHERE v.status <> 'CANCELLED'
              AND v.invoiceId IS NULL
              AND v.paymentStatus <> 'PAID'
              AND (v.consultationFee - v.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(v.visitNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(v.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY v.visitDate DESC, v.id DESC
            """)
    List<DermVisit> findUnbilledUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
