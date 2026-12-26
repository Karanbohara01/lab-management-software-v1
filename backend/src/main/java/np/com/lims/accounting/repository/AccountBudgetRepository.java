package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.AccountBudget;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AccountBudgetRepository extends JpaRepository<AccountBudget, Long> {
    List<AccountBudget> findByFiscalYearIdOrderByIdAsc(Long fiscalYearId);
}
