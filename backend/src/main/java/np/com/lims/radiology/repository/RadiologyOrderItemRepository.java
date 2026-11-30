package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyOrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface RadiologyOrderItemRepository extends JpaRepository<RadiologyOrderItem, Long> {
    List<RadiologyOrderItem> findByOrderId(Long orderId);
    List<RadiologyOrderItem> findByModalityCodeAndStatus(String modalityCode, String status);
}
