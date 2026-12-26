package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalRecallLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DentalRecallLogRepository extends JpaRepository<DentalRecallLog, Long> {
    List<DentalRecallLog> findTop100ByOrderBySentAtDesc();
}
