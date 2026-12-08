package np.com.lims.inventory;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.inventory.dto.InventoryDtos.*;
import np.com.lims.inventory.entity.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@Service
public class PurchaseOrderService {

    private static final String MODULE = "INVENTORY";
    private static final String PO_SEQUENCE = "PURCHASE_ORDER";

    private final PurchaseOrderRepository repository;
    private final SupplierService supplierService;
    private final InventoryItemService itemService;
    private final InventoryItemRepository itemRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AccountingBridgeService accountingBridgeService;

    @Autowired
    public PurchaseOrderService(PurchaseOrderRepository repository,
                                SupplierService supplierService,
                                InventoryItemService itemService,
                                InventoryItemRepository itemRepository,
                                SequenceService sequenceService,
                                AuditService auditService,
                                AccountingBridgeService accountingBridgeService) {
        this.repository = repository;
        this.supplierService = supplierService;
        this.itemService = itemService;
        this.itemRepository = itemRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.accountingBridgeService = accountingBridgeService;
    }

    @Transactional(readOnly = true)
    public Page<PoListItem> search(PurchaseOrderStatus status, String query, Pageable pageable) {
        return repository.search(status, StringUtils.hasText(query) ? query.trim() : null, pageable)
                .map(PoListItem::from);
    }

    @Transactional(readOnly = true)
    public PoDetail get(Long id) {
        return PoDetail.from(load(id));
    }

    @Transactional
    public PoDetail create(PoUpsertRequest request) {
        Supplier supplier = supplierService.require(request.supplierId());
        String number = sequenceService.nextFormatted(PO_SEQUENCE, "PO", 6);
        PurchaseOrder po = PurchaseOrder.draft(number, supplier, request.expectedDate(),
                trimToNull(request.notes()));
        if (request.vatRate() != null) {
            po.setVatRate(request.vatRate());
        }
        po.replaceItems(buildLines(po, request.lines()));
        PurchaseOrder saved = repository.save(po);
        auditService.record(MODULE, "PO_CREATE", "PurchaseOrder", saved.getId(),
                "Created purchase order " + number + " for " + supplier.getName(), null, null);
        return PoDetail.from(saved);
    }

    @Transactional
    public PoDetail update(Long id, PoUpsertRequest request) {
        PurchaseOrder po = load(id);
        Supplier supplier = supplierService.require(request.supplierId());
        po.updateHeader(supplier, request.expectedDate(), trimToNull(request.notes()));
        if (request.vatRate() != null) {
            po.setVatRate(request.vatRate());
        }
        po.replaceItems(buildLines(po, request.lines()));
        auditService.record(MODULE, "PO_UPDATE", "PurchaseOrder", id,
                "Updated purchase order " + po.getPoNumber(), null, null);
        return PoDetail.from(po);
    }

    @Transactional
    public PoDetail submit(Long id) {
        PurchaseOrder po = load(id);
        po.submit(CurrentUser.username());
        auditService.record(MODULE, "PO_SUBMIT", "PurchaseOrder", id,
                "Submitted purchase order " + po.getPoNumber(), null, null);
        return PoDetail.from(po);
    }

    @Transactional
    public PoDetail receive(Long id, PoReceiveRequest request) {
        PurchaseOrder po = load(id);
        po.assertCanReceive();
        String actor = CurrentUser.username();
        if (request.vatRate() != null) {
            po.setVatRate(request.vatRate());
        }

        BigDecimal receiptSubtotal = BigDecimal.ZERO;
        for (PoReceiveLine line : request.lines()) {
            PurchaseOrderItem poItem = po.getItems().stream()
                    .filter(i -> i.getId().equals(line.poItemId()))
                    .findFirst()
                    .orElseThrow(() -> ApiException.notFound("Purchase order line", line.poItemId()));

            // Over-receipt guard: block receiving more than outstanding PO quantity
            BigDecimal outstanding = poItem.outstanding();
            if (line.quantity().compareTo(outstanding) > 0) {
                throw ApiException.conflict("Cannot receive " + line.quantity() + " " + poItem.getUnit()
                        + " of " + poItem.getItemCode() + " — only " + outstanding + " remaining on " + po.getPoNumber());
            }

            BigDecimal effUnitCost = line.unitCost() != null ? line.unitCost() : poItem.getEstimatedUnitCost();
            InventoryItem managed = itemService.load(poItem.getItem().getId());
            itemService.receiveIntoItem(
                    managed, line.batchNumber().trim(), po.getSupplier(),
                    line.expiryDate(), line.quantity(), effUnitCost,
                    po.getPoNumber(), trimToNull(line.storageLocation()), trimToNull(line.manufacturerLot()));
            poItem.recordReceived(line.quantity());

            if (effUnitCost != null && effUnitCost.signum() > 0) {
                receiptSubtotal = receiptSubtotal.add(line.quantity().multiply(effUnitCost));
            }
        }
        po.markReceiptProgress(actor);

        String grnNo = po.getGrnNumber();
        if (grnNo == null) {
            long seq = sequenceService.nextOrCreate("LAB_GRN:" + LocalDate.now().getYear());
            grnNo = "GRN-%d-%04d".formatted(LocalDate.now().getYear(), seq);
        }

        Long jeId = po.getJournalEntryId();
        receiptSubtotal = receiptSubtotal.setScale(2, RoundingMode.HALF_UP);
        if (accountingBridgeService != null && receiptSubtotal.signum() > 0) {
            BigDecimal vatAmt = receiptSubtotal.multiply(po.getVatRate())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            BigDecimal grand = receiptSubtotal.add(vatAmt);
            Long postedJe = accountingBridgeService.onLabPoReceived(
                    po.getId(), grnNo, po.getPoNumber(), po.getSupplier().getName(),
                    receiptSubtotal, vatAmt, grand);
            if (postedJe != null) jeId = postedJe;
        }
        po.recordReceiptMetadata(grnNo, trimToNull(request.supplierInvoiceNo()), jeId);

        auditService.record(MODULE, "PO_RECEIVE", "PurchaseOrder", id,
                "Received stock against " + po.getPoNumber() + " (" + grnNo + ") → " + po.getStatus(), null, null);
        return PoDetail.from(po);
    }

