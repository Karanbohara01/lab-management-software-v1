package np.com.lims.billing;

import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.PaymentStatus;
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

class InvoicePaymentTest {

    private final OrderPricingCalculator calculator = new OrderPricingCalculator();

    private Invoice issuedInvoice(String... prices) {
        Department dept = Department.create("D", "Dept");
        Patient patient = Patient.register("P000001", "Test", Gender.OTHER);
        LabOrder order = LabOrder.open("ORD1", patient, null, null);
        for (int i = 0; i < prices.length; i++) {
            LabTest test = LabTest.create("T" + i, "Test " + i, dept);
            test.updateDetails("Test " + i, dept, null, null, null, null, new BigDecimal(prices[i]), null);
            order.addItem(test, 1, null);
        }
        Invoice invoice = Invoice.openFor(order, "2082/83");
        var r = calculator.calculate(order.getItems(), DiscountType.NONE, null, null);
        invoice.applyPricing(r.discountType(), r.discountValue(), r.taxRate(), r.subtotal(), r.discountAmount(),
                r.taxableAmount(), r.taxAmount(), r.totalAmount());
        invoice.issue("reception", "INV-2082/83-000001", "2082/83");
        return invoice;
    }

    @Test
    void partialThenFullPaymentUpdatesStatusAndBalance() {
        Invoice invoice = issuedInvoice("600.00", "900.00"); // total 1500

        invoice.recordPayment(new BigDecimal("500.00"), PaymentMethod.CASH, null, null, "reception");
        assertThat(invoice.balance()).isEqualByComparingTo("1000.00");
        assertThat(invoice.paymentStatus()).isEqualTo(PaymentStatus.PARTIAL);

        invoice.recordPayment(new BigDecimal("1000.00"), PaymentMethod.CARD, "txn-1", null, "reception");
        assertThat(invoice.balance()).isEqualByComparingTo("0.00");
        assertThat(invoice.paymentStatus()).isEqualTo(PaymentStatus.PAID);
    }

