package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacyStockTransfer;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PharmacyStockTransferRepository extends JpaRepository<PharmacyStockTransfer, Long> {

    Optional<PharmacyStockTransfer> findByTransferNumber(String transferNumber);

    @Query("SELECT st FROM PharmacyStockTransfer st WHERE " +
           "(:status IS NULL OR st.status = :status) AND " +
           "(:sourceStoreId IS NULL OR st.sourceStore.id = :sourceStoreId) AND " +
           "(:destStoreId IS NULL OR st.destinationStore.id = :destStoreId) AND " +
           "(:query IS NULL OR LOWER(st.transferNumber) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           " LOWER(st.sourceStore.storeName) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           " LOWER(st.destinationStore.storeName) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "ORDER BY " +
           "CASE st.urgency WHEN 'STAT_EMERGENCY' THEN 1 WHEN 'URGENT' THEN 2 ELSE 3 END, " +
           "st.createdAt DESC")
    Page<PharmacyStockTransfer> searchTransfers(
            @Param("status") String status,
            @Param("sourceStoreId") Long sourceStoreId,
            @Param("destStoreId") Long destStoreId,
            @Param("query") String query,
            Pageable pageable);

    long countByStatus(String status);
}
