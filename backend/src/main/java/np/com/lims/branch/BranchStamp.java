package np.com.lims.branch;

import np.com.lims.branch.entity.Branch;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.ActiveBranch;
import org.springframework.stereotype.Component;

/**
 * The branch id to stamp on a record being created, validated as one this tenant actually owns.
 *
 * <p>{@link ActiveBranch#current()} is, for an unrestricted user, nothing but the
 * {@code X-Active-Branch} header they sent. Several creation paths wrote it straight onto a new
 * row — {@code QcService.recordRun} and {@code PathologyOpsService.createHistopathReport} both did
 * {@code setBranchId(ActiveBranch.current())} with no ownership check at all — so a header naming
 * another organization's branch id was accepted verbatim. Nothing leaks that way (the stamp is
 * only ever read back through {@link np.com.lims.common.web.BranchScope}, which compares against
 * the reader's own branch), but the record is mis-attributed: it becomes invisible to every
 * branch-restricted colleague in the lab that owns it, for a reason nothing on the screen explains.
 *
 * <p>The rule is {@code LabOrderService.resolveBranch}'s, which has validated this correctly since
 * ff5d779: run the id back through {@link TenantGuard} and keep it only if the branch is ours.
 * Unlike that method this one does not fall back to the first active branch — these records
 * tolerate a null branch (a null stays visible to everyone by policy), and inventing a branch for
 * a user who selected none is what {@link ActiveBranch}'s own javadoc describes as the bug it was
 * created to end.
 *
 * <p>A branch-restricted user is unaffected either way: {@link ActiveBranch#current()} returns
 * their home branch and ignores the header entirely.
 */
@Component
public class BranchStamp {

    private final BranchRepository branchRepository;

    public BranchStamp(BranchRepository branchRepository) {
        this.branchRepository = branchRepository;
    }

    /**
     * The current active branch if it belongs to the current tenant, otherwise {@code null} —
     * an unowned or unknown id is dropped rather than refused, because the client's header is not
     * part of the request the user actually made and failing their save over it helps nobody.
     */
    public Long current() {
        Long branchId = ActiveBranch.current();
        if (branchId == null) {
            return null;
        }
        return TenantGuard.owned(branchRepository.findById(branchId), Branch::getOrganizationId)
                .map(Branch::getId)
                .orElse(null);
    }
}
