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

    // ===== SaaS Revenue Intelligence =====

    public record RevenueByTypeRow(
            String organizationType,
            long clinicCount,
            long payingCount,
            BigDecimal mrr
    ) {
    }

    public record OverdueAgingSummary(
            long overdueInvoiceCount,
            BigDecimal totalOverdueAmount,
            BigDecimal bucket0To30,
            BigDecimal bucket31To60,
            BigDecimal bucket61Plus
    ) {
    }

    public record RevenueIntelligenceResponse(
            BigDecimal mrr,
            BigDecimal arr,
            BigDecimal arpu,
            long totalClinics,
            long activePayingClinics,
            long trialClinics,
            int trialToPaidRatePercent,
            List<RevenueByTypeRow> revenueByType,
            OverdueAgingSummary overdueAging
    ) {
    }

    // ===== Tenant Health Profile, Quotas, Onboarding & Users =====

    public record OnboardingCheckItem(
            String key,
            String label,
            boolean completed,
            String detail
    ) {
    }

    public record TenantUserRow(
            Long id,
            String username,
            String fullName,
            String email,
            boolean active,
            List<String> roles
    ) {
    }

    public record TenantHealthProfile(
            Long organizationId,
            String organizationName,
            long activeUsers,
            Integer maxUsers,
            long activeBranches,
            Integer maxBranches,
            long totalPatients,
            long ordersLast30Days,
            long totalInvoices,
            int onboardingCompleted,
            int onboardingTotal,
            List<OnboardingCheckItem> onboardingChecklist,
            List<TenantUserRow> users
    ) {
    }

    // ===== Read-only Support Impersonation =====

    public record SupportSessionRequest(
            @jakarta.validation.constraints.NotBlank
            @jakarta.validation.constraints.Size(max = 300)
            String reason
    ) {
    }

    public record SupportSessionResponse(
            String accessToken,
            long expiresInSeconds,
            Long organizationId,
            String organizationName,
            Long actingAsUserId,
            String actingAsUsername,
            String impersonatedBy,
            boolean readOnly
    ) {
    }
}
