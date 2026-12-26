package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalPayoutSettlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DentalPayoutSettlementRepository extends JpaRepository<DentalPayoutSettlement, Long> {
    List<DentalPayoutSettlement> findTop50ByOrderBySettledAtDesc();
}
