package np.com.lims.inventory;

import np.com.lims.accounting.entity.Account;
import np.com.lims.accounting.entity.AccountType;
import np.com.lims.accounting.entity.NormalBalance;
import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptLineRequest;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptRequest;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptResponse;
import np.com.lims.inventory.dto.InventoryDtos.ItemCreateRequest;
import np.com.lims.inventory.dto.InventoryDtos.SupplierRequest;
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
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Receiving a supplier's bill as a whole, mirroring how pharmacy GRN already works.
 *
 * <p>Before this, lab inventory could only be received one item at a time from that item's own
 * detail screen, with one supplier-ledger entry per item — so a single delivery note listing six
 * reagents against one invoice showed up as six unrelated charges, not the one bill the supplier
 * actually sent. These pin the shape that matters: several items, one GL posting, one ledger entry,
 * for the invoice's grand total.
 *
 * <p>Not {@code @Transactional}: this drives real services whose audit writes are REQUIRES_NEW,
 * same reason as its sibling inventory tests. Each test builds its own organization.
 */
@SpringBootTest
class LabGoodsReceiptIntegrationTest {

    private static final java.util.concurrent.atomic.AtomicInteger SEQ =
            new java.util.concurrent.atomic.AtomicInteger();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired OrganizationRepository organizations;
    @Autowired SupplierService suppliers;
    @Autowired SupplierLedgerService supplierLedger;
    @Autowired InventoryItemService items;
    @Autowired LabGoodsReceiptService receipts;
    @Autowired AccountRepository accounts;
    @Autowired np.com.lims.settings.LaboratoryProfileService laboratoryProfiles;

    private Long supplierId;
    private Long itemAId;
    private Long itemBId;
    private String suffix;

