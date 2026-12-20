package np.com.lims.platform;

import np.com.lims.common.time.AppClock;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.OrganizationModule;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.rbac.entity.PermissionName;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Pure unit tests — no Spring context, no database. The repository is mocked, and time is driven
 * by a settable {@link Clock} behind {@link AppClock} so the 60s TTL is asserted rather than
 * slept through.
 */
class ModuleEntitlementTest {

    /** A clock whose instant the test moves by hand; {@link AppClock} is built on it. */
    private static final class TestClock extends Clock {
        private Instant instant = Instant.parse("2026-12-20T10:00:00Z");
        private final ZoneId zone = ZoneId.of("Asia/Kathmandu");

        void advanceSeconds(long seconds) {
            instant = instant.plusSeconds(seconds);
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId z) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }

    private OrganizationModuleRepository repository;
    private TestClock clock;
    private ModuleEntitlementService service;

    @BeforeEach
    void setUp() {
        repository = mock(OrganizationModuleRepository.class);
        clock = new TestClock();
        service = new ModuleEntitlementService(repository, new AppClock(clock));
    }

    private static List<OrganizationModule> allOptionalRows(long orgId, boolean enabled) {
        return ModuleName.optional().stream().map(m -> OrganizationModule.of(orgId, m, enabled)).toList();
    }

    @SuppressWarnings("unchecked")
    private List<OrganizationModule> captureSaved() {
        ArgumentCaptor<Iterable<OrganizationModule>> captor = ArgumentCaptor.forClass(Iterable.class);
        verify(repository).saveAll(captor.capture());
        List<OrganizationModule> saved = new ArrayList<>();
        captor.getValue().forEach(saved::add);
        return saved;
    }

    // ----------------------------------------------------------------- ModuleEntitlement

    @Test
    void coreIsAlwaysAllowedEvenWhenNothingIsEnabled() {
        assertThat(new ModuleEntitlement(Set.of()).allows(PermissionName.PATIENT_READ)).isTrue();
    }

    @Test
    void anOptionalPermissionIsRefusedWhenItsModuleIsOff() {
        assertThat(new ModuleEntitlement(Set.of(ModuleName.PATHOLOGY)).allows(PermissionName.PHARMACY_READ)).isFalse();
    }

    @Test
    void anOptionalPermissionIsAllowedWhenItsModuleIsOn() {
        assertThat(new ModuleEntitlement(Set.of(ModuleName.PHARMACY)).allows(PermissionName.PHARMACY_READ)).isTrue();
    }

    @Test
    void allAllowsEverything() {
        for (PermissionName p : PermissionName.values()) {
            assertThat(ModuleEntitlement.ALL.allows(p)).as(p.name()).isTrue();
        }
    }

    // ----------------------------------------------- resolve: no rows vs every row disabled

    @Test
    void anOrganizationWithNoRowsAtAllFailsOpen() {              // Review Focus #2
        when(repository.findByOrganizationId(7L)).thenReturn(List.of());
        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isTrue();
    }

    @Test
    void anOrganizationWithEveryRowDisabledIsHonoured() {        // Review Focus #3
        when(repository.findByOrganizationId(7L)).thenReturn(allOptionalRows(7L, false));
        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isFalse();
        assertThat(service.resolve(7L).allows(PermissionName.PATIENT_READ)).isTrue();   // CORE survives
    }

    @Test
    void aStoredDisabledCoreRowIsIgnoredRatherThanHonoured() {
        when(repository.findByOrganizationId(7L))
                .thenReturn(List.of(OrganizationModule.of(7L, ModuleName.CORE, false),
                        OrganizationModule.of(7L, ModuleName.PHARMACY, true)));
        ModuleEntitlement entitlement = service.resolve(7L);
        assertThat(entitlement.allows(PermissionName.PATIENT_READ)).isTrue();
        assertThat(entitlement.enabled()).doesNotContain(ModuleName.CORE);
    }

    @Test
    void resolveKeepsOnlyTheEnabledRows() {
        when(repository.findByOrganizationId(7L))
                .thenReturn(List.of(OrganizationModule.of(7L, ModuleName.PATHOLOGY, true),
                        OrganizationModule.of(7L, ModuleName.PHARMACY, false),
                        OrganizationModule.of(7L, ModuleName.BILLING, true)));
        assertThat(service.resolve(7L).enabled())
                .containsExactlyInAnyOrder(ModuleName.PATHOLOGY, ModuleName.BILLING);
    }

    // ------------------------------------------------------------------------- caching

    @Test
    void aSecondResolveWithinTheTtlIsServedFromTheCache() {
        when(repository.findByOrganizationId(7L)).thenReturn(allOptionalRows(7L, true));
        service.resolve(7L);
        clock.advanceSeconds(59);
        service.resolve(7L);
        verify(repository, times(1)).findByOrganizationId(7L);
    }

