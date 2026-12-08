package np.com.lims.inventory;

import np.com.lims.inventory.entity.InventoryRequisition;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InventoryRequisitionRepository extends JpaRepository<InventoryRequisition, Long> {

    @EntityGraph(attributePaths = {"department", "branch", "item"})
    List<InventoryRequisition> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"department", "branch", "item"})
    List<InventoryRequisition> findByStatusOrderByCreatedAtDesc(InventoryRequisition.Status status);

    @EntityGraph(attributePaths = {"department", "branch", "item"})
    Optional<InventoryRequisition> findDetailedById(Long id);

    long countByStatus(InventoryRequisition.Status status);
}
