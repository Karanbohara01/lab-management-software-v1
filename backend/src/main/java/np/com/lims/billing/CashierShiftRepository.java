package np.com.lims.billing;

import np.com.lims.billing.entity.CashierShift;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CashierShiftRepository extends JpaRepository<CashierShift, Long> {

    Optional<CashierShift> findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(String cashierUsername, String status);

    List<CashierShift> findTop50ByOrderByOpenedAtDesc();

    List<CashierShift> findTop30ByCashierUsernameOrderByOpenedAtDesc(String cashierUsername);
}
