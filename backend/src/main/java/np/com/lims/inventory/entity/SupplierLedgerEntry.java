package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * One movement on a supplier's running account.
 *
 * <p>A payable was already being raised on stock receipt, but only against the org-wide control
 * account 2010, so the books could say the lab owed money and not to whom. This is the subsidiary
 * ledger that answers that: the general ledger is untouched, and the sum of the balances here
 * should equal the control account — a reconciliation that is worth having precisely because it
 * can disagree.
 *
 * <p>Deliberately mirrors {@code LabB2bLedgerEntry}, which does the same job for receivables, so
 * both sides of the business read the same way.
 *
 * <p>Lab suppliers and pharmacy wholesalers are two unrelated masters in this schema. A row names
 * exactly one of them — enforced by a check constraint in V152 — rather than forcing a merge that
 * this request does not need.
 */
@Entity
@Table(name = "supplier_ledger_entry")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class SupplierLedgerEntry extends BaseEntity {

    /** Money already owed when the lab moved onto this system. */
    public static final String OPENING = "OPENING";
    /** Goods received, or a bill from the supplier. Increases what is owed. */
    public static final String BILL = "BILL";
    /** Money paid out. Reduces what is owed. */
    public static final String PAYMENT = "PAYMENT";
    /** Goods returned or an agreed reduction. */
    public static final String DEBIT_NOTE = "DEBIT_NOTE";
    /** A correction, with its reason in the description. */
    public static final String ADJUSTMENT = "ADJUSTMENT";

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "supplier_id")
    private Supplier supplier;

    /** Set instead of {@link #supplier} when the party is a pharmacy wholesaler. */
    @Column(name = "pharmacy_wholesaler_id")
    private Long pharmacyWholesalerId;

    @Column(name = "entry_type", nullable = false, length = 20)
    private String entryType;

    @Column(name = "entry_date", nullable = false)
    private LocalDate entryDate;

    /** Positive increases what is owed; negative reduces it. */
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;

    /** What was owed after this row, so a statement prints without recomputing. */
    @Column(name = "running_balance", nullable = false, precision = 14, scale = 2)
    private BigDecimal runningBalance;

    /** The source document, e.g. {@code LAB_STOCK_RECEIPT} with the stock transaction id. */
    @Column(name = "reference_type", length = 40)
    private String referenceType;

    @Column(name = "reference_id")
    private Long referenceId;

    @Column(name = "reference_no", length = 120)
    private String referenceNo;

    @Column(length = 500)
    private String description;

    @Column(name = "journal_entry_id")
    private Long journalEntryId;

    @Column(name = "posted_by", length = 100)
    private String postedBy;

    @PrePersist
    void stampTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public Supplier getSupplier() { return supplier; }
    public void setSupplier(Supplier supplier) { this.supplier = supplier; }
    public Long getPharmacyWholesalerId() { return pharmacyWholesalerId; }
    public void setPharmacyWholesalerId(Long pharmacyWholesalerId) { this.pharmacyWholesalerId = pharmacyWholesalerId; }
    public String getEntryType() { return entryType; }
    public void setEntryType(String entryType) { this.entryType = entryType; }
    public LocalDate getEntryDate() { return entryDate; }
    public void setEntryDate(LocalDate entryDate) { this.entryDate = entryDate; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public BigDecimal getRunningBalance() { return runningBalance; }
    public void setRunningBalance(BigDecimal runningBalance) { this.runningBalance = runningBalance; }
    public String getReferenceType() { return referenceType; }
    public void setReferenceType(String referenceType) { this.referenceType = referenceType; }
    public Long getReferenceId() { return referenceId; }
    public void setReferenceId(Long referenceId) { this.referenceId = referenceId; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Long getJournalEntryId() { return journalEntryId; }
    public void setJournalEntryId(Long journalEntryId) { this.journalEntryId = journalEntryId; }
    public String getPostedBy() { return postedBy; }
    public void setPostedBy(String postedBy) { this.postedBy = postedBy; }
}
