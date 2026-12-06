package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.entity.*;
import np.com.lims.pharmacy.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Inter-store stock movements (central store to satellite/ward pharmacy and back).
 *
 * <p>Transfer numbers come from {@link SequenceService} ("PHARM_TRANSFER", per organization) rather
 * than the date plus four hex characters of a UUID the module shipped with: 16 bits of randomness
 * gives roughly a 1-in-100 chance of a duplicate once a store issues ~35 transfers in a day, and a
 * duplicate transfer number is indistinguishable from a re-dispatch on the receiving side.
 *
 * <p>Every primary-key load goes through {@link TenantGuard} because {@code findById} bypasses the
 * Hibernate tenant filter; every state change is written to the audit trail under module
 * {@value #MODULE} so a disputed dispatch or receipt can be traced to an actor.
 */
@Service
public class PharmacyStockTransferService {

    private static final String MODULE = "PHARMACY";
    private static final String TRANSFER_SEQUENCE = "PHARM_TRANSFER";

    private final PharmacyStoreRepository storeRepository;
    private final PharmacyStockTransferRepository transferRepository;
    private final PharmacyStockTransferItemRepository transferItemRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public PharmacyStockTransferService(
            PharmacyStoreRepository storeRepository,
            PharmacyStockTransferRepository transferRepository,
            PharmacyStockTransferItemRepository transferItemRepository,
            PharmacyItemRepository itemRepository,
            PharmacyBatchRepository batchRepository,
            SequenceService sequenceService,
            AuditService auditService) {
        this.storeRepository = storeRepository;
        this.transferRepository = transferRepository;
        this.transferItemRepository = transferItemRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<PharmacyStoreDto> listStores() {
        return storeRepository.findByIsActiveTrueOrderByStoreNameAsc().stream()
                .map(s -> new PharmacyStoreDto(
                        s.getId(),
                        s.getStoreCode(),
                        s.getStoreName(),
                        s.getStoreType(),
                        s.getLocationDescription(),
                        s.getInChargePerson(),
                        s.getContactNumber(),
                        s.getIsActive()
                ))
                .toList();
    }

    @Transactional
    public StockTransferDto createTransfer(CreateStockTransferRequest req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("At least one medication item must be specified for stock transfer.");
        }
        if (req.sourceStoreId().equals(req.destinationStoreId())) {
            throw ApiException.badRequest("Source store and destination store cannot be the same location.");
        }

        PharmacyStore sourceStore = loadStore(req.sourceStoreId(), "Source store");
        PharmacyStore destStore = loadStore(req.destinationStoreId(), "Destination store");

        PharmacyStockTransfer transfer = new PharmacyStockTransfer();
        transfer.setTransferNumber(sequenceService.nextFormatted(TRANSFER_SEQUENCE, "STO", 6));
        transfer.setSourceStore(sourceStore);
        transfer.setDestinationStore(destStore);
        transfer.setTransferType(req.transferType() != null ? req.transferType() : "REPLENISHMENT");
        transfer.setUrgency(req.urgency() != null ? req.urgency() : "ROUTINE");
        transfer.setStatus("REQUESTED");
        transfer.setRequestedBy(req.requestedBy());
        transfer.setNotes(req.notes());
        transfer.setTotalItemsCount(req.items().size());

        for (CreateStockTransferItemRequest itemReq : req.items()) {
            PharmacyItem item = TenantGuard.owned(itemRepository.findById(itemReq.itemId()), PharmacyItem::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Medication item not found with id: " + itemReq.itemId()));

            PharmacyStockTransferItem transferItem = new PharmacyStockTransferItem();
            transferItem.setItem(item);
            transferItem.setItemName(item.getName());
            transferItem.setGenericName(item.getGenericName());
            transferItem.setRequestedQty(itemReq.requestedQty() != null ? itemReq.requestedQty() : 1);
            transferItem.setDispatchedQty(0);
            transferItem.setReceivedQty(0);
            transferItem.setRemarks(itemReq.remarks());

            // Estimated unit cost from available batches
            List<PharmacyBatch> batches = batchRepository.findAvailableBatchesFefo(item.getId());
            BigDecimal unitCost = !batches.isEmpty() ? batches.get(0).getEffectiveCostPerUnit() : BigDecimal.ZERO;
            transferItem.setUnitCost(unitCost);
            transferItem.setTotalCost(unitCost.multiply(BigDecimal.valueOf(transferItem.getRequestedQty())));

            transfer.addItem(transferItem);
        }

        PharmacyStockTransfer saved = transferRepository.save(transfer);
        StockTransferDto dto = toDto(saved);
        auditService.record(MODULE, "TRANSFER_CREATE", "PharmacyStockTransfer", saved.getId(),
                "Requested stock transfer " + saved.getTransferNumber() + " from " + sourceStore.getStoreCode()
                        + " to " + destStore.getStoreCode() + " (" + saved.getTotalItemsCount() + " items)",
                null, dto);
        return dto;
    }

    @Transactional(readOnly = true)
    public Page<StockTransferDto> searchTransfers(String status, Long sourceStoreId, Long destStoreId, String query, Pageable pageable) {
        String cleanStatus = (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) ? null : status.trim();
        String cleanQuery = (query == null || query.isBlank()) ? null : query.trim();

        return transferRepository.searchTransfers(cleanStatus, sourceStoreId, destStoreId, cleanQuery, pageable)
                .map(this::toDto);
    }

    @Transactional(readOnly = true)
    public StockTransferDto getTransferById(Long id) {
        return toDto(loadTransfer(id));
    }

    @Transactional
    public StockTransferDto dispatchTransfer(Long id, DispatchStockTransferRequest req) {
        PharmacyStockTransfer transfer = loadTransfer(id);

        if (!"REQUESTED".equalsIgnoreCase(transfer.getStatus()) && !"APPROVED".equalsIgnoreCase(transfer.getStatus())) {
            throw ApiException.conflict("Transfer " + transfer.getTransferNumber() + " is already in state: " + transfer.getStatus());
        }
        StockTransferDto before = toDto(transfer);

        BigDecimal totalDispatchCost = BigDecimal.ZERO;

        for (PharmacyStockTransferItem item : transfer.getItems()) {
            int qtyToDispatch = item.getRequestedQty();
            String chosenBatch = null;

            if (req.items() != null) {
                for (DispatchStockTransferItemRequest dispatchItem : req.items()) {
                    if (dispatchItem.itemId().equals(item.getItem().getId())) {
                        if (dispatchItem.dispatchedQty() != null && dispatchItem.dispatchedQty() > 0) {
                            qtyToDispatch = dispatchItem.dispatchedQty();
                        }
                        chosenBatch = dispatchItem.batchNumber();
                        break;
                    }
                }
            }

            if (qtyToDispatch <= 0) continue;

            // Deduct from source store via FEFO batches
            List<PharmacyBatch> availableBatches = batchRepository.findAvailableBatchesFefo(item.getItem().getId());
            if (availableBatches.isEmpty()) {
                throw ApiException.conflict("No active batches with stock for: " + item.getItemName());
            }

            int remainingToDeduct = qtyToDispatch;
            String allocatedBatchNumber = null;
            String allocatedExpiry = null;
            BigDecimal itemTotalCost = BigDecimal.ZERO;

            if (chosenBatch != null && !chosenBatch.isBlank()) {
                for (PharmacyBatch batch : availableBatches) {
                    if (chosenBatch.equalsIgnoreCase(batch.getBatchNumber())) {
                        int deductNow = Math.min(remainingToDeduct, batch.getRemainingUnits());
                        batch.deductUnits(deductNow);
                        batchRepository.save(batch);

                        allocatedBatchNumber = batch.getBatchNumber();
                        allocatedExpiry = batch.getExpiryDate() != null ? batch.getExpiryDate().toString() : null;
                        itemTotalCost = itemTotalCost.add(batch.getEffectiveCostPerUnit().multiply(BigDecimal.valueOf(deductNow)));
                        remainingToDeduct -= deductNow;
                        break;
                    }
                }
            }

            if (remainingToDeduct > 0) {
                for (PharmacyBatch batch : availableBatches) {
                    if (batch.getRemainingUnits() <= 0) continue;
                    int deductNow = Math.min(remainingToDeduct, batch.getRemainingUnits());
                    batch.deductUnits(deductNow);
                    batchRepository.save(batch);

                    if (allocatedBatchNumber == null) {
                        allocatedBatchNumber = batch.getBatchNumber();
                        allocatedExpiry = batch.getExpiryDate() != null ? batch.getExpiryDate().toString() : null;
                    } else if (!allocatedBatchNumber.contains(batch.getBatchNumber())) {
                        allocatedBatchNumber += ", " + batch.getBatchNumber();
                    }

                    itemTotalCost = itemTotalCost.add(batch.getEffectiveCostPerUnit().multiply(BigDecimal.valueOf(deductNow)));
                    remainingToDeduct -= deductNow;
                    if (remainingToDeduct <= 0) break;
                }
            }

            if (remainingToDeduct > 0) {
                throw ApiException.conflict("Insufficient stock in source warehouse for: " + item.getItemName());
            }

            item.setDispatchedQty(qtyToDispatch);
            item.setBatchNumber(allocatedBatchNumber);
            item.setExpiryDate(allocatedExpiry);
            item.setTotalCost(itemTotalCost);
            transferItemRepository.save(item);

            totalDispatchCost = totalDispatchCost.add(itemTotalCost);
        }

        transfer.setStatus("DISPATCHED_IN_TRANSIT");
        transfer.setDispatchedAt(Instant.now());
        transfer.setDispatchedBy(req.dispatchedBy() != null ? req.dispatchedBy() : "Central Dispatch Pharmacist");
        transfer.setTotalTransferCost(totalDispatchCost);

        PharmacyStockTransfer saved = transferRepository.save(transfer);
        StockTransferDto after = toDto(saved);
        auditService.record(MODULE, "TRANSFER_DISPATCH", "PharmacyStockTransfer", saved.getId(),
                "Dispatched stock transfer " + saved.getTransferNumber() + " from "
                        + saved.getSourceStore().getStoreCode() + " (cost " + totalDispatchCost + ")",
                before, after);
        return after;
    }

    @Transactional
    public StockTransferDto receiveTransfer(Long id, ReceiveStockTransferRequest req) {
        PharmacyStockTransfer transfer = loadTransfer(id);

        if (!"DISPATCHED_IN_TRANSIT".equalsIgnoreCase(transfer.getStatus())) {
            throw ApiException.conflict("Cannot receive transfer. Current status: " + transfer.getStatus());
        }
        StockTransferDto before = toDto(transfer);

        for (PharmacyStockTransferItem item : transfer.getItems()) {
            item.setReceivedQty(item.getDispatchedQty());
            transferItemRepository.save(item);
        }

        transfer.setStatus("RECEIVED");
        transfer.setReceivedAt(Instant.now());
        transfer.setReceivedBy(req.receivedBy() != null ? req.receivedBy() : "Satellite In-Charge");
        if (req.notes() != null && !req.notes().isBlank()) {
            transfer.setNotes(
                    (transfer.getNotes() != null ? transfer.getNotes() + " | Inward Note: " : "Inward Note: ") + req.notes()
            );
        }

        PharmacyStockTransfer saved = transferRepository.save(transfer);
        StockTransferDto after = toDto(saved);
        auditService.record(MODULE, "TRANSFER_RECEIVE", "PharmacyStockTransfer", saved.getId(),
                "Received stock transfer " + saved.getTransferNumber() + " at "
                        + saved.getDestinationStore().getStoreCode(),
                before, after);
        return after;
    }

    @Transactional(readOnly = true)
    public StockTransferSummaryDto getSummary() {
        long requested = transferRepository.countByStatus("REQUESTED");
        long inTransit = transferRepository.countByStatus("DISPATCHED_IN_TRANSIT");
        long received = transferRepository.countByStatus("RECEIVED");
        long stores = storeRepository.count();

        return new StockTransferSummaryDto(requested, inTransit, received, stores);
    }

    /** Tenant-guarded primary-key load: {@code findById} alone would hand back another clinic's transfer. */
    private PharmacyStockTransfer loadTransfer(Long id) {
        return TenantGuard.owned(transferRepository.findById(id), PharmacyStockTransfer::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Stock transfer not found with id: " + id));
    }

    private PharmacyStore loadStore(Long id, String role) {
        return TenantGuard.owned(storeRepository.findById(id), PharmacyStore::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound(role + " not found with id: " + id));
    }

    private StockTransferDto toDto(PharmacyStockTransfer t) {
        List<StockTransferItemDto> itemDtos = new ArrayList<>();
        if (t.getItems() != null) {
            for (PharmacyStockTransferItem item : t.getItems()) {
                itemDtos.add(new StockTransferItemDto(
                        item.getId(),
                        item.getItem().getId(),
                        item.getItemName(),
                        item.getGenericName(),
                        item.getRequestedQty(),
                        item.getDispatchedQty(),
                        item.getReceivedQty(),
                        item.getBatchNumber(),
                        item.getExpiryDate(),
                        item.getUnitCost(),
                        item.getTotalCost(),
                        item.getRemarks()
                ));
            }
        }

        return new StockTransferDto(
                t.getId(),
                t.getTransferNumber(),
                t.getSourceStore().getId(),
                t.getSourceStore().getStoreName(),
                t.getSourceStore().getStoreCode(),
                t.getDestinationStore().getId(),
                t.getDestinationStore().getStoreName(),
                t.getDestinationStore().getStoreCode(),
                t.getTransferType(),
                t.getStatus(),
                t.getUrgency(),
                t.getTotalItemsCount(),
                t.getTotalTransferCost(),
                t.getRequestedBy(),
                t.getDispatchedBy(),
                t.getDispatchedAt(),
                t.getReceivedBy(),
                t.getReceivedAt(),
                t.getNotes(),
                t.getCreatedAt(),
                itemDtos
        );
    }
}
