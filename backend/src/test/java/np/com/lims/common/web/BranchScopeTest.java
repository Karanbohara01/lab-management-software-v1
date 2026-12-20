package np.com.lims.common.web;

import np.com.lims.common.exception.ApiException;
import np.com.lims.branch.entity.Branch;
import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.security.AppUserDetails;
import np.com.lims.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Who may see another branch's work.
 *
 * <p>A user with a home branch is confined to it; one without (HQ/roaming) sees everything. The
 * rule had been applied by hand in six services and missed in the rest, so results, reports,
 * histopathology and QC listed every branch's work to a restricted user. These pin the two halves
 * that matter: a listing cannot be widened by the client, and a single record cannot be reached
 * by id.
 */
class BranchScopeTest {

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    /** AppUserDetails derives branchId from the user's home branch, so build a real one. */
    private void loginRestrictedTo(Long branchId) {
        Branch branch = Branch.create("B" + branchId, "Branch " + branchId);
        ReflectionTestUtils.setField(branch, "id", branchId);
        User user = User.create("tech", "tech@example.np", "hash", "Tech", null);
        user.setHomeBranch(branch);

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AppUserDetails(user, ModuleEntitlement.ALL), "x", List.of()));
    }

    @Test
    void anUnrestrictedUserKeepsWhateverFilterTheyAskedFor() {
        assertThat(BranchScope.effective(9L)).isEqualTo(9L);
        assertThat(BranchScope.effective(null)).isNull();
    }

    /**
     * The point of overriding rather than defaulting: a restricted user who passes a different
     * branchId must not be able to see round their own restriction.
     */
    @Test
    void aRestrictedUserCannotWidenTheirOwnListing() {
        loginRestrictedTo(7L);

        assertThat(BranchScope.effective(9L)).isEqualTo(7L);
        assertThat(BranchScope.effective(null)).isEqualTo(7L);
    }

    @Test
    void aRestrictedUserMaySeeTheirOwnBranchAndNotAnother() {
        loginRestrictedTo(7L);

        assertThat(BranchScope.allows(7L)).isTrue();
        assertThat(BranchScope.allows(8L)).isFalse();
    }

    @Test
    void anUnrestrictedUserMaySeeEveryBranch() {
        assertThat(BranchScope.allows(7L)).isTrue();
        assertThat(BranchScope.allows(8L)).isTrue();
        assertThat(BranchScope.allows(null)).isTrue();
    }

    /**
     * Records predating branch tracking, or from a flow that never captured one, stay visible.
     * Hiding them would make existing work disappear from a restricted user's screen, which is a
     * worse failure than showing a record with no branch of its own.
     */
    @Test
    void aRecordWithNoBranchStaysVisible() {
        loginRestrictedTo(7L);

        assertThat(BranchScope.allows(null)).isTrue();
    }

    @Test
    void reachingAnotherBranchesRecordByIdReadsAsMissing() {
        loginRestrictedTo(7L);

        assertThatThrownBy(() -> BranchScope.assertVisible(8L, "Order", 42L))
                .isInstanceOf(ApiException.class)
                // Not found, not forbidden — confirming a record exists but is not yours is itself
                // a disclosure, and TenantGuard already set that precedent.
                .hasMessageContaining("Order");
    }

    @Test
    void reachingYourOwnBranchesRecordIsAllowedThrough() {
        loginRestrictedTo(7L);

        BranchScope.assertVisible(7L, "Order", 42L);
        BranchScope.assertVisible(null, "Order", 42L);
    }

    @Test
    void ownedDropsARecordFromAnotherBranch() {
        loginRestrictedTo(7L);

        assertThat(BranchScope.owned(Optional.of(8L), b -> b)).isEmpty();
        assertThat(BranchScope.owned(Optional.of(7L), b -> b)).contains(7L);
    }
}
