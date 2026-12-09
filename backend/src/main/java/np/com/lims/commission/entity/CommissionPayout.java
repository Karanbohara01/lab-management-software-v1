package np.com.lims.commission.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

/**
 * Settlement payout to a referring doctor with Nepal IRD Section 88 TDS withholding.
 * {@code amount} is the GROSS commission liability settled; {@code tdsAmount} is withheld to
 * GL 2110 TDS Payable; {@code netPaidAmount = amount - tdsAmount} is disbursed from the selected
 * Bank / Cash / Wallet GL account.
 */
@Entity
@Table(name = "commission_payout")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class CommissionPayout extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "doctor_id", nullable = false, updatable = false)
    private Long doctorId;

    @Column(name = "voucher_number", length = 40, updatable = false)
    private String voucherNumber;

    /** Gross commission liability settled (always equals tdsAmount + netPaidAmount). */
    @Column(nullable = false, precision = 12, scale = 2, updatable = false)
    private BigDecimal amount;

    @Column(name = "tds_rate", nullable = false, precision = 5, scale = 2, updatable = false)
    private BigDecimal tdsRate = BigDecimal.ZERO;

    @Column(name = "tds_amount", nullable = false, precision = 12, scale = 2, updatable = false)
    private BigDecimal tdsAmount = BigDecimal.ZERO;

    @Column(name = "net_paid_amount", nullable = false, precision = 12, scale = 2, updatable = false)
    private BigDecimal netPaidAmount = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24, updatable = false)
    private PaymentMethod method;

    @Column(name = "payment_account_id", updatable = false)
    private Long paymentAccountId;

    @Column(name = "payment_account_name", length = 120, updatable = false)
    private String paymentAccountName;

    @Column(length = 120, updatable = false)
    private String reference;

    @Column(length = 500, updatable = false)
    private String note;

    @Column(name = "paid_at", nullable = false, updatable = false)
    private Instant paidAt;

    @Column(name = "paid_by", nullable = false, length = 100, updatable = false)
    private String paidBy;

    @Column(name = "journal_entry_id")
    private Long journalEntryId;

    protected CommissionPayout() {
    }

    public static CommissionPayout record(Long doctorId, BigDecimal amount, PaymentMethod method,
                                          String reference, String note, String actor) {
        return recordWithTds(doctorId, null, amount, BigDecimal.ZERO, method, null, null, reference, note, actor);
    }

    public static CommissionPayout recordWithTds(Long doctorId, String voucherNumber, BigDecimal grossAmount,
                                                 BigDecimal tdsRate, PaymentMethod method,
                                                 Long paymentAccountId, String paymentAccountName,
                                                 String reference, String note, String actor) {
        BigDecimal gross = grossAmount.setScale(2, RoundingMode.HALF_UP);
        BigDecimal rate = (tdsRate != null ? tdsRate : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal tds = gross.multiply(rate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal netPaid = gross.subtract(tds).setScale(2, RoundingMode.HALF_UP);

        CommissionPayout p = new CommissionPayout();
        p.doctorId = doctorId;
        p.voucherNumber = voucherNumber;
        p.amount = gross;
        p.tdsRate = rate;
        p.tdsAmount = tds;
        p.netPaidAmount = netPaid;
        p.method = method;
        p.paymentAccountId = paymentAccountId;
        p.paymentAccountName = paymentAccountName;
        p.reference = reference;
        p.note = note;
        p.paidAt = Instant.now();
        p.paidBy = actor;
        return p;
    }

    public void linkJournalEntry(Long journalEntryId) {
        this.journalEntryId = journalEntryId;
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

    public String getVoucherNumber() {
        return voucherNumber;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public BigDecimal getTdsRate() {
        return tdsRate;
    }

    public BigDecimal getTdsAmount() {
        return tdsAmount;
    }

    public BigDecimal getNetPaidAmount() {
        return netPaidAmount;
    }

    public PaymentMethod getMethod() {
        return method;
    }

    public Long getPaymentAccountId() {
        return paymentAccountId;
    }

    public String getPaymentAccountName() {
        return paymentAccountName;
    }

    public String getReference() {
        return reference;
    }

    public String getNote() {
        return note;
    }

    public Instant getPaidAt() {
        return paidAt;
    }

    public String getPaidBy() {
        return paidBy;
    }

    public Long getJournalEntryId() {
        return journalEntryId;
    }
}
