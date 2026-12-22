package np.com.lims.platform;

import np.com.lims.branch.BranchRepository;
import np.com.lims.branch.entity.Branch;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.platform.dto.PlatformDtos.CancelSubscriptionRequest;
import np.com.lims.platform.dto.PlatformDtos.ChangeOrganizationStatusRequest;
import np.com.lims.platform.dto.PlatformDtos.ChangeSubscriptionRequest;
import np.com.lims.platform.dto.PlatformDtos.CreateOrganizationRequest;
import np.com.lims.platform.dto.PlatformDtos.DashboardResponse;
import np.com.lims.platform.dto.PlatformDtos.IntegrationAdoption;
import np.com.lims.platform.dto.PlatformDtos.OrganizationDetail;
import np.com.lims.platform.dto.PlatformDtos.OrganizationListItem;
import np.com.lims.platform.dto.PlatformDtos.OrganizationModulesDto;
import np.com.lims.platform.dto.PlatformDtos.OrganizationProvisioningDetails;
import np.com.lims.platform.dto.PlatformDtos.PlanDistributionPoint;
import np.com.lims.platform.dto.PlatformDtos.PlanDto;
import np.com.lims.platform.dto.PlatformDtos.PlatformSummary;
import np.com.lims.platform.dto.PlatformDtos.PublicSignupRequest;
import np.com.lims.platform.dto.PlatformDtos.RecentClinic;
import np.com.lims.platform.dto.PlatformDtos.SignupPoint;
import np.com.lims.platform.dto.PlatformDtos.SubscriptionDto;
import np.com.lims.platform.dto.PlatformDtos.UpcomingRenewal;
import np.com.lims.platform.dto.PlatformDtos.UpdateOrganizationRequest;
import np.com.lims.platform.dto.PlatformDtos.UpdateRolePermissionsRequest;
import np.com.lims.platform.dto.PlatformDtos.UpsertPlanRequest;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationStatus;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.entity.Subscription;
import np.com.lims.platform.entity.SubscriptionPlan;
import np.com.lims.platform.entity.SubscriptionStatus;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.rbac.repository.PermissionRepository;
import np.com.lims.rbac.repository.RoleRepository;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Platform-level clinic (organization) and subscription registry. Creating an organization here
 * establishes a real tenant boundary — every table isolated so far (see
 * {@code np.com.lims.common.tenant.TenantContext}) keeps this clinic's data fully separate from
 * every other's — and provisions its own default {@link np.com.lims.settings.entity.LaboratoryProfile}
 * and first {@code LAB_ADMINISTRATOR} login in the same call, whether created by a platform admin
 * ({@link #create}) or by the clinic itself via the public signup flow ({@link #selfSignup}).
 * IRD/payment/SMS/WhatsApp credentials default to this deployment's shared configuration but each
 * clinic can override with its own from Settings → Laboratory profile.
 */
@Service
public class PlatformService {

    private static final String MODULE = "PLATFORM";

    private final OrganizationRepository organizationRepository;
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final BranchRepository branchRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final np.com.lims.catalog.ParameterMasterService parameterMasterService;
    private final np.com.lims.communication.SmsTemplateService smsTemplateService;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final ModuleEntitlementService moduleEntitlementService;
    private final jakarta.persistence.EntityManager entityManager;

    public PlatformService(OrganizationRepository organizationRepository,
                           SubscriptionPlanRepository planRepository,
                           SubscriptionRepository subscriptionRepository,
                           BranchRepository branchRepository,
                           LaboratoryProfileService laboratoryProfileService,
                           np.com.lims.catalog.ParameterMasterService parameterMasterService,
                           np.com.lims.communication.SmsTemplateService smsTemplateService,
                           UserRepository userRepository,
                           RoleRepository roleRepository,
                           PermissionRepository permissionRepository,
                           PasswordEncoder passwordEncoder,
                           AuditService auditService,
                           ModuleEntitlementService moduleEntitlementService,
                           jakarta.persistence.EntityManager entityManager) {
        this.organizationRepository = organizationRepository;
        this.planRepository = planRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.branchRepository = branchRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.parameterMasterService = parameterMasterService;
        this.smsTemplateService = smsTemplateService;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
        this.moduleEntitlementService = moduleEntitlementService;
        this.entityManager = entityManager;
    }

    /**
     * Patient/user counts per organization, for the platform admin's cross-tenant view. Uses a
     * plain native SQL query, deliberately NOT a JPQL/Criteria query through the entity classes —
     * {@code Patient}/{@code User} both carry the {@code tenantFilter} Hibernate filter, which
     * (correctly, for every other caller) would silently restrict any entity-level query to only
     * the CALLING platform admin's own organization. Native SQL bypasses that filter entirely,
     * which is exactly what a genuinely cross-tenant admin read needs — every other query in this
     * codebase must stay entity-level precisely so the filter DOES apply; this is the one
     * deliberate, narrow exception, restricted to the platform module only.
     */
    private static final class TenantHealthSignals {
        long patients;
        long users;
        long ordersLast30Days;
        Instant lastActivityAt;
        long failedIrdCount;
        int onlineAnalyzers;
        int totalAnalyzers;
    }

    @SuppressWarnings("unchecked")
    private Map<Long, TenantHealthSignals> tenantHealthSignals() {
        Map<Long, TenantHealthSignals> map = new java.util.HashMap<>();
        List<Object[]> patientRows = entityManager
                .createNativeQuery("SELECT organization_id, COUNT(*) FROM patient GROUP BY organization_id")
                .getResultList();
        for (Object[] row : patientRows) {
            map.computeIfAbsent(((Number) row[0]).longValue(), k -> new TenantHealthSignals()).patients = ((Number) row[1]).longValue();
        }
        List<Object[]> userRows = entityManager
                .createNativeQuery("SELECT organization_id, COUNT(*) FROM app_user GROUP BY organization_id")
                .getResultList();
        for (Object[] row : userRows) {
            map.computeIfAbsent(((Number) row[0]).longValue(), k -> new TenantHealthSignals()).users = ((Number) row[1]).longValue();
        }
        Instant thirtyDaysAgo = Instant.now().minus(30, java.time.temporal.ChronoUnit.DAYS);
        try {
            List<Object[]> orderRows = entityManager
                    .createNativeQuery("SELECT organization_id, COUNT(*) FROM lab_order WHERE ordered_at >= :since GROUP BY organization_id")
                    .setParameter("since", java.sql.Timestamp.from(thirtyDaysAgo))
                    .getResultList();
            for (Object[] row : orderRows) {
                map.computeIfAbsent(((Number) row[0]).longValue(), k -> new TenantHealthSignals()).ordersLast30Days = ((Number) row[1]).longValue();
            }
        } catch (RuntimeException ignored) {
        }
        try {
            List<Object[]> activityRows = entityManager
                    .createNativeQuery("SELECT organization_id, MAX(created_at) FROM audit_log WHERE organization_id IS NOT NULL GROUP BY organization_id")
                    .getResultList();
            for (Object[] row : activityRows) {
                Object ts = row[1];
                Instant at = ts instanceof Instant i ? i
                        : ts instanceof java.sql.Timestamp t ? t.toInstant()
                        : ts instanceof java.time.LocalDateTime ldt ? ldt.toInstant(java.time.ZoneOffset.UTC)
                        : null;
                map.computeIfAbsent(((Number) row[0]).longValue(), k -> new TenantHealthSignals()).lastActivityAt = at;
            }
        } catch (RuntimeException ignored) {
        }
        try {
            List<Object[]> irdRows = entityManager
                    .createNativeQuery("SELECT organization_id, COUNT(*) FROM ird_submission WHERE status = 'FAILED' OR credit_note_status = 'FAILED' GROUP BY organization_id")
                    .getResultList();
            for (Object[] row : irdRows) {
                map.computeIfAbsent(((Number) row[0]).longValue(), k -> new TenantHealthSignals()).failedIrdCount = ((Number) row[1]).longValue();
            }
        } catch (RuntimeException ignored) {
        }
        try {
            Instant cutoff = Instant.now().minus(15, java.time.temporal.ChronoUnit.MINUTES);
            List<Object[]> analyzerRows = entityManager
                    .createNativeQuery("SELECT organization_id, COUNT(*), SUM(CASE WHEN last_seen_at >= :cutoff THEN 1 ELSE 0 END) FROM lab_analyzer WHERE active = 1 GROUP BY organization_id")
                    .setParameter("cutoff", java.sql.Timestamp.from(cutoff))
                    .getResultList();
            for (Object[] row : analyzerRows) {
                TenantHealthSignals s = map.computeIfAbsent(((Number) row[0]).longValue(), k -> new TenantHealthSignals());
                s.totalAnalyzers = ((Number) row[1]).intValue();
                s.onlineAnalyzers = row[2] != null ? ((Number) row[2]).intValue() : 0;
            }
        } catch (RuntimeException ignored) {
        }
        return map;
    }

    /**
     * How many clinics have their own fully-configured payment/IRD/SMS credentials (as opposed to
     * relying on this deployment's shared application.yml fallback). Same native-SQL rationale as
     * {@link #usageCounts()} — these credential entities also carry the tenant filter.
     */
    private IntegrationAdoption integrationAdoption(long totalOrganizations) {
        long payment = ((Number) entityManager.createNativeQuery(
                "SELECT COUNT(*) FROM payment_credentials WHERE " +
                        "(esewa_enabled = 1 AND esewa_merchant_code IS NOT NULL AND esewa_secret_key_enc IS NOT NULL) OR " +
                        "(khalti_enabled = 1 AND khalti_secret_key_enc IS NOT NULL)")
                .getSingleResult()).longValue();
        long ird = ((Number) entityManager.createNativeQuery(
                "SELECT COUNT(*) FROM ird_credentials WHERE ird_enabled = 1 AND ird_username IS NOT NULL " +
                        "AND ird_password_enc IS NOT NULL AND ird_seller_pan IS NOT NULL")
                .getSingleResult()).longValue();
        long sms = ((Number) entityManager.createNativeQuery(
                "SELECT COUNT(*) FROM sms_credentials WHERE sms_enabled = 1 AND sms_from IS NOT NULL AND sms_token_enc IS NOT NULL")
                .getSingleResult()).longValue();
        return new IntegrationAdoption(totalOrganizations, payment, ird, sms);
    }

    // ===== summary ================================================

    @Transactional(readOnly = true)
    public PlatformSummary summary() {
        List<Organization> all = organizationRepository.findAll();
        long trial = all.stream().filter(o -> o.getStatus() == OrganizationStatus.TRIAL).count();
        long active = all.stream().filter(o -> o.getStatus() == OrganizationStatus.ACTIVE).count();
        long suspended = all.stream().filter(o -> o.getStatus() == OrganizationStatus.SUSPENDED).count();
        long activeSubs = subscriptionRepository.countByStatus(SubscriptionStatus.ACTIVE);
        long pastDue = subscriptionRepository.countByStatus(SubscriptionStatus.PAST_DUE);

        BigDecimal mrr = all.stream()
                .map(o -> subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(o.getId()).orElse(null))
                .filter(s -> s != null && s.getStatus().isBillable())
                .map(s -> s.getPlan().getPriceMonthly())
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new PlatformSummary(all.size(), trial, active, suspended, activeSubs, pastDue, mrr);
    }

    /**
     * Every figure here is a real count from real timestamps — no fabricated trend line, no
     * interpolation. On a young/small deployment several of these will legitimately be sparse or
     * empty (e.g. a signups chart with only 1-2 months of real data) — that's the honest picture,
     * not a bug to paper over with synthetic history.
     */
    @Transactional(readOnly = true)
    public DashboardResponse dashboard() {
        List<Organization> all = organizationRepository.findAll();
        // A plain HashMap, not Collectors.toMap: a clinic with no subscription yet maps to a real
        // null here (relied on below), and Collectors.toMap's internal HashMap.merge throws NPE
        // the moment any value is null — regardless of the merge function.
        Map<Long, Subscription> currentByOrgId = new java.util.HashMap<>();
        all.forEach(o -> currentByOrgId.put(o.getId(),
                subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(o.getId()).orElse(null)));

        // Real monthly signup counts for the last 6 months, oldest first.
        java.time.YearMonth thisMonth = java.time.YearMonth.now(java.time.ZoneOffset.UTC);
        List<SignupPoint> signups = new java.util.ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            java.time.YearMonth ym = thisMonth.minusMonths(i);
            long count = all.stream()
                    .filter(o -> java.time.YearMonth.from(o.getCreatedAt().atZone(java.time.ZoneOffset.UTC)).equals(ym))
                    .count();
            signups.add(new SignupPoint(ym.toString(), count));
        }

        List<PlanDistributionPoint> planDistribution = currentByOrgId.values().stream()
                .filter(java.util.Objects::nonNull)
                .collect(java.util.stream.Collectors.groupingBy(s -> s.getPlan(), java.util.stream.Collectors.counting()))
                .entrySet().stream()
                .map(e -> new PlanDistributionPoint(e.getKey().getCode(), e.getKey().getName(), e.getValue()))
                .sorted(java.util.Comparator.comparing(PlanDistributionPoint::planCode))
                .toList();

        Instant now = Instant.now();
        Instant in30Days = now.plus(java.time.Duration.ofDays(30));
        // A mutable SimpleEntry, not Map.entry: the latter also rejects a null value the same way
        // Collectors.toMap did above, and a clinic with no subscription yet is exactly that null.
        List<UpcomingRenewal> upcomingRenewals = all.stream()
                .map(o -> new java.util.AbstractMap.SimpleEntry<>(o, currentByOrgId.get(o.getId())))
                .filter(e -> e.getValue() != null && e.getValue().getCurrentPeriodEnd() != null
                        && e.getValue().getStatus().isBillable()
                        && !e.getValue().getCurrentPeriodEnd().isBefore(now)
                        && e.getValue().getCurrentPeriodEnd().isBefore(in30Days))
                .sorted(java.util.Comparator.comparing(e -> e.getValue().getCurrentPeriodEnd()))
                .map(e -> new UpcomingRenewal(e.getKey().getId(), e.getKey().getName(), e.getValue().getPlan().getName(),
                        e.getValue().getStatus(), e.getValue().getCurrentPeriodEnd()))
                .toList();

        List<RecentClinic> recentClinics = all.stream()
                .sorted(java.util.Comparator.comparing(Organization::getCreatedAt).reversed())
                .limit(5)
                .map(o -> RecentClinic.from(o, currentByOrgId.get(o.getId())))
                .toList();

        IntegrationAdoption adoption = integrationAdoption(all.size());

        return new DashboardResponse(signups, planDistribution, upcomingRenewals, recentClinics, adoption);
    }

    // ===== plans ===================================================

    @Transactional(readOnly = true)
    public List<PlanDto> plans() {
        return planRepository.findAllByOrderByDisplayOrderAsc().stream().map(PlanDto::from).toList();
    }

    @Transactional
    public PlanDto upsertPlan(UpsertPlanRequest request) {
        SubscriptionPlan plan = planRepository.findByCodeIgnoreCase(request.code()).orElse(null);
        if (plan == null) {
            plan = SubscriptionPlan.create(request.code().trim().toUpperCase(), request.name().trim(),
                    request.priceMonthly(), request.maxUsers(), request.maxBranches(),
                    trimToNull(request.description()), request.displayOrder());
            plan = planRepository.save(plan);
            auditService.record(MODULE, "PLAN_CREATE", "SubscriptionPlan", plan.getId(),
                    "Created plan " + plan.getName(), null, PlanDto.from(plan));
        } else {
            plan.update(request.name().trim(), request.priceMonthly(), request.maxUsers(), request.maxBranches(),
                    trimToNull(request.description()), request.active(), request.displayOrder());
            auditService.record(MODULE, "PLAN_UPDATE", "SubscriptionPlan", plan.getId(),
                    "Updated plan " + plan.getName(), null, PlanDto.from(plan));
        }
        return PlanDto.from(plan);
    }

    // ===== organizations ============================================

    @Transactional(readOnly = true)
    public Page<OrganizationListItem> search(String query, OrganizationStatus status, boolean pastDue, Pageable pageable) {
        return search(query, status, null, pastDue, pageable);
    }

    @Transactional(readOnly = true)
    public Page<OrganizationListItem> search(String query, OrganizationStatus status, OrganizationType type, boolean pastDue, Pageable pageable) {
        Map<Long, TenantHealthSignals> signals = tenantHealthSignals();
        return organizationRepository.search(trimToNull(query), status, type, pastDue, pageable)
                .map(o -> {
                    TenantHealthSignals s = signals.get(o.getId());
                    return OrganizationListItem.from(
                            o,
                            currentSubscription(o.getId()),
                            s == null ? 0L : s.patients,
                            s == null ? 0L : s.users,
                            s == null ? 0L : s.ordersLast30Days,
                            s == null ? null : s.lastActivityAt,
                            s == null ? 0L : s.failedIrdCount,
                            s == null ? 0 : s.onlineAnalyzers,
                            s == null ? 0 : s.totalAnalyzers);
                });
    }

    @Transactional(readOnly = true)
    public OrganizationDetail get(Long id) {
        Organization org = load(id);
        List<Subscription> history = subscriptionRepository.findByOrganizationIdOrderByStartedAtDesc(id);
        return OrganizationDetail.from(org, history);
    }

    /** How long a self-signed-up clinic's trial runs before its subscription needs a real plan. */
    private static final int SELF_SIGNUP_TRIAL_DAYS = 14;

    /**
     * Platform-console onboarding. The clinic's entitlement is exactly what the operator ticked
     * ({@code request.modules()}) and, when the body carried no module set at all, the chosen
     * type's preset. An empty set is honoured as "every optional module off", which is why this
     * tests for {@code null} rather than for emptiness.
     */
    @Transactional
    public OrganizationDetail create(CreateOrganizationRequest request) {
        OrganizationType type = Objects.requireNonNull(request.organizationType(), "organizationType");
        Set<ModuleName> modules = request.modules() == null ? type.presetModules() : request.modules();
        Provisioned p = provision(request, type, modules, null);
        auditService.record(MODULE, "ORGANIZATION_CREATE", "Organization", p.organization().getId(),
                "Created clinic " + p.organization().getName() + " on plan " + p.plan().getName()
                        + " as " + type + " with modules " + sortedNames(p.modules()), null,
                OrganizationDetail.from(p.organization(), List.of(p.subscription())));
        return get(p.organization().getId());
    }

    /**
     * The public, unauthenticated signup path — same provisioning as {@link #create}, but always
     * on a fixed {@value #SELF_SIGNUP_TRIAL_DAYS}-day trial (an admin-created clinic's trial is
     * left open-ended, since that path is typically a negotiated/sales-assisted onboarding).
     * Deliberately does NOT record the audit entry itself — {@code audit_log.organization_id} has
     * a foreign key to {@code organization.id}, and {@code AuditService.record} runs in its own
     * {@code REQUIRES_NEW} transaction (its own DB connection); writing an audit row that
     * references the brand-new organization while THIS transaction (which inserted that
     * organization) is still open makes the FK check block on this transaction's own uncommitted
     * row from a different connection — a guaranteed lock-wait timeout, confirmed live. The
     * caller ({@link np.com.lims.platform.web.PublicSignupController}) records the audit entry in
     * a second, separate call after this transaction has committed, once the organization row is
     * durably there for the FK check to see immediately.
     *
     * <p><strong>The type and module set are fixed here, never taken from the caller.</strong>
     * {@link PublicSignupRequest} carries neither field — see its javadoc — and this method always
     * provisions {@link OrganizationType#SELF_SIGNUP_DEFAULT} with that type's preset. There is no
     * overload of this method taking {@link CreateOrganizationRequest}: the whole point of the
     * split is that the entitlement-bearing request type can never be bound on the anonymous path.
     */
    @Transactional
    public OrganizationDetail selfSignup(PublicSignupRequest request) {
        Instant trialEnd = Instant.now().plus(SELF_SIGNUP_TRIAL_DAYS, java.time.temporal.ChronoUnit.DAYS);
        OrganizationType type = OrganizationType.SELF_SIGNUP_DEFAULT;
        Provisioned p = provision(request, type, type.presetModules(), trialEnd);
        return get(p.organization().getId());
    }

    /**
     * Second half of self-signup — see {@link #selfSignup}'s javadoc for why this is a separate
     * transaction. Sets {@code TenantContext} explicitly (there is no authenticated operator on
     * this path for {@code TenantFilterInterceptor} to have set it from) and clears it straight
     * after, exactly the way it's normally set/cleared per-request by that interceptor.
     */
    @Transactional
    public void recordSelfSignupAudit(Long organizationId) {
        Organization org = load(organizationId);
        Subscription subscription = currentSubscription(organizationId);
        np.com.lims.common.tenant.TenantContext.set(organizationId);
        try {
            auditService.record(MODULE, "ORGANIZATION_SELF_SIGNUP", "Organization", organizationId,
                    "Clinic " + org.getName() + " self-signed-up"
                            + (subscription == null ? "" : " on plan " + subscription.getPlan().getName())
                            + " (" + SELF_SIGNUP_TRIAL_DAYS + "-day trial)", null, null);
        } finally {
            np.com.lims.common.tenant.TenantContext.clear();
        }
    }

    private record Provisioned(Organization organization, SubscriptionPlan plan, Subscription subscription,
                               Set<ModuleName> modules) {
    }

    /**
     * The one path that creates a clinic, for both {@link #create} and {@link #selfSignup}.
     *
     * <p>{@code type} and {@code modules} are parameters rather than fields read off
     * {@code request}: {@link OrganizationProvisioningDetails} deliberately declares neither, so
     * the entitlement a new clinic gets is always the caller's explicit decision and the
     * anonymous path has nothing it could pass through. The type is set on the entity here on
     * every path — never left to {@code Organization}'s field default, which exists only so that a
     * path which forgets gets the narrowest preset rather than the whole product.
     *
     * <p>{@code modules} is validated before anything is written, so a rejected request leaves no
     * organization behind, and the rows are written through
     * {@link ModuleEntitlementService#replace} <em>inside this transaction</em> (it is
     * {@code @Transactional} on the default {@code REQUIRED} propagation, so it joins rather than
     * commits separately). A clinic therefore either exists with its full module set or does not
     * exist: it is never left in the row-less state {@code ModuleEntitlementService} has to fail
     * open on.
     */
    private Provisioned provision(OrganizationProvisioningDetails request, OrganizationType type,
                                  Set<ModuleName> modules, Instant trialPeriodEnd) {
        Objects.requireNonNull(type, "organizationType");
        requireSettableModules(modules);
        String slug = request.slug().trim().toLowerCase();
        if (organizationRepository.existsBySlugIgnoreCase(slug)) {
            throw ApiException.conflict("A clinic with slug \"" + slug + "\" already exists");
        }
        SubscriptionPlan plan = planRepository.findByCodeIgnoreCase(request.planCode())
                .orElseThrow(() -> ApiException.notFound("Subscription plan", request.planCode()));
        if (!plan.isActive()) {
            throw ApiException.conflict("Plan " + plan.getName() + " is not active and can't be offered to a new clinic");
        }

        Organization org = Organization.create(slug, request.name().trim());
        org.update(request.name().trim(), trimToNull(request.contactName()), trimToNull(request.contactEmail()),
                trimToNull(request.contactPhone()), trimToNull(request.city()), trimToNull(request.notes()),
                trimToNull(request.pan()));
        org.setOrganizationType(type);
        Organization saved = organizationRepository.save(org);
        // Straight after the organization row and in the same transaction, so the clinic is never
        // visible — to an authorization check or to its first admin logging in — without its
        // entitlement. Rows for every optional module, on or off, also keep it out of the
        // "never provisioned" state that resolve() has to fail open on.
        moduleEntitlementService.replace(saved.getId(), modules);

        Subscription subscription = Subscription.start(saved, plan, SubscriptionStatus.TRIALING, trialPeriodEnd,
                "Initial subscription on clinic creation");
        subscriptionRepository.save(subscription);
        laboratoryProfileService.ensureProvisioned(saved.getId(), saved.getName());
        parameterMasterService.seedDefaults(saved.getId());
        smsTemplateService.seedDefaults(saved.getId());
        Branch mainBranch = Branch.createForOrganization(saved.getId(), "MAIN", "Main Branch");
        mainBranch.update("Main Branch", null, saved.getCity(), saved.getContactPhone(), saved.getContactEmail());
        branchRepository.save(mainBranch);

        // No need to pre-check username uniqueness here: this new organization has no users yet,
        // and app_user's uniqueness is (organization_id, username) — a duplicate is only possible
        // within the SAME org, which the DB constraint itself enforces on save.
        Role adminRole = roleRepository.findByName(RoleName.LAB_ADMINISTRATOR)
                .orElseThrow(() -> new ApiException(ErrorCode.INTERNAL_ERROR, "LAB_ADMINISTRATOR role is not seeded"));
        User adminUser = User.createForOrganization(saved.getId(), request.adminUsername().trim(),
                request.adminEmail().trim().toLowerCase(), passwordEncoder.encode(request.adminPassword()),
                request.adminFullName().trim(), null);
        adminUser.addRole(adminRole);
        userRepository.save(adminUser);

        return new Provisioned(saved, plan, subscription, modules);
    }

    /** Active plans only, for the public pricing/signup page — never expose a deactivated plan there. */
    @Transactional(readOnly = true)
    public List<PlanDto> publicPlans() {
        return planRepository.findAllByOrderByDisplayOrderAsc().stream()
                .filter(SubscriptionPlan::isActive)
                .map(PlanDto::from)
                .toList();
    }

    @Transactional
    public OrganizationDetail update(Long id, UpdateOrganizationRequest request) {
        Organization org = load(id);
        org.update(request.name().trim(), trimToNull(request.contactName()), trimToNull(request.contactEmail()),
                trimToNull(request.contactPhone()), trimToNull(request.city()), trimToNull(request.notes()),
                trimToNull(request.pan()));
        auditService.record(MODULE, "ORGANIZATION_UPDATE", "Organization", id,
                "Updated clinic " + org.getName(), null, null);
        return get(id);
    }

    @Transactional
    public OrganizationDetail changeStatus(Long id, ChangeOrganizationStatusRequest request) {
        Organization org = load(id);
        OrganizationStatus before = org.getStatus();
        org.setStatus(request.status());
        auditService.record(MODULE, "ORGANIZATION_STATUS_CHANGE", "Organization", id,
                "Changed clinic " + org.getName() + " status " + before + " -> " + request.status(), null, null);
        return get(id);
    }

    // ===== module entitlement — the clinic's type and the modules it may reach ==============
    // Enforcement lives in ModuleEntitlementService/ModuleEntitlement; these three are the only
    // way a human changes what it enforces, and both mutators audit before/after and then evict.

    /**
     * What one clinic is entitled to: its assigned type, the optional modules currently on, and
     * the catalogue a console may offer as toggles. {@code enabled} comes from
     * {@link ModuleEntitlementService#resolve}, i.e. from the same answer every authorization
     * check reads, rather than from a second read of the rows — so the console can never show an
     * operator a set that differs from the one being enforced.
     */
    @Transactional(readOnly = true)
    public OrganizationModulesDto modules(Long organizationId) {
        Organization org = load(organizationId);
        return new OrganizationModulesDto(
                org.getOrganizationType(),
                moduleEntitlementService.resolve(organizationId).enabled(),
                ModuleName.optional());
    }

    /**
     * Replaces the clinic's enabled set with exactly {@code modules}, leaving its
     * {@link OrganizationType} untouched — a clinic diverging from its type is the normal case
     * (see {@link OrganizationType}), so this deliberately does not re-type the clinic to
     * {@code CUSTOM} or anything else.
     *
     * <p><strong>{@link ModuleName#CORE} is rejected, not silently dropped.</strong>
     * {@code ModuleEntitlementService.replace} would strip it anyway and no preset contains it,
     * so core cannot be switched off through any path; refusing the request outright is what
     * stops a caller believing it ever did something. An empty set is legal and means every
     * optional module off.
     *
     * <p><strong>This is not an instant toggle.</strong> The entitlement cache is evicted here,
     * which makes the change immediate on THIS instance, but a deployment runs more than one and
     * eviction does not cross JVMs: another instance can keep serving the previous entitlement
     * until its own entry ages out, bounded by {@code ModuleEntitlementService}'s 60-second TTL.
     * A user already signed in elsewhere may therefore keep — or lack — access for up to a
     * minute. Tell operators that, rather than implying the change lands everywhere at once.
     */
    @Transactional
    public void setModules(Long organizationId, Set<ModuleName> modules) {
        requireSettableModules(modules);
        Organization org = load(organizationId);
        List<String> before = sortedNames(moduleEntitlementService.resolve(organizationId).enabled());
        moduleEntitlementService.replace(organizationId, modules);
        auditService.record(MODULE, "ORGANIZATION_MODULES_UPDATE", "Organization", organizationId,
                "Set enabled modules for clinic " + org.getName() + " to " + sortedNames(modules),
                before, sortedNames(modules));
        moduleEntitlementService.evict(organizationId);
    }

    /**
     * Assigns a type and <strong>re-applies that type's preset over the module set</strong>,
     * overwriting whatever the operator had diverged to — which is why the console confirms first
     * and why the audit entry carries the previous module set as well as the previous type: the
     * before/after is the only record of what the re-apply overwrote.
     *
     * <p>The preset can never switch {@link ModuleName#CORE} on or off: no
     * {@link OrganizationType#presetModules()} contains it, and {@code replace} strips it
     * regardless.
     *
     * <p>Same propagation caveat as {@link #setModules}: immediate on this instance, bounded by
     * the 60-second TTL on every other one.
     */
    @Transactional
    public void setOrganizationType(Long organizationId, OrganizationType type) {
        Objects.requireNonNull(type, "type");
        Organization org = load(organizationId);
        OrganizationType previousType = org.getOrganizationType();
        List<String> previousModules = sortedNames(moduleEntitlementService.resolve(organizationId).enabled());

        org.setOrganizationType(type);
        moduleEntitlementService.applyPreset(organizationId, type);

        auditService.record(MODULE, "ORGANIZATION_TYPE_CHANGE", "Organization", organizationId,
                "Changed clinic " + org.getName() + " type " + previousType + " -> " + type
                        + ", re-applying that type's module preset",
                new TypeSnapshot(previousType, previousModules),
                new TypeSnapshot(type, sortedNames(type.presetModules())));
        moduleEntitlementService.evict(organizationId);
    }

    /** Audit before/after for a type change, which moves two things at once: the type and the modules. */
    private record TypeSnapshot(OrganizationType type, List<String> modules) {
    }

    /**
     * The one gate on any caller-supplied module set, shared by {@link #setModules} and by
     * onboarding ({@link #provision}) so both answer a bad set identically rather than drifting
     * apart.
     *
     * <p>A JSON array may legally carry a null element, which an {@code EnumSet} cannot hold —
     * caught here so a malformed body is a 400 rather than an NPE out of {@code replace()}.
     * Streamed rather than {@code contains(null)}, which {@code Set.of()} answers with an NPE of
     * its own.
     *
     * <p>{@link ModuleName#CORE} is <strong>rejected, not silently dropped</strong>:
     * {@code replace} strips it anyway and no preset contains it, so core can never be switched
     * off through any path; refusing outright is what stops a caller believing it ever did
     * something. A conflict (409) rather than a validation error, because the request is
     * well-formed — it asks for something that is never permitted.
     */
    private static void requireSettableModules(Set<ModuleName> modules) {
        Objects.requireNonNull(modules, "modules");
        if (modules.stream().anyMatch(Objects::isNull)) {
            throw ApiException.badRequest("modules must not contain a null entry");
        }
        if (modules.contains(ModuleName.CORE)) {
            throw ApiException.conflict("CORE is always on for every clinic and cannot be set through this API — "
                    + "send only optional modules (" + sortedNames(ModuleName.optional()) + ")");
        }
    }

    /** Stable, diffable audit rendering — a set's own iteration order is not something to store. */
    private static List<String> sortedNames(Set<ModuleName> modules) {
        return modules.stream().map(Enum::name).sorted().toList();
    }

    // ===== subscriptions ============================================

    @Transactional
    public SubscriptionDto changeSubscription(Long organizationId, ChangeSubscriptionRequest request) {
        Organization org = load(organizationId);
        SubscriptionPlan plan = planRepository.findByCodeIgnoreCase(request.planCode())
                .orElseThrow(() -> ApiException.notFound("Subscription plan", request.planCode()));

        Subscription current = subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(organizationId)
                .orElse(null);
        Subscription subscription;
        if (current != null && current.getStatus() != SubscriptionStatus.CANCELLED) {
            current.changePlan(plan);
            current.changeStatus(request.status());
            if (request.currentPeriodEnd() != null) {
                current.renewUntil(request.currentPeriodEnd());
            }
            subscription = current;
        } else {
            subscription = Subscription.start(org, plan, request.status(), request.currentPeriodEnd(),
                    trimToNull(request.note()));
            subscriptionRepository.save(subscription);
        }
        auditService.record(MODULE, "SUBSCRIPTION_CHANGE", "Organization", organizationId,
                "Set " + org.getName() + " to plan " + plan.getName() + " (" + request.status() + ")", null, null);
        return SubscriptionDto.from(subscription);
    }

    @Transactional
    public SubscriptionDto cancelSubscription(Long organizationId, CancelSubscriptionRequest request) {
        Organization org = load(organizationId);
        Subscription current = subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(organizationId)
                .orElseThrow(() -> ApiException.conflict("This clinic has no subscription to cancel"));
        current.cancel(request.reason().trim());
        auditService.record(MODULE, "SUBSCRIPTION_CANCEL", "Organization", organizationId,
                "Cancelled subscription for " + org.getName() + ": " + request.reason(), null, null);
        return SubscriptionDto.from(current);
    }

    // ===== roles & permissions ========================================
    // Global (not tenant-scoped) — role/permission/role_permission carry no organization_id, so
    // these deliberately live here (PERM_PLATFORM_MANAGE) rather than in AdminService's per-clinic
    // role listing (PERM_ROLE_READ) — a per-clinic admin can VIEW the shared role/permission
    // matrix (see AdminService.roles()) but only a platform admin may CHANGE it, since a change
    // here affects every clinic on the platform at once.

    @Transactional(readOnly = true)
    public List<np.com.lims.admin.dto.AdminDtos.RoleResponse> roles() {
        return roleRepository.findAllByOrderByNameAsc().stream()
                .map(np.com.lims.admin.dto.AdminDtos.RoleResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<String> permissionNames() {
        return permissionRepository.findAllByOrderByNameAsc().stream().map(p -> p.getName().name()).toList();
    }

    @Transactional
    public np.com.lims.admin.dto.AdminDtos.RoleResponse updateRolePermissions(Long roleId, UpdateRolePermissionsRequest request) {
        Role role = roleRepository.findById(roleId).orElseThrow(() -> ApiException.notFound("Role", roleId));

        Set<PermissionName> wanted = request.permissionNames().stream().map(name -> {
            try {
                return PermissionName.valueOf(name);
            } catch (IllegalArgumentException ex) {
                throw ApiException.conflict("Unknown permission: " + name);
            }
        }).collect(java.util.stream.Collectors.toSet());

        List<Permission> resolved = permissionRepository.findByNameIn(wanted);

        // Lockout guard: reject a change that would leave NO role anywhere on the platform holding
        // PERM_PLATFORM_MANAGE — that permission is what makes this very endpoint reachable, so
        // losing it entirely would be an unrecoverable self-lockout with no way back in through the UI.
        boolean keepsPlatformManage = wanted.contains(PermissionName.PLATFORM_MANAGE);
        if (!keepsPlatformManage) {
            boolean anyOtherRoleHasIt = roleRepository.findAllByOrderByNameAsc().stream()
                    .filter(r -> !r.getId().equals(roleId))
                    .flatMap(r -> r.getPermissions().stream())
                    .anyMatch(p -> p.getName() == PermissionName.PLATFORM_MANAGE);
            if (!anyOtherRoleHasIt) {
                throw ApiException.conflict(
                        "Refusing to remove PLATFORM_MANAGE from every role — this would lock every admin out of platform administration");
            }
        }

        Set<Permission> before = Set.copyOf(role.getPermissions());
        role.replacePermissions(Set.copyOf(resolved));
        auditService.record(MODULE, "ROLE_PERMISSIONS_UPDATE", "Role", roleId,
                "Updated permissions for role " + role.getName() + " to " + wanted,
                before.stream().map(p -> p.getName().name()).sorted().toList(),
                wanted.stream().map(Enum::name).sorted().toList());
        return np.com.lims.admin.dto.AdminDtos.RoleResponse.from(role);
    }

    // ===== helpers ===================================================

    private Subscription currentSubscription(Long organizationId) {
        return subscriptionRepository.findFirstByOrganizationIdOrderByStartedAtDesc(organizationId).orElse(null);
    }

    private Organization load(Long id) {
        return organizationRepository.findById(id).orElseThrow(() -> ApiException.notFound("Organization", id));
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
