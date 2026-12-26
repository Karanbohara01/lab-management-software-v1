package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.FixedAsset;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FixedAssetRepository extends JpaRepository<FixedAsset, Long> {
    List<FixedAsset> findAllByOrderByPurchaseDateDescIdDesc();
    List<FixedAsset> findByStatusOrderByPurchaseDateAsc(String status);
}
