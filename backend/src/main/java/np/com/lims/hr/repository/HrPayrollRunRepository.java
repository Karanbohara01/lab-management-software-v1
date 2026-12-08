package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrPayrollRun;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface HrPayrollRunRepository extends JpaRepository<HrPayrollRun, Long> {

    List<HrPayrollRun> findAllByOrderByPayYearDescPayMonthDesc();

    @EntityGraph(attributePaths = {"items", "items.employee"})
    Optional<HrPayrollRun> findDetailedById(Long id);

    Optional<HrPayrollRun> findByPayYearAndPayMonth(int payYear, int payMonth);
}
