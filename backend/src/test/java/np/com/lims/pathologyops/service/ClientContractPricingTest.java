package np.com.lims.pathologyops.service;

import np.com.lims.catalog.entity.LabTest;
import np.com.lims.department.entity.Department;
import np.com.lims.order.OrderPricingCalculator;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The rate-card formula and what an order line keeps once it has been priced against one.
 *
 * <p>Mock-free on purpose: the formula is a static seam and the rest is entity behaviour, so none
 * of this needs a Spring context or a database (and Mockito does not work on this JDK anyway).
 */
class ClientContractPricingTest {

    // ----- the formula -------------------------------------------------

    @Test
    void aPerTestRateWinsOverTheClientsFlatDiscount() {
        // The negotiated price for this test is 300 even though the flat discount would give 450.
        BigDecimal price = ClientRateService.effectivePrice(
                new BigDecimal("500.00"), new BigDecimal("300.00"), new BigDecimal("10.00"));

        assertThat(price).isEqualByComparingTo("300.00");
    }

    @Test
    void withoutAPerTestRateTheFlatDiscountComesOffTheCatalogue() {
        BigDecimal price = ClientRateService.effectivePrice(
                new BigDecimal("500.00"), null, new BigDecimal("20.00"));

        assertThat(price).isEqualByComparingTo("400.00");
    }

    @Test
    void aClientWithNoRateCardAndNoDiscountPaysTheCataloguePrice() {
        BigDecimal price = ClientRateService.effectivePrice(
                new BigDecimal("500.00"), null, BigDecimal.ZERO);

        assertThat(price).isEqualByComparingTo("500.00");
    }

    @Test
    void anAgreedRateOfZeroIsHonouredRatherThanTreatedAsUnset() {
        // A client may genuinely have a free/bundled test. Null means "no agreed rate"; zero does
        // not, so zero must not silently fall through to the catalogue price.
        BigDecimal price = ClientRateService.effectivePrice(
                new BigDecimal("500.00"), BigDecimal.ZERO, BigDecimal.ZERO);

        assertThat(price).isEqualByComparingTo("0.00");
    }

    @Test
    void discountsThatDoNotDivideCleanlyRoundToPaisa() {
        // 1/3 off 1000 is 666.666…; money must land on 2dp rather than carry the repeat.
        BigDecimal price = ClientRateService.effectivePrice(
                new BigDecimal("1000.00"), null, new BigDecimal("33.33"));

        assertThat(price).isEqualByComparingTo("666.70");
        assertThat(price.scale()).isEqualTo(2);
    }

    @Test
    void aMissingCataloguePriceIsTreatedAsZeroRatherThanFailing() {
        assertThat(ClientRateService.effectivePrice(null, null, new BigDecimal("10.00")))
                .isEqualByComparingTo("0.00");
    }

    // ----- what the order line keeps -----------------------------------

    @Test
    void aContractPricedLineChargesTheAgreedRateButRemembersTheCatalogue() {
        LabOrder order = selfPayOrder();
        LabTest cbc = test("CBC", "Complete Blood Count", "500.00");

        LabOrderItem line = order.addItem(cbc, 2, null, new BigDecimal("300.00"));

        assertThat(line.getUnitPrice()).isEqualByComparingTo("300.00");
        assertThat(line.getCatalogPrice()).isEqualByComparingTo("500.00");
        assertThat(line.getLineTotal()).isEqualByComparingTo("600.00");
    }

    @Test
    void aSelfPayLineChargesTheCatalogueOnBothFigures() {
        LabOrder order = selfPayOrder();
        LabTest cbc = test("CBC", "Complete Blood Count", "500.00");

        LabOrderItem line = order.addItem(cbc, 1, null);

        assertThat(line.getUnitPrice()).isEqualByComparingTo("500.00");
        assertThat(line.getCatalogPrice()).isEqualByComparingTo("500.00");
    }

