package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabHomeCollection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabHomeCollectionRepository extends JpaRepository<LabHomeCollection, Long> {
    List<LabHomeCollection> findAllByOrderByScheduledDateDescIdDesc();
}
