package np.com.lims.report;

/**
 * Domain event published synchronously inside {@link ReportService#release} when a diagnostic
 * report is signed and released. Listeners (such as the B2B Partner Portal auto-publisher) run
 * within the same database transaction.
 */
public record ReportReleasedEvent(
        Long reportId,
        Long orderId,
        String reportNumber,
        String verificationToken
) {}
