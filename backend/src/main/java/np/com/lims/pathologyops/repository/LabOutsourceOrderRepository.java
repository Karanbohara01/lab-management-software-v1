package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabOutsourceOrder;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabOutsourceOrderRepository extends JpaRepository<LabOutsourceOrder, Long> {
    @EntityGraph(attributePaths = {"referenceLab"})
    List<LabOutsourceOrder> findAllByOrderByCreatedAtDesc();
}
