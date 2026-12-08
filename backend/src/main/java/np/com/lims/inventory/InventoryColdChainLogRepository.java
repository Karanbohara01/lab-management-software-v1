package np.com.lims.inventory;

import np.com.lims.inventory.entity.InventoryColdChainLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface InventoryColdChainLogRepository extends JpaRepository<InventoryColdChainLog, Long> {

    List<InventoryColdChainLog> findTop100ByOrderByRecordedAtDesc();

    long countByInRangeFalseAndRecordedAtAfter(Instant since);
}
