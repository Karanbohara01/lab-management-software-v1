package np.com.lims.platform.entity;

import java.util.EnumSet;
import java.util.Set;

/**
 * Named preset over the optional {@link ModuleName} set, applied when a clinic is onboarded or
 * when its type is deliberately changed.
 *
 * <p>A type is intent, not enforcement: it only seeds {@code organization_module} rows at
 * assignment time. The per-clinic module set is what every authorization check reads, so a
 * clinic can diverge from its type immediately after onboarding — "hospital minus dental" is
 * expressed by unticking {@code DENTAL} on a {@code HOSPITAL} clinic, not by inventing a new
 * type. Re-applying a type later overwrites the current module set with its preset again; that
 * is a deliberate, confirmed action, not something this enum does on its own.
 */
public enum OrganizationType {
    PATHOLOGY_LAB, HOSPITAL, POLYCLINIC, CUSTOM;

    /**
     * The type assigned to a clinic created through the unauthenticated {@code /public/signup}
     * path. Fixed to {@link #PATHOLOGY_LAB} so that an anonymous caller can never pick its own
     * entitlement, including the all-modules {@link #HOSPITAL} preset.
     */
    public static final OrganizationType SELF_SIGNUP_DEFAULT = PATHOLOGY_LAB;

    /**
     * The optional modules this type seeds on assignment. Never contains {@link ModuleName#CORE}
     * — core is always on and is not part of any preset. Each call returns a fresh, independently
     * mutable set.
     */
    public Set<ModuleName> presetModules() {
        return switch (this) {
            case PATHOLOGY_LAB -> EnumSet.of(ModuleName.PATHOLOGY, ModuleName.BILLING,
                    ModuleName.ACCOUNTING, ModuleName.INVENTORY, ModuleName.COMMISSION,
                    ModuleName.COMMUNICATION, ModuleName.APPOINTMENTS, ModuleName.HR);

            case HOSPITAL -> ModuleName.optional();

            case POLYCLINIC -> EnumSet.of(ModuleName.PATHOLOGY, ModuleName.OPD,
                    ModuleName.PHARMACY, ModuleName.BILLING, ModuleName.ACCOUNTING,
                    ModuleName.INVENTORY, ModuleName.APPOINTMENTS, ModuleName.COMMUNICATION);

            case CUSTOM -> EnumSet.noneOf(ModuleName.class);
        };
    }
}
