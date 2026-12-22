package np.com.lims.platform;

import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import np.com.lims.backup.BackupRunRepository;
import np.com.lims.common.api.PageResponse;
import np.com.lims.platform.dto.PlatformOpsDtos.*;
import np.com.lims.platform.entity.Organization;
import org.springframework.core.env.Environment;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.io.File;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryUsage;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Platform-wide infrastructure telemetry, cross-tenant operational pulse (LIS bridges, IRD sync,
 * backups), and global security audit explorer.
 *
 * <p>Deliberately uses native SQL for cross-tenant summaries because operational entities carry
 * the per-tenant Hibernate {@code tenantFilter}; only {@code PERM_PLATFORM_MANAGE} endpoints
 * invoke this service.
 */
@Service
@Transactional(readOnly = true)
public class PlatformOpsService {

    private static final BigDecimal BYTES_PER_GB = BigDecimal.valueOf(1024L * 1024L * 1024L);
    private static final long ANALYZER_ONLINE_MINUTES = 15L;

    private final EntityManager entityManager;
    private final DataSource dataSource;
    private final Environment environment;
    private final OrganizationRepository organizationRepository;
    private final BackupRunRepository backupRunRepository;

    public PlatformOpsService(EntityManager entityManager,
                              DataSource dataSource,
                              Environment environment,
                              OrganizationRepository organizationRepository,
                              BackupRunRepository backupRunRepository) {
        this.entityManager = entityManager;
        this.dataSource = dataSource;
        this.environment = environment;
        this.organizationRepository = organizationRepository;
        this.backupRunRepository = backupRunRepository;
    }

    public SystemHealthResponse systemHealth() {
        Map<Long, String> orgNames = loadOrgNames();
        return new SystemHealthResponse(
                Instant.now(),
                runtimeTelemetry(),
                diskTelemetry(),
                databaseTelemetry(),
                organizationsByType(),
                analyzerPulse(orgNames),
                irdHealth(),
                recentBackups(),
                recentSecurityEvents(orgNames)
        );
    }

    @SuppressWarnings("unchecked")
    public PageResponse<CrossTenantAuditItem> searchGlobalAudit(
            Long organizationId,
            String module,
            String action,
            String query,
            Pageable pageable) {
        Map<Long, String> orgNames = loadOrgNames();
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        Map<String, Object> params = new LinkedHashMap<>();

        if (organizationId != null) {
            where.append(" AND a.organization_id = :orgId ");
            params.put("orgId", organizationId);
        }
        if (module != null && !module.isBlank()) {
            where.append(" AND UPPER(a.module) = UPPER(:mod) ");
            params.put("mod", module.trim());
        }
        if (action != null && !action.isBlank()) {
            where.append(" AND UPPER(a.action) LIKE UPPER(:act) ");
            params.put("act", "%" + action.trim() + "%");
        }
        if (query != null && !query.isBlank()) {
            where.append(" AND (LOWER(a.actor) LIKE LOWER(:q) OR LOWER(COALESCE(a.summary, '')) LIKE LOWER(:q) OR LOWER(COALESCE(a.entity_id, '')) LIKE LOWER(:q)) ");
            params.put("q", "%" + query.trim() + "%");
        }

        Query countQ = entityManager.createNativeQuery("SELECT COUNT(*) FROM audit_log a" + where);
        params.forEach(countQ::setParameter);
        long total = ((Number) countQ.getSingleResult()).longValue();

        int size = Math.min(Math.max(pageable.getPageSize(), 1), 100);
        int page = Math.max(pageable.getPageNumber(), 0);
        Query dataQ = entityManager.createNativeQuery(
                "SELECT a.id, a.organization_id, a.actor, a.module, a.action, a.entity_type, a.entity_id, a.summary, a.ip_address, a.created_at " +
                        "FROM audit_log a" + where + " ORDER BY a.id DESC LIMIT :lim OFFSET :off");
        params.forEach(dataQ::setParameter);
        dataQ.setParameter("lim", size);
        dataQ.setParameter("off", page * size);

        List<Object[]> rows = dataQ.getResultList();
        List<CrossTenantAuditItem> items = rows.stream()
                .map(r -> mapAuditRow(r, orgNames))
                .toList();

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PageResponse<>(items, page, size, total, totalPages, page == 0, page + 1 >= totalPages);
    }

    private RuntimeTelemetry runtimeTelemetry() {
        MemoryUsage heap = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
        long usedMb = heap.getUsed() / (1024 * 1024);
        long maxBytes = heap.getMax() > 0 ? heap.getMax() : Runtime.getRuntime().maxMemory();
        long maxMb = Math.max(1L, maxBytes / (1024 * 1024));
        int pct = (int) Math.min(100, Math.round((usedMb * 100.0) / maxMb));
        long uptimeSec = ManagementFactory.getRuntimeMXBean().getUptime() / 1000L;
        List<String> profiles = Arrays.asList(environment.getActiveProfiles());
        return new RuntimeTelemetry(
                usedMb,
                maxMb,
                pct,
                Runtime.getRuntime().availableProcessors(),
                uptimeSec,
                System.getProperty("java.version", "unknown"),
                profiles
        );
    }

