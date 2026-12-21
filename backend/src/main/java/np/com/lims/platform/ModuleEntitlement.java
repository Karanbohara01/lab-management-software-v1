package np.com.lims.platform;

import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.PermissionName;
import np.com.lims.user.entity.User;

import java.util.Collections;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * What one clinic is entitled to, as an immutable value: the set of <em>optional</em>
 * {@link ModuleName}s that are switched on for it.
 *
 * <p>{@link #allows(PermissionName)} is the one question callers ask. It answers {@code true}
 * unconditionally for a permission whose module {@link ModuleName#isCore() isCore()} — core
 * access is never row-driven, so a stored {@code organization_module} row for {@code CORE} with
 * {@code enabled = false} is ignored rather than honoured. ({@code OrganizationModule} can hold
 * such a row; this type is what makes it harmless. {@code ModuleEntitlementService} additionally
 * keeps {@code CORE} out of {@link #enabled} so the set stays a pure "optional modules on" set.)
 *
 * <p>This answers only "is this clinic entitled to the module this permission belongs to?". It is
 * one half of the gate: the user's own role permissions are the other, and the two are
 * intersected by {@link #effectivePermissions(User, ModuleEntitlement)}. An entitlement therefore
 * never grants anything a role does not already hold.
 */
public record ModuleEntitlement(Set<ModuleName> enabled) {

    /**
     * Every optional module on — what an organization with no {@code organization_module} rows at
     * all resolves to (the deliberate fail-open for a clinic a migration or provisioning path
     * missed; see {@code ModuleEntitlementService#resolve}). Core is allowed by
     * {@link #allows(PermissionName)} regardless, so this allows every {@link PermissionName}.
     */
    public static final ModuleEntitlement ALL = new ModuleEntitlement(ModuleName.optional());

    /** Defensively copies the caller's set, so the entitlement cannot be mutated after the fact. */
    public ModuleEntitlement {
        Objects.requireNonNull(enabled, "enabled");
        EnumSet<ModuleName> copy = EnumSet.noneOf(ModuleName.class);
        copy.addAll(enabled);
        enabled = Collections.unmodifiableSet(copy);
    }

    /**
     * Whether this clinic's modules permit {@code permission} at all. Core permissions are always
     * permitted; every other permission needs its module to be in {@link #enabled}.
     */
    public boolean allows(PermissionName permission) {
        ModuleName module = ModuleName.of(permission);
        return module.isCore() || enabled.contains(module);
    }

    /**
     * The permissions {@code user} ends up with once their role permissions are intersected with
     * {@code entitlement} — the <strong>one</strong> computation shared by every
     * permission-assembly site in the application: {@code AppUserDetails} (the Spring Security
     * authority set behind every {@code @PreAuthorize}) and {@code CurrentUserResponse} (the SPA's
     * own payload) both call this rather than each re-deriving the rule.
     *
     * <p>That matters for the bypass, not just {@link #allows}: a platform operator administers
     * <em>other people's</em> clinics, so filtering them by their own clinic's modules would strip
     * the console they need in order to fix it. The bypass is keyed on the user's own
     * <strong>unfiltered</strong> role permissions — never the filtered result, which would be
     * circular — and is a deliberate, documented exception, the only one. Putting the bypass here,
     * next to {@link #allows}, is what keeps a future second bypass permission or a change of
     * keying from landing in one call site and not the other: there is exactly one place that
     * decides both "is this permission allowed" and "does this user skip that decision entirely".
     *
     * <p>Roles themselves are never filtered — callers assemble those separately from
     * {@link User#getRoles()} — only permissions pass through here.
     */
    public static Stream<PermissionName> effectivePermissions(User user, ModuleEntitlement entitlement) {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(entitlement, "entitlement");
        Set<PermissionName> rolePermissions = rolePermissions(user);
        boolean platformOperator = rolePermissions.contains(PermissionName.PLATFORM_MANAGE);
        ModuleEntitlement effective = platformOperator ? ALL : entitlement;
        return rolePermissions.stream().filter(effective::allows);
    }

    /** The user's permissions exactly as their roles grant them, before any module filtering. */
    private static Set<PermissionName> rolePermissions(User user) {
        return user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(Permission::getName)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }
}
