package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrSalaryRevision;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HrSalaryRevisionRepository extends JpaRepository<HrSalaryRevision, Long> {

    @EntityGraph(attributePaths = {"employee"})
    List<HrSalaryRevision> findByEmployeeIdOrderByEffectiveDateDescIdDesc(Long employeeId);
}
