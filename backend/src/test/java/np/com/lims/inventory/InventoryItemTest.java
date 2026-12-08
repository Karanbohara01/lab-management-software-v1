package np.com.lims.inventory;

import np.com.lims.common.exception.ApiException;
import np.com.lims.inventory.entity.BatchQcStatus;
import np.com.lims.inventory.entity.InventoryBatch;
import np.com.lims.inventory.entity.InventoryItem;
import np.com.lims.inventory.entity.ItemCategory;
import np.com.lims.inventory.entity.StockStatus;
import np.com.lims.inventory.entity.StorageCondition;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InventoryItemTest {

    private final LocalDate today = LocalDate.of(2026, 9, 7);

    private InventoryItem item(String minStock) {
        InventoryItem i = InventoryItem.create("R1", "Reagent", ItemCategory.REAGENT, "tests");
        i.update("Reagent", ItemCategory.REAGENT, "tests", new BigDecimal(minStock), null, null);
        return i;
    }

    @Test
    void issuesFirstExpiryFirstOut() {
        InventoryItem i = item("0");
        i.receive("LATE", null, today, today.plusMonths(6), new BigDecimal("100"), null, null);
        i.receive("SOON", null, today, today.plusDays(10), new BigDecimal("40"), null, null);

        var draws = i.issueFefo(new BigDecimal("50"), today);

        assertThat(draws).hasSize(2);
        assertThat(draws.get(0).batch().getBatchNumber()).isEqualTo("SOON");
        assertThat(draws.get(0).taken()).isEqualByComparingTo("40");
        assertThat(draws.get(1).batch().getBatchNumber()).isEqualTo("LATE");
        assertThat(draws.get(1).taken()).isEqualByComparingTo("10");
        assertThat(i.usableQuantity(today)).isEqualByComparingTo("90");
    }

    @Test
    void iso15189Safety_neverIssuesExpiredBatches() {
        InventoryItem i = item("0");
        i.receive("EXPIRED-LOT", null, today.minusMonths(3), today.minusDays(1), new BigDecimal("50"), new BigDecimal("100"), null);
        i.receive("FRESH-LOT", null, today, today.plusMonths(6), new BigDecimal("30"), new BigDecimal("100"), null);

        assertThat(i.usableQuantity(today)).isEqualByComparingTo("30");
        assertThat(i.expiredQuantity(today)).isEqualByComparingTo("50");

        // Requesting 20 must pull ONLY from FRESH-LOT and never touch EXPIRED-LOT!
        var draws = i.issueFefo(new BigDecimal("20"), today);
        assertThat(draws).hasSize(1);
        assertThat(draws.get(0).batch().getBatchNumber()).isEqualTo("FRESH-LOT");

        // Requesting another 20 must fail even though 50 expired units remain physically
        assertThatThrownBy(() -> i.issueFefo(new BigDecimal("20"), today))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("expired/quarantined excluded");
    }

    @Test
    void iso15189LotQc_quarantinedBatchBlockedUntilVerified() {
        InventoryItem i = item("0");
        i.updateEnterprise("Roche", "CAT-01", StorageCondition.COLD_2_8, 14, true,
                BigDecimal.TEN, null, "Cobas c311", null);

        InventoryBatch lot = i.receive("NEW-LOT", null, today, today.plusMonths(6),
                new BigDecimal("100"), new BigDecimal("500"), null);
        assertThat(lot.getQcStatus()).isEqualTo(BatchQcStatus.QUARANTINE);
        assertThat(i.usableQuantity(today)).isEqualByComparingTo("0");
        assertThat(i.quarantinedQuantity()).isEqualByComparingTo("100");

        // Blocked while quarantined
        assertThatThrownBy(() -> i.issueFefo(new BigDecimal("10"), today)).isInstanceOf(ApiException.class);

        // Verify QC -> RELEASED -> now usable!
        lot.verifyQc(BatchQcStatus.RELEASED, "qc.officer", "Control L1/L2 within 1SD");
        assertThat(i.usableQuantity(today)).isEqualByComparingTo("100");
        var draws = i.issueFefo(new BigDecimal("10"), today);
        assertThat(draws.get(0).taken()).isEqualByComparingTo("10");
    }

    @Test
    void iso15189OpenVialStability_shortensEffectiveExpiryAndBlocksOnceExpired() {
        InventoryItem i = item("0");
        InventoryBatch lot = i.receive("VIAL-1", null, today.minusDays(20), today.plusMonths(6),
                new BigDecimal("50"), new BigDecimal("200"), null);

        // Opened 15 days ago with 14-day stability -> open-vial expired yesterday!
        lot.markOpened(today.minusDays(15), 14);
        assertThat(lot.effectiveExpiryDate()).isEqualTo(today.minusDays(1));
        assertThat(lot.isExpired(today)).isTrue();
        assertThat(lot.isUsable(today)).isFalse();
        assertThatThrownBy(() -> i.issueFefo(new BigDecimal("5"), today)).isInstanceOf(ApiException.class);
    }

    @Test
    void rejectsIssueBeyondStock() {
        InventoryItem i = item("0");
        i.receive("B", null, today, null, new BigDecimal("5"), null, null);
        assertThatThrownBy(() -> i.issueFefo(new BigDecimal("6"), today)).isInstanceOf(ApiException.class);
    }

    @Test
    void computesStatusByPriority() {
        InventoryItem low = item("50");
        low.receive("B", null, today, today.plusMonths(6), new BigDecimal("30"), null, null);
        assertThat(low.status(today, 30)).isEqualTo(StockStatus.LOW_STOCK);

        InventoryItem expiring = item("0");
        expiring.receive("B", null, today, today.plusDays(5), new BigDecimal("100"), null, null);
        assertThat(expiring.status(today, 30)).isEqualTo(StockStatus.EXPIRING_SOON);

        InventoryItem expired = item("0");
        expired.receive("B", null, today.minusMonths(2), today.minusDays(1), new BigDecimal("100"), null, null);
        assertThat(expired.status(today, 30)).isEqualTo(StockStatus.EXPIRED);

        InventoryItem out = item("0");
        assertThat(out.status(today, 30)).isEqualTo(StockStatus.OUT_OF_STOCK);
    }
}