    @Test
    void theCacheIsKeyedByOrganizationSoOneClinicNeverServesAnother() {
        when(repository.findByOrganizationId(7L))
                .thenReturn(List.of(OrganizationModule.of(7L, ModuleName.PHARMACY, true)));
        when(repository.findByOrganizationId(8L))
                .thenReturn(List.of(OrganizationModule.of(8L, ModuleName.PHARMACY, false)));
        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isTrue();
        assertThat(service.resolve(8L).allows(PermissionName.PHARMACY_READ)).isFalse();
    }

    @Test
    void anEntryOlderThanTheTtlIsReRead() {
        when(repository.findByOrganizationId(7L))
                .thenReturn(List.of(OrganizationModule.of(7L, ModuleName.PHARMACY, true)))
                .thenReturn(List.of(OrganizationModule.of(7L, ModuleName.PHARMACY, false)));
        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isTrue();
        clock.advanceSeconds(61);
        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isFalse();
        verify(repository, times(2)).findByOrganizationId(7L);
    }

    @Test
    void evictForcesTheNextResolveToReRead() {
        when(repository.findByOrganizationId(7L)).thenReturn(allOptionalRows(7L, true));
        service.resolve(7L);
        service.evict(7L);
        service.resolve(7L);
        verify(repository, times(2)).findByOrganizationId(7L);
    }

    // -------------------------------------------------------------- replace / applyPreset

    @Test
    void replaceWritesOneRowPerOptionalModuleWithTheRightFlagAndNeverOneForCore() {
        when(repository.findByOrganizationId(7L)).thenReturn(List.of());
        service.replace(7L, Set.of(ModuleName.PHARMACY, ModuleName.BILLING));

        List<OrganizationModule> saved = captureSaved();
        assertThat(saved).hasSize(ModuleName.optional().size());
        assertThat(saved).extracting(OrganizationModule::getModule).doesNotContain(ModuleName.CORE);
        assertThat(saved).allMatch(r -> r.getOrganizationId().equals(7L));
        assertThat(saved).filteredOn(OrganizationModule::isEnabled)
                .extracting(OrganizationModule::getModule)
                .containsExactlyInAnyOrder(ModuleName.PHARMACY, ModuleName.BILLING);
    }

    @Test
    void replaceFlipsTheExistingRowInsteadOfDeletingIt() {
        OrganizationModule existing = OrganizationModule.of(7L, ModuleName.PHARMACY, true);
        when(repository.findByOrganizationId(7L)).thenReturn(List.of(existing));

        service.replace(7L, Set.of(ModuleName.BILLING));

        assertThat(existing.isEnabled()).isFalse();
        assertThat(captureSaved()).contains(existing);
        verify(repository, never()).deleteByOrganizationId(7L);
    }

    @Test
    void replaceEvictsSoTheNextResolveSeesTheNewSet() {
        when(repository.findByOrganizationId(7L)).thenReturn(allOptionalRows(7L, true));
        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isTrue();

        when(repository.findByOrganizationId(7L)).thenReturn(allOptionalRows(7L, false));
        service.replace(7L, Set.of());

        assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isFalse();
    }

    @Test
    void replaceStillEvictsWhenNoRowNeededChanging() {
        when(repository.findByOrganizationId(7L)).thenReturn(allOptionalRows(7L, true));
        service.resolve(7L);
        service.replace(7L, ModuleName.optional());
        service.resolve(7L);
        // 1 resolve + 1 read inside replace + 1 resolve after the eviction
        verify(repository, times(3)).findByOrganizationId(7L);
        verify(repository, never()).saveAll(anyIterable());
    }

    @Test
    void applyPresetWritesExactlyTheTypesPreset() {
        when(repository.findByOrganizationId(7L)).thenReturn(List.of());
        service.applyPreset(7L, OrganizationType.PATHOLOGY_LAB);

        assertThat(captureSaved()).filteredOn(OrganizationModule::isEnabled)
                .extracting(OrganizationModule::getModule)
                .containsExactlyInAnyOrderElementsOf(OrganizationType.PATHOLOGY_LAB.presetModules());
    }

    @Test
    void applyPresetOfCustomLeavesEveryOptionalModuleOff() {
        when(repository.findByOrganizationId(7L)).thenReturn(List.of());
        service.applyPreset(7L, OrganizationType.CUSTOM);

        List<OrganizationModule> saved = captureSaved();
        assertThat(saved).hasSize(ModuleName.optional().size());
        assertThat(saved).noneMatch(OrganizationModule::isEnabled);
    }
}
