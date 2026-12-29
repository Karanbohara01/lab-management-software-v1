package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermProcedureSession;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface DermProcedureSessionRepository extends JpaRepository<DermProcedureSession, Long> {

    List<DermProcedureSession> findByVisitIdOrderByIdAsc(Long visitId);

    List<DermProcedureSession> findByPatientIdOrderByScheduledDateDescIdDesc(Long patientId);

    List<DermProcedureSession> findByPackageCodeOrderBySessionIndexAsc(String packageCode);

    @Query("SELECT COALESCE(MAX(s.sessionIndex), 0) FROM DermProcedureSession s WHERE s.packageCode = :packageCode")
    int findMaxSessionIndexByPackageCode(@Param("packageCode") String packageCode);

    List<DermProcedureSession> findByScheduledDate(LocalDate scheduledDate);

    List<DermProcedureSession> findByScheduledDateBetween(LocalDate from, LocalDate to);

    @Query("SELECT COUNT(s) FROM DermProcedureSession s WHERE s.status IN ('SCHEDULED', 'CONSENT_SIGNED', 'IN_PROGRESS')")
    long countActiveSessions();

    @Query("SELECT COUNT(s) FROM DermProcedureSession s WHERE s.status = 'COMPLETED' AND s.scheduledDate = :scheduledDate")
    long countCompletedOnDate(@Param("scheduledDate") LocalDate scheduledDate);

    @Query("SELECT s FROM DermProcedureSession s WHERE " +
           "(:status IS NULL OR :status = '' OR s.status = :status) AND " +
           "(:category IS NULL OR :category = '' OR s.category = :category) AND " +
           "(:patientId IS NULL OR s.patientId = :patientId) AND " +
           "(:search IS NULL OR :search = '' OR LOWER(s.patientName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(s.sessionNumber) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(s.procedureName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(s.bodyArea, '')) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY s.scheduledDate DESC, s.id DESC")
    Page<DermProcedureSession> searchSessions(
            @Param("status") String status,
            @Param("category") String category,
            @Param("patientId") Long patientId,
            @Param("search") String search,
            Pageable pageable);

    @Query("""
            SELECT s FROM DermProcedureSession s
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
    List<DermProcedureSession> findUnbilledUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
