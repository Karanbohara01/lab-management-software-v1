package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrLeaveRequest;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface HrLeaveRequestRepository extends JpaRepository<HrLeaveRequest, Long> {

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveRequest> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveRequest> findByStatusOrderByCreatedAtDesc(HrLeaveRequest.Status status);

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveRequest> findByEmployeeIdOrderByCreatedAtDesc(Long employeeId);

    @EntityGraph(attributePaths = {"employee"})
    Optional<HrLeaveRequest> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"employee"})
    @Query("SELECT l FROM HrLeaveRequest l WHERE l.status = :status AND l.startDate <= :monthEnd AND l.endDate >= :monthStart")
    List<HrLeaveRequest> findOverlappingByStatus(
            @Param("status") HrLeaveRequest.Status status,
            @Param("monthStart") LocalDate monthStart,
            @Param("monthEnd") LocalDate monthEnd);

    @Query("SELECT COUNT(l) FROM HrLeaveRequest l WHERE l.employee.id = :empId AND l.status IN :statuses AND l.startDate <= :endDate AND l.endDate >= :startDate AND (:excludeId IS NULL OR l.id <> :excludeId)")
    long countOverlappingForEmployee(
            @Param("empId") Long empId,
            @Param("statuses") Collection<HrLeaveRequest.Status> statuses,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("excludeId") Long excludeId);

    long countByStatus(HrLeaveRequest.Status status);
}
