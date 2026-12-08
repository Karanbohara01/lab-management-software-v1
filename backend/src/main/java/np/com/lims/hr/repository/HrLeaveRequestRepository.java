package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrLeaveRequest;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface HrLeaveRequestRepository extends JpaRepository<HrLeaveRequest, Long> {

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveRequest> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveRequest> findByStatusOrderByCreatedAtDesc(HrLeaveRequest.Status status);

    @EntityGraph(attributePaths = {"employee"})
    Optional<HrLeaveRequest> findDetailedById(Long id);

    long countByStatus(HrLeaveRequest.Status status);
}
