package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdVisit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface OpdVisitRepository extends JpaRepository<OpdVisit, Long> {

    // Token and visit numbers are issued by SequenceService (row-locked, per organization). There
    // is deliberately no MAX(token_number) query here: reading the maximum and adding one is a
    // race that gave two simultaneous registrations the same token.

    @Query("SELECT v FROM OpdVisit v WHERE " +
           "(:visitDate IS NULL OR v.visitDate = :visitDate) AND " +
           "(:status IS NULL OR :status = '' OR v.status = :status) AND " +
           "(:doctorId IS NULL OR v.doctorId = :doctorId) AND " +
           "(:triagePriority IS NULL OR :triagePriority = '' OR v.triagePriority = :triagePriority) AND " +
           "(:search IS NULL OR :search = '' OR LOWER(v.patientName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(v.visitNumber) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(v.tokenDisplay) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(v.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(v.doctorName) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<OpdVisit> searchVisits(
            @Param("visitDate") LocalDate visitDate,
            @Param("status") String status,
            @Param("doctorId") Long doctorId,
            @Param("triagePriority") String triagePriority,
            @Param("search") String search,
            Pageable pageable);

    @Query("SELECT v FROM OpdVisit v WHERE v.visitDate = :visitDate AND v.status <> 'CANCELLED' " +
           "ORDER BY CASE v.triagePriority WHEN 'EMERGENCY' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END, v.tokenNumber ASC")
    List<OpdVisit> findTodayQueue(@Param("visitDate") LocalDate visitDate);

    List<OpdVisit> findByVisitDate(LocalDate visitDate);

    List<OpdVisit> findByVisitDateBetweenOrderByVisitDateAscIdAsc(LocalDate from, LocalDate to);

    List<OpdVisit> findByFollowUpDateBetweenOrderByFollowUpDateAsc(LocalDate from, LocalDate to);

    List<OpdVisit> findByPatientIdOrderByVisitDateDescIdDesc(Long patientId);

    java.util.Optional<OpdVisit> findFirstByEncounterId(Long encounterId);

    @Query("""
            SELECT v FROM OpdVisit v
            WHERE v.status <> 'CANCELLED'
              AND v.invoiceId IS NULL
              AND v.paymentStatus <> 'PAID'
              AND (v.netFee - v.paidAmount) > 0
              AND (:search IS NULL
                   OR LOWER(v.visitNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(v.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY v.visitDate DESC, v.id DESC
            """)
    List<OpdVisit> findUnbilledUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
