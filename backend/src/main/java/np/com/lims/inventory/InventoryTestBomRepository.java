package np.com.lims.inventory;

import np.com.lims.inventory.entity.InventoryTestBom;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InventoryTestBomRepository extends JpaRepository<InventoryTestBom, Long> {

    @EntityGraph(attributePaths = {"labTest", "labTest.department", "item", "item.batches"})
    List<InventoryTestBom> findAllByOrderByLabTestNameAscItemNameAsc();

    @EntityGraph(attributePaths = {"labTest", "item", "item.batches"})
    List<InventoryTestBom> findByLabTestId(Long labTestId);

    @EntityGraph(attributePaths = {"labTest", "item", "item.batches"})
    List<InventoryTestBom> findByItemId(Long itemId);

    Optional<InventoryTestBom> findByLabTestIdAndItemId(Long labTestId, Long itemId);
}
