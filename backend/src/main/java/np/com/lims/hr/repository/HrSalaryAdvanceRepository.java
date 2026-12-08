package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrSalaryAdvance;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface HrSalaryAdvanceRepository extends JpaRepository<HrSalaryAdvance, Long> {

    @EntityGraph(attributePaths = {"employee"})
    List<HrSalaryAdvance> findAllByOrderByAdvanceDateDescIdDesc();

    @EntityGraph(attributePaths = {"employee"})
    List<HrSalaryAdvance> findByStatusInOrderByAdvanceDateAscIdAsc(Collection<HrSalaryAdvance.Status> statuses);

    @EntityGraph(attributePaths = {"employee"})
    List<HrSalaryAdvance> findByEmployeeIdAndStatusInOrderByAdvanceDateAscIdAsc(
            Long employeeId, Collection<HrSalaryAdvance.Status> statuses);

    @EntityGraph(attributePaths = {"employee"})
    Optional<HrSalaryAdvance> findDetailedById(Long id);
}
