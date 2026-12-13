package np.com.lims.billing.entity;

import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.exception.ApiException;
import np.com.lims.department.entity.Department;
import np.com.lims.order.OrderPricingCalculator;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * The refund cap at approval time.
 *
 * <p>Lives in the entity package because it has to build a {@link Refund} directly, bypassing
 * {@code Invoice.requestRefund}. That is the whole point: sequentially the request-time guard
 * already refuses a second refund, so the only way to reach the approval guard is to simulate what
 * two concurrent transactions do — each holding its own Invoice instance that saw nothing pending.
 *
 * <p>They really can both get that far. {@code refunds} is mapped {@code mappedBy = "invoice"}, an
 * inverse collection, so adding a refund does not dirty the invoice and does not bump its
 * {@code @Version} — the two commits never collide.
 */
class InvoiceRefundCapTest {

    private final OrderPricingCalculator calculator = new OrderPricingCalculator();

    private Invoice paidInvoice(String price) {
        Department dept = Department.create("D", "Dept");
        Patient patient = Patient.register("P000001", "Test", Gender.OTHER);
        LabOrder order = LabOrder.open("ORD1", patient, null, null);
        LabTest test = LabTest.create("T0", "Test 0", dept);
        test.updateDetails("Test 0", dept, null, null, null, null, new BigDecimal(price), null);
        order.addItem(test, 1, null);

        Invoice invoice = Invoice.openFor(order, "2082/83");
        var r = calculator.calculate(order.getItems(), DiscountType.NONE, null, null);
        invoice.applyPricing(r.discountType(), r.discountValue(), r.taxRate(), r.subtotal(), r.discountAmount(),
                r.taxableAmount(), r.taxAmount(), r.totalAmount());
        invoice.issue("reception", "INV-2082/83-000001", "2082/83");
        invoice.recordPayment(new BigDecimal(price), PaymentMethod.CASH, null, null, "reception");
        return invoice;
    }

    /** A refund built the way a second, concurrent transaction would have built it. */
    private static Refund raisedConcurrently(Invoice invoice, String amount) {
        Refund refund = new Refund(invoice, null, new BigDecimal(amount), "duplicate", "accountant2");
        refund.approve("manager", null);
        return refund;
    }

    /**
     * The `reversed` flag means "this payment is undone". A part-refunded payment is not, and
     * flipping it anyway is what let a 200 refund take a whole 900 cheque out of a day's takings
     * and make the receipt call a settled cheque bill "Credit / Unpaid".
     */
    @Test
    void leavesAPartlyRefundedPaymentStanding() {
        Invoice invoice = paidInvoice("900.00");
        Payment cheque = invoice.getPayments().get(0);

        Refund part = invoice.requestRefund(new BigDecimal("200.00"), "one test dropped", cheque, "accountant");
        part.approve("manager", null);
        invoice.applyApprovedRefund(part);

        assertThat(cheque.isReversed()).isFalse();
        assertThat(invoice.netPaid()).isEqualByComparingTo("700.00");
    }

    @Test
    void reversesThePaymentOnceTheRefundsAgainstItCoverIt() {
        Invoice invoice = paidInvoice("900.00");
        Payment cheque = invoice.getPayments().get(0);

        Refund first = invoice.requestRefund(new BigDecimal("200.00"), "part one", cheque, "accountant");
        first.approve("manager", null);
        invoice.applyApprovedRefund(first);
        assertThat(cheque.isReversed()).isFalse();

        Refund second = invoice.requestRefund(new BigDecimal("700.00"), "the rest", cheque, "accountant");
        second.approve("manager", null);
        invoice.applyApprovedRefund(second);

        assertThat(cheque.isReversed()).isTrue();
        assertThat(invoice.netPaid()).isEqualByComparingTo("0.00");
    }

    @Test
    void reversesThePaymentWhenOneRefundClearsItOutright() {
        Invoice invoice = paidInvoice("900.00");
        Payment cheque = invoice.getPayments().get(0);

        Refund whole = invoice.requestRefund(new BigDecimal("900.00"), "cancelled", cheque, "accountant");
        whole.approve("manager", null);
        invoice.applyApprovedRefund(whole);

        assertThat(cheque.isReversed()).isTrue();
    }

    @Test
    void refusesAnApprovalThatWouldOutrunWhatTheInvoiceEverTook() {
        Invoice invoice = paidInvoice("600.00");

        Refund first = invoice.requestRefund(new BigDecimal("600.00"), "duplicate", null, "accountant");
        first.approve("manager", null);
        invoice.applyApprovedRefund(first);
        assertThat(invoice.getAmountRefunded()).isEqualByComparingTo("600.00");

        Refund second = raisedConcurrently(invoice, "600.00");
        assertThatThrownBy(() -> invoice.applyApprovedRefund(second)).isInstanceOf(ApiException.class);

        // The refused attempt moved nothing.
        assertThat(invoice.getAmountRefunded()).isEqualByComparingTo("600.00");
        assertThat(invoice.netPaid()).isEqualByComparingTo("0.00");
    }

    @Test
    void refusesEvenASmallOverrun() {
        Invoice invoice = paidInvoice("600.00");
        Refund first = invoice.requestRefund(new BigDecimal("599.00"), "most of it", null, "accountant");
        first.approve("manager", null);
        invoice.applyApprovedRefund(first);

        assertThatThrownBy(() -> invoice.applyApprovedRefund(raisedConcurrently(invoice, "2.00")))
                .isInstanceOf(ApiException.class);
        assertThat(invoice.getAmountRefunded()).isEqualByComparingTo("599.00");
    }

    @Test
    void allowsAnApprovalThatLandsExactlyOnWhatWasPaid() {
        Invoice invoice = paidInvoice("600.00");
        Refund first = invoice.requestRefund(new BigDecimal("599.00"), "most of it", null, "accountant");
        first.approve("manager", null);
        invoice.applyApprovedRefund(first);

        invoice.applyApprovedRefund(raisedConcurrently(invoice, "1.00"));
        assertThat(invoice.getAmountRefunded()).isEqualByComparingTo("600.00");
        assertThat(invoice.netPaid()).isEqualByComparingTo("0.00");
    }
}
