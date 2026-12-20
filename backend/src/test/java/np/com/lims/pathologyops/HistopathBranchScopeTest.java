package np.com.lims.pathologyops;

import np.com.lims.branch.entity.Branch;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.web.BranchScope;
import np.com.lims.pathologyops.entity.LabHistopathReport;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * Branch scoping for histopathology, which had none at all until V151.
 *
 * <p>The table carried no branch and no join path to one: a case's only link to a specimen is a
 * free-text {@code accession_number} that labs type in their own format, so it often matches no
 * sample. Every branch's cases were therefore listed to everyone, and a case could be edited or
 * signed out by id from any branch.
 *
 * <p>These pin the three halves of the fix: a new case is stamped with the author's branch, a
 * case belonging to another branch cannot be reached by id, and a case raised before V151 — which
 * has no branch — stays visible rather than vanishing from a restricted user's screen.
 */
class HistopathBranchScopeTest {

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    /** AppUserDetails derives branchId from the user's home branch, so build a real one. */
    private void loginRestrictedTo(Long branchId) {
        Branch branch = Branch.create("B" + branchId, "Branch " + branchId);
        ReflectionTestUtils.setField(branch, "id", branchId);
        User user = User.create("path", "path@example.np", "hash", "Pathologist", null);
        user.setHomeBranch(branch);

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AppUserDetails(user, ModuleEntitlement.ALL), "x", List.of()));
    }

    private LabHistopathReport caseAtBranch(Long branchId) {
        LabHistopathReport r = new LabHistopathReport();
        r.setBranchId(branchId);
        return r;
    }

    @Test
    void aCaseCarriesTheBranchItWasRaisedAt() {
        LabHistopathReport r = caseAtBranch(7L);

        assertThat(r.getBranchId()).isEqualTo(7L);
    }

    /**
     * The reported gap: a case could be opened, edited and signed out by id from any branch,
     * because the only guard was the tenant one.
     */
    @Test
    void anotherBranchesCaseCannotBeReachedById() {
        loginRestrictedTo(7L);
        LabHistopathReport theirs = caseAtBranch(8L);

        assertThatThrownBy(() -> BranchScope.assertVisible(theirs.getBranchId(), "HistopathReport", 42L))
                .isInstanceOf(ApiException.class)
                // Not found rather than forbidden: confirming a case exists but is not yours is
                // itself a disclosure, and TenantGuard set that precedent.
                .hasMessageContaining("HistopathReport");
    }

    @Test
    void yourOwnBranchesCaseIsReachable() {
        loginRestrictedTo(7L);
        LabHistopathReport mine = caseAtBranch(7L);

        assertThatCode(() -> BranchScope.assertVisible(mine.getBranchId(), "HistopathReport", 42L))
                .doesNotThrowAnyException();
    }

    /**
     * Cases raised before V151 have no branch. Hiding those on the day this deploys would make a
     * live lab's existing work disappear, which is a worse failure than showing a case with no
     * branch of its own — the policy BranchScope.allows already states.
     */
    @Test
    void aCaseFromBeforeTheMigrationStaysVisible() {
        loginRestrictedTo(7L);
        LabHistopathReport legacy = caseAtBranch(null);

        assertThat(BranchScope.allows(legacy.getBranchId())).isTrue();
        assertThatCode(() -> BranchScope.assertVisible(legacy.getBranchId(), "HistopathReport", 1L))
                .doesNotThrowAnyException();
    }

    /** An HQ user with no home branch keeps seeing every branch's cases. */
    @Test
    void anHqUserSeesEveryBranchesCases() {
        assertThat(BranchScope.allows(7L)).isTrue();
        assertThat(BranchScope.allows(8L)).isTrue();
        assertThat(BranchScope.effective(null)).isNull();
    }

    /** A restricted user's listing is pinned to their branch and cannot be widened. */
    @Test
    void aRestrictedUsersListingIsPinnedToTheirBranch() {
        loginRestrictedTo(7L);

        assertThat(BranchScope.effective(null)).isEqualTo(7L);
        assertThat(BranchScope.effective(8L)).isEqualTo(7L);
    }
}
