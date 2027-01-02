package np.com.lims.ivf.repository;

import np.com.lims.ivf.entity.IvfCouple;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IvfCoupleRepository extends JpaRepository<IvfCouple, Long> {
    List<IvfCouple> findAllByOrderByIdDesc();
    long countByStatus(String status);
}
