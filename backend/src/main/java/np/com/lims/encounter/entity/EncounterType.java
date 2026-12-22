package np.com.lims.encounter.entity;

/**
 * What kind of episode of care an {@link Encounter} is.
 *
 * <p>This is the vocabulary the whole product was missing. A pathology LIMS needs no such idea —
 * a patient leaves a sample and collects a report, and there is no episode to speak of — which is
 * why four unrelated visit concepts grew up instead ({@code OpdVisit}, {@code IpdAdmission},
 * {@code DentalVisit}, {@code DermVisit}), each with its own table and its own status words.
 */
public enum EncounterType {

    /** An outpatient consultation. Backfilled from {@code opd_visit}. */
    OPD,

    /** An inpatient admission. Backfilled from {@code ipd_admission}. */
    IPD,

    /**
     * An emergency attendance. No table exists for this yet — it is in the enum because emergency
     * is the one episode type a hospital cannot operate without, and leaving it out would mean the
     * first person to add it has to migrate the column's vocabulary rather than just use it.
     */
    EMERGENCY,

    /** Admitted and discharged the same day: dialysis, chemotherapy, a day-case procedure. */
    DAY_CARE,

    /** Backfilled from {@code dental_visit}. */
    DENTAL,

    /** Backfilled from {@code derm_visit}. */
    DERMATOLOGY,

    /**
     * A walk-in diagnostic order with no consultation attached — the entire business of a
     * pathology lab.
     *
     * <p>It exists so that a pathology-only clinic is describable in the same vocabulary as a
     * hospital without pretending to run an outpatient department. Without it, the spine would
     * only fit the tenants that prompted it and would quietly misrepresent the tenants that pay
     * for it.
     */
    LAB_ONLY
}
