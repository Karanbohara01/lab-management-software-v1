package np.com.lims.platform;

import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import np.com.lims.auth.RefreshTokenDenylist;
import np.com.lims.backup.BackupRunRepository;
import np.com.lims.common.api.PageResponse;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.platform.dto.PlatformOpsDtos.*;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationStatus;
import np.com.lims.platform.entity.Subscription;
import np.com.lims.security.JwtService;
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
    private final SubscriptionRepository subscriptionRepository;
    private final BackupRunRepository backupRunRepository;
    private final RefreshTokenDenylist refreshTokenDenylist;
    private final JwtService jwtService;
    private final AuditService auditService;

    public PlatformOpsService(EntityManager entityManager,
                              DataSource dataSource,
                              Environment environment,
                              OrganizationRepository organizationRepository,
                              SubscriptionRepository subscriptionRepository,
                              BackupRunRepository backupRunRepository,
                              RefreshTokenDenylist refreshTokenDenylist,
                              JwtService jwtService,
                              AuditService auditService) {
        this.entityManager = entityManager;
        this.dataSource = dataSource;
        this.environment = environment;
        this.organizationRepository = organizationRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.backupRunRepository = backupRunRepository;
        this.refreshTokenDenylist = refreshTokenDenylist;
        this.jwtService = jwtService;
        this.auditService = auditService;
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

    // ===== SaaS Revenue Intelligence =====

    @SuppressWarnings("unchecked")
    public RevenueIntelligenceResponse revenueIntelligence() {
        List<Organization> allOrgs = organizationRepository.findAll();
        BigDecimal totalMrr = BigDecimal.ZERO;
        long activePaying = 0;
        long trialCount = 0;
        Map<String, long[]> typeCounts = new LinkedHashMap<>();
        Map<String, BigDecimal> typeMrr = new LinkedHashMap<>();

        for (Organization o : allOrgs) {
            String typeKey = o.getOrganizationType() != null ? o.getOrganizationType().name() : "PATHOLOGY_LAB";
            typeCounts.computeIfAbsent(typeKey, k -> new long[2])[0]++;
            typeMrr.putIfAbsent(typeKey, BigDecimal.ZERO);

            if (o.getStatus() == OrganizationStatus.TRIAL) {
                trialCount++;
            }
            Subscription sub = subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(o.getId()).orElse(null);
            if (sub != null && sub.getStatus().isBillable() && sub.getPlan() != null) {
                BigDecimal price = sub.getPlan().getPriceMonthly() != null ? sub.getPlan().getPriceMonthly() : BigDecimal.ZERO;
                totalMrr = totalMrr.add(price);
                activePaying++;
                typeCounts.get(typeKey)[1]++;
                typeMrr.merge(typeKey, price, BigDecimal::add);
            }
        }

        BigDecimal arr = totalMrr.multiply(BigDecimal.valueOf(12));
        BigDecimal arpu = activePaying > 0
                ? totalMrr.divide(BigDecimal.valueOf(activePaying), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        long conversionDenom = activePaying + trialCount;
        int trialToPaid = conversionDenom > 0
                ? (int) Math.round((activePaying * 100.0) / conversionDenom)
                : 0;

        List<RevenueByTypeRow> byType = new ArrayList<>();
        for (Map.Entry<String, long[]> entry : typeCounts.entrySet()) {
            byType.add(new RevenueByTypeRow(
                    entry.getKey(),
                    entry.getValue()[0],
                    entry.getValue()[1],
                    typeMrr.getOrDefault(entry.getKey(), BigDecimal.ZERO)
            ));
        }

        // Overdue subscription invoice aging
        long overdueCount = 0;
        BigDecimal overdueTotal = BigDecimal.ZERO;
        BigDecimal b0_30 = BigDecimal.ZERO;
        BigDecimal b31_60 = BigDecimal.ZERO;
        BigDecimal b61Plus = BigDecimal.ZERO;
        try {
            Instant now = Instant.now();
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT total_amount, due_at FROM subscription_invoice " +
                            "WHERE status IN ('PENDING', 'OVERDUE') AND due_at < :now")
                    .setParameter("now", Timestamp.from(now))
                    .getResultList();
            for (Object[] r : rows) {
                BigDecimal amt = r[0] != null ? new BigDecimal(r[0].toString()) : BigDecimal.ZERO;
                Instant due = toInstant(r[1]);
                long daysOverdue = due != null ? ChronoUnit.DAYS.between(due, now) : 0;
                overdueCount++;
                overdueTotal = overdueTotal.add(amt);
                if (daysOverdue <= 30) {
                    b0_30 = b0_30.add(amt);
                } else if (daysOverdue <= 60) {
                    b31_60 = b31_60.add(amt);
                } else {
                    b61Plus = b61Plus.add(amt);
                }
            }
        } catch (RuntimeException ignored) {
        }

        return new RevenueIntelligenceResponse(
                totalMrr,
                arr,
                arpu,
                allOrgs.size(),
                activePaying,
                trialCount,
                trialToPaid,
                byType,
                new OverdueAgingSummary(overdueCount, overdueTotal, b0_30, b31_60, b61Plus)
        );
    }

    // ===== Tenant Health Profile, Onboarding & Users =====

    @SuppressWarnings("unchecked")
    public TenantHealthProfile tenantHealthProfile(Long organizationId) {
        Organization org = organizationRepository.findById(organizationId)
                .orElseThrow(() -> ApiException.notFound("Organization", organizationId));
        Subscription current = subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(organizationId).orElse(null);
        Integer maxUsers = current != null && current.getPlan() != null ? current.getPlan().getMaxUsers() : null;
        Integer maxBranches = current != null && current.getPlan() != null ? current.getPlan().getMaxBranches() : null;

        long activeUsers = scalarLong("SELECT COUNT(*) FROM app_user WHERE organization_id = :id AND active = 1", organizationId);
        long activeBranches = scalarLong("SELECT COUNT(*) FROM branch WHERE organization_id = :id AND active = 1", organizationId);
        long totalPatients = scalarLong("SELECT COUNT(*) FROM patient WHERE organization_id = :id", organizationId);
        long totalInvoices = scalarLong("SELECT COUNT(*) FROM invoice WHERE organization_id = :id AND status <> 'CANCELLED'", organizationId);
        long ordersLast30d = 0;
        try {
            Object v = entityManager.createNativeQuery(
                            "SELECT COUNT(*) FROM lab_order WHERE organization_id = :id AND ordered_at >= :since")
                    .setParameter("id", organizationId)
                    .setParameter("since", Timestamp.from(Instant.now().minus(30, ChronoUnit.DAYS)))
                    .getSingleResult();
            if (v != null) ordersLast30d = ((Number) v).longValue();
        } catch (RuntimeException ignored) {
        }

        long activeTests = scalarLong("SELECT COUNT(*) FROM lab_test WHERE organization_id = :id AND active = 1", organizationId);
        long totalClinicalActivity = scalarLong("SELECT COUNT(*) FROM lab_order WHERE organization_id = :id", organizationId)
                + scalarLong("SELECT COUNT(*) FROM opd_visit WHERE organization_id = :id", organizationId)
                + scalarLong("SELECT COUNT(*) FROM ipd_admission WHERE organization_id = :id", organizationId);
        long profileConfigured = scalarLong(
                "SELECT COUNT(*) FROM laboratory_profile WHERE organization_id = :id AND (phone IS NOT NULL AND phone <> '' OR address IS NOT NULL AND address <> '')",
                organizationId);
        long integrationsConfigured = scalarLong("SELECT COUNT(*) FROM ird_credentials WHERE organization_id = :id AND ird_enabled = 1", organizationId)
                + scalarLong("SELECT COUNT(*) FROM payment_credentials WHERE organization_id = :id AND (esewa_enabled = 1 OR khalti_enabled = 1)", organizationId)
                + scalarLong("SELECT COUNT(*) FROM sms_credentials WHERE organization_id = :id AND sms_enabled = 1", organizationId)
                + scalarLong("SELECT COUNT(*) FROM lab_analyzer WHERE organization_id = :id AND active = 1", organizationId);

        List<OnboardingCheckItem> checklist = List.of(
                new OnboardingCheckItem("profile", "Clinic profile & contact configured", profileConfigured > 0,
                        profileConfigured > 0 ? "Letterhead & contact details saved" : "Pending profile setup"),
                new OnboardingCheckItem("catalog", "Active test / service catalogue", activeTests > 0,
                        activeTests + " active test(s)"),
                new OnboardingCheckItem("team", "Staff accounts provisioned", activeUsers >= 2,
                        activeUsers + " active user(s)"),
                new OnboardingCheckItem("activity", "First clinical order or visit recorded", totalClinicalActivity > 0,
                        totalClinicalActivity + " total episode(s)/order(s)"),
                new OnboardingCheckItem("integrations", "IRD / Payment / SMS / LIS integration enabled", integrationsConfigured > 0,
                        integrationsConfigured > 0 ? integrationsConfigured + " integration(s) active" : "None configured yet")
        );
        int completed = (int) checklist.stream().filter(OnboardingCheckItem::completed).count();

        // Tenant users & roles (cross-tenant native query)
        Map<Long, TenantUserRow> userMap = new LinkedHashMap<>();
        try {
            List<Object[]> uRows = entityManager.createNativeQuery(
                    "SELECT u.id, u.username, u.full_name, u.email, u.active, r.name " +
                            "FROM app_user u " +
                            "LEFT JOIN user_role ur ON ur.user_id = u.id " +
                            "LEFT JOIN role r ON r.id = ur.role_id " +
                            "WHERE u.organization_id = :id ORDER BY u.active DESC, u.id ASC")
                    .setParameter("id", organizationId)
                    .getResultList();
            for (Object[] r : uRows) {
                Long uid = ((Number) r[0]).longValue();
                String roleName = r[5] != null ? String.valueOf(r[5]) : null;
                TenantUserRow existing = userMap.get(uid);
                if (existing == null) {
                    List<String> roles = new ArrayList<>();
                    if (roleName != null) roles.add(roleName);
                    userMap.put(uid, new TenantUserRow(
                            uid,
                            String.valueOf(r[1]),
                            r[2] != null ? String.valueOf(r[2]) : "",
                            r[3] != null ? String.valueOf(r[3]) : null,
                            Boolean.TRUE.equals(r[4]) || (r[4] instanceof Number n && n.intValue() == 1),
                            roles
                    ));
                } else if (roleName != null && !existing.roles().contains(roleName)) {
                    existing.roles().add(roleName);
                }
            }
        } catch (RuntimeException ignored) {
        }

        return new TenantHealthProfile(
                org.getId(),
                org.getName(),
                activeUsers,
                maxUsers,
                activeBranches,
                maxBranches,
                totalPatients,
                ordersLast30d,
                totalInvoices,
                completed,
                checklist.size(),
                checklist,
                new ArrayList<>(userMap.values())
        );
    }

    @Transactional
    public void revokeTenantUserSessions(Long organizationId, Long userId) {
        Organization org = organizationRepository.findById(organizationId)
                .orElseThrow(() -> ApiException.notFound("Organization", organizationId));
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                        "SELECT id, username FROM app_user WHERE id = :uid AND organization_id = :oid")
                .setParameter("uid", userId)
                .setParameter("oid", organizationId)
                .getResultList();
        if (rows.isEmpty()) {
            throw ApiException.notFound("User in organization", userId);
        }
        String username = String.valueOf(rows.get(0)[1]);
        refreshTokenDenylist.revokeAllForUser(userId);
        auditService.record("PLATFORM", "FORCE_REVOKE_SESSIONS", "User", userId,
                "Platform operator revoked all active refresh sessions for " + username
                        + " (" + org.getName() + ")",
                null, null);
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public SupportSessionResponse startReadOnlySupportSession(Long organizationId, String reason) {
        Organization org = organizationRepository.findById(organizationId)
                .orElseThrow(() -> ApiException.notFound("Organization", organizationId));

        // Prefer an active clinic administrator so the operator can inspect all clinic modules cleanly.
        List<Object[]> candidates = entityManager.createNativeQuery(
                        "SELECT u.id, u.username, " +
                                "CASE WHEN EXISTS (SELECT 1 FROM user_role ur JOIN role r ON r.id = ur.role_id " +
                                "   WHERE ur.user_id = u.id AND r.name IN ('HOSPITAL_ADMINISTRATOR','LAB_ADMINISTRATOR','PATHOLOGY_ADMIN','SUPER_ADMIN')) " +
                                "THEN 0 ELSE 1 END AS prio " +
                                "FROM app_user u " +
                                "WHERE u.organization_id = :oid AND u.active = 1 " +
                                "ORDER BY prio ASC, u.id ASC LIMIT 1")
                .setParameter("oid", organizationId)
                .getResultList();

        if (candidates.isEmpty()) {
            throw ApiException.conflict("This clinic has no active user accounts to open a support session with.");
        }

        Long targetUserId = ((Number) candidates.get(0)[0]).longValue();
        String targetUsername = String.valueOf(candidates.get(0)[1]);
        String operator = CurrentUser.username() != null ? CurrentUser.username() : "platform-admin";
        String token = jwtService.issueSupportAccessToken(String.valueOf(targetUserId), operator);

        auditService.record("PLATFORM", "SUPPORT_SESSION_START", "Organization", organizationId,
                "Operator " + operator + " opened read-only support session for " + org.getName()
                        + " as " + targetUsername + " — reason: " + reason.trim(),
                null, null);

        return new SupportSessionResponse(
                token,
                jwtService.supportSessionTtlSeconds(),
                org.getId(),
                org.getName(),
                targetUserId,
                targetUsername,
                operator,
                true
        );
    }

    private long scalarLong(String sql, Long orgId) {
        try {
            Object v = entityManager.createNativeQuery(sql).setParameter("id", orgId).getSingleResult();
            return v == null ? 0L : ((Number) v).longValue();
        } catch (RuntimeException ignored) {
            return 0L;
        }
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
