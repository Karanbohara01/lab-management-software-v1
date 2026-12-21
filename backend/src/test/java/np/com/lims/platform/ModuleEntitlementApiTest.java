package np.com.lims.platform;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.time.AppClock;
import np.com.lims.platform.dto.PlatformDtos.OrganizationModulesDto;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationModule;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.web.PlatformController;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The platform super admin's controls over one clinic's type and modules, pinned at the service
 * layer: {@link PlatformService#modules}, {@link PlatformService#setModules} and
 * {@link PlatformService#setOrganizationType}.
 *
 * <p>Pure unit test — no Spring context, no database (per the plan's ruling P-4).
 * {@code organization_module} is stood up as an in-memory {@link #store} behind a mocked
 * {@link OrganizationModuleRepository}, and the <em>real</em> {@link ModuleEntitlementService}
 * runs on top of it, so these assertions exercise the genuine
 * {@code replace}/{@code applyPreset}/{@code evict} behaviour rather than a stubbed stand-in. The
 * clock is {@link Clock#fixed} on purpose: the service's 60s TTL can therefore never expire
 * mid-test, so a change that a later {@code modules()} call can see proves the cache was
 * <em>evicted</em> rather than merely allowed to age out.
 */
class ModuleEntitlementApiTest {

    private static final Long ORG_ID = 7L;

    /** Stands in for the {@code organization_module} table; one row per module, as the real table has. */
    private final Map<ModuleName, OrganizationModule> store = new EnumMap<>(ModuleName.class);

    private Organization organization;
    private OrganizationRepository organizationRepository;
    private OrganizationModuleRepository organizationModuleRepository;
    private ModuleEntitlementService entitlementService;
    private AuditService audit;
    private PlatformService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        organization = Organization.create("acme-lab", "Acme Diagnostics");
        ReflectionTestUtils.setField(organization, "id", ORG_ID);

        organizationRepository = mock(OrganizationRepository.class);
        when(organizationRepository.findById(ORG_ID)).thenReturn(Optional.of(organization));

        organizationModuleRepository = mock(OrganizationModuleRepository.class);
        when(organizationModuleRepository.findByOrganizationId(ORG_ID))
                .thenAnswer(call -> new ArrayList<>(store.values()));
        when(organizationModuleRepository.saveAll(any())).thenAnswer(call -> {
            List<OrganizationModule> rows = new ArrayList<>();
            for (OrganizationModule row : (Iterable<OrganizationModule>) call.getArgument(0)) {
                store.put(row.getModule(), row);
                rows.add(row);
            }
            return rows;
        });

        // A spy, not a mock: every method still runs for real (so the assertions above are about
        // genuine behaviour), but the calls PlatformService itself makes can be verified — which is
        // what pins "audit, THEN evict" independently of replace()'s own internal eviction.
        entitlementService = spy(new ModuleEntitlementService(organizationModuleRepository,
                new AppClock(Clock.fixed(Instant.parse("2026-12-21T04:15:00Z"), ZoneId.of("Asia/Kathmandu")))));
        audit = mock(AuditService.class);

        service = new PlatformService(organizationRepository, mock(SubscriptionPlanRepository.class),
                mock(SubscriptionRepository.class), mock(np.com.lims.branch.BranchRepository.class),
                mock(np.com.lims.settings.LaboratoryProfileService.class),
                mock(np.com.lims.catalog.ParameterMasterService.class),
                mock(np.com.lims.communication.SmsTemplateService.class),
                mock(np.com.lims.user.repository.UserRepository.class),
                mock(np.com.lims.rbac.repository.RoleRepository.class),
                mock(np.com.lims.rbac.repository.PermissionRepository.class),
                mock(org.springframework.security.crypto.password.PasswordEncoder.class),
                audit, entitlementService, mock(jakarta.persistence.EntityManager.class));
    }

    // ----- the brief's three ---------------------------------------------

    /**
     * The error code is asserted, not just the exception type: the brief names
     * {@code ApiException.conflict} as the security contract, and the very same method throws
     * {@code badRequest} on the null-entry path below — so an assertion on {@code ApiException}
     * alone could not tell a 409 from a 400.
     */
    @Test
    void refusesToDisableACoreModule() {
        assertThatThrownBy(() -> service.setModules(ORG_ID, Set.of(ModuleName.CORE)))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).errorCode()).isEqualTo(ErrorCode.RESOURCE_CONFLICT));
    }

    @Test
    void settingTheTypeReappliesItsPreset() {
        service.setOrganizationType(ORG_ID, OrganizationType.PATHOLOGY_LAB);
        assertThat(service.modules(ORG_ID).enabled()).doesNotContain(ModuleName.PHARMACY);
    }

    @Test
    void settingModulesLeavesTheTypeAlone() {
        service.setOrganizationType(ORG_ID, OrganizationType.HOSPITAL);
        service.setModules(ORG_ID, Set.of(ModuleName.PATHOLOGY));
        assertThat(service.modules(ORG_ID).type()).isEqualTo(OrganizationType.HOSPITAL);
    }

    // ----- core safety, by either way in ----------------------------------

    @Test
    void aRejectedCoreRequestWritesNothingAndAuditsNothing() {
        service.setOrganizationType(ORG_ID, OrganizationType.PATHOLOGY_LAB);
        Set<ModuleName> before = service.modules(ORG_ID).enabled();

        assertThatThrownBy(() -> service.setModules(ORG_ID, Set.of(ModuleName.PATHOLOGY, ModuleName.CORE)))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).errorCode()).isEqualTo(ErrorCode.RESOURCE_CONFLICT));

        assertThat(service.modules(ORG_ID).enabled()).isEqualTo(before);
        verify(audit, never()).record(anyString(), eq("ORGANIZATION_MODULES_UPDATE"), anyString(), any(),
                anyString(), any(), any());
    }

    /** {@code {"modules": ["PATHOLOGY", null]}} deserializes to a set with a null in it. */
    @Test
    void rejectsANullEntryRatherThanFailingInsideTheRewrite() {
        Set<ModuleName> withNull = new LinkedHashSet<>(Arrays.asList(ModuleName.PATHOLOGY, null));

        assertThatThrownBy(() -> service.setModules(ORG_ID, withNull))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).errorCode()).isEqualTo(ErrorCode.VALIDATION_FAILED));

        verify(organizationModuleRepository, never()).saveAll(any());
    }

    @Test
    void noTypePresetEverSwitchesCoreOn() {
        for (OrganizationType type : OrganizationType.values()) {
            store.clear();
            service.setOrganizationType(ORG_ID, type);
            assertThat(service.modules(ORG_ID).enabled()).as(type.name()).doesNotContain(ModuleName.CORE);
        }
    }

    // ----- rule 4: who may call any of this at all ------------------------

    /**
     * The one expression a platform guard may be. Asserted by equality rather than by
     * {@code contains("PERM_PLATFORM_MANAGE")}: a substring check passes for
     * {@code hasAuthority('PERM_PLATFORM_MANAGE') or hasAuthority('PERM_SETTINGS_WRITE')}, which is
     * a genuine relaxation handing a clinic's own admin the console — and
     * {@code PreAuthorizeModuleBoundaryTest} would not catch it either, since
     * {@code PLATFORM_MANAGE} and {@code SETTINGS_WRITE} are both {@code CORE}. Disjunctive
     * {@code @PreAuthorize} is not hypothetical in this codebase: eight expressions spanned two
     * modules when that test was written.
     */
    private static final String PLATFORM_GUARD = "hasAuthority('PERM_PLATFORM_MANAGE')";

    /**
     * Rule 4 — all three endpoints are gated by {@code PlatformController}'s class-level
     * {@code PERM_PLATFORM_MANAGE}, so a clinic's own {@code SUPER_ADMIN} cannot grant their own
     * clinic a module they are not paying for. Held today by placement alone, which nothing was
     * checking: a method-level {@code @PreAuthorize} REPLACES the class-level one in Spring
     * Security, so one added without {@code PERM_PLATFORM_MANAGE} is a silent relaxation, and
     * moving a handler to a controller that lacks the class annotation is the same hole by
     * another route. Reflection only — no Spring context, so no DB.
     */
    @Test
    void everyModuleEndpointIsGatedByPlatformManage() throws NoSuchMethodException {
        PreAuthorize classLevel = PlatformController.class.getAnnotation(PreAuthorize.class);
        assertThat(classLevel).as("class-level @PreAuthorize").isNotNull();
        assertThat(classLevel.value()).as("class-level @PreAuthorize on PlatformController")
                .isEqualTo(PLATFORM_GUARD);

        // Still declared HERE, on the class that carries that annotation — not moved elsewhere.
        PlatformController.class.getDeclaredMethod("organizationModules", Long.class);
        PlatformController.class.getDeclaredMethod("setOrganizationModules", Long.class,
                np.com.lims.platform.dto.PlatformDtos.SetModulesRequest.class);
        PlatformController.class.getDeclaredMethod("setOrganizationType", Long.class,
                np.com.lims.platform.dto.PlatformDtos.SetOrganizationTypeRequest.class);

        for (Method method : PlatformController.class.getDeclaredMethods()) {
            PreAuthorize methodLevel = method.getAnnotation(PreAuthorize.class);
            if (methodLevel != null) {
                assertThat(methodLevel.value()).as("method-level @PreAuthorize on %s, which overrides "
                        + "the class-level one — it has to BE the platform guard, not merely mention "
                        + "it, or an 'or' clause beside it silently widens who reaches the console",
                        method.getName()).isEqualTo(PLATFORM_GUARD);
            }
        }
    }

    // ----- what the GET answers -------------------------------------------

    @Test
    void theCatalogueIsEveryOptionalModuleAndNeverCore() {
        OrganizationModulesDto dto = service.modules(ORG_ID);
        assertThat(dto.catalogue()).isEqualTo(ModuleName.optional()).doesNotContain(ModuleName.CORE);
        assertThat(dto.type()).isEqualTo(OrganizationType.PATHOLOGY_LAB);
    }

    // ----- cache eviction: a change is visible on this instance at once ----

    @Test
    void aModuleChangeIsVisibleOnThisInstanceWithoutWaitingForTheTtl() {
        service.setOrganizationType(ORG_ID, OrganizationType.HOSPITAL);
        assertThat(service.modules(ORG_ID).enabled()).contains(ModuleName.PHARMACY);

        service.setModules(ORG_ID, Set.of(ModuleName.PATHOLOGY));

        assertThat(service.modules(ORG_ID).enabled()).containsExactly(ModuleName.PATHOLOGY);
    }

    @Test
    void aTypeChangeIsVisibleOnThisInstanceWithoutWaitingForTheTtl() {
        service.setModules(ORG_ID, Set.of(ModuleName.PATHOLOGY));
        assertThat(service.modules(ORG_ID).enabled()).containsExactly(ModuleName.PATHOLOGY);

        service.setOrganizationType(ORG_ID, OrganizationType.POLYCLINIC);

        assertThat(service.modules(ORG_ID).enabled())
                .isEqualTo(OrganizationType.POLYCLINIC.presetModules());
    }

    // ----- both mutators audit with before/after, and then evict ----------

    @Test
    void settingTheTypeAuditsBeforeAndAfterAndThenEvicts() {
        service.setModules(ORG_ID, Set.of(ModuleName.PATHOLOGY));

        service.setOrganizationType(ORG_ID, OrganizationType.POLYCLINIC);

        ArgumentCaptor<Object> before = ArgumentCaptor.forClass(Object.class);
        ArgumentCaptor<Object> after = ArgumentCaptor.forClass(Object.class);
        verify(audit).record(eq("PLATFORM"), eq("ORGANIZATION_TYPE_CHANGE"), eq("Organization"), eq(ORG_ID),
                anyString(), before.capture(), after.capture());
        // The snapshots have to name the modules too: a type change silently rewrites them, so a
        // before/after carrying only the type would not record what the re-apply overwrote.
        assertThat(String.valueOf(before.getValue())).contains("PATHOLOGY_LAB").contains("PATHOLOGY");
        assertThat(String.valueOf(after.getValue())).contains("POLYCLINIC").contains("PHARMACY");

        InOrder order = inOrder(audit, entitlementService);
        order.verify(audit).record(anyString(), eq("ORGANIZATION_TYPE_CHANGE"), anyString(), any(), anyString(),
                any(), any());
        order.verify(entitlementService).evict(ORG_ID);
    }

    @Test
    void settingModulesAuditsBeforeAndAfterAndThenEvicts() {
        service.setOrganizationType(ORG_ID, OrganizationType.HOSPITAL);

        service.setModules(ORG_ID, Set.of(ModuleName.PATHOLOGY, ModuleName.BILLING));

        ArgumentCaptor<Object> before = ArgumentCaptor.forClass(Object.class);
        ArgumentCaptor<Object> after = ArgumentCaptor.forClass(Object.class);
        verify(audit).record(eq("PLATFORM"), eq("ORGANIZATION_MODULES_UPDATE"), eq("Organization"), eq(ORG_ID),
                anyString(), before.capture(), after.capture());
        assertThat(String.valueOf(before.getValue())).contains("PHARMACY");
        assertThat(String.valueOf(after.getValue())).contains("PATHOLOGY").doesNotContain("PHARMACY");

        InOrder order = inOrder(audit, entitlementService);
        order.verify(audit).record(anyString(), eq("ORGANIZATION_MODULES_UPDATE"), anyString(), any(), anyString(),
                any(), any());
        order.verify(entitlementService).evict(ORG_ID);
    }
}
