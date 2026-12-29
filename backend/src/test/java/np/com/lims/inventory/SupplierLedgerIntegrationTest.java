package np.com.lims.inventory;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.inventory.dto.InventoryDtos.ItemCreateRequest;
import np.com.lims.inventory.dto.InventoryDtos.ReceiveStockRequest;
import np.com.lims.inventory.dto.InventoryDtos.SupplierRequest;
import np.com.lims.inventory.dto.InventoryDtos.SupplierStatementResponse;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * A running account per supplier.
 *
 * <p>A payable was already raised when stock arrived, but only against the org-wide control account
 * 2010, so the books could say the lab owed money and not to whom. The client asked for exactly
 * this: "party yaniki suppliers ko ledger" — and that receiving stock should land on it by itself.
 *
 * <p>Not {@code @Transactional}: these drive real services whose audit writes are REQUIRES_NEW.
 * Each test builds its own organization, so the balances read back are this run's alone.
 */
@SpringBootTest
class SupplierLedgerIntegrationTest {

    private static final java.util.concurrent.atomic.AtomicInteger SEQ =
            new java.util.concurrent.atomic.AtomicInteger();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired OrganizationRepository organizations;
    @Autowired SupplierService suppliers;
    @Autowired SupplierLedgerService ledger;
    @Autowired SupplierLedgerEntryRepository ledgerEntries;
    @Autowired np.com.lims.accounting.repository.FiscalYearRepository fiscalYears;
    @Autowired np.com.lims.accounting.repository.AccountRepository accounts;
    @Autowired InventoryItemService items;
    @Autowired np.com.lims.settings.LaboratoryProfileService laboratoryProfiles;

    private Long supplierId;
    private Long itemId;
    private String suffix;

