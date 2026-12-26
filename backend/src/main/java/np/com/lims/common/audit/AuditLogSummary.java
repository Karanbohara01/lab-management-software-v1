package np.com.lims.common.audit;

import java.time.Instant;

/**
 * Lightweight list projection of {@link AuditLog} that omits the {@code before_state} and
 * {@code after_state} JSON blobs so paginated/filtered audit queries never load large JSON
 * payloads into MySQL's sort buffer.
 */
public record AuditLogSummary(
        Long id,
        String actor,
        String action,
        String module,
        String entityType,
        String entityId,
        String summary,
        String ipAddress,
        Instant createdAt) {
}
