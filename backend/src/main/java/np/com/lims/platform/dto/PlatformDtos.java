package np.com.lims.platform.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationStatus;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.entity.Subscription;
import np.com.lims.platform.entity.SubscriptionPlan;
import np.com.lims.platform.entity.SubscriptionStatus;
import np.com.lims.security.StrongPassword;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class PlatformDtos {

    private PlatformDtos() {
    }

    // ----- requests ---------------------------------------------------

    /**
     * Full replace, not merge: the permissions list is the complete desired set for the role.
     * Global (not tenant-scoped) — role/permission are shared platform-wide, so this deliberately
     * requires PERM_PLATFORM_MANAGE rather than the per-clinic PERM_ROLE_WRITE (which every
     * clinic's own SUPER_ADMIN holds and would otherwise let one clinic change every other
     * clinic's role definitions).
     */
    public record UpdateRolePermissionsRequest(@NotNull List<String> permissionNames) {
    }

    /**
     * Everything {@code PlatformService.provision} needs that is identical on both onboarding
     * paths — the clinic's own details, its plan, and its first admin login. Deliberately does
     * <strong>not</strong> declare {@code organizationType()} or {@code modules()}: entitlement is
     * the one thing the two paths must not share, so {@code provision} takes those as explicit
     * parameters chosen by the caller rather than reading them off the request.
     *
     * <p>Sealed so the set of onboarding request types stays the two that exist here; a third one
     * cannot be declared elsewhere and quietly inherit a provisioning path.
     */
    public sealed interface OrganizationProvisioningDetails
            permits CreateOrganizationRequest, PublicSignupRequest {
        String slug();

        String name();

        String contactName();

        String contactEmail();

        String contactPhone();

        String city();

        String notes();

        String pan();

        String planCode();

        String adminUsername();

        String adminEmail();

        String adminFullName();

        String adminPassword();
    }

    /**
     * Platform-console onboarding, behind {@code PERM_PLATFORM_MANAGE}. This is the only request
     * type that may name an entitlement, and it is never bound on a public path — see
     * {@link PublicSignupRequest}.
     *
     * <p>{@code organizationType} is required: a new clinic's preset is a deliberate choice by the
     * operator, never the {@code Organization} field default silently taking effect.
     *
     * <p>{@code modules} is optional and means "the operator ticked exactly these" — the console
     * prefills the type's preset and leaves it editable, so a diverging set is the normal case.
     * {@code null} (absent from the body) means "use the type's preset". An empty array is a
     * different, equally legal answer: every optional module off. {@link ModuleName#CORE} in the
     * set is rejected with the same conflict {@code PlatformService.setModules} raises, rather
     * than silently dropped.
     */
    public record CreateOrganizationRequest(
            @NotBlank @Size(max = 64) String slug,
            @NotBlank @Size(max = 160) String name,
            @Size(max = 160) String contactName,
            @Email @Size(max = 160) String contactEmail,
            @Size(max = 32) String contactPhone,
            @Size(max = 120) String city,
            @Size(max = 1000) String notes,
            @Size(max = 20) String pan,
            @NotBlank String planCode,
            @NotBlank @Size(max = 64) String adminUsername,
            @NotBlank @Email @Size(max = 160) String adminEmail,
            @NotBlank @Size(max = 160) String adminFullName,
            /** Same policy and message as the reset-password flow — see {@link StrongPassword}. */
            @StrongPassword String adminPassword,
            @NotNull OrganizationType organizationType,
            Set<ModuleName> modules
    ) implements OrganizationProvisioningDetails {
    }

    /**
     * Self-serve clinic signup, bound by {@code PublicSignupController} at the
     * <strong>unauthenticated</strong> {@code POST /public/signup} ({@code SecurityConfig}'s
     * {@code PUBLIC_ENDPOINTS}).
     *
     * <p><strong>This record exists so that entitlement cannot be requested anonymously.</strong>
     * It is a copy of {@link CreateOrganizationRequest} minus {@code organizationType} and
     * {@code modules}; a single shared record with an optional {@code modules} set would let an
     * anonymous caller self-provision a clinic entitled to the entire product. The fields are
     * absent rather than ignored on purpose: there is nothing here to bind, to log, or for a
     * later change to start honouring by accident, and an extra {@code "modules"} key in the body
     * is simply not a property of this type. {@code PlatformService.selfSignup} always provisions
     * {@link OrganizationType#SELF_SIGNUP_DEFAULT} and that type's preset.
     *
     * <p>Keep it a separate record rather than a subset view of the other: the whole guarantee is
     * that the two request shapes cannot drift back into one.
     */
    public record PublicSignupRequest(
            @NotBlank @Size(max = 64) String slug,
            @NotBlank @Size(max = 160) String name,
            @Size(max = 160) String contactName,
            @Email @Size(max = 160) String contactEmail,
            @Size(max = 32) String contactPhone,
            @Size(max = 120) String city,
            @Size(max = 1000) String notes,
            @Size(max = 20) String pan,
            @NotBlank String planCode,
            @NotBlank @Size(max = 64) String adminUsername,
            @NotBlank @Email @Size(max = 160) String adminEmail,
            @NotBlank @Size(max = 160) String adminFullName,
            /** Same policy and message as the reset-password flow — see {@link StrongPassword}. */
            @StrongPassword String adminPassword
    ) implements OrganizationProvisioningDetails {
    }

    public record UpdateOrganizationRequest(
            @NotBlank @Size(max = 160) String name,
            @Size(max = 160) String contactName,
            @Email @Size(max = 160) String contactEmail,
            @Size(max = 32) String contactPhone,
            @Size(max = 120) String city,
            @Size(max = 1000) String notes,
            @Size(max = 20) String pan
    ) {
    }

    public record ChangeOrganizationStatusRequest(@NotNull OrganizationStatus status) {
    }

    public record UpsertPlanRequest(
            @NotBlank @Size(max = 40) String code,
            @NotBlank @Size(max = 120) String name,
            @NotNull @DecimalMin("0.0") BigDecimal priceMonthly,
            @Min(1) int maxUsers,
            @Min(1) int maxBranches,
            @Size(max = 500) String description,
            boolean active,
            int displayOrder
    ) {
    }

    public record ChangeSubscriptionRequest(
            @NotBlank String planCode,
            @NotNull SubscriptionStatus status,
            Instant currentPeriodEnd,
            @Size(max = 500) String note
    ) {
    }

    public record CancelSubscriptionRequest(@NotBlank @Size(max = 500) String reason) {
    }

    /**
     * Full replace, not merge: {@code modules} is the complete set of OPTIONAL modules that should
     * end up switched on, and every optional module absent from it is switched off.
     *
     * <p>{@link ModuleName#CORE} is rejected rather than ignored — see
     * {@code PlatformService#setModules}. An empty set is legal and means "optional modules all
     * off" (core access remains, since core is never row-driven).
     */
    public record SetModulesRequest(@NotNull Set<ModuleName> modules) {
    }

    /**
     * Changing the type RE-APPLIES that type's module preset over whatever the operator had
     * diverged to, so the caller is expected to confirm first. Setting modules does the reverse:
     * it never touches the type.
     */
    public record SetOrganizationTypeRequest(@NotNull OrganizationType type) {
    }

    // ----- responses ------------------------------------------------

    public record PlanDto(Long id, String code, String name, BigDecimal priceMonthly, int maxUsers,
                          int maxBranches, String description, boolean active, int displayOrder) {
        public static PlanDto from(SubscriptionPlan p) {
            return new PlanDto(p.getId(), p.getCode(), p.getName(), p.getPriceMonthly(), p.getMaxUsers(),
                    p.getMaxBranches(), p.getDescription(), p.isActive(), p.getDisplayOrder());
        }
    }

    public record SubscriptionDto(Long id, PlanDto plan, SubscriptionStatus status, Instant startedAt,
                                  Instant currentPeriodEnd, Instant cancelledAt, String cancelReason, String note) {
        public static SubscriptionDto from(Subscription s) {
            return new SubscriptionDto(s.getId(), PlanDto.from(s.getPlan()), s.getStatus(), s.getStartedAt(),
                    s.getCurrentPeriodEnd(), s.getCancelledAt(), s.getCancelReason(), s.getNote());
        }
    }

    public record OrganizationListItem(Long id, String slug, String name, String contactEmail, String city,
                                       OrganizationStatus status, OrganizationType organizationType,
                                       String planName, SubscriptionStatus subscriptionStatus,
                                       Instant createdAt, long patientCount, long userCount,
                                       long ordersLast30Days, Instant lastActivityAt,
                                       long failedIrdCount, int onlineAnalyzers, int totalAnalyzers) {
        public static OrganizationListItem from(Organization o, Subscription current, long patientCount, long userCount,
                                                long ordersLast30Days, Instant lastActivityAt,
                                                long failedIrdCount, int onlineAnalyzers, int totalAnalyzers) {
            return new OrganizationListItem(o.getId(), o.getSlug(), o.getName(), o.getContactEmail(), o.getCity(),
                    o.getStatus(), o.getOrganizationType(),
                    current == null ? null : current.getPlan().getName(),
                    current == null ? null : current.getStatus(), o.getCreatedAt(), patientCount, userCount,
                    ordersLast30Days, lastActivityAt, failedIrdCount, onlineAnalyzers, totalAnalyzers);
        }
    }

    /**
     * {@code organizationType} is the clinic's assigned preset, reported here so that every
     * onboarding response states what the clinic was actually provisioned as — including the
     * public signup response, where the type is fixed by the server and the caller never named it.
     * It is intent only; {@link OrganizationModulesDto#enabled()} is what gets enforced.
     */
    public record OrganizationDetail(Long id, String slug, String name, String contactName, String contactEmail,
                                     String contactPhone, String city, String pan, OrganizationStatus status,
                                     OrganizationType organizationType, String notes, Instant createdAt,
                                     List<SubscriptionDto> subscriptionHistory) {
        public static OrganizationDetail from(Organization o, List<Subscription> history) {
            return new OrganizationDetail(o.getId(), o.getSlug(), o.getName(), o.getContactName(), o.getContactEmail(),
                    o.getContactPhone(), o.getCity(), o.getPan(), o.getStatus(), o.getOrganizationType(),
                    o.getNotes(), o.getCreatedAt(), history.stream().map(SubscriptionDto::from).toList());
        }
    }

    /**
     * One clinic's entitlement as the super admin console needs it: the {@code type} it was last
     * assigned, the optional modules currently {@code enabled} for it, and the {@code catalogue}
     * the console may offer as toggles.
     *
     * <p>{@code catalogue} is {@link ModuleName#optional()} — {@link ModuleName#CORE} is
     * deliberately absent, because core is always on and is not something any caller may switch.
     * A console rendering a checkbox per catalogue entry therefore cannot even draw a core
     * toggle, which is the point.
     *
     * <p>{@code enabled} is the clinic's <em>effective</em> entitlement as every authorization
     * check reads it, so a clinic that was never provisioned (no {@code organization_module} rows
     * at all) reports every optional module as enabled — that is the documented fail-open, shown
     * here as what it actually is rather than as an empty set the operator would misread.
     */
    public record OrganizationModulesDto(OrganizationType type, Set<ModuleName> enabled, Set<ModuleName> catalogue) {
    }

    public record PlatformSummary(long totalOrganizations, long trialOrganizations, long activeOrganizations,
                                  long suspendedOrganizations, long activeSubscriptions, long pastDueSubscriptions,
                                  BigDecimal monthlyRecurringRevenue) {
    }

    // ----- dashboard ---------------------------------------------------

    /** One calendar month's real signup count — never a fabricated or interpolated trend. */
    public record SignupPoint(String month, long count) {
    }

    public record PlanDistributionPoint(String planCode, String planName, long count) {
    }

    public record UpcomingRenewal(Long organizationId, String organizationName, String planName,
                                  SubscriptionStatus status, Instant currentPeriodEnd) {
    }

    public record RecentClinic(Long id, String name, String slug, OrganizationStatus status,
                               String planName, Instant createdAt) {
        public static RecentClinic from(Organization o, Subscription current) {
            return new RecentClinic(o.getId(), o.getName(), o.getSlug(), o.getStatus(),
                    current == null ? null : current.getPlan().getName(), o.getCreatedAt());
        }
    }

    /**
     * How many clinics have configured their OWN payment/IRD/SMS credentials (Settings page) vs.
     * still relying on this deployment's shared application.yml defaults. {@code totalOrganizations}
     * is the denominator for all three counts.
     */
    public record IntegrationAdoption(long totalOrganizations, long paymentConfigured, long irdConfigured,
                                      long smsConfigured) {
    }

    public record DashboardResponse(List<SignupPoint> signupsByMonth, List<PlanDistributionPoint> planDistribution,
                                    List<UpcomingRenewal> upcomingRenewals, List<RecentClinic> recentClinics,
                                    IntegrationAdoption integrationAdoption) {
    }
}
