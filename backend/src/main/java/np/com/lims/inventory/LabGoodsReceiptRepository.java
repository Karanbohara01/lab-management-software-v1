package np.com.lims.inventory;

import np.com.lims.inventory.entity.LabGoodsReceipt;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LabGoodsReceiptRepository extends JpaRepository<LabGoodsReceipt, Long> {

    /** The guard against receiving the same supplier bill twice. */
    boolean existsBySupplierIdAndSupplierInvoiceNo(Long supplierId, String supplierInvoiceNo);

    @Query("""
            SELECT r FROM LabGoodsReceipt r
            WHERE (:supplierId IS NULL OR r.supplier.id = :supplierId)
            ORDER BY r.receivedDate DESC, r.id DESC
            """)
    Page<LabGoodsReceipt> search(@Param("supplierId") Long supplierId, Pageable pageable);
}
