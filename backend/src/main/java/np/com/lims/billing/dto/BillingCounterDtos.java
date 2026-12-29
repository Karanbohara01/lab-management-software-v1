package np.com.lims.billing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.order.entity.DiscountType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class BillingCounterDtos {

    private BillingCounterDtos() {
    }

    public record CatalogItem(
            String key,
            Long sourceId,
            String category,
            String code,
            String name,
            String subtitle,
            BigDecimal price
    ) {
    }

    public record QuickBillLine(
            Long sourceId,
            @NotBlank @Size(max = 50) String code,
            @NotBlank @Size(max = 200) String name,
            @Size(max = 32) String category,
            @NotNull @DecimalMin("0.00") BigDecimal unitPrice,
            @Min(1) int quantity,
            @DecimalMin("0.00") BigDecimal lineDiscount
    ) {
    }

    public record SplitPaymentTender(
            @NotNull @DecimalMin("0.01") BigDecimal amount,
            @NotNull PaymentMethod method,
            @Size(max = 120) String reference,
            @Size(max = 250) String note
    ) {
    }

    public record QuickBillRequest(
            @NotNull Long patientId,
            @Size(max = 24) String sourceModule,
            @Size(max = 60) String counterName,
            DiscountType discountType,
            @DecimalMin("0.00") BigDecimal discountValue,
            @DecimalMin("0.00") BigDecimal taxRate,
            @Size(max = 20) String buyerPan,
            @Size(max = 500) String notes,
            @NotEmpty @Valid List<QuickBillLine> lines,
            @Valid List<SplitPaymentTender> payments
    ) {
    }

    public record CollectSplitRequest(
            @NotEmpty @Valid List<SplitPaymentTender> payments
    ) {
    }

    public record SettleItemRef(
            @NotBlank String kind,
            @NotNull Long id
    ) {
    }

    public record SettleItemsRequest(
            @NotEmpty @Valid List<SettleItemRef> items,
            @Valid List<SplitPaymentTender> payments,
            DiscountType discountType,
            @DecimalMin("0.00") BigDecimal discountValue,
            @Size(max = 200) String discountReason,
            @Size(max = 20) String buyerPan,
            @Size(max = 500) String notes
    ) {
    }

    public record SettledItemResult(
            String kind,
            Long id,
            String refNumber,
            String department,
            String description,
            BigDecimal discountApplied,
            BigDecimal amountCollected,
            Long invoiceId,
            String invoiceNumber
    ) {
    }

    public record SettleItemsResponse(
            String receiptNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String labName,
            String labAddress,
            String labPhone,
            String labPan,
            BigDecimal totalDiscount,
            BigDecimal totalCollected,
            List<SplitPaymentTender> payments,
            List<SettledItemResult> settledItems,
            List<BillingDtos.Detail> invoices
    ) {
    }

    public record OpenShiftRequest(
            @NotBlank @Size(max = 60) String counterName,
            @NotNull @DecimalMin("0.00") BigDecimal openingFloat
    ) {
    }

    public record CloseShiftRequest(
            @NotNull @DecimalMin("0.00") BigDecimal countedCash,
            String denominationJson,
            @Size(max = 500) String closingNotes
    ) {
    }

    public record ShiftSummary(
            Long id,
            String counterName,
            String cashierUsername,
            String cashierName,
            String status,
            Instant openedAt,
            Instant closedAt,
            BigDecimal openingFloat,
            BigDecimal totalCashCollected,
            BigDecimal totalCardCollected,
            BigDecimal totalWalletCollected,
            BigDecimal totalBankCollected,
            BigDecimal totalChequeCollected,
            BigDecimal totalCollected,
            BigDecimal totalRefunds,
            BigDecimal netCollected,
            BigDecimal expectedCash,
            BigDecimal countedCash,
            BigDecimal cashVariance,
            int transactionCount,
            String denominationJson,
            String closingNotes
    ) {
    }

    public record PendingDueItem(
            String kind,
            Long id,
            String refNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String department,
            String description,
            String doctorName,
            String orderStatus,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            BigDecimal balanceDue,
            Instant createdAt
    ) {
    }

    public record CounterDashboardStats(
            BigDecimal todayTotalCollected,
            BigDecimal todayCash,
            BigDecimal todayDigital,
            BigDecimal todayCard,
            BigDecimal todayRefunds,
            int pendingDuesCount,
            BigDecimal pendingDuesTotal,
            int todayBillsCount
    ) {
    }

    public record DeclineItemRequest(
            @NotBlank String kind,
            @NotNull Long id,
            @Size(max = 300) String reason
    ) {
    }

    public record LabOrderLineItem(
            Long id,
            Long testId,
            String testCode,
            String testName,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal lineDiscount,
            BigDecimal lineTotal
    ) {
    }
}
