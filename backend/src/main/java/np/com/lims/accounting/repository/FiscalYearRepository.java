package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.FiscalYear;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FiscalYearRepository extends JpaRepository<FiscalYear, Long> {
    List<FiscalYear> findAllByOrderByStartDateDesc();
    Optional<FiscalYear> findByIsCurrentTrue();
    Optional<FiscalYear> findByCode(String code);
}
