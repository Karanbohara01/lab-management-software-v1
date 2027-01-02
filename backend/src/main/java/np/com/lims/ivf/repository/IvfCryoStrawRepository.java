package np.com.lims.ivf.repository;

import np.com.lims.ivf.entity.IvfCryoStraw;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IvfCryoStrawRepository extends JpaRepository<IvfCryoStraw, Long> {
    List<IvfCryoStraw> findAllByOrderByIdDesc();
    List<IvfCryoStraw> findByCoupleIdOrderByIdDesc(Long coupleId);
}
