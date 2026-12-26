package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrExitSettlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HrExitSettlementRepository extends JpaRepository<HrExitSettlement, Long> {
    List<HrExitSettlement> findAllByOrderByExitDateDescIdDesc();
}
