package np.com.lims.inventory;

import np.com.lims.inventory.entity.ConsumptionStatus;
import np.com.lims.inventory.entity.InventoryTestConsumption;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface InventoryTestConsumptionRepository extends JpaRepository<InventoryTestConsumption, Long> {

    /**
     * Every line this result has already consumed. Read once per verification rather than per
     * recipe line, so a five-reagent panel costs one query rather than five.
     */
    List<InventoryTestConsumption> findByTestResultId(Long testResultId);

    @EntityGraph(attributePaths = {"item", "labTest"})
    List<InventoryTestConsumption> findByStatusInAndConsumedAtAfterOrderByConsumedAtDesc(
            Collection<ConsumptionStatus> statuses, Instant since);
}
