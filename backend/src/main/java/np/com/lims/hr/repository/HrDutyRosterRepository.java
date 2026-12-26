package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrDutyRoster;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface HrDutyRosterRepository extends JpaRepository<HrDutyRoster, Long> {
    List<HrDutyRoster> findByRosterDateBetweenOrderByRosterDateAscEmployeeIdAsc(LocalDate from, LocalDate to);
    Optional<HrDutyRoster> findByEmployeeIdAndRosterDate(Long employeeId, LocalDate rosterDate);
}
