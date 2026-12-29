package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalTreatmentSession;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface DentalTreatmentSessionRepository extends JpaRepository<DentalTreatmentSession, Long> {

    List<DentalTreatmentSession> findByScheduledDate(LocalDate scheduledDate);

    List<DentalTreatmentSession> findByScheduledDateBetween(LocalDate from, LocalDate to);

    List<DentalTreatmentSession> findByVisitIdOrderByIdAsc(Long visitId);

    List<DentalTreatmentSession> findByPatientIdOrderByScheduledDateDescIdDesc(Long patientId);

    @Query("SELECT COALESCE(MAX(s.sessionIndex), 0) FROM DentalTreatmentSession s WHERE s.packageCode = :packageCode")
    int findMaxSessionIndexByPackageCode(@Param("packageCode") String packageCode);

    @Query("SELECT COUNT(s) FROM DentalTreatmentSession s WHERE s.status IN ('SCHEDULED', 'CONSENT_SIGNED', 'IN_PROGRESS')")
    long countActiveTreatments();

    @Query("SELECT COUNT(s) FROM DentalTreatmentSession s WHERE s.status = 'COMPLETED' AND s.scheduledDate = :date")
    long countCompletedOnDate(@Param("date") LocalDate date);

    @Query("SELECT COUNT(DISTINCT s.packageCode) FROM DentalTreatmentSession s WHERE s.packageCode IS NOT NULL AND s.status NOT IN ('CANCELLED')")
    long countActivePackages();

    @Query("""
            SELECT s FROM DentalTreatmentSession s
            WHERE (:status IS NULL OR :status = '' OR s.status = :status)
              AND (:category IS NULL OR :category = '' OR s.category = :category)
              AND (:patientId IS NULL OR s.patientId = :patientId)
              AND (:search IS NULL OR :search = ''
                   OR LOWER(s.sessionNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.procedureName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.toothNumbers, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.packageCode, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY s.scheduledDate DESC, s.id DESC
            """)
    Page<DentalTreatmentSession> searchTreatments(
            @Param("status") String status,
            @Param("category") String category,
            @Param("patientId") Long patientId,
            @Param("search") String search,
            Pageable pageable);

    @Query("""
            SELECT s FROM DentalTreatmentSession s
            WHERE s.status <> 'CANCELLED'
              AND s.invoiceId IS NULL
              AND s.paymentStatus <> 'PAID'
              AND ((s.feeAmount - s.discountAmount) - s.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(s.sessionNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.procedureName) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY s.scheduledDate DESC, s.id DESC
            """)
    List<DentalTreatmentSession> findUnbilledUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