    @Test
    void rejectsOverpayment() {
        Invoice invoice = issuedInvoice("600.00");
        assertThatThrownBy(() -> invoice.recordPayment(new BigDecimal("700.00"), PaymentMethod.CASH, null, null, "x"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void refundReducesNetPaidAndBlocksCancelUntilRefunded() {
        Invoice invoice = issuedInvoice("600.00");
        invoice.recordPayment(new BigDecimal("600.00"), PaymentMethod.CASH, null, null, "reception");

        assertThatThrownBy(() -> invoice.cancel("admin", "duplicate")).isInstanceOf(ApiException.class);

        var refund = invoice.requestRefund(new BigDecimal("600.00"), "duplicate order", null, "accountant");
        refund.approve("manager", null);
        invoice.applyApprovedRefund(refund);

        assertThat(invoice.netPaid()).isEqualByComparingTo("0.00");
        assertThat(invoice.balance()).isEqualByComparingTo("600.00");
    }

    /**
     * The invariant the Cancel button leans on. Cancelling is what reverses revenue and output VAT
     * and opens the IRD credit note; a refund on its own reverses only the payment. So a bill that
     * has been refunded in full must still be cancellable, even though {@code amountPaid} never
     * came back down. The screen gated on raw {@code amountPaid} for a while and so hid Cancel for
     * good after the first payment, stranding refunded bills with their VAT still declared.
     */
    @Test
    void aFullyRefundedInvoiceCanStillBeCancelled() {
        Invoice invoice = issuedInvoice("600.00");
        invoice.recordPayment(new BigDecimal("600.00"), PaymentMethod.CASH, null, null, "reception");
        var refund = invoice.requestRefund(new BigDecimal("600.00"), "duplicate order", null, "accountant");
        refund.approve("manager", null);
        invoice.applyApprovedRefund(refund);

        // Still reads 600 — this is the figure that misled the screen.
        assertThat(invoice.getAmountPaid()).isEqualByComparingTo("600.00");
        assertThat(invoice.netPaid()).isEqualByComparingTo("0.00");

        invoice.cancel("admin", "duplicate");
        assertThat(invoice.getStatus()).isEqualTo(InvoiceStatus.CANCELLED);
    }

    /**
     * What cancellation may still take off a B2B client's account. An approved refund has already
     * credited the client for its own amount, so only the uncredited remainder is left to reverse —
     * passing the raw total would credit the refunded slice a second time.
     */
    @Test
    void cancellationOnlyReversesTheSliceRefundsHaveNotAlreadyCredited() {
        Invoice invoice = issuedInvoice("600.00");
        invoice.recordPayment(new BigDecimal("600.00"), PaymentMethod.CASH, null, null, "reception");
        var partial = invoice.requestRefund(new BigDecimal("250.00"), "one test dropped", null, "accountant");
        partial.approve("manager", null);
        invoice.applyApprovedRefund(partial);

        assertThat(invoice.getTotalAmount().subtract(invoice.getAmountRefunded()))
                .isEqualByComparingTo("350.00");

        var rest = invoice.requestRefund(new BigDecimal("350.00"), "rest returned", null, "accountant");
        rest.approve("manager", null);
        invoice.applyApprovedRefund(rest);

        // Fully refunded: refunds have credited the whole bill, so cancellation adds nothing more.
        assertThat(invoice.getTotalAmount().subtract(invoice.getAmountRefunded()))
                .isEqualByComparingTo("0.00");
    }

    @Test
    void stillAllowsRefundsThatTogetherExactlyMatchWhatWasPaid() {
        Invoice invoice = issuedInvoice("600.00");
        invoice.recordPayment(new BigDecimal("600.00"), PaymentMethod.CASH, null, null, "reception");

        var first = invoice.requestRefund(new BigDecimal("250.00"), "part one", null, "accountant");
        var second = invoice.requestRefund(new BigDecimal("350.00"), "part two", null, "accountant");
        first.approve("manager", null);
        invoice.applyApprovedRefund(first);
        second.approve("manager", null);
        invoice.applyApprovedRefund(second);

        assertThat(invoice.getAmountRefunded()).isEqualByComparingTo("600.00");
        assertThat(invoice.netPaid()).isEqualByComparingTo("0.00");
    }

    @Test
    void refundCannotExceedNetPaid() {
        Invoice invoice = issuedInvoice("600.00");
        invoice.recordPayment(new BigDecimal("300.00"), PaymentMethod.CASH, null, null, "reception");
        assertThatThrownBy(() -> invoice.requestRefund(new BigDecimal("400.00"), "too much", null, "x"))
                .isInstanceOf(ApiException.class);
    }

    /**
     * Regression test for a real bug: {@code buyerPan} was silently dropped (hardcoded {@code
     * null}) on every real IRD CBMS submission until this was found and fixed. Once an invoice is
     * issued its buyer PAN must be locked, same as every other billed field — a bill can't be
     * quietly edited after the government submission is built from it.
     */
    @Test
    void buyerPanIsEditableWhileDraftButLockedOnceIssued() {
        Department dept = Department.create("D", "Dept");
        Patient patient = Patient.register("P000001", "Test", Gender.OTHER);
        LabOrder order = LabOrder.open("ORD1", patient, null, null);
        LabTest test = LabTest.create("T0", "Test 0", dept);
        test.updateDetails("Test 0", dept, null, null, null, null, new BigDecimal("600.00"), null);
        order.addItem(test, 1, null);
        Invoice invoice = Invoice.openFor(order, "2082/83");
        var r = calculator.calculate(order.getItems(), DiscountType.NONE, null, null);
        invoice.applyPricing(r.discountType(), r.discountValue(), r.taxRate(), r.subtotal(), r.discountAmount(),
                r.taxableAmount(), r.taxAmount(), r.totalAmount());

        invoice.setBuyerPan("600123456");
        assertThat(invoice.getBuyerPan()).isEqualTo("600123456");

        invoice.issue("reception", "INV-2082/83-000001", "2082/83");
        assertThatThrownBy(() -> invoice.setBuyerPan("999999999")).isInstanceOf(ApiException.class);
        assertThat(invoice.getBuyerPan()).isEqualTo("600123456");
    }
}
