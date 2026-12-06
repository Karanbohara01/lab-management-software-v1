package np.com.lims.pharmacy.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "pharmacy_stock_transfer")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class PharmacyStockTransfer extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "transfer_number", nullable = false, length = 60)
    private String transferNumber;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "source_store_id", nullable = false)
    private PharmacyStore sourceStore;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "destination_store_id", nullable = false)
    private PharmacyStore destinationStore;

    @Column(name = "transfer_type", nullable = false, length = 30)
    private String transferType = "REPLENISHMENT"; // 'REPLENISHMENT', 'EMERGENCY_ISSUE', 'RETURN_TO_MAIN', 'WARD_SUPPLY'

    @Column(name = "status", nullable = false, length = 30)
    private String status = "REQUESTED"; // 'REQUESTED', 'APPROVED', 'DISPATCHED_IN_TRANSIT', 'RECEIVED', 'REJECTED'

    @Column(name = "urgency", nullable = false, length = 30)
    private String urgency = "ROUTINE"; // 'STAT_EMERGENCY', 'URGENT', 'ROUTINE'

    @Column(name = "total_items_count", nullable = false)
    private Integer totalItemsCount = 0;

    @Column(name = "total_transfer_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalTransferCost = BigDecimal.ZERO;

    @Column(name = "requested_by", length = 100)
    private String requestedBy;

    @Column(name = "dispatched_by", length = 100)
    private String dispatchedBy;

    @Column(name = "dispatched_at")
    private Instant dispatchedAt;

    @Column(name = "received_by", length = 100)
    private String receivedBy;

    @Column(name = "received_at")
    private Instant receivedAt;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @BatchSize(size = 50)
    @OneToMany(mappedBy = "transfer", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PharmacyStockTransferItem> items = new ArrayList<>();

    @PrePersist
    public void prePersist() {
        if (organizationId == null) {
            // Fail loudly rather than silently filing the row under organization 1 when no tenant is bound.
            this.organizationId = TenantContext.require();
        }
    }

    public void addItem(PharmacyStockTransferItem item) {
        items.add(item);
        item.setTransfer(this);
    }

    public void removeItem(PharmacyStockTransferItem item) {
        items.remove(item);
        item.setTransfer(null);
    }

    // Getters and Setters
    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public String getTransferNumber() {
        return transferNumber;
    }

    public void setTransferNumber(String transferNumber) {
        this.transferNumber = transferNumber;
    }

    public PharmacyStore getSourceStore() {
        return sourceStore;
    }

    public void setSourceStore(PharmacyStore sourceStore) {
        this.sourceStore = sourceStore;
    }

    public PharmacyStore getDestinationStore() {
        return destinationStore;
    }

    public void setDestinationStore(PharmacyStore destinationStore) {
        this.destinationStore = destinationStore;
    }

    public String getTransferType() {
        return transferType;
    }

    public void setTransferType(String transferType) {
        this.transferType = transferType;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getUrgency() {
        return urgency;
    }

    public void setUrgency(String urgency) {
        this.urgency = urgency;
    }

    public Integer getTotalItemsCount() {
        return totalItemsCount;
    }

    public void setTotalItemsCount(Integer totalItemsCount) {
        this.totalItemsCount = totalItemsCount;
    }

    public BigDecimal getTotalTransferCost() {
        return totalTransferCost;
    }

    public void setTotalTransferCost(BigDecimal totalTransferCost) {
        this.totalTransferCost = totalTransferCost;
    }

    public String getRequestedBy() {
        return requestedBy;
    }

    public void setRequestedBy(String requestedBy) {
        this.requestedBy = requestedBy;
    }

    public String getDispatchedBy() {
        return dispatchedBy;
    }

    public void setDispatchedBy(String dispatchedBy) {
        this.dispatchedBy = dispatchedBy;
    }

    public Instant getDispatchedAt() {
        return dispatchedAt;
    }

    public void setDispatchedAt(Instant dispatchedAt) {
        this.dispatchedAt = dispatchedAt;
    }

    public String getReceivedBy() {
        return receivedBy;
    }

    public void setReceivedBy(String receivedBy) {
        this.receivedBy = receivedBy;
    }

    public Instant getReceivedAt() {
        return receivedAt;
    }

    public void setReceivedAt(Instant receivedAt) {
        this.receivedAt = receivedAt;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public List<PharmacyStockTransferItem> getItems() {
        return items;
    }

    public void setItems(List<PharmacyStockTransferItem> items) {
        this.items = items;
    }
}
