package np.com.lims.platform;

import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.PermissionName;

import java.util.Collections;
import java.util.EnumSet;
import java.util.Objects;
import java.util.Set;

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
 * intersected by the caller. An entitlement therefore never grants anything a role does not
 * already hold.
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
}
