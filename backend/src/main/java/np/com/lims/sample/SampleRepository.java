package np.com.lims.sample;

import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SampleRepository extends JpaRepository<Sample, Long> {

    @EntityGraph(attributePaths = {"patient", "order", "items"})
    Optional<Sample> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"patient", "order", "items"})
    Optional<Sample> findByBarcodeValueIgnoreCase(String barcodeValue);

    @EntityGraph(attributePaths = {"patient", "order", "items"})
    Optional<Sample> findByAccessionNumberIgnoreCase(String accessionNumber);

    boolean existsByOrderId(Long orderId);

    long countByStatus(SampleStatus status);

    @Query("""
            SELECT COUNT(s) FROM Sample s
            WHERE s.status = :status
              AND (:branchId IS NULL OR s.order.branch.id = :branchId)
            """)
    long countByStatusAndBranch(@Param("status") SampleStatus status, @Param("branchId") Long branchId);

    @EntityGraph(attributePaths = {"patient", "order"})
    List<Sample> findByOrderIdOrderByIdAsc(Long orderId);

    List<Sample> findByOrderIdInOrderByIdAsc(java.util.Collection<Long> orderIds);

    @Query("""
            SELECT DISTINCT s FROM Sample s
            WHERE (:status IS NULL OR s.status = :status)
              AND (:orderId IS NULL OR s.order.id = :orderId)
              AND (:patientId IS NULL OR s.patient.id = :patientId)
              AND (:branchId IS NULL OR s.order.branch.id = :branchId)
              AND (:search IS NULL
                   OR LOWER(s.accessionNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.patient.mrn) LIKE LOWER(CONCAT('%', :search, '%')))
              AND (:departmentId IS NULL
                   OR EXISTS (SELECT 1 FROM SampleItem si WHERE si.sample = s AND si.departmentId = :departmentId))
            ORDER BY CASE s.priority WHEN 'STAT' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END
            """)
    Page<Sample> search(@Param("status") SampleStatus status,
                        @Param("orderId") Long orderId,
                        @Param("patientId") Long patientId,
                        @Param("departmentId") Long departmentId,
                        @Param("branchId") Long branchId,
                        @Param("search") String search,
                        Pageable pageable);

    @Query("""
            SELECT s.status AS status, COUNT(s) AS count FROM Sample s
            WHERE (:branchId IS NULL OR s.order.branch.id = :branchId)
            GROUP BY s.status
            """)
    List<StatusCount> countByStatus(@Param("branchId") Long branchId);

    interface StatusCount {
        SampleStatus getStatus();
        long getCount();
    }
}
