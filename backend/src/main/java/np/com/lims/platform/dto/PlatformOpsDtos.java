package np.com.lims.platform.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Platform-operator telemetry, cross-tenant operational pulse, and global audit search DTOs.
 */
public final class PlatformOpsDtos {

    private PlatformOpsDtos() {
    }

    public record DiskTelemetry(
            String path,
            BigDecimal totalGb,
            BigDecimal usedGb,
            BigDecimal freeGb,
            int usedPercent,
            String status // OK, WARNING, CRITICAL
    ) {
    }

    public record RuntimeTelemetry(
            long jvmHeapUsedMb,
            long jvmHeapMaxMb,
            int jvmHeapUsagePercent,
            int availableProcessors,
            long uptimeSeconds,
            String javaVersion,
            List<String> activeProfiles
    ) {
    }

    public record TableSizeRow(
            String tableName,
            long rowCount,
            BigDecimal dataMb,
            BigDecimal indexMb,
            BigDecimal totalMb
    ) {
    }

    public record DatabaseTelemetry(
            String databaseVersion,
            BigDecimal totalDatabaseMb,
            int activeConnections,
            Integer hikariActive,
            Integer hikariIdle,
            Integer hikariMax,
            List<TableSizeRow> largestTables
    ) {
    }

    public record AnalyzerPulse(
            Long id,
            Long organizationId,
            String organizationName,
            String code,
            String name,
            String protocol,
            Instant lastSeenAt,
            boolean online
    ) {
    }

    public record IrdPlatformHealth(
            long submittedCount,
            long pendingCount,
            long failedCount,
            long creditNoteNeededCount,
            long creditNoteFailedCount
    ) {
    }

    public record BackupRunSummary(
            Long id,
            Instant startedAt,
            Instant finishedAt,
            String status,
            Long sizeBytes,
            String triggeredBy,
            String errorMessage
    ) {
    }

    public record CrossTenantAuditItem(
            Long id,
            Long organizationId,
            String organizationName,
            String actor,
            String module,
            String action,
            String entityType,
            String entityId,
            String summary,
            String ipAddress,
            Instant createdAt
    ) {
    }

    public record SystemHealthResponse(
            Instant capturedAt,
            RuntimeTelemetry runtime,
            List<DiskTelemetry> disks,
            DatabaseTelemetry database,
            Map<String, Long> organizationsByType,
            List<AnalyzerPulse> analyzers,
            IrdPlatformHealth irdHealth,
            List<BackupRunSummary> recentBackups,
            List<CrossTenantAuditItem> recentSecurityEvents
    ) {
    }
}
