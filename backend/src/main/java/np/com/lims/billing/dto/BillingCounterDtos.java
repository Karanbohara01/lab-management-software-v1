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
            String category,
            String code,
            String name,
            String subtitle,
            BigDecimal price
    ) {
    }

    public record QuickBillLine(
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
}
