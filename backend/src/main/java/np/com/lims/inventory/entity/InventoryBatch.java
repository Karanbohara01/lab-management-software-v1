package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.exception.ApiException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "inventory_batch")
public class InventoryBatch extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inventory_item_id", nullable = false)
    private InventoryItem item;

    @Column(name = "batch_number", nullable = false, length = 80)
    private String batchNumber;

    @Column(name = "manufacturer_lot", length = 80)
    private String manufacturerLot;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "supplier_id")
    private Supplier supplier;

    @Column(name = "received_date", nullable = false)
    private LocalDate receivedDate;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    @Column(name = "opened_date")
    private LocalDate openedDate;

    @Column(name = "open_vial_expiry_date")
    private LocalDate openVialExpiryDate;

    @Column(name = "initial_quantity", nullable = false, precision = 14, scale = 3)
    private BigDecimal initialQuantity;

    @Column(name = "remaining_quantity", nullable = false, precision = 14, scale = 3)
    private BigDecimal remainingQuantity;

    @Column(name = "unit_cost", precision = 12, scale = 2)
    private BigDecimal unitCost;

    @Enumerated(EnumType.STRING)
    @Column(name = "qc_status", nullable = false, length = 20)
    private BatchQcStatus qcStatus = BatchQcStatus.RELEASED;

    @Column(name = "qc_verified_by", length = 100)
    private String qcVerifiedBy;

    @Column(name = "qc_verified_at")
    private Instant qcVerifiedAt;

    @Column(name = "qc_notes", length = 300)
    private String qcNotes;

    @Column(name = "storage_location", length = 120)
    private String storageLocation;

    @Column(length = 500)
    private String notes;

    protected InventoryBatch() {
    }

    InventoryBatch(InventoryItem item, String batchNumber, Supplier supplier, LocalDate receivedDate,
                   LocalDate expiryDate, BigDecimal quantity, BigDecimal unitCost, String notes,
                   BatchQcStatus initialQcStatus, String storageLocation, String manufacturerLot) {
        this.item = item;
        this.batchNumber = batchNumber;
        this.manufacturerLot = manufacturerLot;
        this.supplier = supplier;
        this.receivedDate = receivedDate == null ? LocalDate.now() : receivedDate;
        this.expiryDate = expiryDate;
        this.initialQuantity = quantity;
        this.remainingQuantity = quantity;
        this.unitCost = unitCost;
        this.qcStatus = initialQcStatus == null ? BatchQcStatus.RELEASED : initialQcStatus;
        this.storageLocation = storageLocation;
        this.notes = notes;
    }

    /** Consumes up to {@code want} from this batch, returning the amount actually taken. */
    BigDecimal consume(BigDecimal want) {
        BigDecimal taken = want.min(remainingQuantity);
        this.remainingQuantity = this.remainingQuantity.subtract(taken);
        return taken;
    }

    void addBack(BigDecimal amount) {
        this.remainingQuantity = this.remainingQuantity.add(amount);
    }

    public void setRemaining(BigDecimal newQuantity) {
        if (newQuantity.signum() < 0) {
            throw ApiException.conflict("Batch quantity cannot be negative");
        }
        this.remainingQuantity = newQuantity;
    }

    public void verifyQc(BatchQcStatus nextStatus, String actor, String notes) {
        if (nextStatus == null || nextStatus == BatchQcStatus.QUARANTINE) {
            throw ApiException.badRequest("Lot verification must set status to RELEASED or REJECTED");
        }
        this.qcStatus = nextStatus;
        this.qcVerifiedBy = actor;
        this.qcVerifiedAt = Instant.now();
        this.qcNotes = notes;
    }

    public void markOpened(LocalDate openDate, Integer stabilityDays) {
        LocalDate effOpen = openDate != null ? openDate : LocalDate.now();
        this.openedDate = effOpen;
        if (stabilityDays != null && stabilityDays > 0) {
            LocalDate openExp = effOpen.plusDays(stabilityDays);
            if (this.expiryDate != null && this.expiryDate.isBefore(openExp)) {
                this.openVialExpiryDate = this.expiryDate;
            } else {
                this.openVialExpiryDate = openExp;
            }
        }
    }

    /** Returns the earlier of manufacturer expiry and open-vial stability expiry. */
    public LocalDate effectiveExpiryDate() {
        if (expiryDate != null && openVialExpiryDate != null) {
            return openVialExpiryDate.isBefore(expiryDate) ? openVialExpiryDate : expiryDate;
        }
        return openVialExpiryDate != null ? openVialExpiryDate : expiryDate;
    }

    public boolean hasStock() {
        return remainingQuantity.signum() > 0;
    }

    public boolean isExpired(LocalDate today) {
        LocalDate eff = effectiveExpiryDate();
        return eff != null && eff.isBefore(today);
    }

    public boolean isExpiringWithin(LocalDate today, int days) {
        LocalDate eff = effectiveExpiryDate();
        return eff != null && !eff.isBefore(today) && !eff.isAfter(today.plusDays(days));
    }

    /** ISO 15189 safety rule: only non-expired, QC-RELEASED batches with remaining stock may be issued. */
    public boolean isUsable(LocalDate today) {
        return hasStock() && qcStatus == BatchQcStatus.RELEASED && !isExpired(today);
    }

    public BigDecimal remainingValue() {
        if (unitCost == null || remainingQuantity == null || remainingQuantity.signum() <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        return remainingQuantity.multiply(unitCost).setScale(2, RoundingMode.HALF_UP);
    }

    public InventoryItem getItem() { return item; }
    public String getBatchNumber() { return batchNumber; }
    public String getManufacturerLot() { return manufacturerLot; }
    public Supplier getSupplier() { return supplier; }
    public LocalDate getReceivedDate() { return receivedDate; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public LocalDate getOpenedDate() { return openedDate; }
    public LocalDate getOpenVialExpiryDate() { return openVialExpiryDate; }
    public BigDecimal getInitialQuantity() { return initialQuantity; }
    public BigDecimal getRemainingQuantity() { return remainingQuantity; }
    public BigDecimal getUnitCost() { return unitCost; }
    public BatchQcStatus getQcStatus() { return qcStatus; }
    public String getQcVerifiedBy() { return qcVerifiedBy; }
    public Instant getQcVerifiedAt() { return qcVerifiedAt; }
    public String getQcNotes() { return qcNotes; }
    public String getStorageLocation() { return storageLocation; }
    public String getNotes() { return notes; }
}
