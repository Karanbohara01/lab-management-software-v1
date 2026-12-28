package np.com.lims.billing.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.entity.Patient;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "invoice")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class Invoice extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    /** Unique per organization (see V34), not globally. */
    @Column(name = "invoice_number", length = 32)
    private String invoiceNumber;

    @Column(name = "fiscal_year", nullable = false, length = 16)
    private String fiscalYear;

    @ManyToOne(fetch = FetchType.EAGER, optional = true)
    @JoinColumn(name = "lab_order_id", nullable = true, updatable = false)
    private LabOrder order;

    @Column(name = "source_module", nullable = false, length = 24)
    private String sourceModule = "LAB";

    @Column(name = "source_reference", length = 64)
    private String sourceReference;

    @Column(name = "encounter_id")
    private Long encounterId;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "patient_id", nullable = false, updatable = false)
    private Patient patient;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private InvoiceStatus status = InvoiceStatus.DRAFT;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "discount_type", nullable = false, length = 16)
    private DiscountType discountType = DiscountType.NONE;

    @Column(name = "discount_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountValue = BigDecimal.ZERO;

    @Column(name = "discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    /**
     * Total B2B wholesale discount for a client-billed invoice. Kept separate from
     * {@link #totalAmount} so the bill/invoice shows the full contract price (what the client
     * collects from their patient), while the client ledger, credit limit, settlement, and GL AR
     * use {@link #payableAmount()} ({@code totalAmount - b2bDiscountAmount}).
     */
    @Column(name = "b2b_discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal b2bDiscountAmount = BigDecimal.ZERO;

    @Column(name = "taxable_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal taxableAmount = BigDecimal.ZERO;

    @Column(name = "tax_rate", nullable = false, precision = 6, scale = 3)
    private BigDecimal taxRate = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Column(name = "total_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Column(name = "amount_paid", nullable = false, precision = 12, scale = 2)
    private BigDecimal amountPaid = BigDecimal.ZERO;

    @Column(name = "amount_refunded", nullable = false, precision = 12, scale = 2)
    private BigDecimal amountRefunded = BigDecimal.ZERO;

    @Column(name = "issued_at")
    private Instant issuedAt;
    @Column(name = "issued_by", length = 100)
    private String issuedBy;
    @Column(name = "cancelled_at")
    private Instant cancelledAt;
    @Column(name = "cancelled_by", length = 100)
    private String cancelledBy;
    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;
    @Column(length = 1000)
    private String notes;

    /** The buyer's own PAN, when they have one (e.g. a corporate/insurance payer) — shown on the
     * printed bill's "Purchaser's PAN" line and submitted to IRD's CBMS as {@code buyer_pan}. */
    @Column(name = "buyer_pan", length = 20)
    private String buyerPan;

    /**
     * The institutional client this invoice is billed to, or null when the patient pays.
     *
     * <p>When set, the total becomes a receivable on that client's account rather than cash
     * expected at reception, and reception must not chase the patient for it.
     */
    @Column(name = "bill_to_partner_id")
    private Long billToPartnerId;

    /** Snapshotted so a historical invoice still names its payer after the client is renamed. */
    @Column(name = "bill_to_client_name", length = 180)
    private String billToClientName;

    /**
     * When a client-billed invoice falls due, stamped at issue from the client's terms as they
     * stood then. Null on patient-paid invoices, which are settled at the desk and never aged.
     *
     * <p>Deliberately stored rather than derived: changing a client's payment terms must not
     * silently re-age invoices already sent to them.
     */
    @Column(name = "due_date")
    private java.time.LocalDate dueDate;

    // Per the e-invoice procedure (दफा ६(च)): a bill number may print as the ORIGINAL only once
    // per fiscal year; any further print of the same invoice number must show a "Copy of
    // Original" watermark, and how many times it has been reprinted must be tracked.
    @Column(name = "print_count", nullable = false)
    private int printCount;

    @Column(name = "last_printed_at")
    private Instant lastPrintedAt;

    @Column(name = "last_printed_by", length = 100)
    private String lastPrintedBy;

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    private List<InvoiceItem> items = new ArrayList<>();

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("receivedAt ASC, id ASC")
    private List<Payment> payments = new ArrayList<>();

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("requestedAt ASC, id ASC")
    private List<Refund> refunds = new ArrayList<>();

    protected Invoice() {
    }

    public record LineInput(String code, String name, BigDecimal unitPrice, int quantity, BigDecimal lineDiscount) {
    }

    public static Invoice openFor(LabOrder order, String fiscalYear) {
        Invoice invoice = new Invoice();
        invoice.order = order;
        invoice.sourceModule = "LAB";
        invoice.sourceReference = order.getOrderNumber();
        invoice.patient = order.getPatient();
        invoice.encounterId = order.getEncounterId();
        invoice.billToPartnerId = order.getBillToPartnerId();
        invoice.billToClientName = order.getBillToClientName();
        invoice.b2bDiscountAmount = order.totalB2bDiscount();
        invoice.fiscalYear = fiscalYear;
        invoice.status = InvoiceStatus.DRAFT;
        order.getItems().forEach(item -> invoice.items.add(new InvoiceItem(invoice,
                item.getTestCode(), item.getTestName(), item.getUnitPrice(), item.getQuantity(),
                item.getLineDiscount())));
        return invoice;
    }

    public static Invoice openForDepartment(Patient patient, String fiscalYear, String sourceModule,
                                            String sourceReference, List<LineInput> lines) {
        return openForDepartment(patient, fiscalYear, sourceModule, sourceReference, lines, null);
    }

    public static Invoice openForDepartment(Patient patient, String fiscalYear, String sourceModule,
                                            String sourceReference, List<LineInput> lines, LabOrder linkedLabOrder) {
        Invoice invoice = new Invoice();
        invoice.order = linkedLabOrder;
        invoice.sourceModule = sourceModule;
        invoice.sourceReference = sourceReference;
        invoice.patient = patient;
        invoice.fiscalYear = fiscalYear;
        invoice.status = InvoiceStatus.DRAFT;
        if (lines != null) {
            lines.forEach(line -> invoice.items.add(new InvoiceItem(invoice,
                    line.code(), line.name(), line.unitPrice(), line.quantity(), line.lineDiscount())));
        }
        return invoice;
    }

    public void applyPricing(DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate,
                             BigDecimal subtotal, BigDecimal discountAmount, BigDecimal taxableAmount,
                             BigDecimal taxAmount, BigDecimal totalAmount) {
        assertDraft();
        this.discountType = discountType;
        this.discountValue = discountValue;
        this.taxRate = taxRate;
        this.subtotal = subtotal;
        this.discountAmount = discountAmount;
        this.taxableAmount = taxableAmount;
        this.taxAmount = taxAmount;
        this.totalAmount = totalAmount;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public void setBuyerPan(String buyerPan) {
        assertDraft();
        this.buyerPan = buyerPan;
    }

    /**
     * {@code fiscalYear} is re-passed here (not just read from the field this instance already
     * carries from {@link #openFor}) because a draft can sit open across a fiscal-year boundary —
     * the number minted here must reflect the fiscal year current AT THE MOMENT OF ISSUE, not
     * whichever one happened to be current when the draft was first opened.
     */
    public void issue(String actor, String invoiceNumber, String fiscalYear) {
        assertDraft();
        if (items.isEmpty()) {
            throw ApiException.conflict("Cannot issue an invoice with no items");
        }
        this.fiscalYear = fiscalYear;
        this.invoiceNumber = invoiceNumber;
        this.status = InvoiceStatus.ISSUED;
        this.issuedAt = Instant.now();
        this.issuedBy = actor;
    }

    public void cancel(String actor, String reason) {
        if (status == InvoiceStatus.CANCELLED) {
            throw ApiException.invalidTransition("Invoice is already cancelled");
        }
        // Net of refunds, not raw amountPaid — otherwise a fully-refunded invoice could never be
        // cancelled, since amountPaid never decreases (only amountRefunded grows to offset it).
        if (netPaid().signum() > 0) {
            throw ApiException.conflict("Refund all payments before cancelling this invoice");
        }
        this.status = InvoiceStatus.CANCELLED;
        this.cancelledAt = Instant.now();
        this.cancelledBy = actor;
        this.cancelReason = reason;
    }

    /**
     * Registers a print (or reprint) of this invoice, returning the sequence number of THIS
     * print (1 = the original; 2+ = a reprint that must be watermarked "Copy of Original").
     */
    public int recordPrint(String actor) {
        this.printCount += 1;
        this.lastPrintedAt = Instant.now();
        this.lastPrintedBy = actor;
        return this.printCount;
    }

    public Payment recordPayment(BigDecimal amount, PaymentMethod method, String reference, String note, String actor) {
        if (status != InvoiceStatus.ISSUED) {
            throw ApiException.conflict("Payments can only be recorded against an issued invoice");
        }
        if (amount == null || amount.signum() <= 0) {
            throw ApiException.conflict("Payment amount must be greater than zero");
        }
        if (netPaid().add(amount).compareTo(payableAmount()) > 0) {
            throw ApiException.conflict("Payment exceeds the outstanding balance of " + balance());
        }
        Payment payment = new Payment(this, amount, method, reference, note, actor);
        payments.add(payment);
        this.amountPaid = this.amountPaid.add(amount);
        return payment;
    }

    public Refund requestRefund(BigDecimal amount, String reason, Payment payment, String actor) {
        if (amount == null || amount.signum() <= 0) {
            throw ApiException.conflict("Refund amount must be greater than zero");
        }
        BigDecimal alreadyPending = refunds.stream()
                .filter(r -> r.getStatus() == RefundStatus.REQUESTED)
                .map(Refund::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (amount.add(alreadyPending).compareTo(netPaid()) > 0) {
            throw ApiException.conflict("Refund exceeds the refundable amount of " + netPaid().subtract(alreadyPending));
        }
        Refund refund = new Refund(this, payment, amount, reason, actor);
        refunds.add(refund);
        return refund;
    }

    /**
     * Applied by the refund service after approval — reduces the net paid amount.
     *
     * <p>Re-checks the cap that {@link #requestRefund} already applied, because that one is not
     * enough on its own: {@code refunds} is an inverse collection, so adding a refund does not
     * dirty this invoice and does not bump its {@code @Version}. Two requests raised at the same
     * moment therefore both read zero pending, both pass, and both commit without an
     * optimistic-lock conflict — and approving both would then take {@code amountRefunded} past
     * what was ever paid. This check runs inside a transaction that <em>does</em> write an invoice
     * field, so concurrent approvals serialise and the second one sees the first one's total.
     */
    public void applyApprovedRefund(Refund refund) {
        BigDecimal refundedAfter = this.amountRefunded.add(refund.getAmount());
        if (refundedAfter.compareTo(this.amountPaid) > 0) {
            throw ApiException.conflict("Refunding " + refund.getAmount() + " would take total refunds to "
                    + refundedAfter + " on " + invoiceNumber + ", which has only taken " + this.amountPaid
                    + ". Another refund was most likely approved first.");
        }
        this.amountRefunded = refundedAfter;

        // Only a payment that has been refunded in full is reversed. Flipping the flag for any
        // refund however small was how a 200 refund could take a whole 900 cheque out of a day's
        // collections, and make the receipt call a settled cheque bill "Credit / Unpaid" — the
        // flag means "this payment is undone", and a part-refunded payment is not.
        Payment payment = refund.getPayment();
        if (payment != null && payment.getAmount() != null) {
            BigDecimal otherApproved = refunds.stream()
                    .filter(r -> r != refund)
                    .filter(r -> r.getStatus() == RefundStatus.APPROVED)
                    .filter(r -> payment.equals(r.getPayment()))
                    .map(Refund::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (otherApproved.add(refund.getAmount()).compareTo(payment.getAmount()) >= 0) {
                payment.markReversed();
            }
        }
    }

    /** True when an institutional client owes this invoice, not the patient. */
    public boolean isClientBilled() {
        return billToPartnerId != null;
    }

    /** Applied at issue from the paying client's terms; ignored for a patient-paid invoice. */
    public void applyCreditTerms(int creditDays) {
        if (isClientBilled() && issuedAt != null) {
            this.dueDate = java.time.LocalDate.ofInstant(issuedAt, java.time.ZoneId.of("Asia/Kathmandu"))
                    .plusDays(Math.max(0, creditDays));
        }
    }

    public java.time.LocalDate getDueDate() {
        return dueDate;
    }

    public Long getBillToPartnerId() {
        return billToPartnerId;
    }

    public String getBillToClientName() {
        return billToClientName;
    }

    public BigDecimal netPaid() {
        return amountPaid.subtract(amountRefunded);
    }

    /**
     * What is actually receivable on this invoice: for self-pay bills this is {@link #totalAmount};
     * for B2B client-billed invoices it is {@code totalAmount - b2bDiscountAmount}, because the
     * bill prints the contract price while the client's ledger is charged the net rate after B2B
     * discount.
     */
    public BigDecimal payableAmount() {
        if (!isClientBilled() || b2bDiscountAmount == null || b2bDiscountAmount.signum() <= 0) {
            return totalAmount;
        }
        return totalAmount.subtract(b2bDiscountAmount.min(totalAmount))
                .setScale(2, java.math.RoundingMode.HALF_UP);
    }

    public BigDecimal balance() {
        return payableAmount().subtract(netPaid());
    }

    public PaymentStatus paymentStatus() {
        return PaymentStatus.of(payableAmount(), netPaid());
    }

    private void assertDraft() {
        if (status != InvoiceStatus.DRAFT) {
            throw ApiException.invalidTransition("Invoice " + invoiceNumber + " is " + status + " and can no longer be edited");
        }
    }

    // getters ---------------------------------------------------------

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public String getInvoiceNumber() {
        return invoiceNumber;
    }

    public String getFiscalYear() {
        return fiscalYear;
    }

    public LabOrder getOrder() {
        return order;
    }

    public String getSourceModule() {
        return sourceModule;
    }

    public String getSourceReference() {
        return sourceReference;
    }

    public Patient getPatient() {
        return patient;
    }

    public InvoiceStatus getStatus() {
        return status;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }

    public DiscountType getDiscountType() {
        return discountType;
    }

    public BigDecimal getDiscountValue() {
        return discountValue;
    }

    public BigDecimal getDiscountAmount() {
        return discountAmount;
    }

    public BigDecimal getB2bDiscountAmount() {
        return b2bDiscountAmount;
    }

    public BigDecimal getTaxableAmount() {
        return taxableAmount;
    }

    public BigDecimal getTaxRate() {
        return taxRate;
    }

    public BigDecimal getTaxAmount() {
        return taxAmount;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public BigDecimal getAmountPaid() {
        return amountPaid;
    }

    public BigDecimal getAmountRefunded() {
        return amountRefunded;
    }

    public Instant getIssuedAt() {
        return issuedAt;
    }

    public String getIssuedBy() {
        return issuedBy;
    }

    public Instant getCancelledAt() {
        return cancelledAt;
    }

    public String getCancelledBy() {
        return cancelledBy;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public String getNotes() {
        return notes;
    }

    public String getBuyerPan() {
        return buyerPan;
    }

    public int getPrintCount() {
        return printCount;
    }

    public Instant getLastPrintedAt() {
        return lastPrintedAt;
    }

    public String getLastPrintedBy() {
        return lastPrintedBy;
    }

    public List<InvoiceItem> getItems() {
        return items;
    }

    public List<Payment> getPayments() {
        return payments;
    }

    public List<Refund> getRefunds() {
        return refunds;
    }

    public Long getEncounterId() {
        return encounterId;
    }

    public void setEncounterId(Long encounterId) {
        this.encounterId = encounterId;
    }
}
