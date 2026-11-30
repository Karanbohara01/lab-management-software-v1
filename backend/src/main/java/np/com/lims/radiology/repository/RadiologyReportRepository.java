package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyReport;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface RadiologyReportRepository extends JpaRepository<RadiologyReport, Long> {
    Optional<RadiologyReport> findByReportNumber(String reportNumber);
    Optional<RadiologyReport> findByStudyId(Long studyId);
    Optional<RadiologyReport> findByOrderId(Long orderId);

    @Query("SELECT r FROM RadiologyReport r WHERE " +
           "(:status IS NULL OR r.status = :status) AND " +
           "(:isCritical IS NULL OR r.isCritical = :isCritical) AND " +
           "(:search IS NULL OR LOWER(r.reportNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(r.radiologistName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(r.findings) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(r.impression) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY r.createdAt DESC")
    Page<RadiologyReport> searchReports(@Param("status") String status,
                                        @Param("isCritical") Boolean isCritical,
                                        @Param("search") String search,
                                        Pageable pageable);
}
