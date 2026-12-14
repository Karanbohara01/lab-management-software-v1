package np.com.lims.rbac;

import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.repository.RoleRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * What a pathologist is actually allowed to do.
 *
 * <p>The role could finalise a histopathology case and not author one: it held RESULT_APPROVE but
 * not RESULT_ENTER, which is what the create and update endpoints are gated on. A consultant could
 * sign out a report they were not permitted to type, and found out only on save — the module opens
 * on REPORT_READ, which they do have, so a full microscopy write-up could be lost to a 403.
 *
 * <p>Pinned as a set rather than a single assertion because the useful statement is "these four
 * belong together": reading, entering, verifying and approving a result are one job, and splitting
 * them is what produced a role that could sign but not write.
 */
@SpringBootTest
class PathologistPermissionsIntegrationTest {

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired RoleRepository roles;

    private Set<String> permissionsOf(String roleName) {
        Role role = roles.findAll().stream()
                .filter(r -> roleName.equals(r.getName().name()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("role not found: " + roleName));
        return role.getPermissions().stream()
                .map(p -> p.getName().name())
                .collect(Collectors.toSet());
    }

    @Test
    void aPathologistCanAuthorTheReportTheySign() {
        assertThat(permissionsOf("PATHOLOGIST"))
                .contains("RESULT_READ", "RESULT_ENTER", "RESULT_VERIFY", "RESULT_APPROVE");
    }

    /** The module opens on this, which is why the gap surfaced only at save time. */
    @Test
    void aPathologistCanStillOpenTheReportingModule() {
        assertThat(permissionsOf("PATHOLOGIST")).contains("REPORT_READ", "REPORT_GENERATE");
    }

    /**
     * The grant must not have widened anything else. Writing a report is not permission to change
     * what tests exist or to issue bills.
     */
    @Test
    void theGrantDidNotWidenAnythingElse() {
        assertThat(permissionsOf("PATHOLOGIST"))
                .doesNotContain("TEST_CATALOG_WRITE", "INVOICE_WRITE", "USER_WRITE", "ROLE_WRITE");
    }
}
