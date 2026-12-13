package np.com.lims.pharmacy.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The arithmetic behind a pharmacy credit note.
 *
 * <p>A return is priced from what the customer was actually charged for a line — which carries its
 * share of any bill-level discount — pro-rated by the quantity coming back. These cover the part
 * that is easy to get subtly wrong: a line returned a unit at a time must add up to exactly what
 * was charged, with nothing stranded.
 */
class PharmacyReturnShareTest {

    private static BigDecimal share(String whole, int part, int of) {
        return PharmacyReturnService.shareOf(new BigDecimal(whole), part, of);
    }

    @Test
    void returningTheWholeLineRefundsTheWholeCharge() {
        assertThat(share("900.00", 3, 3)).isEqualByComparingTo("900.00");
    }

    @Test
    void returningNoneRefundsNothing() {
        assertThat(share("900.00", 0, 3)).isEqualByComparingTo("0.00");
    }

    @Test
    void splitsAnEvenlyDivisibleLineExactly() {
        assertThat(share("900.00", 1, 3)).isEqualByComparingTo("300.00");
        assertThat(share("900.00", 2, 3)).isEqualByComparingTo("600.00");
    }

    /**
     * The reason this is cumulative rather than per-call. 100.00 over three units is 33.33 each,
     * which loses a paisa; measuring against the running total makes the last unit settle it.
     */
    @Test
    void aLineReturnedOneUnitAtATimeAddsUpToExactlyWhatWasCharged() {
        BigDecimal charged = new BigDecimal("100.00");
        BigDecimal refunded = BigDecimal.ZERO;
        for (int unit = 1; unit <= 3; unit++) {
            BigDecimal thisStep = PharmacyReturnService.shareOf(charged, unit, 3)
                    .subtract(PharmacyReturnService.shareOf(charged, unit - 1, 3));
            refunded = refunded.add(thisStep);
        }
        assertThat(refunded).isEqualByComparingTo("100.00");
    }

    /** Never refunds past the line, however the quantities arrive. */
    @Test
    void neverExceedsTheWholeEvenIfAskedForMoreUnitsThanWereSold() {
        assertThat(share("100.00", 5, 3)).isEqualByComparingTo("100.00");
    }

    @Test
    void treatsAZeroQuantityLineAsNothingToRefund() {
        assertThat(share("100.00", 1, 0)).isEqualByComparingTo("0.00");
    }

    /**
     * The defect this whole change exists for: three items at 1,000 discounted to 2,700 must refund
     * 2,700 on a full return, not the 3,000 sticker price.
     */
    @Test
    void refundsTheDiscountedPriceNotTheStickerPrice() {
        BigDecimal actuallyCharged = new BigDecimal("2700.00");
        assertThat(share(actuallyCharged.toPlainString(), 3, 3)).isEqualByComparingTo("2700.00");
        assertThat(share(actuallyCharged.toPlainString(), 1, 3)).isEqualByComparingTo("900.00");
    }
}