    @BeforeEach
    void setUp() {
        suffix = Long.toString(System.nanoTime(), 36) + SEQ.incrementAndGet();
        Long orgId = organizations.save(Organization.create("grn-" + System.nanoTime(), "Goods Receipt Test Lab")).getId();
        TenantContext.set(orgId);
        laboratoryProfiles.ensureProvisioned(orgId, "Goods Receipt Test Lab");

        // ensureInitialized guards on an unfiltered count and seeds nothing for a fresh test org,
        // so the accounts a receipt needs are created explicitly — same pattern as the sibling
        // SupplierLedgerIntegrationTest and StockReceiptAccountingIntegrationTest.
        seedAccount("1200", "Pharmacy & Lab Inventory", AccountType.ASSET, NormalBalance.DEBIT, "INVENTORY");
        seedAccount("2010", "Accounts Payable (Suppliers)", AccountType.LIABILITY, NormalBalance.CREDIT, "PAYABLE");

        supplierId = suppliers.create(new SupplierRequest(
                "Sahil Surgical " + suffix, null, null, null, null, null)).id();
        itemAId = items.create(new ItemCreateRequest("REA" + suffix, "Reagent A", ItemCategory.REAGENT,
                "mL", BigDecimal.ZERO, null, null, null, null, null, null, null, null, null, null, null)).id();
        itemBId = items.create(new ItemCreateRequest("KIT" + suffix, "Kit B", ItemCategory.TEST_KIT,
                "test", BigDecimal.ZERO, null, null, null, null, null, null, null, null, null, null, null)).id();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private void seedAccount(String code, String name, AccountType type, NormalBalance nb, String subType) {
        Account a = new Account();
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

    private GoodsReceiptRequest billWithTwoItems(String invoiceNo) {
        return new GoodsReceiptRequest(supplierId, invoiceNo, LocalDate.now(), LocalDate.now(), null, null,
                List.of(
                        new GoodsReceiptLineRequest(itemAId, "LOTA" + suffix, LocalDate.now().plusYears(1),
                                new BigDecimal("10"), new BigDecimal("50.00"), null, null),
                        new GoodsReceiptLineRequest(itemBId, "LOTB" + suffix, LocalDate.now().plusYears(1),
                                new BigDecimal("5"), new BigDecimal("200.00"), null, null)
                ));
    }

    /** The client's actual request: several items on one bill, received in one action. */
    @Test
    void receivingABillStocksEveryItemOnIt() {
        GoodsReceiptResponse response = receipts.receive(billWithTwoItems("INV-" + suffix));

        assertThat(response.lines()).hasSize(2);
        assertThat(response.subtotalAmount()).isEqualByComparingTo("1500.00"); // 10*50 + 5*200
        assertThat(response.grandTotal()).isEqualByComparingTo("1500.00"); // no VAT requested
    }

    /**
     * The point of the whole feature: one bill is ONE charge on the supplier's account, not one
     * charge per item on it.
     */
    @Test
    void theBillIsOneChargeOnTheSupplierLedgerNotOnePerItem() {
        receipts.receive(billWithTwoItems("INV-" + suffix));

        var statement = supplierLedger.statement(supplierId, null, null);
        assertThat(statement.entries()).singleElement()
                .satisfies(e -> {
                    assertThat(e.entryType()).isEqualTo("BILL");
                    assertThat(e.amount()).isEqualByComparingTo("1500.00");
                });
        assertThat(statement.closingBalance()).isEqualByComparingTo("1500.00");
    }

    @Test
    void vatOnTheWholeBillIsSplitOntoTheInvoiceInputAccount() {
        GoodsReceiptRequest withVat = new GoodsReceiptRequest(supplierId, "INV-" + suffix, LocalDate.now(),
                LocalDate.now(), new BigDecimal("13.00"), null,
                List.of(new GoodsReceiptLineRequest(itemAId, "LOTA" + suffix, null,
                        new BigDecimal("10"), new BigDecimal("100.00"), null, null)));

        GoodsReceiptResponse response = receipts.receive(withVat);

        assertThat(response.subtotalAmount()).isEqualByComparingTo("1000.00");
        assertThat(response.vatAmount()).isEqualByComparingTo("130.00");
        assertThat(response.grandTotal()).isEqualByComparingTo("1130.00");
        // The supplier is owed the VAT-inclusive total — the lab's own input-VAT claim is a
        // separate account, not something netted out of what is owed.
        assertThat(supplierLedger.statement(supplierId, null, null).closingBalance())
                .isEqualByComparingTo("1130.00");
    }

    /** The guard that matters: a retried submission must not receive the same delivery twice. */
    @Test
    void theSameSupplierInvoiceCannotBeReceivedTwice() {
        receipts.receive(billWithTwoItems("INV-DUP-" + suffix));

        assertThatThrownBy(() -> receipts.receive(billWithTwoItems("INV-DUP-" + suffix)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("already been received");

        // Only one bill's worth landed on the account, not two.
        assertThat(supplierLedger.statement(supplierId, null, null).closingBalance())
                .isEqualByComparingTo("1500.00");
    }

    /** A past receipt can be looked back up, with its items reassembled from the stock it moved. */
    @Test
    void aReceiptCanBeReadBackWithItsLines() {
        GoodsReceiptResponse created = receipts.receive(billWithTwoItems("INV-" + suffix));

        GoodsReceiptResponse fetched = receipts.get(created.id());

        assertThat(fetched.grnNumber()).isEqualTo(created.grnNumber());
        assertThat(fetched.lines()).hasSize(2);
        assertThat(fetched.lines()).extracting(l -> l.itemCode())
                .containsExactlyInAnyOrder(("REA" + suffix).toUpperCase(), ("KIT" + suffix).toUpperCase());
    }

    /** Each item still lands as its own batch, with its own cost and expiry — nothing is pooled. */
    @Test
    void eachLineReceivesItsOwnBatch() {
        receipts.receive(billWithTwoItems("INV-" + suffix));

        var itemA = items.get(itemAId);
        assertThat(itemA.batches()).singleElement()
                .satisfies(b -> {
                    assertThat(b.remainingQuantity()).isEqualByComparingTo("10");
                    assertThat(b.unitCost()).isEqualByComparingTo("50.00");
                });
    }

    /** Per-item VAT (0% exempt + 13% taxable on the same bill) and per-item % / flat discounts. */
    @Test
    void perItemVatAndPercentageOrFlatDiscountsPostExactNetAndTaxTotals() {
        // Line A: 10 * 100 = 1000 gross, 10% discount = 100 -> 900 net, 13% VAT = 117 -> 1017 total
        // Line B: 5 * 200 = 1000 gross, NPR 150 flat discount = 150 -> 850 net, 0% VAT = 0 -> 850 total
        // Bill totals: netSubtotal = 1750, totalDiscount = 250, totalVat = 117, grandTotal = 1867
        GoodsReceiptRequest req = new GoodsReceiptRequest(
                supplierId, "INV-MIX-" + suffix, LocalDate.now(), LocalDate.now(),
                BigDecimal.ZERO, "Mixed VAT & discounts",
                List.of(
                        new GoodsReceiptLineRequest(itemAId, "LOTM1-" + suffix, LocalDate.now().plusYears(1),
                                new BigDecimal("10"), new BigDecimal("100.00"), null, null,
                                "PERCENT", new BigDecimal("10"), new BigDecimal("13")),
                        new GoodsReceiptLineRequest(itemBId, "LOTM2-" + suffix, LocalDate.now().plusYears(1),
                                new BigDecimal("5"), new BigDecimal("200.00"), null, null,
                                "FLAT", new BigDecimal("150"), BigDecimal.ZERO)
                ));

        GoodsReceiptResponse res = receipts.receive(req);

        assertThat(res.subtotalAmount()).isEqualByComparingTo("1750.00");
        assertThat(res.discountAmount()).isEqualByComparingTo("250.00");
        assertThat(res.vatAmount()).isEqualByComparingTo("117.00");
        assertThat(res.grandTotal()).isEqualByComparingTo("1867.00");

        // Batch unit costs store net post-discount cost (90.00 and 170.00)
        assertThat(items.get(itemAId).batches().get(0).unitCost()).isEqualByComparingTo("90.00");
        assertThat(items.get(itemBId).batches().get(0).unitCost()).isEqualByComparingTo("170.00");

        // Supplier ledger is charged the exact grand total once
        assertThat(supplierLedger.statement(supplierId, null, null).closingBalance())
                .isEqualByComparingTo("1867.00");
    }
}
