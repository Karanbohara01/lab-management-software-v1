package np.com.lims.common.web;

import np.com.lims.branch.entity.Branch;
import np.com.lims.common.exception.ApiException;
import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.security.AppUserDetails;
import np.com.lims.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * A branch-restricted user must not be able to CREATE a record in another branch.
 *
 * <p>{@code ff5d779} hardened reading: a restricted user could no longer open another branch's
 * order by typing its id. Creation was never covered. {@code LabOrderService.resolveBranch} and
 * {@code AppointmentService.resolveBranch} both began with "explicit request branch wins", taking
 * the client's {@code branchId} with no entitlement check at all — so a receptionist pinned to the
 * main lab could file an order against the other branch simply by naming it in the request body.
 *
 * <p>A misfiled record is worse than a visible one. It lands in another site's workload, turnaround
 * figures and revenue, and nothing about it looks wrong afterwards.
 *
 * <p>These pin the guard itself. The services call {@code BranchScope.assertVisible} on the
 * requested branch before resolving it, so the three cases below are exactly what they now do.
 */
class BranchWriteGuardTest {

    private static final Long OWN_BRANCH = 7L;
    private static final Long OTHER_BRANCH = 8L;

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void loginRestrictedTo(Long branchId) {
        Branch branch = Branch.create("B" + branchId, "Branch " + branchId);
        ReflectionTestUtils.setField(branch, "id", branchId);
        User user = User.create("reception", "reception@example.np", "hash", "Reception", null);
        user.setHomeBranch(branch);

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AppUserDetails(user, ModuleEntitlement.ALL), "x", List.of()));
    }

    @Test
    void aRestrictedUserCannotFileARecordAgainstAnotherBranch() {
        loginRestrictedTo(OWN_BRANCH);

        assertThatThrownBy(() -> BranchScope.assertVisible(OTHER_BRANCH, "Branch", OTHER_BRANCH))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void aRestrictedUserMayStillNameTheirOwnBranchExplicitly() {
        loginRestrictedTo(OWN_BRANCH);

        assertThatCode(() -> BranchScope.assertVisible(OWN_BRANCH, "Branch", OWN_BRANCH))
                .doesNotThrowAnyException();
    }

    /**
     * The other half: an HQ user with no home branch must keep being able to file against any
     * branch, which is the whole point of a head-office login.
     */
    @Test
    void anHqUserMayFileAgainstAnyBranch() {
        assertThatCode(() -> BranchScope.assertVisible(OTHER_BRANCH, "Branch", OTHER_BRANCH))
                .doesNotThrowAnyException();
        assertThat(BranchScope.allows(OTHER_BRANCH)).isTrue();
    }
}
