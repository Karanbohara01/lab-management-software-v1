package np.com.lims.inventory;

import np.com.lims.inventory.entity.InventoryCycleCount;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InventoryCycleCountRepository extends JpaRepository<InventoryCycleCount, Long> {

    @EntityGraph(attributePaths = {"item"})
    List<InventoryCycleCount> findTop100ByOrderByAuditDateDescIdDesc();
}
