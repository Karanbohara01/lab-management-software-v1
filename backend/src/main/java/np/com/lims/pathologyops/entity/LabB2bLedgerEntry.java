package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "lab_b2b_ledger_entry")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabB2bLedgerEntry extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "partner_id", nullable = false)
    private LabB2bPartner partner;

    /** CHARGE (increases receivable), PAYMENT (decreases receivable), CREDIT_NOTE, ADJUSTMENT. */
    @Column(name = "entry_type", nullable = false, length = 20)
    private String entryType;

    @Column(name = "entry_date", nullable = false)
    private LocalDate entryDate;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;

    @Column(name = "running_balance", nullable = false, precision = 14, scale = 2)
    private BigDecimal runningBalance;

    @Column(name = "payment_method", length = 30)
    private String paymentMethod;

    @Column(name = "reference_no", length = 80)
    private String referenceNo;

    @Column(name = "transfer_id")
    private Long transferId;

    /**
     * The invoice that produced this line, when there is one.
     *
     * <p>Also marks the line as already booked by that invoice's own journal: a charge with an
     * invoice must never post through {@code onB2bChargePosted}, or revenue is recognised twice.
     */
    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(nullable = false, length = 300)
    private String description;

    @Column(name = "posted_by", length = 100)
    private String postedBy;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public LabB2bPartner getPartner() { return partner; }
    public void setPartner(LabB2bPartner partner) { this.partner = partner; }
    public String getEntryType() { return entryType; }
    public void setEntryType(String entryType) { this.entryType = entryType; }
    public LocalDate getEntryDate() { return entryDate; }
    public void setEntryDate(LocalDate entryDate) { this.entryDate = entryDate; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public BigDecimal getRunningBalance() { return runningBalance; }
    public void setRunningBalance(BigDecimal runningBalance) { this.runningBalance = runningBalance; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public Long getTransferId() { return transferId; }
    public void setTransferId(Long transferId) { this.transferId = transferId; }
    public Long getInvoiceId() { return invoiceId; }
    public void setInvoiceId(Long invoiceId) { this.invoiceId = invoiceId; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getPostedBy() { return postedBy; }
    public void setPostedBy(String postedBy) { this.postedBy = postedBy; }
}
