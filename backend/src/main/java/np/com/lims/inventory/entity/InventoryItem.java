package np.com.lims.inventory.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.department.entity.Department;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Entity
@Table(name = "inventory_item")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class InventoryItem extends BaseEntity {

    private static final Comparator<InventoryBatch> FEFO = Comparator
            .comparing(InventoryBatch::effectiveExpiryDate, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(b -> b.getId() == null ? Long.MAX_VALUE : b.getId());

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    /** Unique per organization (see V35), not globally. */
    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(length = 160)
    private String manufacturer;

    @Column(name = "catalog_number", length = 80)
    private String catalogNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ItemCategory category = ItemCategory.OTHER;

    @Column(nullable = false, length = 24)
    private String unit;

    @Enumerated(EnumType.STRING)
    @Column(name = "storage_condition", nullable = false, length = 32)
    private StorageCondition storageCondition = StorageCondition.AMBIENT_15_25;

    @Column(name = "open_stability_days")
    private Integer openStabilityDays;

    @Column(name = "requires_lot_qc", nullable = false)
    private boolean requiresLotQc = false;

    @Column(name = "minimum_stock", nullable = false, precision = 14, scale = 3)
    private BigDecimal minimumStock = BigDecimal.ZERO;

    @Column(name = "reorder_quantity", nullable = false, precision = 14, scale = 3)
    private BigDecimal reorderQuantity = BigDecimal.ZERO;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "department_id")
    private Department department;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "preferred_supplier_id")
    private Supplier preferredSupplier;

    @Column(name = "analyzer_name", length = 120)
    private String analyzerName;

    @Column(length = 80)
    private String barcode;

    @Column(length = 1000)
    private String notes;

    @Column(nullable = false)
    private boolean active = true;

    @OneToMany(mappedBy = "item", cascade = CascadeType.ALL, orphanRemoval = true)
    @org.hibernate.annotations.BatchSize(size = 50)
    private List<InventoryBatch> batches = new ArrayList<>();

    protected InventoryItem() {
    }

    public static InventoryItem create(String code, String name, ItemCategory category, String unit) {
        InventoryItem i = new InventoryItem();
        i.code = code;
        i.name = name;
        i.category = category;
        i.unit = unit;
        i.active = true;
        return i;
    }

    /** Backward-compatible 6-arg updater. */
    public void update(String name, ItemCategory category, String unit, BigDecimal minimumStock,
                       Department department, String notes) {
        this.name = name;
        this.category = category;
        this.unit = unit;
        this.minimumStock = minimumStock == null ? BigDecimal.ZERO : minimumStock.max(BigDecimal.ZERO);
        this.department = department;
        this.notes = notes;
    }

    public void updateEnterprise(
            String manufacturer,
            String catalogNumber,
            StorageCondition storageCondition,
            Integer openStabilityDays,
            boolean requiresLotQc,
            BigDecimal reorderQuantity,
            Supplier preferredSupplier,
            String analyzerName,
            String barcode) {
        this.manufacturer = manufacturer;
        this.catalogNumber = catalogNumber;
        this.storageCondition = storageCondition == null ? StorageCondition.AMBIENT_15_25 : storageCondition;
        this.openStabilityDays = openStabilityDays;
        this.requiresLotQc = requiresLotQc;
        this.reorderQuantity = reorderQuantity == null ? BigDecimal.ZERO : reorderQuantity.max(BigDecimal.ZERO);
        this.preferredSupplier = preferredSupplier;
        this.analyzerName = analyzerName;
        this.barcode = barcode;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public InventoryBatch receive(String batchNumber, Supplier supplier, LocalDate receivedDate, LocalDate expiryDate,
                                  BigDecimal quantity, BigDecimal unitCost, String notes) {
        return receive(batchNumber, supplier, receivedDate, expiryDate, quantity, unitCost, notes, null, null);
    }

    public InventoryBatch receive(String batchNumber, Supplier supplier, LocalDate receivedDate, LocalDate expiryDate,
                                  BigDecimal quantity, BigDecimal unitCost, String notes,
                                  String storageLocation, String manufacturerLot) {
        if (quantity == null || quantity.signum() <= 0) {
            throw ApiException.conflict("Received quantity must be greater than zero");
        }
        BatchQcStatus initialQc = this.requiresLotQc ? BatchQcStatus.QUARANTINE : BatchQcStatus.RELEASED;
        InventoryBatch batch = new InventoryBatch(this, batchNumber, supplier, receivedDate, expiryDate,
                quantity, unitCost, notes, initialQc, storageLocation, manufacturerLot);
        batches.add(batch);
        return batch;
    }

    /** ISO 15189 FEFO consumption: strictly skips EXPIRED, OPEN-VIAL EXPIRED, QUARANTINE, and REJECTED batches. */
    public List<BatchDraw> issueFefo(BigDecimal quantity) {
        return issueFefo(quantity, LocalDate.now());
    }

    public List<BatchDraw> issueFefo(BigDecimal quantity, LocalDate today) {
        if (quantity == null || quantity.signum() <= 0) {
            throw ApiException.conflict("Issued quantity must be greater than zero");
        }
        BigDecimal usable = usableQuantity(today);
        if (usable.compareTo(quantity) < 0) {
            BigDecimal excluded = totalPhysicalQuantity().subtract(usable).max(BigDecimal.ZERO);
            String extra = excluded.signum() > 0
                    ? " (" + excluded + " " + unit + " expired/quarantined excluded for safety)"
                    : "";
            throw ApiException.conflict("Insufficient usable stock: " + usable + " " + unit + " available" + extra);
        }
        return drawFefo(quantity, today);
    }

    /**
     * Draws up to {@code requested} and reports what was left unmet, instead of refusing outright.
     *
     * <p>For automatic consumption only. A lab that has run out of a reagent must still be able to
     * sign out the result that used the last of it, so the shelf figure follows the bench rather
     * than the bench waiting on the shelf. The safety rules are untouched: this relaxes the
     * <em>amount</em>, never the exclusions — expired, open-vial-expired, quarantined and rejected
     * lots are as invisible here as they are to {@link #issueFefo}.
     *
     * <p>Manual issue and requisitions deliberately keep the all-or-nothing form: a clerk quietly
     * handed three of the ten units they asked for is worse off than one who is told.
     */
    public PartialDraw issueFefoUpTo(BigDecimal requested, LocalDate today) {
        if (requested == null || requested.signum() <= 0) {
            throw ApiException.conflict("Issued quantity must be greater than zero");
        }
        BigDecimal takeable = usableQuantity(today).min(requested);
        List<BatchDraw> draws = takeable.signum() > 0 ? drawFefo(takeable, today) : List.of();
        return new PartialDraw(draws, takeable, requested.subtract(takeable));
    }

    private List<BatchDraw> drawFefo(BigDecimal quantity, LocalDate today) {
        List<BatchDraw> draws = new ArrayList<>();
        BigDecimal remaining = quantity;
        for (InventoryBatch batch : batches.stream().filter(b -> b.isUsable(today)).sorted(FEFO).toList()) {
            if (remaining.signum() <= 0) {
                break;
            }
            BigDecimal taken = batch.consume(remaining);
            remaining = remaining.subtract(taken);
            draws.add(new BatchDraw(batch, taken));
        }
        return draws;
    }

    /** The outcome of a partial draw: what came off the shelf, and what the shelf could not cover. */
    public record PartialDraw(List<BatchDraw> draws, BigDecimal issued, BigDecimal shortfall) {
    }

    /** Usable (QC-RELEASED, non-expired) stock on hand as of today. */
    public BigDecimal quantityOnHand() {
        return usableQuantity(LocalDate.now());
    }

    public BigDecimal usableQuantity(LocalDate today) {
        return batches.stream()
                .filter(b -> b.isUsable(today))
                .map(InventoryBatch::getRemainingQuantity)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal quarantinedQuantity() {
        return batches.stream()
                .filter(b -> b.hasStock() && b.getQcStatus() == BatchQcStatus.QUARANTINE)
                .map(InventoryBatch::getRemainingQuantity)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal expiredQuantity(LocalDate today) {
        return batches.stream()
                .filter(b -> b.hasStock() && b.isExpired(today))
                .map(InventoryBatch::getRemainingQuantity)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal totalPhysicalQuantity() {
        return batches.stream()
                .map(InventoryBatch::getRemainingQuantity)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal usableValuation(LocalDate today) {
        return batches.stream()
                .filter(b -> b.isUsable(today))
                .map(InventoryBatch::remainingValue)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
    }

    public BigDecimal latestUnitCost() {
        return batches.stream()
                .filter(b -> b.getUnitCost() != null && b.getUnitCost().signum() > 0)
                .max(Comparator.comparing(InventoryBatch::getReceivedDate)
                        .thenComparing(b -> b.getId() == null ? 0L : b.getId()))
                .map(InventoryBatch::getUnitCost)
                .orElse(BigDecimal.ZERO);
    }

    public boolean hasExpiredStock(LocalDate today) {
        return batches.stream().anyMatch(b -> b.hasStock() && b.isExpired(today));
    }

    public boolean hasExpiringStock(LocalDate today, int days) {
        return batches.stream().anyMatch(b -> b.isUsable(today) && b.isExpiringWithin(today, days));
    }

    public StockStatus status(LocalDate today, int expiryAlertDays) {
        if (hasExpiredStock(today)) {
            return StockStatus.EXPIRED;
        }
        BigDecimal onHand = usableQuantity(today);
        if (onHand.signum() == 0) {
            return StockStatus.OUT_OF_STOCK;
        }
        if (onHand.compareTo(minimumStock) <= 0) {
            return StockStatus.LOW_STOCK;
        }
        if (hasExpiringStock(today, expiryAlertDays)) {
            return StockStatus.EXPIRING_SOON;
        }
        return StockStatus.IN_STOCK;
    }

    public record BatchDraw(InventoryBatch batch, BigDecimal taken) {
    }

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public String getManufacturer() { return manufacturer; }
    public String getCatalogNumber() { return catalogNumber; }
    public ItemCategory getCategory() { return category; }
    public String getUnit() { return unit; }
    public StorageCondition getStorageCondition() { return storageCondition; }
    public Integer getOpenStabilityDays() { return openStabilityDays; }
    public boolean isRequiresLotQc() { return requiresLotQc; }
    public BigDecimal getMinimumStock() { return minimumStock; }
    public BigDecimal getReorderQuantity() { return reorderQuantity; }
    public Department getDepartment() { return department; }
    public Supplier getPreferredSupplier() { return preferredSupplier; }
    public String getAnalyzerName() { return analyzerName; }
    public String getBarcode() { return barcode; }
    public String getNotes() { return notes; }
    public boolean isActive() { return active; }
    public List<InventoryBatch> getBatches() { return batches; }
}
