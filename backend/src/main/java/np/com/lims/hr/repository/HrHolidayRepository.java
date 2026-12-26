package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrHoliday;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface HrHolidayRepository extends JpaRepository<HrHoliday, Long> {
    List<HrHoliday> findByHolidayDateBetweenOrderByHolidayDateAsc(LocalDate from, LocalDate to);
    List<HrHoliday> findAllByOrderByHolidayDateAsc();
    Optional<HrHoliday> findByHolidayDate(LocalDate holidayDate);
}
