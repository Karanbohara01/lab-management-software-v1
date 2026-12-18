package np.com.lims.billing.dto;

import np.com.lims.patient.PatientPrivacy;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceItem;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.billing.entity.Payment;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.PaymentStatus;
import np.com.lims.billing.entity.Refund;
import np.com.lims.billing.entity.RefundStatus;
import np.com.lims.order.entity.DiscountType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class BillingDtos {

    private BillingDtos() {
    }

    // ----- requests ---------------------------------------------------

    public record CreateInvoiceRequest(@NotNull Long orderId) {
    }

    public record AdjustInvoiceRequest(
            @NotNull DiscountType discountType,
            @PositiveOrZero @DecimalMin("0.0") BigDecimal discountValue,
            @PositiveOrZero @DecimalMin("0.0") BigDecimal taxRate,
            @Size(max = 1000) String notes,
            @Size(max = 20) String buyerPan
    ) {
    }

    public record CancelRequest(@NotBlank @Size(max = 500) String reason) {
    }

    public record PaymentRequest(
            @NotNull @Positive BigDecimal amount,
            @NotNull PaymentMethod method,
            @Size(max = 120) String reference,
            @Size(max = 500) String note
    ) {
    }

    public record RefundRequest(
            @NotNull @Positive BigDecimal amount,
            @NotBlank @Size(max = 500) String reason,
            Long paymentId
    ) {
    }

    public record RefundDecisionRequest(@Size(max = 500) String note) {
    }

    // ----- responses ------------------------------------------------

    public record ItemDto(Long id, String testCode, String testName, BigDecimal unitPrice, int quantity,
                          BigDecimal lineDiscount, BigDecimal lineTotal) {
        static ItemDto from(InvoiceItem i) {
            return new ItemDto(i.getId(), i.getTestCode(), i.getTestName(), i.getUnitPrice(), i.getQuantity(),
                    i.getLineDiscount(), i.getLineTotal());
        }
    }

    public record PaymentDto(Long id, BigDecimal amount, PaymentMethod method, String reference, String note,
                             String receivedBy, Instant receivedAt, boolean reversed) {
        public static PaymentDto from(Payment p) {
            return new PaymentDto(p.getId(), p.getAmount(), p.getMethod(), p.getReference(), p.getNote(),
                    p.getReceivedBy(), p.getReceivedAt(), p.isReversed());
        }
    }

    public record RefundDto(Long id, Long invoiceId, String invoiceNumber, Long patientId, String patientName,
                            BigDecimal amount, String reason, RefundStatus status, Long paymentId,
                            String requestedBy, Instant requestedAt, String decidedBy, Instant decidedAt,
                            String decisionNote) {
        public static RefundDto from(Refund r) {
            return new RefundDto(r.getId(), r.getInvoice().getId(), r.getInvoice().getInvoiceNumber(),
                    r.getInvoice().getPatient().getId(), PatientPrivacy.displayName(r.getInvoice().getPatient()),
                    r.getAmount(), r.getReason(), r.getStatus(),
                    r.getPayment() == null ? null : r.getPayment().getId(),
                    r.getRequestedBy(), r.getRequestedAt(), r.getDecidedBy(), r.getDecidedAt(), r.getDecisionNote());
        }
    }

    /**
     * One row of the Sales Book report (Anusuchi-7 of the e-invoice procedure). This system has
     * no per-item tax-exemption or export-sales tracking, so {@code nonTaxableSales} and
     * {@code exportSales} are honestly always zero here — every recorded sale is either fully
     * taxable (taxRate > 0) or, if the lab has no tax configured at all, its {@code taxableSales}
     * is zero and {@code totalSales} carries the full amount. Never fabricated as split figures
     * this system doesn't actually track.
     */
    /**
     * One row of the "master bill" report (Anusuchi-5 of the e-invoice procedure) — every bill
     * ever issued (including later-cancelled ones, per {@code isBillActive}) with its full
     * lifecycle status in one place. {@code customerPan} is the buyer PAN captured on the invoice
     * itself (blank for walk-in patients who never supplied one — that's a legitimate empty
     * value, not a missing feature). {@code vatRefundAmount} stays honestly zero: this system has
     * no payment-gateway integration to compute a real-time VAT refund from (दफा ६(त)/Anusuchi-8
     * requires wiring that up to a Nepal Rastra Bank-licensed payment service provider, which is a
     * separate integration project, not a reporting gap), never fabricated as if it were tracked.
     */
    public record MasterBillRow(
            String fiscalYear, String billNo, String customerName, String customerPan, Instant billDate,
            BigDecimal amount, BigDecimal discount, BigDecimal taxableAmount, BigDecimal taxAmount, BigDecimal totalAmount,
            String syncWithIrd, boolean isBillPrinted, boolean isBillActive,
            Instant printedTime, String enteredBy, String printedBy, Boolean isRealtime,
            String paymentMethod, BigDecimal vatRefundAmount, String transactionId
    ) {
        public static MasterBillRow from(Invoice i, np.com.lims.ird.entity.IrdSubmission submission) {
            String lastPaymentMethod = i.getPayments().isEmpty() ? null
                    : i.getPayments().get(i.getPayments().size() - 1).getMethod().name();
            return new MasterBillRow(
                    i.getFiscalYear(), i.getInvoiceNumber(), PatientPrivacy.displayName(i.getPatient()), i.getBuyerPan(),
                    i.getIssuedAt(),
                    i.getSubtotal(), i.getDiscountAmount(), i.getTaxableAmount(), i.getTaxAmount(), i.getTotalAmount(),
                    submission == null ? "NOT_TRACKED" : submission.getStatus().name(),
                    i.getPrintCount() > 0, i.getStatus() != InvoiceStatus.CANCELLED,
                    i.getLastPrintedAt(), i.getIssuedBy(), i.getLastPrintedBy(),
                    submission != null && submission.getStatus().isTerminalSuccess() ? Boolean.TRUE : null,
                    lastPaymentMethod, BigDecimal.ZERO,
                    submission == null ? null : submission.getProviderReference());
        }
    }

    /**
     * One row of the standalone "corrections" report (दफा ६(ठ) of the e-invoice procedure):
     * every bill that was cancelled — its validity ended, per that clause's requirement — plus
     * whether/how it was reversed with IRD if it had already been filed there. Distinct from the
     * general audit log, which mixes every kind of action together rather than isolating
     * corrections specifically.
     */
    public record CorrectionRow(
            String billNo, String customerName, BigDecimal totalAmount,
            Instant cancelledAt, String cancelledBy, String cancelReason,
            String creditNoteStatus, String creditNoteNumber
    ) {
        public static CorrectionRow from(Invoice i, np.com.lims.ird.entity.IrdSubmission submission) {
            return new CorrectionRow(
                    i.getInvoiceNumber(), PatientPrivacy.displayName(i.getPatient()), i.getTotalAmount(),
                    i.getCancelledAt(), i.getCancelledBy(), i.getCancelReason(),
                    submission == null ? null : submission.getCreditNoteStatus().name(),
                    submission == null ? null : submission.getCreditNoteNumber());
        }
    }

    public record SalesBookRow(
            Instant date, String billNo, String buyerName, String buyerPan,
            BigDecimal totalSales, BigDecimal nonTaxableSales, BigDecimal exportSales,
            BigDecimal discount, BigDecimal taxableSales, BigDecimal tax
    ) {
        public static SalesBookRow from(Invoice i) {
            boolean taxable = i.getTaxAmount().signum() > 0;
            return new SalesBookRow(
                    i.getIssuedAt(), i.getInvoiceNumber(), PatientPrivacy.displayName(i.getPatient()), null,
                    i.getTotalAmount(), BigDecimal.ZERO, BigDecimal.ZERO,
                    i.getDiscountAmount(),
                    taxable ? i.getTaxableAmount() : BigDecimal.ZERO,
                    i.getTaxAmount());
        }
    }

    public record ListItem(Long id, String invoiceNumber, String sourceModule, Long orderId, String orderNumber,
                           Long patientId, String patientName, String patientMrn,
                           InvoiceStatus status, PaymentStatus paymentStatus,
                           BigDecimal totalAmount, BigDecimal balance, Instant createdAt,
                           BigDecimal b2bDiscountAmount, String billToClientName) {
        public static ListItem from(Invoice i) {
            return new ListItem(i.getId(), i.getInvoiceNumber(),
                    i.getSourceModule(),
                    i.getOrder() == null ? null : i.getOrder().getId(),
                    i.getOrder() != null ? i.getOrder().getOrderNumber() : i.getSourceReference(),
                    i.getPatient().getId(), PatientPrivacy.displayName(i.getPatient()), i.getPatient().getMrn(),
                    i.getStatus(), i.paymentStatus(), i.getTotalAmount(), i.balance(), i.getCreatedAt(),
                    i.getB2bDiscountAmount(), i.getBillToClientName());
        }
    }

    public record Detail(
            Long id, String invoiceNumber, String fiscalYear, String sourceModule, Long orderId, String orderNumber,
            Long patientId, String patientName, String patientMrn, String patientGender, Integer patientAgeYears,
            String patientPhone, String patientAddress,
            Long referringDoctorId, String referringDoctorName, BigDecimal referringDoctorCommissionRate,
            BigDecimal commissionEarned,
            /** Anusuchi-6's "Transactions Date" — distinct from issuedAt ("Invoice Issue Date"):
             * when the underlying order/transaction happened, not necessarily when the invoice
             * document was formally issued/numbered (a draft can sit before being issued). */
            Instant transactionDate, String transactionDateBs,
            InvoiceStatus status, PaymentStatus paymentStatus,
            BigDecimal subtotal, DiscountType discountType, BigDecimal discountValue, BigDecimal discountAmount,
            BigDecimal taxableAmount, BigDecimal taxRate, BigDecimal taxAmount, BigDecimal totalAmount,
            BigDecimal b2bDiscountAmount, BigDecimal netLedgerAmount,
            BigDecimal amountPaid, BigDecimal amountRefunded, BigDecimal balance,
            String notes, String buyerPan, String cancelReason, Instant cancelledAt, String cancelledBy,
            /** Set when an institutional client owes this invoice rather than the patient. */
            Long billToClientId, String billToClientName,
            /** When a client-billed invoice falls due, from the client's terms at issue. */
            java.time.LocalDate dueDate,
            Instant issuedAt, String issuedAtBs, String issuedBy,
            int printCount, Instant lastPrintedAt, String lastPrintedBy,
            String labName, String labAddress, String labPhone, String labEmail, String labPan, String labLogoDataUri,
            boolean printLetterhead,
            List<ItemDto> items, List<PaymentDto> payments, List<RefundDto> refunds
    ) {
        private static final java.time.ZoneId KATHMANDU = java.time.ZoneId.of("Asia/Kathmandu");

        /** For contexts (e.g. audit before/after snapshots) that don't have the lab profile handy. */
        public static Detail from(Invoice i) {
            return from(i, null, null);
        }

        public static Detail from(Invoice i, np.com.lims.settings.entity.LaboratoryProfile lab) {
            return from(i, lab, null);
        }

        /**
         * {@code commissionEarned} is a separate DB lookup (CommissionEntryRepository) the caller
         * passes in — this factory stays a pure in-memory conversion otherwise, same as before.
         * Null commissionEarned with a referring doctor present is a real, common, non-error state:
         * either the doctor has no commission rate configured, or the invoice predates one being
         * set (rates aren't retroactive) — surfaced honestly on the invoice page rather than left
         * silently invisible, which is what actually prompted adding this field: a real doctor was
         * assigned to a real order and nothing on the invoice said so.
         */
        public static Detail from(Invoice i, np.com.lims.settings.entity.LaboratoryProfile lab, BigDecimal commissionEarned) {
            np.com.lims.doctor.entity.Doctor referringDoctor = i.getOrder() == null ? null : i.getOrder().getReferringDoctor();
            return new Detail(
                    i.getId(), i.getInvoiceNumber(), i.getFiscalYear(),
                    i.getSourceModule(),
                    i.getOrder() == null ? null : i.getOrder().getId(),
                    i.getOrder() != null ? i.getOrder().getOrderNumber() : i.getSourceReference(),
                    i.getPatient().getId(), PatientPrivacy.displayName(i.getPatient()), i.getPatient().getMrn(),
                    i.getPatient().getGender().name(), i.getPatient().ageYears(),
                    i.getPatient().getPhone(), addressLine(i.getPatient().getAddress()),
                    referringDoctor == null ? null : referringDoctor.getId(),
                    referringDoctor == null ? null : referringDoctor.getFullName(),
                    referringDoctor == null ? null : referringDoctor.getCommissionRate(),
                    commissionEarned,
                    i.getCreatedAt(), issuedAtBs(i.getCreatedAt()),
                    i.getStatus(), i.paymentStatus(),
                    i.getSubtotal(), i.getDiscountType(), i.getDiscountValue(), i.getDiscountAmount(),
                    i.getTaxableAmount(), i.getTaxRate(), i.getTaxAmount(), i.getTotalAmount(),
                    i.getB2bDiscountAmount(), i.payableAmount(),
                    i.getAmountPaid(), i.getAmountRefunded(), i.balance(),
                    i.getNotes(), i.getBuyerPan(), i.getCancelReason(), i.getCancelledAt(), i.getCancelledBy(),
                    i.getBillToPartnerId(), i.getBillToClientName(), i.getDueDate(),
                    i.getIssuedAt(), issuedAtBs(i.getIssuedAt()), i.getIssuedBy(),
                    i.getPrintCount(), i.getLastPrintedAt(), i.getLastPrintedBy(),
                    lab == null ? null : lab.getName(),
                    lab == null ? null : lab.getAddressLine(),
                    lab == null ? null : lab.getPhone(),
                    lab == null ? null : lab.getEmail(),
                    lab == null ? null : lab.getPanNumber(),
                    lab == null ? null : lab.getLogoDataUri(),
                    lab == null || lab.isPrintInvoiceLetterhead(),
                    i.getItems().stream().map(ItemDto::from).toList(),
                    i.getPayments().stream().map(PaymentDto::from).toList(),
                    i.getRefunds().stream().map(RefundDto::from).toList());
        }

        /** Same conversion CBMS submission already uses — the printed bill should show the same BS date. */
        private static String issuedAtBs(Instant issuedAt) {
            if (issuedAt == null) {
                return null;
            }
            return np.com.lims.common.calendar.BikramSambatCalendar.toBs(issuedAt.atZone(KATHMANDU).toLocalDate()).dotted();
        }

        private static String addressLine(np.com.lims.patient.entity.Address a) {
            if (a == null) {
                return null;
            }
            StringBuilder sb = new StringBuilder();
            appendPart(sb, a.getTole());
            appendPart(sb, a.getWardNo() == null || a.getWardNo().isBlank() ? null : "Ward " + a.getWardNo());
            appendPart(sb, a.getMunicipality());
            appendPart(sb, a.getDistrict());
            String result = sb.toString();
            return result.isBlank() ? null : result;
        }

        private static void appendPart(StringBuilder sb, String part) {
            if (part == null || part.isBlank()) {
                return;
            }
            if (sb.length() > 0) {
                sb.append(", ");
            }
            sb.append(part);
        }
    }
}
