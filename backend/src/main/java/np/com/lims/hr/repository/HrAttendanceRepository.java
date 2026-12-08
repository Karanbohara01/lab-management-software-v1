package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrAttendance;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface HrAttendanceRepository extends JpaRepository<HrAttendance, Long> {

    @EntityGraph(attributePaths = {"employee"})
    List<HrAttendance> findByAttendanceDateOrderByEmployeeFullNameAsc(LocalDate date);

    @EntityGraph(attributePaths = {"employee"})
    List<HrAttendance> findByAttendanceDateBetween(LocalDate from, LocalDate to);

    Optional<HrAttendance> findByEmployeeIdAndAttendanceDate(Long employeeId, LocalDate date);

    long countByAttendanceDateAndStatusIn(LocalDate date, java.util.Collection<HrAttendance.Status> statuses);
}
