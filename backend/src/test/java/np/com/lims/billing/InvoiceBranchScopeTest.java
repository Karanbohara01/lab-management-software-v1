package np.com.lims.billing;

import np.com.lims.branch.entity.Branch;
import np.com.lims.ird.IrdSubmissionRepository;
import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.security.AppUserDetails;
import np.com.lims.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * A branch-restricted user must not be able to read another branch's money.
 *
 * <p>The three statutory IRD reports — Master Bill (Anusuchi-5), Sales Book and the corrections
 * register — each accept a {@code branchId} from the client and passed it straight to the
 * repository, while the sibling invoice export three lines above them scoped it properly. All four
 * endpoints carry the same {@code PERM_INVOICE_READ}, so the permission was never the thing
 * protecting them: a user confined to one branch could read the other branch's entire bill
 * register simply by asking for it by id.
 *
 * <p>Each test asserts on the branchId handed to the repository rather than on the rows returned,
 * because that argument IS the security boundary — everything downstream trusts it.
 */
class InvoiceBranchScopeTest {

    private static final Long OWN_BRANCH = 7L;
    private static final Long OTHER_BRANCH = 9L;

    private InvoiceRepository invoiceRepository;
    private InvoiceService service;

    @BeforeEach
    void setUp() {
        invoiceRepository = mock(InvoiceRepository.class);
        IrdSubmissionRepository irdSubmissionRepository = mock(IrdSubmissionRepository.class);
        when(irdSubmissionRepository.findByInvoiceIdIn(anyList())).thenReturn(List.of());

        // Only these two collaborators are reached by the three report methods; the rest stay null
        // so the test says plainly which dependencies actually matter here.
        service = new InvoiceService(invoiceRepository, null, null, null, null, null, null,
                irdSubmissionRepository, null, null, null);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    /** AppUserDetails derives branchId from the user's home branch, so build a real one. */
    private void loginRestrictedTo(Long branchId) {
        Branch branch = Branch.create("B" + branchId, "Branch " + branchId);
        ReflectionTestUtils.setField(branch, "id", branchId);
        User user = User.create("biller", "biller@example.np", "hash", "Biller", null);
        user.setHomeBranch(branch);

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AppUserDetails(user, ModuleEntitlement.ALL), "x", List.of()));
    }

    private Long branchAskedOfTheRepository(String method) {
        ArgumentCaptor<Long> branch = ArgumentCaptor.forClass(Long.class);
        switch (method) {
            case "masterBill" -> verify(invoiceRepository)
                    .findAllIssuedBetween(any(Instant.class), any(Instant.class), branch.capture());
            case "salesBook" -> verify(invoiceRepository)
                    .findIssuedBetween(any(Instant.class), any(Instant.class), branch.capture());
            case "corrections" -> verify(invoiceRepository)
                    .findCancelledBetween(any(Instant.class), any(Instant.class), branch.capture());
            default -> throw new IllegalArgumentException(method);
        }
        return branch.getValue();
    }

    @Test
    void masterBillCannotBeWidenedToAnotherBranch() {
        loginRestrictedTo(OWN_BRANCH);

        service.masterBill(2026, 12, OTHER_BRANCH);

        assertThat(branchAskedOfTheRepository("masterBill")).isEqualTo(OWN_BRANCH);
    }

    @Test
    void salesBookCannotBeWidenedToAnotherBranch() {
        loginRestrictedTo(OWN_BRANCH);

        service.salesBook(2026, 12, OTHER_BRANCH);

        assertThat(branchAskedOfTheRepository("salesBook")).isEqualTo(OWN_BRANCH);
    }

    @Test
    void correctionsCannotBeWidenedToAnotherBranch() {
        loginRestrictedTo(OWN_BRANCH);

        service.corrections(2026, 12, OTHER_BRANCH);

        assertThat(branchAskedOfTheRepository("corrections")).isEqualTo(OWN_BRANCH);
    }

    /**
     * Omitting the parameter must not become a way round the restriction either — a restricted
     * user asking for "all branches" still gets only their own.
     */
    @Test
    void omittingTheBranchStillConfinesARestrictedUser() {
        loginRestrictedTo(OWN_BRANCH);

        service.masterBill(2026, 12, null);

        assertThat(branchAskedOfTheRepository("masterBill")).isEqualTo(OWN_BRANCH);
    }

    /**
     * The other half of the contract: an HQ user with no home branch keeps the filter they asked
     * for, so these reports can still be run per branch from head office.
     */
    @Test
    void anHqUserKeepsTheBranchTheyAskedFor() {
        service.masterBill(2026, 12, OTHER_BRANCH);

        assertThat(branchAskedOfTheRepository("masterBill")).isEqualTo(OTHER_BRANCH);
    }

    @Test
    void anHqUserAskingForEveryBranchGetsEveryBranch() {
        service.salesBook(2026, 12, null);

        assertThat(branchAskedOfTheRepository("salesBook")).isNull();
    }
}
