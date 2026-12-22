package np.com.lims.encounter.entity;

/**
 * Whether an episode of care is still running.
 *
 * <p>Deliberately coarse. Each department keeps its own detailed status vocabulary — IPD has
 * {@code ADMITTED/TRANSFERRED/DISCHARGED/DISCHARGED_ON_REQUEST_LAMA/ABSCONDED/DECEASED}, OPD has
 * {@code WAITING/VITALS_DONE/IN_CONSULTATION/COMPLETED/ADMITTED_TO_IPD/CANCELLED} — and this is
 * not an attempt to unify them. Collapsing six clinically distinct IPD outcomes into three states
 * would lose information the discharge record needs, so the detail stays where it is.
 *
 * <p>This answers only the question every department has to ask of every other, and which nothing
 * could answer before: is this episode still open?
 */
public enum EncounterStatus {

    /** Still running: the patient is admitted, waiting, or mid-consultation. */
    OPEN,

    /** Finished, however it finished — discharged, completed, died, absconded. */
    CLOSED,

    /** Never happened. Kept distinct from CLOSED so cancelled visits stay out of activity counts. */
    CANCELLED
}
