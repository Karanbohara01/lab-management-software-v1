package np.com.lims.ivf.repository;

import np.com.lims.ivf.entity.IvfStimulationDay;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IvfStimulationDayRepository extends JpaRepository<IvfStimulationDay, Long> {
    List<IvfStimulationDay> findByCycleIdOrderByStimDayAscIdAsc(Long cycleId);
}