    @Test
    void theOrderTotalFollowsTheContractRateNotTheCatalogue() {
        LabOrder order = selfPayOrder();
        order.addItem(test("CBC", "Complete Blood Count", "500.00"), 1, null, new BigDecimal("300.00"));
        order.addItem(test("LFT", "Liver Function Test", "1200.00"), 1, null, new BigDecimal("800.00"));

        OrderPricingCalculator.Result result = new OrderPricingCalculator()
                .calculate(order.getItems(), DiscountType.NONE, null, null);

        assertThat(result.subtotal()).isEqualByComparingTo("1100.00");
    }

    @Test
    void aLineDiscountStillAppliesOnTopOfTheContractRate() {
        LabOrder order = selfPayOrder();

        LabOrderItem line = order.addItem(test("CBC", "Complete Blood Count", "500.00"), 1,
                new BigDecimal("50.00"), new BigDecimal("300.00"));

        assertThat(line.getLineTotal()).isEqualByComparingTo("250.00");
    }

    @Test
    void clearingTheClientPutsTheOrderBackOnSelfPay() {
        LabOrder order = selfPayOrder();
        order.assignBillToClient(7L, "Chitwan Polyclinic");
        assertThat(order.getBillToPartnerId()).isEqualTo(7L);
        assertThat(order.getBillToClientName()).isEqualTo("Chitwan Polyclinic");

        order.assignBillToClient(null, "Chitwan Polyclinic");

        assertThat(order.getBillToPartnerId()).isNull();
        assertThat(order.getBillToClientName()).isNull();
    }

    // ----- per-test contract price + B2B discount ----------------------

    @Test
    void contractPriceIsBilledWhilePerTestFixedDiscountSetsNetLedgerCharge() {
        // Retail 500, client contract price 600 (collected from patient), fixed B2B discount 100 -> ledger charge 500.
        ClientRateService.ResolvedRate r = ClientRateService.resolve(
                new BigDecimal("500.00"),
                new BigDecimal("600.00"),
                DiscountType.AMOUNT,
                new BigDecimal("100.00"),
                DiscountType.PERCENT,
                new BigDecimal("10.00"),
                new BigDecimal("12.00"));

        assertThat(r.catalogPrice()).isEqualByComparingTo("500.00");
        assertThat(r.contractPrice()).isEqualByComparingTo("600.00");
        assertThat(r.discountAmount()).isEqualByComparingTo("100.00");
        assertThat(r.netPrice()).isEqualByComparingTo("500.00");
        assertThat(r.discountSource()).isEqualTo(ClientRateService.SOURCE_CLIENT_TEST);
    }

    @Test
    void contractPriceWithPerTestPercentDiscountComputesNetLedgerCharge() {
        ClientRateService.ResolvedRate r = ClientRateService.resolve(
                new BigDecimal("500.00"),
                new BigDecimal("600.00"),
                DiscountType.PERCENT,
                new BigDecimal("15.00"),
                null,
                null,
                new BigDecimal("12.00"));

        assertThat(r.contractPrice()).isEqualByComparingTo("600.00");
        assertThat(r.discountAmount()).isEqualByComparingTo("90.00");
        assertThat(r.netPrice()).isEqualByComparingTo("510.00");
        assertThat(r.discountSource()).isEqualTo(ClientRateService.SOURCE_CLIENT_TEST);
    }

    @Test
    void catalogTestDefaultB2bDiscountAppliesWhenClientHasNoPerTestDiscount() {
        ClientRateService.ResolvedRate r = ClientRateService.resolve(
                new BigDecimal("800.00"),
                null,
                null,
                null,
                DiscountType.AMOUNT,
                new BigDecimal("150.00"),
                new BigDecimal("12.00"));

        assertThat(r.contractPrice()).isEqualByComparingTo("800.00");
        assertThat(r.discountAmount()).isEqualByComparingTo("150.00");
        assertThat(r.netPrice()).isEqualByComparingTo("650.00");
        assertThat(r.discountSource()).isEqualTo(ClientRateService.SOURCE_CATALOG_TEST);
    }

