package np.com.lims.ivf.repository;

import np.com.lims.ivf.entity.IvfEmbryo;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IvfEmbryoRepository extends JpaRepository<IvfEmbryo, Long> {
    List<IvfEmbryo> findByCycleIdOrderByIdAsc(Long cycleId);
    List<IvfEmbryo> findByCoupleIdOrderByIdDesc(Long coupleId);
}
