package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacyStockTransferItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PharmacyStockTransferItemRepository extends JpaRepository<PharmacyStockTransferItem, Long> {
    List<PharmacyStockTransferItem> findByTransferId(Long transferId);
}