    @Test
    void explicitNoneOnClientRateOverridesCatalogAndClientDefaultDiscounts() {
        ClientRateService.ResolvedRate r = ClientRateService.resolve(
                new BigDecimal("800.00"),
                new BigDecimal("704.00"),
                DiscountType.NONE,
                BigDecimal.ZERO,
                DiscountType.PERCENT,
                new BigDecimal("20.00"),
                new BigDecimal("12.00"));

        assertThat(r.contractPrice()).isEqualByComparingTo("704.00");
        assertThat(r.discountAmount()).isEqualByComparingTo("0.00");
        assertThat(r.netPrice()).isEqualByComparingTo("704.00");
        assertThat(r.discountSource()).isEqualTo(ClientRateService.SOURCE_NONE);
    }

    @Test
    void orderAndInvoiceBillAtContractPriceWhileClientLedgerAndSettlementUseNetAfterB2bDiscount() {
        LabOrder order = selfPayOrder();
        order.assignBillToClient(42L, "Namita Polyclinic Pvt. Ltd.");
        LabTest aptt = test("APTT", "Activated Partial Thromboplastin Time", "800.00");
        ClientRateService.ResolvedRate r = ClientRateService.resolve(
                aptt.getPrice(),
                new BigDecimal("700.00"),
                DiscountType.PERCENT,
                new BigDecimal("20.00"),
                null, null, BigDecimal.ZERO);

        LabOrderItem line = order.addItem(aptt, 1, BigDecimal.ZERO, r.contractPrice(), r.discountAmount());
        assertThat(line.getUnitPrice()).isEqualByComparingTo("700.00");
        assertThat(line.getLineDiscount()).isEqualByComparingTo("0.00");
        assertThat(line.getLineTotal()).isEqualByComparingTo("700.00");
        assertThat(line.getB2bDiscountAmount()).isEqualByComparingTo("140.00");
        assertThat(order.totalB2bDiscount()).isEqualByComparingTo("140.00");

        np.com.lims.billing.entity.Invoice inv = np.com.lims.billing.entity.Invoice.openFor(order, "2083/84");
        inv.applyPricing(DiscountType.NONE, BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("700.00"), BigDecimal.ZERO, new BigDecimal("700.00"), BigDecimal.ZERO,
                new BigDecimal("700.00"));
        inv.issue("admin", "GMD-2083/84-000022", "2083/84");

        // Billed invoice total stays at full contract price (700); ledger & balance use net (560)
        assertThat(inv.getTotalAmount()).isEqualByComparingTo("700.00");
        assertThat(inv.getB2bDiscountAmount()).isEqualByComparingTo("140.00");
        assertThat(inv.payableAmount()).isEqualByComparingTo("560.00");
        assertThat(inv.balance()).isEqualByComparingTo("560.00");
        assertThat(inv.paymentStatus()).isEqualTo(np.com.lims.billing.entity.PaymentStatus.UNPAID);

        // Settling the net 560 marks the invoice PAID cleanly with 0 remaining balance
        inv.recordPayment(new BigDecimal("560.00"), np.com.lims.billing.entity.PaymentMethod.BANK_TRANSFER,
                "IPS-1", "B2B settlement", "admin");
        assertThat(inv.balance()).isEqualByComparingTo("0.00");
        assertThat(inv.paymentStatus()).isEqualTo(np.com.lims.billing.entity.PaymentStatus.PAID);
    }

    // ----- fixtures ----------------------------------------------------

    private static LabOrder selfPayOrder() {
        Patient patient = Patient.register("P000001", "Test Patient", Gender.OTHER);
        return LabOrder.open("ORD1", patient, null, null);
    }

    private static LabTest test(String code, String name, String price) {
        Department dept = Department.create("PATH", "Pathology");
        LabTest test = LabTest.create(code, name, dept);
        test.updateDetails(name, dept, null, null, null, null, new BigDecimal(price), null);
        return test;
    }
}
