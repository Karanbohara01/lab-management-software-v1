package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrLeaveBalance;
import np.com.lims.hr.entity.HrLeaveRequest;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface HrLeaveBalanceRepository extends JpaRepository<HrLeaveBalance, Long> {

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveBalance> findByLeaveYearOrderByEmployeeFullNameAscLeaveTypeAsc(int leaveYear);

    @EntityGraph(attributePaths = {"employee"})
    List<HrLeaveBalance> findByEmployeeIdAndLeaveYearOrderByLeaveTypeAsc(Long employeeId, int leaveYear);

    Optional<HrLeaveBalance> findByEmployeeIdAndLeaveYearAndLeaveType(
            Long employeeId, int leaveYear, HrLeaveRequest.LeaveType leaveType);
}
