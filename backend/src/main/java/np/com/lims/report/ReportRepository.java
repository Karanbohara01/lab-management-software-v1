package np.com.lims.report;

import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ReportRepository extends JpaRepository<Report, Long> {

    @EntityGraph(attributePaths = {"patient", "order", "tests"})
    Optional<Report> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"patient", "order", "tests"})
    Optional<Report> findTopByOrderIdOrderByGeneratedAtDescIdDesc(Long orderId);

    @EntityGraph(attributePaths = {"patient", "order", "tests"})
    List<Report> findAllByOrderIdOrderByGeneratedAtDescIdDesc(Long orderId);

    @EntityGraph(attributePaths = {"patient", "order", "tests"})
    Optional<Report> findByVerificationToken(String verificationToken);

    boolean existsByOrderId(Long orderId);

    /** Patient portal: only fully authorized reports — GENERATED (unreleased/preliminary) stays hidden from patients. */
    List<Report> findByPatientIdAndStatusInOrderByGeneratedAtDesc(Long patientId, java.util.Collection<ReportStatus> statuses);

    /** B2B partner portal: batch-load released/delivered reports across all orders billed to a partner. */
    @EntityGraph(attributePaths = {"tests"})
    List<Report> findByOrderIdInAndStatusInOrderByGeneratedAtDescIdDesc(
            java.util.Collection<Long> orderIds, java.util.Collection<ReportStatus> statuses);

    long countByGeneratedAtGreaterThanEqual(java.time.Instant from);

    @Query("""
            SELECT COUNT(r) FROM Report r
            WHERE r.generatedAt >= :from
              AND (:branchId IS NULL OR r.order.branch.id = :branchId)
            """)
    long countGeneratedSince(@Param("from") java.time.Instant from, @Param("branchId") Long branchId);

    @Query("""
            SELECT r FROM Report r
            WHERE (:status IS NULL OR r.status = :status)
              AND (:patientId IS NULL OR r.patient.id = :patientId)
              AND (:doctorId IS NULL OR r.order.referringDoctor.id = :doctorId)
              AND (:branchId IS NULL OR r.order.branch.id = :branchId)
              AND (:search IS NULL
                   OR LOWER(r.reportNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(r.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(r.patient.mrn) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<Report> search(@Param("status") ReportStatus status,
                        @Param("patientId") Long patientId,
                        @Param("doctorId") Long doctorId,
                        @Param("branchId") Long branchId,
                        @Param("search") String search,
                        Pageable pageable);

    @Query("""
            SELECT r.status AS status, COUNT(r) AS count
            FROM Report r
            WHERE (:doctorId IS NULL OR r.order.referringDoctor.id = :doctorId)
              AND (:branchId IS NULL OR r.order.branch.id = :branchId)
            GROUP BY r.status
            """)
    List<StatusCount> countByStatus(@Param("doctorId") Long doctorId, @Param("branchId") Long branchId);

    interface StatusCount {
        ReportStatus getStatus();
        long getCount();
    }
}
