package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.RecurringExpense;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RecurringExpenseRepository extends JpaRepository<RecurringExpense, Long> {
    List<RecurringExpense> findAllByOrderByActiveDescNextRunDateAsc();
}
