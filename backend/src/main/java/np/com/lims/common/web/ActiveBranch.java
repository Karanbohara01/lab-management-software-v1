package np.com.lims.common.web;

/**
 * The branch a head-office user is working at right now.
 *
 * <p>{@code home_branch_id} answers "which branch may this user see", and for site staff that is
 * the whole story. It cannot answer "where is this user standing today", and that gap had a real
 * cost: a user with no home branch — the owner of a two-site lab — fell through
 * {@code LabOrderService.resolveBranch} to {@code findFirstByActiveTrueOrderByIdAsc()}. Every
 * order they raised was silently stamped with the lowest-numbered branch, whichever site they were
 * actually at. One lab's figures read 28 orders at the main lab and 1 at the clinic for exactly
 * that reason.
 *
 * <p>So entitlement and location are separated. A home branch still confines a user absolutely and
 * an active branch cannot widen it — a restricted user's selection is ignored outright rather than
 * rejected, because the client has no business steering the scope. An unrestricted user may pick
 * any branch in their own organization, and that choice drives both what they see and what branch
 * the records they create are stamped with.
 *
 * <p>Carried per request in a header rather than baked into the token, so switching branch is
 * immediate and does not require re-issuing a JWT. {@link ActiveBranchFilter} populates it and
 * always clears it, since the request thread is pooled.
 */
public final class ActiveBranch {

    /** Header the frontend sends with the branch the user has selected. */
    public static final String HEADER = "X-Active-Branch";

    private static final ThreadLocal<Long> SELECTED = new ThreadLocal<>();

    private ActiveBranch() {
    }

    static void set(Long branchId) {
        SELECTED.set(branchId);
    }

    static void clear() {
        SELECTED.remove();
    }

    /** The raw selection, without the entitlement check. For {@link BranchScope} only. */
    static Long selected() {
        return SELECTED.get();
    }

    /**
     * The branch the current user is working at, or null for "every branch they are entitled to".
     *
     * <p>A restricted user's home branch always wins: their selection is not consulted at all, so
     * a forged header cannot widen or move their scope.
     */
    public static Long current() {
        Long restricted = CurrentUser.branchId();
        if (restricted != null) {
            return restricted;
        }
        return SELECTED.get();
    }
}