    private List<DiskTelemetry> diskTelemetry() {
        List<DiskTelemetry> out = new ArrayList<>();
        File root = new File("/");
        if (!root.exists() || root.getTotalSpace() == 0) {
            root = new File(".").getAbsoluteFile();
        }
        addDiskIfPresent(out, root, root.getPath());
        File backups = new File("/backups");
        if (backups.exists() && backups.getTotalSpace() > 0 && backups.getTotalSpace() != root.getTotalSpace()) {
            addDiskIfPresent(out, backups, "/backups");
        }
        return out;
    }

    private static void addDiskIfPresent(List<DiskTelemetry> list, File path, String label) {
        long total = path.getTotalSpace();
        if (total <= 0) return;
        long free = path.getUsableSpace();
        long used = Math.max(0L, total - free);
        int pct = (int) Math.min(100, Math.round((used * 100.0) / total));
        String status = pct >= 90 ? "CRITICAL" : (pct >= 80 ? "WARNING" : "OK");
        list.add(new DiskTelemetry(
                label,
                toGb(total),
                toGb(used),
                toGb(free),
                pct,
                status
        ));
    }

    @SuppressWarnings("unchecked")
    private DatabaseTelemetry databaseTelemetry() {
        String dbVersion = "unknown";
        int activeConnections = 0;
        BigDecimal totalDbMb = BigDecimal.ZERO;
        List<TableSizeRow> largestTables = new ArrayList<>();

        try {
            Object v = entityManager.createNativeQuery("SELECT VERSION()").getSingleResult();
            if (v != null) dbVersion = v.toString();
        } catch (RuntimeException ignored) {
        }

        try {
            List<Object[]> statusRows = entityManager
                    .createNativeQuery("SHOW STATUS LIKE 'Threads_connected'")
                    .getResultList();
            if (!statusRows.isEmpty() && statusRows.get(0).length >= 2) {
                activeConnections = Integer.parseInt(String.valueOf(statusRows.get(0)[1]));
            }
        } catch (RuntimeException ignored) {
        }

        try {
            Object sumObj = entityManager.createNativeQuery(
                    "SELECT COALESCE(ROUND(SUM(DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2), 0) " +
                            "FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()")
                    .getSingleResult();
            if (sumObj != null) totalDbMb = new BigDecimal(sumObj.toString());

            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT TABLE_NAME, COALESCE(TABLE_ROWS, 0), " +
                            "COALESCE(ROUND(DATA_LENGTH / 1024 / 1024, 2), 0), " +
                            "COALESCE(ROUND(INDEX_LENGTH / 1024 / 1024, 2), 0), " +
                            "COALESCE(ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2), 0) " +
                            "FROM information_schema.TABLES " +
                            "WHERE TABLE_SCHEMA = DATABASE() " +
                            "ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC LIMIT 12")
                    .getResultList();
            for (Object[] r : rows) {
                largestTables.add(new TableSizeRow(
                        String.valueOf(r[0]),
                        ((Number) r[1]).longValue(),
                        new BigDecimal(r[2].toString()),
                        new BigDecimal(r[3].toString()),
                        new BigDecimal(r[4].toString())
                ));
            }
        } catch (RuntimeException ignored) {
        }

        Integer hikariActive = null;
        Integer hikariIdle = null;
        Integer hikariMax = null;
        if (dataSource instanceof HikariDataSource hds) {
            hikariMax = hds.getMaximumPoolSize();
            HikariPoolMXBean mx = hds.getHikariPoolMXBean();
            if (mx != null) {
                hikariActive = mx.getActiveConnections();
                hikariIdle = mx.getIdleConnections();
            }
        }

