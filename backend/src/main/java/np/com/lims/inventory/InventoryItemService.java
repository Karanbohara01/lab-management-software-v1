package np.com.lims.inventory;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.inventory.dto.InventoryDtos.*;
import np.com.lims.inventory.entity.*;
import np.com.lims.settings.LaboratoryProfileService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@Service
public class InventoryItemService {

    private static final String MODULE = "INVENTORY";

    private final InventoryItemRepository itemRepository;
    private final InventoryBatchRepository batchRepository;
    private final StockTransactionRepository txnRepository;
    private final DepartmentRepository departmentRepository;
    private final SupplierService supplierService;
    private final LaboratoryProfileService laboratoryProfileService;
    private final AuditService auditService;
    private final AccountingBridgeService accountingBridgeService;
    private final SupplierLedgerService supplierLedgerService;

    /** Backward-compatible 7-arg constructor used by existing unit tests (DentalServiceTest, DermatologyServiceTest). */
    public InventoryItemService(InventoryItemRepository itemRepository,
                                InventoryBatchRepository batchRepository,
                                StockTransactionRepository txnRepository,
                                DepartmentRepository departmentRepository,
                                SupplierService supplierService,
                                LaboratoryProfileService laboratoryProfileService,
                                AuditService auditService) {
        this(itemRepository, batchRepository, txnRepository, departmentRepository,
                supplierService, laboratoryProfileService, auditService, null, null);
    }

    @Autowired
    public InventoryItemService(InventoryItemRepository itemRepository,
                                InventoryBatchRepository batchRepository,
                                StockTransactionRepository txnRepository,
                                DepartmentRepository departmentRepository,
                                SupplierService supplierService,
                                LaboratoryProfileService laboratoryProfileService,
                                AuditService auditService,
                                AccountingBridgeService accountingBridgeService,
                                SupplierLedgerService supplierLedgerService) {
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.txnRepository = txnRepository;
        this.departmentRepository = departmentRepository;
        this.supplierService = supplierService;
        this.laboratoryProfileService = laboratoryProfileService;
        this.auditService = auditService;
        this.accountingBridgeService = accountingBridgeService;
        this.supplierLedgerService = supplierLedgerService;
    }

    int alertDays() {
        return laboratoryProfileService.require().getInventoryExpiryAlertDays();
    }

    @Transactional(readOnly = true)
    public Page<ItemListItem> search(String query, ItemCategory category, Long departmentId,
                                     boolean activeOnly, Pageable pageable) {
        LocalDate today = LocalDate.now();
        int days = alertDays();
        return itemRepository
                .search(StringUtils.hasText(query) ? query.trim() : null, category, departmentId, activeOnly, pageable)
                .map(i -> ItemListItem.from(i, today, days));
    }

    @Transactional(readOnly = true)
    public ItemDetail get(Long id) {
        return ItemDetail.from(load(id), LocalDate.now(), alertDays());
    }

