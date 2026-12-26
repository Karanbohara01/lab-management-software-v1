package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.CashierShift;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CashierShiftRepository extends JpaRepository<CashierShift, Long> {
    List<CashierShift> findTop50ByOrderByOpenedAtDesc();
    Optional<CashierShift> findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(String cashierUsername, String status);
    long countByStatus(String status);
}
