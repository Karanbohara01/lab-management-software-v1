package np.com.lims.rbac.entity;

/** System roles. Mapped to Spring Security authorities as {@code ROLE_<name>}. */
public enum RoleName {
    SUPER_ADMIN,
    LAB_ADMINISTRATOR,
    PATHOLOGY_ADMIN,
    RECEPTIONIST,
    LAB_TECHNICIAN,
    PATHOLOGIST,
    ACCOUNTANT,
    DOCTOR,
    SAMPLE_COLLECTION_STAFF,

    // --- hospital roles (V165) -----------------------------------------------------------------
    // The vocabulary above is a lab's. Nursing is the largest staff group in any hospital and had
    // no role at all, and neither did pharmacy or radiology, even though PHARMACY_*, RADIOLOGY_*
    // and IPD_* permissions have existed since V90-V103 with nobody but the catch-all admins to
    // hold them. A vocabulary with no word for "nurse" does not keep nurses out of the system; it
    // makes them administrators.
    //
    // Safe to define globally because module entitlement (V161) intersects role permissions with
    // the clinic's enabled modules: a pathology-only clinic with RADIOLOGY unticked is unaffected
    // by a role that names RADIOLOGY permissions.

    /** Hospital-wide operational administration — LAB_ADMINISTRATOR named for what this product is now. */
    HOSPITAL_ADMINISTRATOR,
    /** Bedside care: vitals, clinical notes, medication administration. No admit, discharge or money. */
    NURSE,
    /** Senior nursing: beds, transfers, admission and discharge. Still no money. */
    WARD_INCHARGE,
    PHARMACIST,
    /** Counter pharmacy staff: POS dispensing, e-Rx fulfillment, sales, refills, ward indents. No purchasing/catalog admin. */
    PHARMACY_DISPENSER,
    /** Store & procurement officer: supplier GRN purchases, formulary catalog, reorder POs, wholesalers, transfers. */
    PHARMACY_STORE_MANAGER,
    /** Reads and signs off imaging — the authority PATHOLOGIST holds over a lab report. */
    RADIOLOGIST,
    /** Performs studies and uploads acquisitions. Deliberately cannot report or verify them. */
    RADIOLOGY_TECHNOLOGIST,
    /** Platform-level only — clinic onboarding/subscriptions, no access to any clinic's own data. */
    PLATFORM_ADMIN;

    public String authority() {
        return "ROLE_" + name();
    }
}
