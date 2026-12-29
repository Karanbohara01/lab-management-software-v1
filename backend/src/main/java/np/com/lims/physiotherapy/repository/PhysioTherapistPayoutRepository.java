package np.com.lims.physiotherapy.repository;

import np.com.lims.physiotherapy.entity.PhysioTherapistPayout;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PhysioTherapistPayoutRepository extends JpaRepository<PhysioTherapistPayout, Long> {
    List<PhysioTherapistPayout> findTop100ByOrderByPaidAtDescIdDesc();
}
