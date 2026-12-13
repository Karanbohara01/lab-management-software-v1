package np.com.lims.common.web;

import np.com.lims.common.exception.ApiException;

import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;

/**
 * Keeps a branch-restricted user inside their own branch.
 *
 * <p>A user with a home branch sees only that branch's operational data; a user without one
 * (HQ/roaming) sees everything. {@link CurrentUser#branchId()} already stated that contract, but
 * it was applied by hand in six services and missed in the rest — results, reports, histopathology
 * and QC all listed every branch's work to a restricted user. The rule lives here now so a new
 * listing has one obvious thing to call.
 *
 * <p>Two halves, and both are needed. {@link #effective} scopes a <em>listing</em>, and must win
 * over any branch the client asked for — otherwise a restricted user simply passes a different
 * branchId and sees round it. {@link #visible} guards a <em>single record</em> fetched by id,
 * which lists alone never cover: the branch filter was on the order list, so a restricted user
 * could still open another branch's order by typing its id.
 *
 * <p>Not found rather than forbidden, matching {@code TenantGuard}: telling someone a record
 * exists but is not theirs is itself a disclosure.
 */
public final class BranchScope {

    private BranchScope() {
    }

    /**
     * The branch a listing should filter on: the user's own when they are restricted to one,
     * otherwise whatever the caller asked for (possibly null, meaning all branches).
     */
    public static Long effective(Long requestedBranchId) {
        Long restricted = CurrentUser.branchId();
        if (restricted != null) {
            return restricted;
        }
        // An unrestricted user may still be working AT a branch. An explicit filter wins, because
        // head office legitimately runs one branch's report while sitting at another; absent one,
        // the branch they are working at scopes their worklists.
        return requestedBranchId != null ? requestedBranchId : ActiveBranch.selected();
    }

    /** True when a record belonging to {@code branchIdOfRecord} may be seen by the current user. */
    public static boolean allows(Long branchIdOfRecord) {
        Long restricted = CurrentUser.branchId();
        if (restricted == null) {
            return true;
        }
        // A record with no branch of its own predates branch tracking, or belongs to a flow that
        // never captured one. Hiding those from every restricted user would make existing work
        // vanish, so they stay visible — the alternative is a silent data loss at the UI.
        return branchIdOfRecord == null || Objects.equals(branchIdOfRecord, restricted);
    }

    /** Drops a record the current user may not see, so the caller's {@code orElseThrow} reports it missing. */
    public static <T> Optional<T> owned(Optional<T> found, Function<T, Long> branchIdOf) {
        return found.filter(entity -> allows(branchIdOf.apply(entity)));
    }

    /** Refuses a record outside the current user's branch, as if it did not exist. */
    public static void assertVisible(Long branchIdOfRecord, String entity, Long id) {
        if (!allows(branchIdOfRecord)) {
            throw ApiException.notFound(entity, id);
        }
    }
}