        return new DatabaseTelemetry(dbVersion, totalDbMb, activeConnections, hikariActive, hikariIdle, hikariMax, largestTables);
    }

    private Map<String, Long> organizationsByType() {
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Organization o : organizationRepository.findAll()) {
            String key = o.getOrganizationType() != null ? o.getOrganizationType().name() : "PATHOLOGY_LAB";
            counts.merge(key, 1L, Long::sum);
        }
        return counts;
    }

    @SuppressWarnings("unchecked")
    private List<AnalyzerPulse> analyzerPulse(Map<Long, String> orgNames) {
        List<AnalyzerPulse> list = new ArrayList<>();
        Instant cutoff = Instant.now().minus(ANALYZER_ONLINE_MINUTES, ChronoUnit.MINUTES);
        try {
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT id, organization_id, code, name, protocol, last_seen_at " +
                            "FROM lab_analyzer WHERE active = 1 ORDER BY last_seen_at DESC, id ASC")
                    .getResultList();
            for (Object[] r : rows) {
                Long id = ((Number) r[0]).longValue();
                Long orgId = ((Number) r[1]).longValue();
                Instant lastSeen = toInstant(r[5]);
                boolean online = lastSeen != null && !lastSeen.isBefore(cutoff);
                list.add(new AnalyzerPulse(
                        id,
                        orgId,
                        orgNames.getOrDefault(orgId, "Org #" + orgId),
                        String.valueOf(r[2]),
                        String.valueOf(r[3]),
                        String.valueOf(r[4]),
                        lastSeen,
                        online
                ));
            }
        } catch (RuntimeException ignored) {
        }
        return list;
    }

    private IrdPlatformHealth irdHealth() {
        long submitted = 0;
        long pending = 0;
        long failed = 0;
        long cnNeeded = 0;
        long cnFailed = 0;
        try {
            Object[] r = (Object[]) entityManager.createNativeQuery(
                    "SELECT " +
                            "COALESCE(SUM(CASE WHEN status IN ('SUBMITTED', 'MANUAL_RECORDED') THEN 1 ELSE 0 END), 0), " +
                            "COALESCE(SUM(CASE WHEN status IN ('NOT_SUBMITTED', 'PENDING') THEN 1 ELSE 0 END), 0), " +
                            "COALESCE(SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END), 0), " +
                            "COALESCE(SUM(CASE WHEN credit_note_status = 'NEEDED' THEN 1 ELSE 0 END), 0), " +
                            "COALESCE(SUM(CASE WHEN credit_note_status = 'FAILED' THEN 1 ELSE 0 END), 0) " +
                            "FROM ird_submission")
                    .getSingleResult();
            if (r != null) {
                submitted = ((Number) r[0]).longValue();
                pending = ((Number) r[1]).longValue();
                failed = ((Number) r[2]).longValue();
                cnNeeded = ((Number) r[3]).longValue();
                cnFailed = ((Number) r[4]).longValue();
            }
        } catch (RuntimeException ignored) {
        }
        return new IrdPlatformHealth(submitted, pending, failed, cnNeeded, cnFailed);
    }

    private List<BackupRunSummary> recentBackups() {
        return backupRunRepository
                .findAll(PageRequest.of(0, 8, Sort.by(Sort.Direction.DESC, "startedAt")))
                .getContent()
                .stream()
                .map(b -> new BackupRunSummary(
                        b.getId(),
                        b.getStartedAt(),
                        b.getCompletedAt(),
                        b.getStatus().name(),
                        b.getFileSizeBytes(),
                        b.getTriggeredBy(),
                        b.getErrorMessage()
                ))
                .toList();
    }

    @SuppressWarnings("unchecked")
    private List<CrossTenantAuditItem> recentSecurityEvents(Map<Long, String> orgNames) {
        try {
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT id, organization_id, actor, module, action, entity_type, entity_id, summary, ip_address, created_at " +
                            "FROM audit_log " +
                            "WHERE module IN ('PLATFORM', 'BACKUP', 'RBAC', 'AUTH', 'USER') " +
                            "   OR action LIKE 'ROLE_%' OR action LIKE 'ORGANIZATION_%' OR action LIKE 'MODULE_%' " +
                            "ORDER BY id DESC LIMIT 20")
                    .getResultList();
            return rows.stream().map(r -> mapAuditRow(r, orgNames)).toList();
        } catch (RuntimeException ignored) {
            return List.of();
        }
    }

    private Map<Long, String> loadOrgNames() {
        Map<Long, String> map = new LinkedHashMap<>();
        for (Organization o : organizationRepository.findAll()) {
            map.put(o.getId(), o.getName());
        }
        return map;
    }

    private static CrossTenantAuditItem mapAuditRow(Object[] r, Map<Long, String> orgNames) {
        Long orgId = r[1] != null ? ((Number) r[1]).longValue() : null;
        return new CrossTenantAuditItem(
                ((Number) r[0]).longValue(),
                orgId,
                orgId != null ? orgNames.getOrDefault(orgId, "Org #" + orgId) : "Platform",
                r[2] != null ? String.valueOf(r[2]) : "system",
                r[3] != null ? String.valueOf(r[3]) : "",
                r[4] != null ? String.valueOf(r[4]) : "",
                r[5] != null ? String.valueOf(r[5]) : null,
                r[6] != null ? String.valueOf(r[6]) : null,
                r[7] != null ? String.valueOf(r[7]) : null,
                r[8] != null ? String.valueOf(r[8]) : null,
                toInstant(r[9])
        );
    }

    private static Instant toInstant(Object value) {
        if (value == null) return null;
        if (value instanceof Instant i) return i;
        if (value instanceof Timestamp ts) return ts.toInstant();
        if (value instanceof java.time.LocalDateTime ldt) return ldt.toInstant(java.time.ZoneOffset.UTC);
        return null;
    }

    private static BigDecimal toGb(long bytes) {
        return BigDecimal.valueOf(bytes).divide(BYTES_PER_GB, 2, RoundingMode.HALF_UP);
    }
}
