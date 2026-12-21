package np.com.lims.platform;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.time.AppClock;
import np.com.lims.platform.dto.PlatformDtos.CreateOrganizationRequest;
import np.com.lims.platform.dto.PlatformDtos.OrganizationDetail;
import np.com.lims.platform.dto.PlatformDtos.PublicSignupRequest;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationModule;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.entity.Subscription;
import np.com.lims.platform.entity.SubscriptionPlan;
import np.com.lims.platform.web.PublicSignupController;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.rbac.repository.PermissionRepository;
import np.com.lims.rbac.repository.RoleRepository;
import np.com.lims.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.beans.BeanUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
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
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Onboarding writes a clinic's module entitlement — and the unauthenticated
 * {@code POST /public/signup} path must not be able to choose it.
 *
 * <p>{@code CreateOrganizationRequest} was shared by {@link PlatformService#create} (behind
 * {@code PERM_PLATFORM_MANAGE}) and {@link PlatformService#selfSignup} (reached from
 * {@link PublicSignupController}, which {@code SecurityConfig} lists under {@code PUBLIC_ENDPOINTS}
 * and is therefore anonymous). Giving that shared record an optional {@code modules} set would let
 * an anonymous caller self-provision a clinic entitled to the whole product, so the record is
 * split: {@code CreateOrganizationRequest} carries {@code organizationType} + optional
 * {@code modules}, and {@code PublicSignupRequest} carries neither component at all — not "ignores
 * them", so there is nothing to bind, log, or re-plumb later.
 *
 * <p>Pure unit test — no Spring context, no database (per the plan's ruling P-4), following
 * {@link ModuleEntitlementApiTest}: {@code organization_module} is an in-memory {@link #store}
 * behind a mocked {@link OrganizationModuleRepository} with the <em>real</em>
 * {@link ModuleEntitlementService} on top, so what these tests read back is the genuine
 * entitlement every authorization check would read.
 */
class PublicSignupEntitlementTest {

    private static final Long ORG_ID = 42L;
    private static final String PLAN_CODE = "STARTER";

    /** Stands in for the {@code organization_module} table; one row per module, as the real table has. */
    private final Map<ModuleName, OrganizationModule> store = new EnumMap<>(ModuleName.class);

    private Organization savedOrganization;
    private Subscription savedSubscription;

    private OrganizationRepository organizationRepository;
    private OrganizationModuleRepository organizationModuleRepository;
    private SubscriptionPlanRepository planRepository;
    private SubscriptionRepository subscriptionRepository;
    private ModuleEntitlementService entitlement;
    private AuditService audit;
    private PlatformService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        SubscriptionPlan plan = SubscriptionPlan.create(PLAN_CODE, "Starter", new BigDecimal("1500.00"),
                10, 1, "Starter plan", 1);
        ReflectionTestUtils.setField(plan, "id", 3L);

        organizationRepository = mock(OrganizationRepository.class);
        when(organizationRepository.existsBySlugIgnoreCase(anyString())).thenReturn(false);
        when(organizationRepository.save(any(Organization.class))).thenAnswer(call -> {
            Organization org = call.getArgument(0);
            ReflectionTestUtils.setField(org, "id", ORG_ID);
            savedOrganization = org;
            return org;
        });
        when(organizationRepository.findById(ORG_ID)).thenAnswer(call -> Optional.ofNullable(savedOrganization));

        planRepository = mock(SubscriptionPlanRepository.class);
        when(planRepository.findByCodeIgnoreCase(PLAN_CODE)).thenReturn(Optional.of(plan));

        subscriptionRepository = mock(SubscriptionRepository.class);
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(call -> {
            savedSubscription = call.getArgument(0);
            return savedSubscription;
        });
        when(subscriptionRepository.findByOrganizationIdOrderByStartedAtDesc(ORG_ID)).thenAnswer(
                call -> savedSubscription == null ? List.<Subscription>of() : List.of(savedSubscription));

        organizationModuleRepository = mock(OrganizationModuleRepository.class);
        when(organizationModuleRepository.findByOrganizationId(anyLong()))
                .thenAnswer(call -> new ArrayList<>(store.values()));
        when(organizationModuleRepository.saveAll(any())).thenAnswer(call -> {
            List<OrganizationModule> rows = new ArrayList<>();
            for (OrganizationModule row : (Iterable<OrganizationModule>) call.getArgument(0)) {
                store.put(row.getModule(), row);
                rows.add(row);
            }
            return rows;
        });

        Role adminRole = BeanUtils.instantiateClass(Role.class);
        ReflectionTestUtils.setField(adminRole, "name", RoleName.LAB_ADMINISTRATOR);
        RoleRepository roleRepository = mock(RoleRepository.class);
        when(roleRepository.findByName(RoleName.LAB_ADMINISTRATOR)).thenReturn(Optional.of(adminRole));

        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        when(passwordEncoder.encode(any())).thenReturn("hashed");

        // A spy, not a mock: every method still runs for real against the in-memory store, but the
        // calls PlatformService makes can be verified — which is what pins "the org row, THEN its
        // module rows, in one go".
        entitlement = spy(new ModuleEntitlementService(organizationModuleRepository,
                new AppClock(Clock.fixed(Instant.parse("2026-12-21T04:15:00Z"), ZoneId.of("Asia/Kathmandu")))));
        audit = mock(AuditService.class);

        service = new PlatformService(organizationRepository, planRepository, subscriptionRepository,
                mock(np.com.lims.branch.BranchRepository.class),
                mock(np.com.lims.settings.LaboratoryProfileService.class),
                mock(np.com.lims.catalog.ParameterMasterService.class),
                mock(np.com.lims.communication.SmsTemplateService.class),
                mock(UserRepository.class), roleRepository, mock(PermissionRepository.class),
                passwordEncoder, audit, entitlement, mock(jakarta.persistence.EntityManager.class));
    }

    // ----- the brief's three ---------------------------------------------

    /**
     * Review Focus #4 — the public request type has no {@code modules} and no
     * {@code organizationType} component at all. Asserted by reflection rather than by "a bad body
     * is rejected", because the contract is the absence of the field: a component that exists but
     * is ignored today is one refactor away from being honoured.
     */
    @Test
    void publicSignupCannotChooseItsOwnModules() {
        assertThat(PublicSignupRequest.class.getRecordComponents())
                .extracting(RecordComponent::getName)
                .doesNotContain("modules", "organizationType");
    }

    @Test
    void publicSignupGetsTheSelfServeDefaultType() {
        OrganizationDetail org = service.selfSignup(validPublicSignup());
        assertThat(org.organizationType()).isEqualTo(OrganizationType.SELF_SIGNUP_DEFAULT);
    }

    @Test
    void onboardingWritesThePresetModules() {
        OrganizationDetail org = service.create(createRequest(OrganizationType.PATHOLOGY_LAB));
        assertThat(entitlement.resolve(org.id()).enabled()).doesNotContain(ModuleName.RADIOLOGY);
    }

    // ----- the public path is entitled to the default preset and nothing else ----

    /**
     * The point of the split, stated as entitlement rather than as request shape: a self-signed-up
     * clinic ends up with exactly {@code SELF_SIGNUP_DEFAULT}'s preset — notably without
     * {@code RADIOLOGY}, {@code IPD} or {@code PHARMACY}, which the all-modules {@code HOSPITAL}
     * preset would have granted.
     */
    @Test
    void publicSignupIsEntitledToTheDefaultTypesPresetAndNothingMore() {
        OrganizationDetail org = service.selfSignup(validPublicSignup());

        assertThat(entitlement.resolve(org.id()).enabled())
                .isEqualTo(OrganizationType.SELF_SIGNUP_DEFAULT.presetModules())
                .doesNotContain(ModuleName.RADIOLOGY, ModuleName.IPD, ModuleName.PHARMACY);
    }

    /**
     * Rule 2, as a structural guard: no overload on either the service or the controller still
     * accepts the platform-only request on the anonymous path. Without this, splitting the record
     * and then leaving the old {@code selfSignup(CreateOrganizationRequest)} overload in place
     * would pass every behavioural test above while the hole stayed wide open.
     */
    @Test
    void nothingOnThePublicPathAcceptsThePlatformRequest() throws NoSuchMethodException {
        assertThat(PublicSignupController.class.getDeclaredMethod("signup", PublicSignupRequest.class)).isNotNull();

        for (Method method : PublicSignupController.class.getDeclaredMethods()) {
            assertThat(method.getParameterTypes()).as("parameters of PublicSignupController.%s", method.getName())
                    .doesNotContain(CreateOrganizationRequest.class);
        }
        for (Method method : PlatformService.class.getDeclaredMethods()) {
            if (method.getName().equals("selfSignup")) {
                assertThat(method.getParameterTypes()).as("parameters of PlatformService.selfSignup")
                        .doesNotContain(CreateOrganizationRequest.class);
            }
        }
    }

    // ----- rule 1: an explicit set from the console wins over the preset ----

    @Test
    void onboardingUsesTheOperatorsExplicitModuleSetWhenOneIsSent() {
        OrganizationDetail org = service.create(createRequest(OrganizationType.PATHOLOGY_LAB,
                Set.of(ModuleName.PATHOLOGY, ModuleName.RADIOLOGY)));

        assertThat(entitlement.resolve(org.id()).enabled())
                .containsExactlyInAnyOrder(ModuleName.PATHOLOGY, ModuleName.RADIOLOGY);
    }

    /** An empty set is a legal explicit choice — "optional modules all off" — not "fall back to the preset". */
    @Test
    void anExplicitlyEmptyModuleSetIsHonouredRatherThanTreatedAsAbsent() {
        OrganizationDetail org = service.create(createRequest(OrganizationType.HOSPITAL, Set.of()));

        assertThat(entitlement.resolve(org.id()).enabled()).isEmpty();
    }

    // ----- rule 3: the type is set explicitly, never left to the field default ----

    @Test
    void theNewClinicCarriesTheRequestedTypeNotTheFieldDefault() {
        OrganizationDetail org = service.create(createRequest(OrganizationType.HOSPITAL));

        assertThat(savedOrganization.getOrganizationType()).isEqualTo(OrganizationType.HOSPITAL);
        assertThat(org.organizationType()).isEqualTo(OrganizationType.HOSPITAL);
        assertThat(entitlement.resolve(org.id()).enabled()).contains(ModuleName.RADIOLOGY, ModuleName.IPD);
    }

    // ----- rule 4: CORE is rejected the same way setModules rejects it ------

    /**
     * The error code is asserted, not just the exception type — the codebase idiom
     * ({@code AccountingIntegrityTest:159}, and {@code ModuleEntitlementApiTest}): the same
     * provisioning call throws {@code badRequest} on a null entry, so {@code isInstanceOf} alone
     * could not tell a 409 from a 400.
     */
    @Test
    void anExplicitCoreModuleIsRejectedWithTheSameConflictSetModulesUses() {
        assertThatThrownBy(() -> service.create(createRequest(OrganizationType.PATHOLOGY_LAB,
                Set.of(ModuleName.PATHOLOGY, ModuleName.CORE))))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).errorCode()).isEqualTo(ErrorCode.RESOURCE_CONFLICT));
    }

    /** Rejected before anything is written — not rolled back after a half-provisioned clinic exists. */
    @Test
    void aRejectedCoreRequestProvisionsNothingAtAll() {
        assertThatThrownBy(() -> service.create(createRequest(OrganizationType.PATHOLOGY_LAB,
                Set.of(ModuleName.CORE))))
                .isInstanceOf(ApiException.class);

        verify(organizationRepository, never()).save(any(Organization.class));
        verify(organizationModuleRepository, never()).saveAll(any());
        verify(audit, never()).record(anyString(), anyString(), anyString(), any(), anyString(), any(), any());
        assertThat(store).isEmpty();
    }

    /** {@code {"modules": ["PATHOLOGY", null]}} deserializes to a set with a null in it. */
    @Test
    void aNullModuleEntryIsRejectedRatherThanFailingInsideTheRewrite() {
        Set<ModuleName> withNull = new LinkedHashSet<>(Arrays.asList(ModuleName.PATHOLOGY, null));

        assertThatThrownBy(() -> service.create(createRequest(OrganizationType.PATHOLOGY_LAB, withNull)))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).errorCode()).isEqualTo(ErrorCode.VALIDATION_FAILED));

        verify(organizationRepository, never()).save(any(Organization.class));
    }

    // ----- the module write happens inside the creating transaction --------

    /**
     * The org row and its module rows are written by one call, in that order — a clinic is never
     * returned to its operator half-provisioned.
     */
    @Test
    void theModuleRowsAreWrittenRightAfterTheOrganizationRow() {
        service.create(createRequest(OrganizationType.PATHOLOGY_LAB));

        InOrder order = inOrder(organizationRepository, entitlement);
        order.verify(organizationRepository).save(any(Organization.class));
        order.verify(entitlement).replace(ORG_ID, OrganizationType.PATHOLOGY_LAB.presetModules());
        // Every optional module has a row, so the clinic is never in the "no rows at all" state
        // that ModuleEntitlementService deliberately fails OPEN on.
        assertThat(store.keySet()).containsExactlyInAnyOrderElementsOf(ModuleName.optional());
    }

    /**
     * ...and that write joins the creating transaction rather than opening its own. Asserted
     * structurally because a mocked repository cannot observe a rollback: both entry points are
     * {@code @Transactional}, and {@code replace} must stay on the default {@code REQUIRED}
     * propagation. Flip it to {@code REQUIRES_NEW} and the module rows commit even when the
     * organization insert rolls back — exactly the half-provisioned clinic this guards against,
     * and nothing else in the suite would notice.
     */
    @Test
    void theModuleWriteJoinsTheCreatingTransaction() throws NoSuchMethodException {
        assertThat(PlatformService.class.getDeclaredMethod("create", CreateOrganizationRequest.class)
                .getAnnotation(Transactional.class)).as("@Transactional on create").isNotNull();
        assertThat(PlatformService.class.getDeclaredMethod("selfSignup", PublicSignupRequest.class)
                .getAnnotation(Transactional.class)).as("@Transactional on selfSignup").isNotNull();

        Transactional onReplace = ModuleEntitlementService.class
                .getDeclaredMethod("replace", Long.class, Set.class).getAnnotation(Transactional.class);
        assertThat(onReplace).as("@Transactional on replace").isNotNull();
        assertThat(onReplace.propagation()).as("replace must JOIN the creating transaction")
                .isEqualTo(Propagation.REQUIRED);
    }

    // ----- fixtures --------------------------------------------------------

    private CreateOrganizationRequest createRequest(OrganizationType type) {
        return createRequest(type, null);
    }

    private CreateOrganizationRequest createRequest(OrganizationType type, Set<ModuleName> modules) {
        return new CreateOrganizationRequest("acme-lab", "Acme Diagnostics", "Asha Rai",
                "asha@acme.test", "9800000000", "Kathmandu", null, null, PLAN_CODE,
                "asha", "asha@acme.test", "Asha Rai", "Str0ng!Passw0rd", type, modules);
    }

    private PublicSignupRequest validPublicSignup() {
        return new PublicSignupRequest("selfserve-lab", "Self Serve Diagnostics", "Bikash Thapa",
                "bikash@selfserve.test", "9811111111", "Pokhara", null, null, PLAN_CODE,
                "bikash", "bikash@selfserve.test", "Bikash Thapa", "Str0ng!Passw0rd");
    }
}
