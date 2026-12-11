package np.com.lims.pathologyops.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Bucket boundaries for the client receivables ageing report.
 *
 * <p>Worth pinning precisely: an off-by-one here silently moves money between "current" and
 * "overdue" on the report a lab chases payment from, and nothing else would catch it.
 */
class ClientAgeingBucketTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 11);

    @Test
    void anInvoiceDueTodayIsNotYetOverdue() {
        assertThat(ClientLedgerService.overdueDaysFor(TODAY, TODAY)).isZero();
        assertThat(ClientLedgerService.bucketFor(0)).isZero();
    }

    @Test
    void anInvoiceDueInTheFutureCountsAsZeroDaysRatherThanNegative() {
        assertThat(ClientLedgerService.overdueDaysFor(TODAY.plusDays(15), TODAY)).isZero();
    }

    @Test
    void overdueDaysAreCountedFromTheDueDate() {
        assertThat(ClientLedgerService.overdueDaysFor(TODAY.minusDays(45), TODAY)).isEqualTo(45);
    }

    @Test
    void anInvoiceWithNoDueDateIsTreatedAsNotOverdue() {
        assertThat(ClientLedgerService.overdueDaysFor(null, TODAY)).isZero();
    }

    @Test
    void oneDayLateFallsInTheFirstOverdueBucket() {
        assertThat(ClientLedgerService.bucketFor(1)).isEqualTo(1);
    }

    @Test
    void bucketBoundariesAreInclusiveOfTheirUpperDay() {
        assertThat(ClientLedgerService.bucketFor(30)).isEqualTo(1);
        assertThat(ClientLedgerService.bucketFor(60)).isEqualTo(2);
        assertThat(ClientLedgerService.bucketFor(90)).isEqualTo(3);
    }

    @Test
    void theDayAfterEachBoundaryMovesToTheNextBucket() {
        assertThat(ClientLedgerService.bucketFor(31)).isEqualTo(2);
        assertThat(ClientLedgerService.bucketFor(61)).isEqualTo(3);
        assertThat(ClientLedgerService.bucketFor(91)).isEqualTo(4);
    }

    @Test
    void veryOldDebtStaysInTheOldestBucket() {
        assertThat(ClientLedgerService.bucketFor(5000)).isEqualTo(4);
    }
}
