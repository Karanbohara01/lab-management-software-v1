package np.com.lims.inventory;

import np.com.lims.common.exception.ApiException;
import np.com.lims.inventory.entity.BatchQcStatus;
import np.com.lims.inventory.entity.InventoryBatch;
import np.com.lims.inventory.entity.StorageCondition;
import np.com.lims.inventory.entity.InventoryItem;
import np.com.lims.inventory.entity.ItemCategory;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Partial FEFO consumption, used only by automatic reagent deduction.
 *
 * <p>The claim being tested is narrow and important: it relaxes how <em>much</em> may be taken,
 * never <em>what</em> may be taken. Expired, open-vial-expired, quarantined and rejected lots stay
 * exactly as untouchable as they are to the all-or-nothing path.
 */
class InventoryItemPartialIssueTest {

    private final LocalDate today = LocalDate.of(2026, 9, 7);

    private InventoryItem item() {
        InventoryItem i = InventoryItem.create("R1", "Reagent", ItemCategory.REAGENT, "mL");
        i.update("Reagent", ItemCategory.REAGENT, "mL", BigDecimal.ZERO, null, null);
        return i;
    }

    @Test
    void takesEverythingAvailableAndReportsTheRest() {
        InventoryItem i = item();
        i.receive("B1", null, today, today.plusMonths(6), new BigDecimal("30"), null, null);

        var partial = i.issueFefoUpTo(new BigDecimal("50"), today);

        assertThat(partial.issued()).isEqualByComparingTo("30");
        assertThat(partial.shortfall()).isEqualByComparingTo("20");
        assertThat(partial.draws()).hasSize(1);
        assertThat(i.usableQuantity(today)).isEqualByComparingTo("0");
    }

    @Test
    void takesExactlyWhatWasAskedWhenThereIsEnough() {
        InventoryItem i = item();
        i.receive("B1", null, today, today.plusMonths(6), new BigDecimal("100"), null, null);

        var partial = i.issueFefoUpTo(new BigDecimal("40"), today);

        assertThat(partial.issued()).isEqualByComparingTo("40");
        assertThat(partial.shortfall()).isEqualByComparingTo("0");
        assertThat(i.usableQuantity(today)).isEqualByComparingTo("60");
    }

    /**
     * The most important case here. Relaxing the quantity must not become a licence to raid a lot
     * that was excluded for safety — a partial draw with an expired lot on the shelf must come
     * back empty-handed, not short-cut the exclusion.
     */
    @Test
    void neverRaidsAnExpiredLotEvenWhenNothingElseIsLeft() {
        InventoryItem i = item();
        i.receive("OLD", null, today.minusMonths(6), today.minusDays(1), new BigDecimal("500"), null, null);

        var partial = i.issueFefoUpTo(new BigDecimal("10"), today);

        assertThat(partial.draws()).isEmpty();
        assertThat(partial.issued()).isEqualByComparingTo("0");
        assertThat(partial.shortfall()).isEqualByComparingTo("10");
        assertThat(i.expiredQuantity(today)).isEqualByComparingTo("500");
    }

    @Test
    void skipsAQuarantinedLotAndDrawsTheRestInExpiryOrder() {
        InventoryItem i = item();
        i.receive("SOON", null, today, today.plusDays(10), new BigDecimal("10"), null, null);
        i.receive("LATE", null, today, today.plusMonths(8), new BigDecimal("5"), null, null);
        // Lot QC on from here, so the next receipt lands quarantined — the lab's own mechanism
        // rather than reaching past it to set the status directly.
        i.updateEnterprise("Roche", "CAT-01", StorageCondition.COLD_2_8, 14, true,
                BigDecimal.TEN, null, "Cobas c311", null);
        InventoryBatch held = i.receive("HELD", null, today, today.plusDays(20),
                new BigDecimal("100"), null, null);
        assertThat(held.getQcStatus()).isEqualTo(BatchQcStatus.QUARANTINE);

        var partial = i.issueFefoUpTo(new BigDecimal("50"), today);

        assertThat(partial.issued()).isEqualByComparingTo("15");
        assertThat(partial.shortfall()).isEqualByComparingTo("35");
        assertThat(partial.draws().get(0).batch().getBatchNumber()).isEqualTo("SOON");
        assertThat(i.quarantinedQuantity()).isEqualByComparingTo("100");
    }

    @Test
    void reportsTheWholeRequestWhenTheShelfIsBare() {
        var partial = item().issueFefoUpTo(new BigDecimal("5"), today);

        assertThat(partial.draws()).isEmpty();
        assertThat(partial.issued()).isEqualByComparingTo("0");
        assertThat(partial.shortfall()).isEqualByComparingTo("5");
    }

    @Test
    void stillRejectsANonPositiveRequest() {
        InventoryItem i = item();
        assertThatThrownBy(() -> i.issueFefoUpTo(BigDecimal.ZERO, today)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> i.issueFefoUpTo(new BigDecimal("-1"), today)).isInstanceOf(ApiException.class);
    }

    /** The all-or-nothing path keeps refusing — manual issue must not quietly short-change anyone. */
    @Test
    void theAllOrNothingPathStillThrowsAfterTheRefactor() {
        InventoryItem i = item();
        i.receive("B1", null, today, today.plusMonths(6), new BigDecimal("30"), null, null);

        assertThatThrownBy(() -> i.issueFefo(new BigDecimal("50"), today))
                .isInstanceOf(ApiException.class);
        assertThat(i.usableQuantity(today)).isEqualByComparingTo("30");
    }
}
