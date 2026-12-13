package np.com.lims.billing;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Per-day collections must come out as payments taken less refunds approved, never from the
 * {@code reversed} flag on a payment. A partial refund marks its WHOLE payment reversed, so
 * filtering on that flag dropped a 900 cheque from the day's figure because 200 of it came back.
 */
class InvoiceRevenueMergeTest {

    // NOTE the List.<Object[]>of(...) witnesses at every call site below: a bare List.of(row(..))
    // picks the varargs overload and spreads the array into a List<Object> instead of wrapping it.
    private static Object[] row(String day, String amount) {
        return new Object[] { day, new BigDecimal(amount) };
    }

    private static Map<String, BigDecimal> merged(List<Object[]> payments, List<Object[]> refunds) {
        return InvoiceRepository.mergeDailyRevenue(payments, refunds).stream()
                .collect(Collectors.toMap(r -> (String) r[0], r -> (BigDecimal) r[1]));
    }

    @Test
    void keepsTheRestOfAPaymentWhenPartOfItIsRefunded() {
        var out = merged(List.<Object[]>of(row("2026-12-12", "900.00")), List.<Object[]>of(row("2026-12-12", "200.00")));
        assertThat(out).containsEntry("2026-12-12", new BigDecimal("700.00"));
    }

    @Test
    void leavesADayWithNoRefundsAlone() {
        var out = merged(List.<Object[]>of(row("2026-12-12", "900.00")), List.<Object[]>of());
        assertThat(out).containsEntry("2026-12-12", new BigDecimal("900.00"));
    }

    /** Refunds land on the day they were decided, not the day the money came in. */
    @Test
    void subtractsARefundOnItsOwnDayNotThePaymentsDay() {
        var out = merged(List.<Object[]>of(row("2026-12-10", "900.00")), List.<Object[]>of(row("2026-12-12", "200.00")));
        assertThat(out).containsEntry("2026-12-10", new BigDecimal("900.00"));
        assertThat(out).containsEntry("2026-12-12", new BigDecimal("-200.00"));
    }

    @Test
    void reportsADayThatRefundedMoreThanItTookAsNegative() {
        var out = merged(List.<Object[]>of(row("2026-12-12", "100.00")), List.<Object[]>of(row("2026-12-12", "250.00")));
        assertThat(out).containsEntry("2026-12-12", new BigDecimal("-150.00"));
    }

    @Test
    void addsUpSeveralRowsForTheSameDay() {
        var out = merged(List.<Object[]>of(row("2026-12-12", "100.00"), row("2026-12-12", "50.00")),
                List.<Object[]>of(row("2026-12-12", "25.00")));
        assertThat(out).containsEntry("2026-12-12", new BigDecimal("125.00"));
    }

    @Test
    void treatsAMissingSumAsZero() {
        assertThat(InvoiceRepository.toAmount(null)).isEqualByComparingTo("0");
    }
}
