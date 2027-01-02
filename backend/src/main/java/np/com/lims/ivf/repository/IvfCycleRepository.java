package np.com.lims.ivf.repository;

import np.com.lims.ivf.entity.IvfCycle;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IvfCycleRepository extends JpaRepository<IvfCycle, Long> {
    List<IvfCycle> findAllByOrderByIdDesc();
    List<IvfCycle> findByCoupleIdOrderByIdDesc(Long coupleId);
}
