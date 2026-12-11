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
