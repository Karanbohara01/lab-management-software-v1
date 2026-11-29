package np.com.lims.pharmacy.service;

import np.com.lims.common.exception.ApiException;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.entity.*;
import np.com.lims.pharmacy.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class PharmacyStockTransferService {

    private final PharmacyStoreRepository storeRepository;
    private final PharmacyStockTransferRepository transferRepository;
    private final PharmacyStockTransferItemRepository transferItemRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;

    public PharmacyStockTransferService(
            PharmacyStoreRepository storeRepository,
            PharmacyStockTransferRepository transferRepository,
            PharmacyStockTransferItemRepository transferItemRepository,
            PharmacyItemRepository itemRepository,
            PharmacyBatchRepository batchRepository) {
        this.storeRepository = storeRepository;
        this.transferRepository = transferRepository;
        this.transferItemRepository = transferItemRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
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

        PharmacyStore sourceStore = storeRepository.findById(req.sourceStoreId())
                .orElseThrow(() -> ApiException.notFound("Source store not found with id: " + req.sourceStoreId()));

        PharmacyStore destStore = storeRepository.findById(req.destinationStoreId())
                .orElseThrow(() -> ApiException.notFound("Destination store not found with id: " + req.destinationStoreId()));

        PharmacyStockTransfer transfer = new PharmacyStockTransfer();
        transfer.setTransferNumber(generateTransferNumber());
        transfer.setSourceStore(sourceStore);
        transfer.setDestinationStore(destStore);
        transfer.setTransferType(req.transferType() != null ? req.transferType() : "REPLENISHMENT");
        transfer.setUrgency(req.urgency() != null ? req.urgency() : "ROUTINE");
        transfer.setStatus("REQUESTED");
        transfer.setRequestedBy(req.requestedBy());
        transfer.setNotes(req.notes());
        transfer.setTotalItemsCount(req.items().size());

        for (CreateStockTransferItemRequest itemReq : req.items()) {
            PharmacyItem item = itemRepository.findById(itemReq.itemId())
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
        return toDto(saved);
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
        PharmacyStockTransfer transfer = transferRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Stock transfer not found with id: " + id));
        return toDto(transfer);
    }

    @Transactional
    public StockTransferDto dispatchTransfer(Long id, DispatchStockTransferRequest req) {
        PharmacyStockTransfer transfer = transferRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Stock transfer not found with id: " + id));

        if (!"REQUESTED".equalsIgnoreCase(transfer.getStatus()) && !"APPROVED".equalsIgnoreCase(transfer.getStatus())) {
            throw ApiException.conflict("Transfer " + transfer.getTransferNumber() + " is already in state: " + transfer.getStatus());
        }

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
        return toDto(saved);
    }

    @Transactional
    public StockTransferDto receiveTransfer(Long id, ReceiveStockTransferRequest req) {
        PharmacyStockTransfer transfer = transferRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Stock transfer not found with id: " + id));

        if (!"DISPATCHED_IN_TRANSIT".equalsIgnoreCase(transfer.getStatus())) {
            throw ApiException.conflict("Cannot receive transfer. Current status: " + transfer.getStatus());
        }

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
        return toDto(saved);
    }

    @Transactional(readOnly = true)
    public StockTransferSummaryDto getSummary() {
        long requested = transferRepository.countByStatus("REQUESTED");
        long inTransit = transferRepository.countByStatus("DISPATCHED_IN_TRANSIT");
        long received = transferRepository.countByStatus("RECEIVED");
        long stores = storeRepository.count();

        return new StockTransferSummaryDto(requested, inTransit, received, stores);
    }

    private String generateTransferNumber() {
        String datePart = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String randPart = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        return "STO-" + datePart + "-" + randPart;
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
