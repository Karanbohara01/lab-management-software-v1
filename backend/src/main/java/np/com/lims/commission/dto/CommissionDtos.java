package np.com.lims.commission.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.commission.entity.CommissionCalcType;
import np.com.lims.commission.entity.CommissionEntry;
import np.com.lims.commission.entity.CommissionEntryType;
import np.com.lims.commission.entity.CommissionPayout;
import np.com.lims.commission.entity.CommissionRule;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.doctor.entity.ReferrerType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class CommissionDtos {

    private CommissionDtos() {
    }

    public record EntryRow(
            Long id,
            Long doctorId,
            String doctorName,
            CommissionEntryType entryType,
            Long invoiceId,
            String invoiceNumber,
            Long orderId,
            String orderNumber,
            String patientName,
            BigDecimal baseAmount,
            BigDecimal rate,
            BigDecimal commissionAmount,
            String description,
            String reference,
            Long journalEntryId,
            String invoicePaymentStatus,
            Instant earnedAt
    ) {
        public static EntryRow from(CommissionEntry e, String doctorName, String invoicePaymentStatus) {
            return new EntryRow(
                    e.getId(), e.getDoctorId(), doctorName, e.getEntryType(),
                    e.getInvoiceId(), e.getInvoiceNumber(), e.getOrderId(), e.getOrderNumber(),
                    e.getPatientName(), e.getBaseAmount(), e.getRate(), e.getCommissionAmount(),
                    e.getDescription(), e.getReference(), e.getJournalEntryId(),
                    invoicePaymentStatus, e.getEarnedAt());
        }

        public static EntryRow from(CommissionEntry e, String doctorName) {
            return from(e, doctorName, null);
        }
    }

    public record PayoutRow(
            Long id,
            Long doctorId,
            String doctorName,
            String doctorPan,
            String bankName,
            String bankAccountNumber,
            String voucherNumber,
            BigDecimal amount,
            BigDecimal tdsRate,
            BigDecimal tdsAmount,
            BigDecimal netPaidAmount,
            PaymentMethod method,
            Long paymentAccountId,
            String paymentAccountName,
            String reference,
            String note,
            Instant paidAt,
            String paidBy,
            Long journalEntryId
    ) {
        public static PayoutRow from(CommissionPayout p, Doctor doctor) {
            return new PayoutRow(
                    p.getId(),
                    p.getDoctorId(),
                    doctor != null ? doctor.getFullName() : "Unknown",
                    doctor != null ? doctor.getPanNumber() : null,
                    doctor != null ? doctor.getBankName() : null,
                    doctor != null ? doctor.getBankAccountNumber() : null,
                    p.getVoucherNumber(),
                    p.getAmount(),
                    p.getTdsRate(),
                    p.getTdsAmount(),
                    p.getNetPaidAmount(),
                    p.getMethod(),
                    p.getPaymentAccountId(),
                    p.getPaymentAccountName(),
                    p.getReference(),
                    p.getNote(),
                    p.getPaidAt(),
                    p.getPaidBy(),
                    p.getJournalEntryId());
        }

        public static PayoutRow from(CommissionPayout p) {
            return from(p, null);
        }
    }

    public record DoctorSummary(
            Long doctorId,
            ReferrerType referrerType,
            String doctorName,
            String specialization,
            String nmcNumber,
            String panNumber,
            String bankName,
            String bankAccountNumber,
            BigDecimal commissionRate,
            BigDecimal tdsRate,
            boolean excludeReferralTests,
            long referralCount,
            BigDecimal grossEarned,
            BigDecimal totalClawbacks,
            BigDecimal totalEarned,
            BigDecimal totalPaid,
            BigDecimal totalTdsWithheld,
            BigDecimal totalNetPaid,
            BigDecimal outstanding,
            BigDecimal collectedCommission,
            BigDecimal uncollectedCommission
    ) {
    }

    public record PayoutRequest(
            @NotNull Long doctorId,
            @NotNull @DecimalMin(value = "0.01", message = "Amount must be greater than zero") BigDecimal amount,
            @NotNull PaymentMethod method,
            @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal tdsRate,
            Long paymentAccountId,
            @Size(max = 120) String reference,
            @Size(max = 500) String note
    ) {
        public PayoutRequest(Long doctorId, BigDecimal amount, PaymentMethod method, String reference, String note) {
            this(doctorId, amount, method, null, null, reference, note);
        }
    }

    /**
     * @param effectiveDate when the amount was actually incurred. Optional, and only meaningful for
     *                      an OPENING_BALANCE carried in from before go-live: stamping that with
     *                      today's date would land a prior-year liability in this period.
     */
    public record AdjustmentRequest(
            @NotNull Long doctorId,
            @NotNull CommissionEntryType entryType,
            @NotNull @DecimalMin(value = "0.01", message = "Amount must be greater than zero") BigDecimal amount,
            @Size(max = 120) String reference,
            @NotBlank @Size(max = 400) String description,
            java.time.LocalDate effectiveDate
    ) {
    }

    public record CommissionRuleRow(
            Long id,
            Long doctorId,
            String doctorName,
            Long departmentId,
            String departmentName,
            Long labTestId,
            String labTestCode,
            String labTestName,
            CommissionCalcType calcType,
            BigDecimal rateValue,
            boolean appliesToReferralTests,
            boolean active,
            String notes
    ) {
        public static CommissionRuleRow from(CommissionRule r, String doctorName, String deptName,
                                             String testCode, String testName) {
            return new CommissionRuleRow(
                    r.getId(), r.getDoctorId(), doctorName,
                    r.getDepartmentId(), deptName,
                    r.getLabTestId(), testCode, testName,
                    r.getCalcType(), r.getRateValue(),
                    r.isAppliesToReferralTests(), r.isActive(), r.getNotes());
        }
    }

    public record CommissionRuleRequest(
            Long doctorId,
            Long departmentId,
            Long labTestId,
            @NotNull CommissionCalcType calcType,
            @NotNull @DecimalMin("0.0") BigDecimal rateValue,
            boolean appliesToReferralTests,
            Boolean active,
            @Size(max = 300) String notes
    ) {
    }

    public record DoctorPortalView(
            DoctorSummary summary,
            List<EntryRow> entries,
            List<PayoutRow> payouts
    ) {
    }

    public record CatalogTestCommissionRow(
            Long labTestId,
            String code,
            String name,
            Long departmentId,
            String departmentName,
            BigDecimal price,
            boolean referral,
            CommissionCalcType commissionCalcType,
            BigDecimal commissionRate,
            boolean active
    ) {
        public static CatalogTestCommissionRow from(LabTest t) {
            return new CatalogTestCommissionRow(
                    t.getId(), t.getCode(), t.getName(),
                    t.getDepartment().getId(), t.getDepartment().getName(),
                    t.getPrice(), t.isReferral(),
                    t.getCommissionCalcType(), t.getCommissionRate(), t.isActive());
        }
    }

    public record CatalogRateUpdateItem(
            @NotNull Long labTestId,
            CommissionCalcType commissionCalcType,
            @DecimalMin("0.0") BigDecimal commissionRate
    ) {
    }

    public record BulkCatalogRatesRequest(
            @NotEmpty @Valid List<CatalogRateUpdateItem> items
    ) {
    }

    public record DoctorTestRateRequest(
            @NotNull Long labTestId,
            @NotNull CommissionCalcType calcType,
            @NotNull @DecimalMin("0.0") BigDecimal rateValue,
            @Size(max = 300) String notes
    ) {
    }

    public record DoctorTestRateRow(
            Long ruleId,
            Long labTestId,
            String testCode,
            String testName,
            String departmentName,
            BigDecimal price,
            boolean referral,
            CommissionCalcType catalogCalcType,
            BigDecimal catalogRate,
            CommissionCalcType calcType,
            BigDecimal rateValue,
            BigDecimal estimatedIncentive,
            String notes
    ) {
        public static DoctorTestRateRow from(CommissionRule r, LabTest t) {
            BigDecimal price = t != null && t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO;
            BigDecimal est = r.getCalcType() == CommissionCalcType.FIXED_AMOUNT
                    ? r.getRateValue().setScale(2, java.math.RoundingMode.HALF_UP)
                    : price.multiply(r.getRateValue()).divide(BigDecimal.valueOf(100), 2, java.math.RoundingMode.HALF_UP);
            return new DoctorTestRateRow(
                    r.getId(),
                    r.getLabTestId(),
                    t != null ? t.getCode() : null,
                    t != null ? t.getName() : null,
                    t != null && t.getDepartment() != null ? t.getDepartment().getName() : null,
                    price,
                    t != null && t.isReferral(),
                    t != null ? t.getCommissionCalcType() : null,
                    t != null ? t.getCommissionRate() : null,
                    r.getCalcType(),
                    r.getRateValue(),
                    est,
                    r.getNotes());
        }
    }
}
