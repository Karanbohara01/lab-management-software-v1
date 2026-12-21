package np.com.lims.platform;

import np.com.lims.common.time.AppClock;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.OrganizationModule;
import np.com.lims.platform.entity.OrganizationType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Answers "what is this clinic entitled to?" and owns the only cache of that answer.
 *
 * <p><strong>No rows at all is not the same state as every row disabled.</strong> An empty
 * {@code organization_module} result means the clinic was never provisioned — a migration or a
 * provisioning path missed it — and resolves to {@link ModuleEntitlement#ALL} with a {@code WARN}
 * naming the organization. That is a deliberate fail-open: the fail-closed reading bricks a live
 * clinic over a data state that should be impossible, and the user's own role permissions are
 * still the second gate, so this is a return to today's behaviour rather than an unguarded door.
 * Rows that exist but are all {@code enabled = false} are the operator having switched everything
 * off, and are honoured exactly: an empty optional set (core still allowed). The WARN is what
 * keeps the first state visible instead of silent, and it is emitted on that path only.
 *
 * <p><strong>Caching.</strong> Entitlement is read on the authentication path, which runs on
 * every authenticated request, so a naive implementation costs one query per request. Entries are
 * held in a {@link ConcurrentHashMap} keyed by organization id, populated on miss and evicted
 * explicitly by {@link #replace} / {@link #applyPreset}. Explicit eviction is only reliable
 * within one JVM: {@code common/scheduling/SchedulerLock} documents that this deployment expects
 * more than one instance, where an eviction on instance A would otherwise leave instance B
 * serving a stale entitlement forever. The {@value #TTL_SECONDS}s TTL is that backstop, so the
 * worst case is a module toggle taking up to a minute to reach every node. Time comes from
 * {@link AppClock}, never {@code Instant.now()}, so the TTL is asserted in tests instead of slept
 * through.
 *
 * <p>{@code organization_module} carries no tenant filter by design (see
 * {@link OrganizationModule}), so every read and write here passes the organization id
 * explicitly. There is no cross-organization path through this service.
 */
@Service
public class ModuleEntitlementService {

    private static final Logger log = LoggerFactory.getLogger(ModuleEntitlementService.class);

    /** Multi-instance staleness backstop; see the class javadoc. */
    static final long TTL_SECONDS = 60L;
    private static final Duration TTL = Duration.ofSeconds(TTL_SECONDS);

    private final OrganizationModuleRepository organizationModuleRepository;
    private final AppClock clock;
    private final ConcurrentHashMap<Long, CachedEntitlement> cache = new ConcurrentHashMap<>();

    /** One cached answer plus the instant it was read, which is what the TTL is measured against. */
    private record CachedEntitlement(ModuleEntitlement entitlement, Instant readAt) {
    }

    public ModuleEntitlementService(OrganizationModuleRepository organizationModuleRepository, AppClock clock) {
        this.organizationModuleRepository = organizationModuleRepository;
        this.clock = clock;
    }

    /**
     * The clinic's current entitlement, from cache when the entry is younger than the TTL and from
     * {@code organization_module} otherwise.
     *
     * <p>Deliberately not wrapped in a transaction: a cache hit must not pay for an
     * {@code EntityManager} on every authenticated request, and the miss path is a single derived
     * finder that Spring Data already runs in its own read-only transaction. The rows are read
     * only for their flags, never navigated, so detachment is irrelevant.
     */
    public ModuleEntitlement resolve(Long organizationId) {
        Objects.requireNonNull(organizationId, "organizationId");
        Instant now = clock.instant();
        CachedEntitlement cached = cache.get(organizationId);
        if (cached != null && !isStale(cached, now)) {
            return cached.entitlement();
        }
        // Read outside computeIfAbsent on purpose: that would hold a map bin lock across a query.
        // A concurrent miss can therefore read twice, which is harmless — the read is idempotent.
        ModuleEntitlement fresh = read(organizationId);
        cache.put(organizationId, new CachedEntitlement(fresh, now));
        return fresh;
    }

    /**
     * Rewrites the clinic's entitlement so exactly {@code enabled} (minus {@link ModuleName#CORE},
     * which never gets a row) is on and every other optional module is off.
     *
     * <p>Rows are flipped, never deleted — row-presence is not the signal, {@code enabled} is, and
     * deleting would make "the operator unticked everything" indistinguishable from "never
     * provisioned", which fails open. Rows that already carry the wanted flag are left alone, so a
     * no-op save writes nothing and bumps no {@code updated_at}.
     */
    @Transactional
    public void replace(Long organizationId, Set<ModuleName> enabled) {
        Objects.requireNonNull(organizationId, "organizationId");
        Objects.requireNonNull(enabled, "enabled");

        Set<ModuleName> wanted = EnumSet.noneOf(ModuleName.class);
        wanted.addAll(enabled);
        wanted.remove(ModuleName.CORE);

        Map<ModuleName, OrganizationModule> existing = new EnumMap<>(ModuleName.class);
        for (OrganizationModule row : organizationModuleRepository.findByOrganizationId(organizationId)) {
            existing.putIfAbsent(row.getModule(), row);
        }

        List<OrganizationModule> changed = new ArrayList<>();
        for (ModuleName module : ModuleName.optional()) {
            boolean on = wanted.contains(module);
            OrganizationModule row = existing.get(module);
            if (row == null) {
                changed.add(OrganizationModule.of(organizationId, module, on));
            } else if (row.isEnabled() != on) {
                row.setEnabled(on);
                changed.add(row);
            }
        }
        if (!changed.isEmpty()) {
            organizationModuleRepository.saveAll(changed);
        }
        evict(organizationId);
    }

    /**
     * Applies a type's preset over the clinic's module rows — every module in the preset on, every
     * other optional module off. Re-applying a type therefore overwrites whatever the operator had
     * diverged to, which is why callers treat it as a confirmed action.
     *
     * <p><strong>Invariant: this method must stay {@code @Transactional}.</strong> It reaches
     * {@link #replace} by self-invocation, which does not pass through Spring's proxy, so
     * {@code replace}'s own annotation is never applied on this path — the transaction that makes
     * the rewrite atomic is the one opened here. Strip this annotation and {@code replace}'s
     * {@code saveAll} silently degrades to per-save auto-commit: a half-applied preset on any
     * failure, which no test would fail on.
     */
    @Transactional
    public void applyPreset(Long organizationId, OrganizationType type) {
        Objects.requireNonNull(type, "type");
        replace(organizationId, type.presetModules());
    }

    /**
     * Drops this organization's cached entitlement, so the next {@link #resolve} re-reads.
     *
     * <p>When called inside a transaction the entry is dropped again after commit: evicting only
     * before the commit leaves a window in which a concurrent {@link #resolve} on this same JVM
     * re-populates the cache from the pre-commit rows and then serves them for a full TTL.
     */
    public void evict(Long organizationId) {
        if (organizationId == null) {
            return;
        }
        cache.remove(organizationId);
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    cache.remove(organizationId);
                }
            });
        }
    }

    private boolean isStale(CachedEntitlement cached, Instant now) {
        return Duration.between(cached.readAt(), now).compareTo(TTL) >= 0;
    }

    /** The miss path: the only place {@code organization_module} is read for entitlement. */
    private ModuleEntitlement read(Long organizationId) {
        List<OrganizationModule> rows = organizationModuleRepository.findByOrganizationId(organizationId);
        if (rows.isEmpty()) {
            log.warn("Organization {} has no organization_module rows at all — treating every module as "
                    + "enabled (fail-open for a clinic that was never provisioned). Provision its modules "
                    + "to silence this; a clinic whose modules are deliberately all off has rows with "
                    + "enabled = false instead.", organizationId);
            return ModuleEntitlement.ALL;
        }
        Set<ModuleName> enabled = EnumSet.noneOf(ModuleName.class);
        for (OrganizationModule row : rows) {
            // A CORE row is ignored either way: core is never row-driven, so a stored
            // CORE/enabled = false row must not switch core off.
            if (row.isEnabled() && !row.getModule().isCore()) {
                enabled.add(row.getModule());
            }
        }
        return new ModuleEntitlement(enabled);
    }
}