    /** 1-click Auto-PO generator: groups all LOW_STOCK / OUT_OF_STOCK items by preferred supplier into DRAFT POs. */
    @Transactional
    public List<PoDetail> autoGenerateLowStockPos(AutoPoRequest req) {
        LocalDate today = LocalDate.now();
        int alertDays = itemService.alertDays();
        Supplier fallback = (req != null && req.fallbackSupplierId() != null)
                ? supplierService.require(req.fallbackSupplierId())
                : null;

        List<InventoryItem> lowItems = itemRepository.findByActiveTrue().stream()
                .filter(i -> {
                    StockStatus st = i.status(today, alertDays);
                    return st == StockStatus.OUT_OF_STOCK || st == StockStatus.LOW_STOCK;
                })
                .toList();

        if (lowItems.isEmpty()) {
            throw ApiException.badRequest("All active items are currently above minimum stock levels");
        }

        Map<Long, List<InventoryItem>> bySupplier = new LinkedHashMap<>();
        Map<Long, Supplier> supplierMap = new HashMap<>();

        for (InventoryItem item : lowItems) {
            Supplier sup = item.getPreferredSupplier() != null ? item.getPreferredSupplier() : fallback;
            if (sup == null) continue;
            supplierMap.put(sup.getId(), sup);
            bySupplier.computeIfAbsent(sup.getId(), k -> new ArrayList<>()).add(item);
        }

        if (bySupplier.isEmpty()) {
            throw ApiException.badRequest("Low-stock items have no Preferred Supplier assigned. Select a fallback supplier or assign Preferred Suppliers on items.");
        }

        List<PoDetail> created = new ArrayList<>();
        for (var entry : bySupplier.entrySet()) {
            Supplier sup = supplierMap.get(entry.getKey());
            String poNumber = sequenceService.nextFormatted(PO_SEQUENCE, "PO", 6);
            PurchaseOrder po = PurchaseOrder.draft(
                    poNumber, sup, today.plusDays(7),
                    "Auto-generated replenishment PO for low/out-of-stock lab items");

            List<PurchaseOrderItem> lines = new ArrayList<>();
            for (InventoryItem item : entry.getValue()) {
                BigDecimal usable = item.usableQuantity(today);
                BigDecimal qty = item.getReorderQuantity() != null && item.getReorderQuantity().signum() > 0
                        ? item.getReorderQuantity()
                        : item.getMinimumStock().multiply(BigDecimal.valueOf(2)).subtract(usable).max(BigDecimal.ONE);
                BigDecimal cost = item.latestUnitCost().signum() > 0 ? item.latestUnitCost() : null;
                lines.add(po.newItem(item, qty, cost));
            }
            po.replaceItems(lines);
            PurchaseOrder saved = repository.save(po);
            auditService.record(MODULE, "PO_AUTO_GENERATE", "PurchaseOrder", saved.getId(),
                    "Auto-generated low-stock PO " + poNumber + " (" + lines.size() + " items) for " + sup.getName(), null, null);
            created.add(PoDetail.from(saved));
        }
        return created;
    }

    @Transactional
    public PoDetail cancel(Long id, String reason) {
        PurchaseOrder po = load(id);
        po.cancel(CurrentUser.username(), reason.trim());
        auditService.record(MODULE, "PO_CANCEL", "PurchaseOrder", id,
                "Cancelled purchase order " + po.getPoNumber() + " – " + reason, null, null);
        return PoDetail.from(po);
    }

    private List<PurchaseOrderItem> buildLines(PurchaseOrder po, List<PoLineRequest> lines) {
        return lines.stream()
                .map(line -> po.newItem(itemService.load(line.itemId()), line.quantity(), line.estimatedUnitCost()))
                .toList();
    }

    private PurchaseOrder load(Long id) {
        return repository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("Purchase order", id));
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
