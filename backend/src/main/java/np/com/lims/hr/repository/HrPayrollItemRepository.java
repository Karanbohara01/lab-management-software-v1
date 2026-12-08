package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrPayrollItem;
import np.com.lims.hr.entity.HrPayrollRun;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface HrPayrollItemRepository extends JpaRepository<HrPayrollItem, Long> {

    @EntityGraph(attributePaths = {"payrollRun", "employee"})
    List<HrPayrollItem> findByEmployeeIdAndPayrollRunStatusInOrderByPayrollRunPayYearDescPayrollRunPayMonthDesc(
            Long employeeId, Collection<HrPayrollRun.Status> statuses);
}
