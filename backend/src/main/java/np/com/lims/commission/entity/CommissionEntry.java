package np.com.lims.commission.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

/**
 * Immutable referring-doctor commission ledger entry.
 * Supports:
 * - EARNED: accrued on invoice issuance (positive commissionAmount)
 * - CLAWBACK: full or remaining reversal when an invoice is cancelled (negative commissionAmount)
 * - REFUND_ADJUSTMENT: proportional reversal when a refund is approved (negative commissionAmount)
 * - MANUAL_BONUS: ad-hoc bonus / incentive adjustment (positive commissionAmount)
 * - MANUAL_DEDUCTION: ad-hoc deduction / correction (negative commissionAmount)
 */
@Entity
@Table(name = "commission_entry")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class CommissionEntry extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "doctor_id", nullable = false, updatable = false)
    private Long doctorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "entry_type", nullable = false, length = 24, updatable = false)
    private CommissionEntryType entryType = CommissionEntryType.EARNED;

    @Column(name = "invoice_id", updatable = false)
    private Long invoiceId;

    @Column(name = "invoice_number", length = 40, updatable = false)
    private String invoiceNumber;

    @Column(name = "order_id", updatable = false)
    private Long orderId;

    @Column(name = "order_number", length = 40, updatable = false)
    private String orderNumber;

    @Column(name = "patient_name", length = 160, updatable = false)
    private String patientName;

    @Column(name = "base_amount", nullable = false, precision = 12, scale = 2, updatable = false)
    private BigDecimal baseAmount;

    @Column(nullable = false, precision = 5, scale = 2, updatable = false)
    private BigDecimal rate;

    @Column(name = "commission_amount", nullable = false, precision = 12, scale = 2, updatable = false)
    private BigDecimal commissionAmount;

    @Column(length = 400, updatable = false)
    private String description;

    @Column(length = 120, updatable = false)
    private String reference;

    @Column(name = "journal_entry_id")
    private Long journalEntryId;

    @Column(name = "earned_at", nullable = false, updatable = false)
    private Instant earnedAt;

    protected CommissionEntry() {
    }

    public static CommissionEntry earn(Long doctorId, Long invoiceId, String invoiceNumber, Long orderId,
                                       String orderNumber, BigDecimal baseAmount, BigDecimal rate) {
        BigDecimal amt = baseAmount.multiply(rate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        return earnCalculated(doctorId, invoiceId, invoiceNumber, orderId, orderNumber, null,
                baseAmount, rate, amt, null);
    }

    public static CommissionEntry earnCalculated(Long doctorId, Long invoiceId, String invoiceNumber, Long orderId,
                                                 String orderNumber, String patientName,
                                                 BigDecimal baseAmount, BigDecimal effectiveRate,
                                                 BigDecimal commissionAmount, String description) {
        CommissionEntry e = new CommissionEntry();
        e.doctorId = doctorId;
        e.entryType = CommissionEntryType.EARNED;
        e.invoiceId = invoiceId;
        e.invoiceNumber = invoiceNumber;
        e.orderId = orderId;
        e.orderNumber = orderNumber;
        e.patientName = truncate(patientName, 160);
        e.baseAmount = baseAmount.setScale(2, RoundingMode.HALF_UP);
        e.rate = clampRate(effectiveRate);
        e.commissionAmount = commissionAmount.setScale(2, RoundingMode.HALF_UP);
        e.description = truncate(description, 400);
        e.earnedAt = Instant.now();
        return e;
    }

    public static CommissionEntry reversal(CommissionEntryType type, Long doctorId, Long invoiceId, String invoiceNumber,
                                           Long orderId, String orderNumber, String patientName,
                                           BigDecimal baseAmountAbs, BigDecimal rate, BigDecimal clawbackAbs,
                                           String reference, String description) {
        CommissionEntry e = new CommissionEntry();
        e.doctorId = doctorId;
        e.entryType = type;
        e.invoiceId = invoiceId;
        e.invoiceNumber = invoiceNumber;
        e.orderId = orderId;
        e.orderNumber = orderNumber;
        e.patientName = truncate(patientName, 160);
        e.baseAmount = baseAmountAbs.abs().negate().setScale(2, RoundingMode.HALF_UP);
        e.rate = clampRate(rate);
        e.commissionAmount = clawbackAbs.abs().negate().setScale(2, RoundingMode.HALF_UP);
        e.reference = truncate(reference, 120);
        e.description = truncate(description, 400);
        e.earnedAt = Instant.now();
        return e;
    }

    public static CommissionEntry manualAdjustment(Long doctorId, CommissionEntryType type, BigDecimal amountAbs,
                                                   String reference, String description) {
        return manualAdjustment(doctorId, type, amountAbs, reference, description, null);
    }

    /**
     * @param effectiveAt when the amount was incurred. Null means now, which is right for a bonus
     *                    or deduction decided today; an opening balance carried in from before
     *                    go-live needs its own date or it lands in the wrong period.
     */
    public static CommissionEntry manualAdjustment(Long doctorId, CommissionEntryType type, BigDecimal amountAbs,
                                                   String reference, String description, Instant effectiveAt) {
        if (type != CommissionEntryType.MANUAL_BONUS && type != CommissionEntryType.MANUAL_DEDUCTION
                && type != CommissionEntryType.OPENING_BALANCE) {
            throw new IllegalArgumentException(
                    "Manual adjustment must be MANUAL_BONUS, MANUAL_DEDUCTION or OPENING_BALANCE");
        }
        BigDecimal signed = type == CommissionEntryType.MANUAL_DEDUCTION
                ? amountAbs.abs().negate().setScale(2, RoundingMode.HALF_UP)
                : amountAbs.abs().setScale(2, RoundingMode.HALF_UP);
        CommissionEntry e = new CommissionEntry();
        e.doctorId = doctorId;
        e.entryType = type;
        e.baseAmount = signed;
        e.rate = new BigDecimal("100.00");
        e.commissionAmount = signed;
        e.reference = truncate(reference, 120);
        e.description = truncate(description, 400);
        e.earnedAt = effectiveAt != null ? effectiveAt : Instant.now();
        return e;
    }

    public void linkJournalEntry(Long journalEntryId) {
        this.journalEntryId = journalEntryId;
    }

    private static BigDecimal clampRate(BigDecimal r) {
        if (r == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal scaled = r.setScale(2, RoundingMode.HALF_UP);
        if (scaled.compareTo(BigDecimal.ZERO) < 0) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal max = new BigDecimal("999.99");
        return scaled.compareTo(max) > 0 ? max : scaled;
    }

    private static String truncate(String s, int max) {
        if (s == null || s.isBlank()) return null;
        String trimmed = s.trim();
        return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public Long getDoctorId() {
        return doctorId;
    }

    public CommissionEntryType getEntryType() {
        return entryType;
    }

    public Long getInvoiceId() {
        return invoiceId;
    }

    public String getInvoiceNumber() {
        return invoiceNumber;
    }

    public Long getOrderId() {
        return orderId;
    }

    public String getOrderNumber() {
        return orderNumber;
    }

    public String getPatientName() {
        return patientName;
    }

    public BigDecimal getBaseAmount() {
        return baseAmount;
    }

    public BigDecimal getRate() {
        return rate;
    }

    public BigDecimal getCommissionAmount() {
        return commissionAmount;
    }

    public String getDescription() {
        return description;
    }

    public String getReference() {
        return reference;
    }

    public Long getJournalEntryId() {
        return journalEntryId;
    }

    public Instant getEarnedAt() {
        return earnedAt;
    }
}
