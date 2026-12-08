package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabOutsourceOrder;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LabOutsourceOrderRepository extends JpaRepository<LabOutsourceOrder, Long> {
    @EntityGraph(attributePaths = {"referenceLab"})
    List<LabOutsourceOrder> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"referenceLab"})
    List<LabOutsourceOrder> findByReferenceLabIdOrderByCreatedAtDesc(Long referenceLabId);

    @EntityGraph(attributePaths = {"referenceLab"})
    Optional<LabOutsourceOrder> findByIdAndReferenceLabId(Long id, Long referenceLabId);

    @EntityGraph(attributePaths = {"referenceLab"})
    List<LabOutsourceOrder> findByLinkedOrderId(Long linkedOrderId);

    Optional<LabOutsourceOrder> findFirstBySampleBarcodeIgnoreCaseOrderByIdDesc(String sampleBarcode);
}
