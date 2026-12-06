package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacySaleItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;

@Repository
public interface PharmacySaleItemRepository extends JpaRepository<PharmacySaleItem, Long> {

    /**
     * Units of one item dispensed since {@code since}, for the given tenant only.
     *
     * <p>{@code PharmacySaleItem} carries no {@code organization_id} and no Hibernate
     * {@code @Filter}, and the tenant filter is not applied to the implicit to-one joins
     * {@code si.item} / {@code si.sale}, so the tenant predicate has to be explicit here rather
     * than relied upon transitively from a caller that happened to pass tenant-scoped item ids.
     */
    @Query("SELECT COALESCE(SUM(si.unitsDeducted), 0) FROM PharmacySaleItem si " +
           "WHERE si.item.id = :itemId AND si.sale.organizationId = :organizationId AND si.sale.createdAt >= :since")
    Long sumUnitsDeductedSince(@Param("itemId") Long itemId,
                               @Param("organizationId") Long organizationId,
                               @Param("since") Instant since);
}
