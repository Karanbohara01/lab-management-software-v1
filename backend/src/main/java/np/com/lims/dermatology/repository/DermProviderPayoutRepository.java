package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermProviderPayout;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DermProviderPayoutRepository extends JpaRepository<DermProviderPayout, Long> {
    List<DermProviderPayout> findAllByOrderByPeriodToDescIdDesc();
}
