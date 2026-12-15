package np.com.lims.inventory;

import np.com.lims.inventory.entity.StockTransaction;
import np.com.lims.inventory.entity.StockTransactionType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;

public interface StockTransactionRepository extends JpaRepository<StockTransaction, Long> {

    @EntityGraph(attributePaths = "batch")
    Page<StockTransaction> findByItemIdOrderByOccurredAtDesc(Long itemId, Pageable pageable);

    /**
     * The line items of a bulk receipt, reassembled from the stock movements it created — see
     * {@link np.com.lims.inventory.entity.LabGoodsReceipt}, which keeps no line-item rows of its
     * own for exactly this reason.
     */
    @EntityGraph(attributePaths = {"item", "batch"})
    java.util.List<StockTransaction> findByReferenceTypeAndReferenceIdOrderByIdAsc(String referenceType, Long referenceId);

    @Query("""
            SELECT COALESCE(SUM(t.totalCost), 0)
            FROM StockTransaction t
            WHERE t.item.organizationId = :orgId
              AND t.type = :type
              AND t.occurredAt >= :since
            """)
    BigDecimal sumCostByOrgAndTypeSince(@Param("orgId") Long orgId,
                                        @Param("type") StockTransactionType type,
                                        @Param("since") Instant since);
}