    @BeforeEach
    void setUp() {
        suffix = Long.toString(System.nanoTime(), 36) + SEQ.incrementAndGet();
        Long orgId = organizations.save(Organization.create("sup-" + System.nanoTime(), "Supplier Test Lab")).getId();
        TenantContext.set(orgId);
        laboratoryProfiles.ensureProvisioned(orgId, "Supplier Test Lab");

        // ensureInitialized guards on an unfiltered count and seeds nothing for a fresh test org,
        // so the two accounts an opening balance needs are created explicitly.
        seedAccount("2010", "Accounts Payable (Suppliers)",
                np.com.lims.accounting.entity.AccountType.LIABILITY,
                np.com.lims.accounting.entity.NormalBalance.CREDIT, "PAYABLE");
        seedAccount("3090", "Opening Balance Equity",
                np.com.lims.accounting.entity.AccountType.EQUITY,
                np.com.lims.accounting.entity.NormalBalance.CREDIT, "CAPITAL");

        supplierId = suppliers.create(new SupplierRequest(
                "Sahil Surgical " + suffix, null, null, null, null, null)).id();
        itemId = items.create(new ItemCreateRequest("REA" + suffix, "Reagent", ItemCategory.REAGENT,
                "mL", BigDecimal.ZERO, null, null, null, null, null, null, null, null, null, null, null)).id();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private void seedAccount(String code, String name,
                             np.com.lims.accounting.entity.AccountType type,
                             np.com.lims.accounting.entity.NormalBalance nb, String subType) {
        var a = new np.com.lims.accounting.entity.Account();
        a.setCode(code);
        a.setName(name);
        a.setAccountType(type);
        a.setNormalBalance(nb);
        a.setSubType(subType);
        a.setSystem(true);
        a.setActive(true);
        a.setOpeningBalance(BigDecimal.ZERO);
        accounts.save(a);
    }

    private void receive(String quantity, String unitCost) {
        items.receiveStock(itemId, new ReceiveStockRequest("LOT" + suffix + SEQ.incrementAndGet(),
                supplierId, LocalDate.now(), LocalDate.now().plusYears(2),
                new BigDecimal(quantity), new BigDecimal(unitCost), null, null, null, null));
    }

    /** The client's actual request: receiving stock should land on the supplier's account by itself. */
    @Test
    void receivingStockBillsTheSupplier() {
        receive("120", "20.00");

        SupplierStatementResponse statement = ledger.statement(supplierId, null, null);

        assertThat(statement.closingBalance()).isEqualByComparingTo("2400.00");
        assertThat(statement.totalBilled()).isEqualByComparingTo("2400.00");
        assertThat(statement.entries()).singleElement()
                .satisfies(e -> assertThat(e.entryType()).isEqualTo("BILL"));
    }

    @Test
    void payingTheSupplierReducesWhatIsOwed() {
        receive("120", "20.00");

        ledger.recordPayment(supplierId, new BigDecimal("1000.00"), LocalDate.now(), "CHQ-001", null);

        SupplierStatementResponse statement = ledger.statement(supplierId, null, null);
        assertThat(statement.closingBalance()).isEqualByComparingTo("1400.00");
        assertThat(statement.totalPaid()).isEqualByComparingTo("1000.00");
    }

    /**
     * The migration case. A lab that has been trading for years onboards suppliers it already owes,
     * and that balance is not a purchase made this year.
     */
    @Test
    void anOpeningBalanceIsCarriedInAndAddsToWhatIsOwed() {
        ledger.recordOpeningBalance(supplierId, new BigDecimal("50000.00"),
                LocalDate.now().minusDays(1), "Owed at go-live");

        receive("10", "100.00");

        SupplierStatementResponse statement = ledger.statement(supplierId, null, null);
        assertThat(statement.closingBalance()).isEqualByComparingTo("51000.00");
        assertThat(statement.entries()).hasSize(2);
        assertThat(statement.entries().get(0).entryType()).isEqualTo("OPENING");
    }

    /**
     * The running balance is stamped on each row, so a balance inserted after the fact would leave
     * every earlier row wrong. Refusing is better than silently corrupting the statement.
     */
    @Test
    void anOpeningBalanceIsRefusedOnceTheAccountHasHistory() {
        receive("10", "100.00");

        assertThatThrownBy(() -> ledger.recordOpeningBalance(supplierId, new BigDecimal("500.00"),
                LocalDate.now(), null))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("before the first transaction");
    }

    /**
     * The invariant that matters: a ledger row and its journal entry live or die together.
     *
     * <p>A date in a closed fiscal year is rejected by the accounting service. Before this, the
     * rejection was recorded in a failure table and the ledger row was kept, so a supplier showed
     * money owed with nothing behind it in the accounts and nothing on screen said so. Now the
     * whole operation fails and the person entering it is told why.
     */
    @Test
    void anOpeningBalanceInAClosedPeriodFailsInsteadOfHalfLanding() {
        LocalDate closedStart = LocalDate.now().minusYears(2);
        var closed = new np.com.lims.accounting.entity.FiscalYear();
        closed.setCode("CLOSED" + suffix);
        closed.setName("Closed year " + suffix);
        closed.setStartDate(closedStart);
        closed.setEndDate(closedStart.plusYears(1));
        closed.setCurrent(false);
        closed.setClosed(true);
        fiscalYears.save(closed);

        assertThatThrownBy(() -> ledger.recordOpeningBalance(supplierId, new BigDecimal("500.00"),
                closedStart.plusDays(1), null))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("is closed for posting");

        // Neither half survived: no ledger row to disagree with the general ledger.
        assertThat(ledgerEntries.countBySupplierId(supplierId)).isZero();
    }

    /**
     * A retried receipt must not bill the supplier twice. The ledger is keyed on the stock
     * transaction, and the unique key in V152 enforces the same rule at the database.
     */
    @Test
    void theSameReceiptCannotBillTwice() {
        receive("120", "20.00");
        BigDecimal afterFirst = ledger.statement(supplierId, null, null).closingBalance();

        // Replay the bill for the very stock transaction already on the ledger. The reference is
        // the stock transaction id, not the ledger row's own id — replaying the wrong key would
        // prove nothing.
        Long stockTransactionId = ledgerEntries.findBySupplierIdOrderByEntryDateAscIdAsc(supplierId)
                .stream()
                .filter(e -> "LAB_STOCK_RECEIPT".equals(e.getReferenceType()))
                .findFirst()
                .map(e -> e.getReferenceId())
                .orElseThrow();
        var supplier = suppliers.require(supplierId);
        ledger.recordBill(supplier, new BigDecimal("2400.00"), LocalDate.now(),
                "LAB_STOCK_RECEIPT", stockTransactionId, null, "replay");

        assertThat(ledger.statement(supplierId, null, null).closingBalance())
                .isEqualByComparingTo(afterFirst);
    }

    @Test
    void backdatedPaymentAndBillKeepChronologicalRunningBalancesExact() {
        LocalDate d1 = LocalDate.now().minusDays(20);
        LocalDate d2 = LocalDate.now().minusDays(15);
        LocalDate d3 = LocalDate.now().minusDays(10);
        LocalDate d4 = LocalDate.now().minusDays(5);

        ledger.recordOpeningBalance(supplierId, new BigDecimal("71022.35"), d1, "Opening");
        var supplier = suppliers.require(supplierId);
        ledger.recordBill(supplier, new BigDecimal("12006.25"), d2, "GRN_TEST", 1001L, "GRN-1", "Bill 1");
        // Record a newer payment first, then a backdated bill on d3
        ledger.recordPayment(supplierId, new BigDecimal("12006.25"), d4, "fonepay", "Payment");
        ledger.recordBill(suppliers.require(supplierId), new BigDecimal("18362.50"), d3, "GRN_TEST", 1002L, "GRN-2", "Bill 2");

        SupplierStatementResponse stmt = ledger.statement(supplierId, null, null);
        assertThat(stmt.openingBalance()).isEqualByComparingTo("71022.35");
        assertThat(stmt.totalBilled()).isEqualByComparingTo("30368.75");
        assertThat(stmt.totalPaid()).isEqualByComparingTo("12006.25");
        assertThat(stmt.closingBalance()).isEqualByComparingTo("89384.85");
        assertThat(stmt.entries()).extracting(e -> e.runningBalance().toPlainString())
                .containsExactly("71022.35", "83028.60", "101391.10", "89384.85");
    }
}