    @Transactional(readOnly = true)
    public Page<TransactionDto> transactions(Long itemId, Pageable pageable) {
        InventoryItem item = TenantGuard.owned(itemRepository.findById(itemId), InventoryItem::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Inventory item", itemId));
        return txnRepository.findByItemIdOrderByOccurredAtDesc(item.getId(), pageable).map(TransactionDto::from);
    }

    @Transactional(readOnly = true)
    public InventorySummary summary() {
        return buildSummary(itemRepository.findByActiveTrue());
    }

    @Transactional(readOnly = true)
    public InventorySummary summaryForOrg(Long organizationId) {
        return buildSummary(itemRepository.findByActiveTrueAndOrganizationId(organizationId));
    }

    private InventorySummary buildSummary(List<InventoryItem> items) {
        LocalDate today = LocalDate.now();
        int days = alertDays();
        List<ItemListItem> rows = items.stream()
                .map(i -> ItemListItem.from(i, today, days)).toList();
        Map<String, Long> counts = new TreeMap<>();
        for (StockStatus s : StockStatus.values()) {
            counts.put(s.name(), 0L);
        }
        rows.forEach(r -> counts.merge(r.status().name(), 1L, Long::sum));
        List<ItemListItem> alerts = rows.stream()
                .filter(r -> r.status() != StockStatus.IN_STOCK)
                .sorted((a, b) -> a.status().compareTo(b.status()))
                .toList();
        return new InventorySummary(counts, alerts);
    }

    @Transactional
    public ItemDetail create(ItemCreateRequest request) {
        String code = request.code().trim().toUpperCase();
        if (itemRepository.existsByCodeIgnoreCase(code)) {
            throw ApiException.conflict("An item with code " + code + " already exists");
        }
        InventoryItem item = InventoryItem.create(code, request.name().trim(), request.category(),
                request.unit().trim());
        item.update(request.name().trim(), request.category(), request.unit().trim(),
                request.minimumStock(), department(request.departmentId()), trimToNull(request.notes()));
        item.updateEnterprise(
                trimToNull(request.manufacturer()),
                trimToNull(request.catalogNumber()),
                request.storageCondition(),
                request.openStabilityDays(),
                Boolean.TRUE.equals(request.requiresLotQc()),
                request.reorderQuantity(),
                request.preferredSupplierId() == null ? null : supplierService.require(request.preferredSupplierId()),
                trimToNull(request.analyzerName()),
                trimToNull(request.barcode())
        );
        InventoryItem saved = itemRepository.save(item);
        auditService.record(MODULE, "ITEM_CREATE", "InventoryItem", saved.getId(),
                "Created inventory item " + saved.getCode(), null, null);
        return ItemDetail.from(saved, LocalDate.now(), alertDays());
    }

    @Transactional
    public ItemDetail update(Long id, ItemUpdateRequest request) {
        InventoryItem item = load(id);
        item.update(request.name().trim(), request.category(), request.unit().trim(),
                request.minimumStock(), department(request.departmentId()), trimToNull(request.notes()));
        item.updateEnterprise(
                trimToNull(request.manufacturer()),
                trimToNull(request.catalogNumber()),
                request.storageCondition(),
                request.openStabilityDays(),
                Boolean.TRUE.equals(request.requiresLotQc()),
                request.reorderQuantity(),
                request.preferredSupplierId() == null ? null : supplierService.require(request.preferredSupplierId()),
                trimToNull(request.analyzerName()),
                trimToNull(request.barcode())
        );
        auditService.record(MODULE, "ITEM_UPDATE", "InventoryItem", id,
                "Updated inventory item " + item.getCode(), null, null);
        return ItemDetail.from(item, LocalDate.now(), alertDays());
    }

    @Transactional
    public void setActive(Long id, boolean active) {
        InventoryItem item = load(id);
        item.setActive(active);
        auditService.record(MODULE, active ? "ITEM_ACTIVATE" : "ITEM_DEACTIVATE", "InventoryItem", id,
                (active ? "Activated" : "Deactivated") + " inventory item " + item.getCode(), null, null);
    }

    @Transactional
    public ItemDetail receiveStock(Long itemId, ReceiveStockRequest request) {
        LocalDate today = LocalDate.now();
        if (request.expiryDate() != null && request.expiryDate().isBefore(today)) {
            throw ApiException.badRequest("Cannot receive an already-expired batch (expiry " + request.expiryDate() + ")");
        }
        InventoryItem item = load(itemId);
        var supplier = request.supplierId() == null ? null : supplierService.require(request.supplierId());
        InventoryBatch batch = item.receive(
                request.batchNumber().trim(), supplier,
                request.receivedDate() == null ? today : request.receivedDate(),
                request.expiryDate(), request.quantity(), request.unitCost(),
                trimToNull(request.notes()), trimToNull(request.storageLocation()), trimToNull(request.manufacturerLot()));
        itemRepository.flush();
        StockTransaction receipt = txnRepository.save(new StockTransaction(item, batch, StockTransactionType.RECEIPT, request.quantity(),
                item.usableQuantity(today),
                batch.getQcStatus() == BatchQcStatus.QUARANTINE ? "Stock received (Quarantined pending Lot QC)" : "Stock received",
                trimToNull(request.reference()), CurrentUser.username()));

        // Without this the asset account only ever went down: consumption and wastage both credit
        // 1200, and nothing debited it. Quarantined stock still counts — it is owned and owed for
        // even while it waits on lot QC; what QC gates is issuing it, not the liability.
        if (accountingBridgeService != null && request.unitCost() != null) {
            BigDecimal receiptValue = request.unitCost().multiply(request.quantity());
            accountingBridgeService.onLabStockReceived(receipt.getId(), item.getCode(), item.getName(),
                    supplier == null ? null : supplier.getName(), receiptValue, trimToNull(request.reference()));

            // The general ledger now knows the lab owes money; this is what makes it answerable
            // per supplier. Keyed on the stock transaction so a retried receipt cannot bill twice.
            if (supplier != null && supplierLedgerService != null) {
                supplierLedgerService.recordBill(supplier, receiptValue,
                        request.receivedDate() == null ? today : request.receivedDate(),
                        "LAB_STOCK_RECEIPT", receipt.getId(), trimToNull(request.reference()),
                        "Stock received: " + item.getCode() + " (batch " + request.batchNumber().trim() + ")");
            }
        }
        auditService.record(MODULE, "RECEIVE", "InventoryItem", itemId,
                "Received " + request.quantity() + " " + item.getUnit() + " of " + item.getCode()
                        + " (batch " + request.batchNumber() + ", QC=" + batch.getQcStatus() + ")", null, null);
        return ItemDetail.from(item, today, alertDays());
    }

    @Transactional
    public ItemDetail issueStock(Long itemId, IssueStockRequest request) {
        return issueStockWithDepartment(itemId, request, null);
    }

    @Transactional
    public ItemDetail issueStockWithDepartment(Long itemId, IssueStockRequest request, String deptOverride) {
        LocalDate today = LocalDate.now();
        InventoryItem item = load(itemId);
        List<InventoryItem.BatchDraw> draws = item.issueFefo(request.quantity(), today);
        writeIssue(item, draws, request.quantity(), request.reason().trim(), trimToNull(request.reference()),
                null, null, deptOverride, today);
        auditService.record(MODULE, "ISSUE", "InventoryItem", itemId,
                "Issued " + request.quantity() + " " + item.getUnit() + " of " + item.getCode()
                        + " – " + request.reason(), null, null);
        return ItemDetail.from(item, today, alertDays());
    }

    /**
     * Issues as much as the shelf can cover and reports the rest, for automatic consumption that
     * must not fail a clinical action. Manual issue keeps {@link #issueStockWithDepartment}, which
     * refuses rather than short-changing the person asking.
     */
    @Transactional
    public IssueOutcome issuePartialWithReference(Long itemId, BigDecimal quantity, String reason,
                                                  String referenceType, Long referenceId,
                                                  String reference, String deptOverride) {
        LocalDate today = LocalDate.now();
        InventoryItem item = load(itemId);
        InventoryItem.PartialDraw partial = item.issueFefoUpTo(quantity, today);
        Written written = writeIssue(item, partial.draws(), partial.issued(), reason, reference,
                referenceType, referenceId, deptOverride, today);
        return new IssueOutcome(quantity, partial.issued(), partial.shortfall(),
                written.cogs(), written.lastTransactionId());
    }

    /**
     * Writes one ISSUE row per batch drawn and posts the cost of the lot.
     *
     * <p>{@code issuedQuantity} is what actually left the shelf, which is what the running balance
     * has to be rebuilt from — {@code issueFefo} has already decremented the batches by the time
     * this runs, so the pre-issue figure is recovered by adding it back.
     */
    private Written writeIssue(InventoryItem item, List<InventoryItem.BatchDraw> draws, BigDecimal issuedQuantity,
                               String reason, String reference, String referenceType, Long referenceId,
                               String deptOverride, LocalDate today) {
        String actor = CurrentUser.username();
        BigDecimal running = item.usableQuantity(today).add(issuedQuantity);
        BigDecimal totalCogs = BigDecimal.ZERO;
        Long lastTxnId = null;

        for (InventoryItem.BatchDraw draw : draws) {
            running = running.subtract(draw.taken());
            StockTransaction txn = new StockTransaction(item, draw.batch(), StockTransactionType.ISSUE,
                    draw.taken().negate(), running, reason, reference, actor);
            if (StringUtils.hasText(deptOverride)) {
                txn.setDepartmentName(deptOverride.trim());
            }
            if (referenceType != null) {
                txn.setReference(referenceType, referenceId);
            }
            StockTransaction savedTxn = txnRepository.save(txn);
            lastTxnId = savedTxn.getId();
            if (savedTxn.getTotalCost() != null) {
                totalCogs = totalCogs.add(savedTxn.getTotalCost());
            }
        }
        if (accountingBridgeService != null && totalCogs.signum() > 0) {
            String deptCode = resolveDeptGlCode(deptOverride != null ? deptOverride : (item.getDepartment() != null ? item.getDepartment().getName() : null));
            accountingBridgeService.onLabStockConsumed(
                    lastTxnId, item.getCode(), item.getName(), deptCode, totalCogs, reason, reference);
        }
        return new Written(totalCogs, lastTxnId);
    }

    private record Written(BigDecimal cogs, Long lastTransactionId) {
    }

    /** What a partial issue managed to do. */
    public record IssueOutcome(BigDecimal requested, BigDecimal issued, BigDecimal shortfall,
                               BigDecimal costAmount, Long lastTransactionId) {
    }

    @Transactional
    public ItemDetail adjustBatch(Long batchId, AdjustBatchRequest request) {
        LocalDate today = LocalDate.now();
        InventoryBatch batch = batchRepository.findWithItemById(batchId)
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        InventoryItem item = load(batch.getItem().getId());
        InventoryBatch managed = item.getBatches().stream().filter(b -> b.getId().equals(batchId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        BigDecimal delta = request.newQuantity().subtract(managed.getRemainingQuantity());
        managed.setRemaining(request.newQuantity());
        txnRepository.save(new StockTransaction(item, managed, StockTransactionType.ADJUSTMENT, delta,
                item.usableQuantity(today), request.reason().trim(), null, CurrentUser.username()));
        auditService.record(MODULE, "ADJUST", "InventoryBatch", batchId,
                "Adjusted batch " + managed.getBatchNumber() + " of " + item.getCode() + " by " + delta
                        + " – " + request.reason(), null, null);
        return ItemDetail.from(item, today, alertDays());
    }

    @Transactional
    public ItemDetail discardBatch(Long batchId, DiscardBatchRequest request) {
        LocalDate today = LocalDate.now();
        InventoryBatch batch = batchRepository.findWithItemById(batchId)
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        InventoryItem item = load(batch.getItem().getId());
        InventoryBatch managed = item.getBatches().stream().filter(b -> b.getId().equals(batchId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        BigDecimal amount = managed.getRemainingQuantity();
        if (amount.signum() <= 0) {
            throw ApiException.conflict("Batch has no remaining stock to discard");
        }
        managed.setRemaining(BigDecimal.ZERO);
        StockTransaction savedTxn = txnRepository.save(new StockTransaction(item, managed, StockTransactionType.WASTAGE, amount.negate(),
                item.usableQuantity(today), request.reason().trim(), null, CurrentUser.username()));

        if (accountingBridgeService != null && savedTxn.getTotalCost() != null && savedTxn.getTotalCost().signum() > 0) {
            accountingBridgeService.onLabStockWastage(
                    savedTxn.getId(), item.getCode(), item.getName(), managed.getBatchNumber(),
                    savedTxn.getTotalCost(), request.reason().trim());
        }
        auditService.record(MODULE, "DISCARD", "InventoryBatch", batchId,
                "Discarded " + amount + " " + item.getUnit() + " from batch " + managed.getBatchNumber()
                        + " of " + item.getCode() + " – " + request.reason(), null, null);
        return ItemDetail.from(item, today, alertDays());
    }

    /** ISO 15189 Lot QC Verification: releases quarantined reagent lot for clinical testing or rejects it. */
    @Transactional
    public ItemDetail verifyLotQc(Long batchId, VerifyLotQcRequest request) {
        LocalDate today = LocalDate.now();
        InventoryBatch batch = batchRepository.findWithItemById(batchId)
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        InventoryItem item = load(batch.getItem().getId());
        InventoryBatch managed = item.getBatches().stream().filter(b -> b.getId().equals(batchId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        managed.verifyQc(request.status(), CurrentUser.username(), trimToNull(request.qcNotes()));
        auditService.record(MODULE, "LOT_QC_" + request.status().name(), "InventoryBatch", batchId,
                "Lot " + managed.getBatchNumber() + " of " + item.getCode() + " marked " + request.status()
                        + (StringUtils.hasText(request.qcNotes()) ? " — " + request.qcNotes() : ""), null, null);
        return ItemDetail.from(item, today, alertDays());
    }

    /** ISO 15189 Open-Vial / On-Board Stability tracking. */
    @Transactional
    public ItemDetail markVialOpened(Long batchId, OpenVialRequest request) {
        LocalDate today = LocalDate.now();
        InventoryBatch batch = batchRepository.findWithItemById(batchId)
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        InventoryItem item = load(batch.getItem().getId());
        InventoryBatch managed = item.getBatches().stream().filter(b -> b.getId().equals(batchId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Batch", batchId));
        Integer days = (request != null && request.stabilityDays() != null && request.stabilityDays() > 0)
                ? request.stabilityDays()
                : item.getOpenStabilityDays();
        LocalDate opened = request != null && request.openedDate() != null ? request.openedDate() : today;
        managed.markOpened(opened, days);
        auditService.record(MODULE, "VIAL_OPENED", "InventoryBatch", batchId,
                "Opened lot " + managed.getBatchNumber() + " of " + item.getCode()
                        + (managed.getOpenVialExpiryDate() != null ? " (open-vial expiry " + managed.getOpenVialExpiryDate() + ")" : ""),
                null, null);
        return ItemDetail.from(item, today, alertDays());
    }

    /** Package-internal hook used by purchase-order receiving. Runs in the caller's transaction. */
    InventoryBatch receiveIntoItem(InventoryItem managedItem, String batchNumber, Supplier supplier,
                                   LocalDate expiryDate, BigDecimal quantity, BigDecimal unitCost,
                                   String reference, String storageLocation, String manufacturerLot) {
        return receiveIntoItem(managedItem, batchNumber, supplier, expiryDate, quantity, unitCost,
                reference, storageLocation, manufacturerLot, null, null);
    }

    /**
     * @param referenceType the source document type (e.g. {@code LAB_GOODS_RECEIPT}), tagged onto
     *                      the stock transaction this writes. Lets a bulk receipt's several items
     *                      be reassembled afterwards by querying for this one reference, which is
     *                      what stands in for a line-items table — see {@link
     *                      np.com.lims.inventory.entity.LabGoodsReceipt}.
     */
    InventoryBatch receiveIntoItem(InventoryItem managedItem, String batchNumber, Supplier supplier,
                                   LocalDate expiryDate, BigDecimal quantity, BigDecimal unitCost,
                                   String reference, String storageLocation, String manufacturerLot,
                                   String referenceType, Long referenceId) {
        return receiveIntoItemWithPricing(managedItem, batchNumber, supplier, expiryDate, quantity, unitCost,
                reference, storageLocation, manufacturerLot, referenceType, referenceId,
                null, null, null, null, null);
    }

    InventoryBatch receiveIntoItemWithPricing(InventoryItem managedItem, String batchNumber, Supplier supplier,
                                              LocalDate expiryDate, BigDecimal quantity, BigDecimal unitCost,
                                              String reference, String storageLocation, String manufacturerLot,
                                              String referenceType, Long referenceId,
                                              String discountType, BigDecimal discountValue, BigDecimal discountAmount,
                                              BigDecimal vatRate, BigDecimal vatAmount) {
        LocalDate today = LocalDate.now();
        if (expiryDate != null && expiryDate.isBefore(today)) {
            throw ApiException.badRequest("Cannot receive already-expired batch " + batchNumber + " (expiry " + expiryDate + ")");
        }
        InventoryBatch batch = managedItem.receive(batchNumber, supplier, today, expiryDate,
                quantity, unitCost, null, storageLocation, manufacturerLot);
        itemRepository.flush();
        StockTransaction txn = new StockTransaction(managedItem, batch, StockTransactionType.RECEIPT, quantity,
                managedItem.usableQuantity(today),
                batch.getQcStatus() == BatchQcStatus.QUARANTINE ? "Received against " + reference + " (Quarantined)" : "Received against " + reference,
                reference, CurrentUser.username());
        if (referenceType != null && referenceId != null) {
            txn.setReference(referenceType, referenceId);
        }
        if (discountType != null || discountAmount != null || vatRate != null || vatAmount != null) {
            txn.setPricingMetadata(discountType, discountValue, discountAmount, vatRate, vatAmount);
        }
        txnRepository.save(txn);
        return batch;
    }

    InventoryItem load(Long id) {
        return itemRepository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("Inventory item", id));
    }

    private Department department(Long departmentId) {
        if (departmentId == null) {
            return null;
        }
        return TenantGuard.owned(departmentRepository.findById(departmentId), Department::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Department", departmentId));
    }

    static String resolveDeptGlCode(String name) {
        if (!StringUtils.hasText(name)) return "LAB";
        String n = name.trim().toLowerCase();
        if (n.contains("pharm")) return "PHARMACY";
        if (n.contains("opd")) return "OPD";
        if (n.contains("ipd") || n.contains("ward")) return "IPD";
        if (n.contains("radio")) return "RADIOLOGY";
        if (n.contains("derm")) return "DERMATOLOGY";
        if (n.contains("dent")) return "DENTAL";
        return "LAB";
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
