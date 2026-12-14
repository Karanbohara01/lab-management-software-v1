package np.com.lims.inventory;

import np.com.lims.accounting.entity.Account;
import np.com.lims.accounting.entity.AccountType;
import np.com.lims.accounting.entity.NormalBalance;
import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.accounting.repository.JournalLineRepository;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.inventory.dto.InventoryDtos.ItemCreateRequest;
import np.com.lims.inventory.dto.InventoryDtos.ReceiveStockRequest;
import np.com.lims.inventory.entity.ItemCategory;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.platform.entity.Organization;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Receiving stock must reach the general ledger.
 *
 * <p>It did not. Consumption and wastage both CREDIT 1200 Pharmacy &amp; Lab Inventory, and nothing
 * debited it, so the asset account could only fall. One production lab reached
 * <strong>minus 33,845</strong> on 1200 while holding 2,380 of stock, with Accounts Payable
 * untouched at 0.00 — every purchase they had ever made was invisible to the books. The
 * purchase-order route posted correctly all along; the quick "Receive Stock" button, which is the
 * one people actually use, posted nothing.
 *
 * <p>The assertion that matters is the balance of 1200 across a full receive-then-consume cycle:
 * an asset account holding stock must never be negative, and checking only that a journal exists
 * would not have caught the original defect's real symptom.
 *
 * <p>Not {@code @Transactional}: these drive real services whose audit writes are REQUIRES_NEW,
 * and holding one transaction open across them deadlocks on audit_log. That is also why the
 * posting resolves its accounts through {@code findByOrganizationIdAndCode} rather than the
 * {@code @Filter}-backed {@code findByCode}, which only resolves to one row when a request-scoped
 * interceptor has switched the filter on.
 */
@SpringBootTest
class StockReceiptAccountingIntegrationTest {

    private static final java.util.concurrent.atomic.AtomicInteger SEQ =
            new java.util.concurrent.atomic.AtomicInteger();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired OrganizationRepository organizations;
    @Autowired InventoryItemService items;
    @Autowired JournalLineRepository journalLines;
    @Autowired AccountRepository accounts;
    @Autowired np.com.lims.settings.LaboratoryProfileService laboratoryProfiles;

    private Long itemId;
    private String suffix;
    private final java.util.Map<String, Long> accountIds = new java.util.HashMap<>();

    @BeforeEach
    void setUp() {
        suffix = Long.toString(System.nanoTime(), 36) + SEQ.incrementAndGet();
        Long orgId = organizations.save(Organization.create("rcpt-" + System.nanoTime(), "Receipt Test Lab")).getId();
        TenantContext.set(orgId);
        laboratoryProfiles.ensureProvisioned(orgId, "Receipt Test Lab");

        // The chart of accounts is normally auto-seeded, but AccountingService.ensureInitialized
        // guards on an unfiltered fiscalYearRepository.count(): outside a request it sees other
        // tenants' rows, concludes the work is done, and seeds nothing for this organization. The
        // two accounts this posting needs are therefore created explicitly, so the test asserts on
        // the posting rather than on that quirk.
        seedAccount("1200", "Pharmacy & Lab Inventory", AccountType.ASSET, NormalBalance.DEBIT, "INVENTORY");
        seedAccount("2010", "Accounts Payable (Suppliers)", AccountType.LIABILITY, NormalBalance.CREDIT, "PAYABLE");
        seedAccount("5020", "Lab Reagents & Kits Expense", AccountType.EXPENSE, NormalBalance.DEBIT, "COGS");

        itemId = items.create(new ItemCreateRequest("REA" + suffix, "Reagent", ItemCategory.REAGENT,
                "mL", new BigDecimal("0"), null, null, null, null, null, null, null, null, null, null, null)).id();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private void seedAccount(String code, String name, AccountType type, NormalBalance normalBalance,
                             String subType) {
        Account account = new Account();
        account.setCode(code);
        account.setName(name);
        account.setAccountType(type);
        account.setNormalBalance(normalBalance);
        account.setSubType(subType);
        account.setSystem(true);
        account.setActive(true);
        account.setOpeningBalance(BigDecimal.ZERO);
        accountIds.put(code, accounts.save(account).getId());
    }

    private void receive(String quantity, String unitCost) {
        items.receiveStock(itemId, new ReceiveStockRequest("LOT" + suffix, null, LocalDate.now(),
                LocalDate.now().plusYears(2), new BigDecimal(quantity),
                unitCost == null ? null : new BigDecimal(unitCost),
                null, null, null, null));
    }

    /**
     * Net movement on an account for THIS test's organization only.
     *
     * <p>Scoped by hand to this organization: with no HTTP request there is no tenant filter on
     * the session, so an unscoped read would sum the sibling tests' rows in too.
     */
    private BigDecimal balanceOf(String accountCode) {
        Long org = TenantContext.require();
        Long accountId = accountIds.get(accountCode);
        return journalLines.findAll().stream()
                .filter(l -> org.equals(l.getOrganizationId()))
                // By id, not code: the account is a lazy proxy here and reading any other field
                // would need a session this assertion does not have.
                .filter(l -> l.getAccount() != null && accountId.equals(l.getAccount().getId()))
                .map(l -> l.getDebitAmount().subtract(l.getCreditAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Test
    void receivingStockDebitsInventoryAndRaisesAPayable() {
        receive("120", "20.00");

        // 120 x 20.00 = 2,400 onto the shelf and owed to whoever supplied it.
        assertThat(balanceOf("1200")).isEqualByComparingTo("2400.00");
        assertThat(balanceOf("2010")).isEqualByComparingTo("-2400.00");
    }

    /**
     * The defect's actual symptom. Receiving then consuming must leave the asset account holding
     * what is still on the shelf — never a negative, which is what the books showed before.
     */
    @Test
    void theInventoryAccountIsNeverNegativeAfterConsumingWhatWasReceived() {
        receive("120", "20.00");

        items.issueStock(itemId, new np.com.lims.inventory.dto.InventoryDtos.IssueStockRequest(
                new BigDecimal("1"), "bench use", null));

        // 2,400 received less 20.00 consumed = 2,380 still held, matching the shelf.
        assertThat(balanceOf("1200")).isEqualByComparingTo("2380.00");
        assertThat(balanceOf("1200")).isGreaterThanOrEqualTo(BigDecimal.ZERO);
    }

    /**
     * unitCost is optional on the receive form. A costless receipt has no value to record, and a
     * zero-value voucher would be noise in the day book rather than information.
     */
    @Test
    void aReceiptWithNoCostPostsNothing() {
        receive("50", null);

        assertThat(balanceOf("1200")).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(balanceOf("2010")).isEqualByComparingTo(BigDecimal.ZERO);
    }

    /** Every posting this makes must balance, or the trial balance stops tying. */
    @Test
    void theReceiptJournalBalances() {
        receive("10", "35.50");

        BigDecimal inventory = balanceOf("1200");
        BigDecimal payable = balanceOf("2010");

        assertThat(inventory.add(payable)).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(inventory).isEqualByComparingTo("355.00");
    }
}
