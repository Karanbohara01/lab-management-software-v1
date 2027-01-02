package np.com.lims.ivf.repository;

import np.com.lims.ivf.entity.IvfAndrology;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IvfAndrologyRepository extends JpaRepository<IvfAndrology, Long> {
    List<IvfAndrology> findByCoupleIdOrderBySampleDateDescIdDesc(Long coupleId);
    List<IvfAndrology> findAllByOrderBySampleDateDescIdDesc();
}
