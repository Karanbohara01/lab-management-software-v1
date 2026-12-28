package np.com.lims.billing;

import np.com.lims.billing.entity.BillingCounterShift;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BillingCounterShiftRepository extends JpaRepository<BillingCounterShift, Long> {

    Optional<BillingCounterShift> findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(String cashierUsername, String status);

    List<BillingCounterShift> findTop50ByOrderByOpenedAtDesc();

    List<BillingCounterShift> findTop30ByCashierUsernameOrderByOpenedAtDesc(String cashierUsername);
}
