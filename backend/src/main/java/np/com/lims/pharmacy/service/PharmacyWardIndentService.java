package np.com.lims.pharmacy.service;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreateWardIndentItemRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreateWardIndentRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.FulfillWardIndentItemRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.FulfillWardIndentRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.WardIndentDto;
import np.com.lims.pharmacy.dto.PharmacyDtos.WardIndentItemDto;
import np.com.lims.pharmacy.dto.PharmacyDtos.WardIndentSummaryDto;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.entity.PharmacyWardIndent;
import np.com.lims.pharmacy.entity.PharmacyWardIndentItem;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import np.com.lims.pharmacy.repository.PharmacyWardIndentItemRepository;
import np.com.lims.pharmacy.repository.PharmacyWardIndentRepository;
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
public class PharmacyWardIndentService {

    private final PharmacyWardIndentRepository indentRepository;
    private final PharmacyWardIndentItemRepository indentItemRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;

    public PharmacyWardIndentService(
            PharmacyWardIndentRepository indentRepository,
            PharmacyWardIndentItemRepository indentItemRepository,
            PharmacyItemRepository itemRepository,
            PharmacyBatchRepository batchRepository) {
        this.indentRepository = indentRepository;
        this.indentItemRepository = indentItemRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
    }

    @Transactional
    public WardIndentDto createIndent(CreateWardIndentRequest req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("At least one medication must be included in the ward indent request.");
        }

        PharmacyWardIndent indent = new PharmacyWardIndent();
        indent.setIndentNumber(generateIndentNumber());
        indent.setWardName(req.wardName());
        indent.setBedNumber(req.bedNumber());
        indent.setPatientName(req.patientName());
        indent.setPatientMrn(req.patientMrn());
        indent.setUrgency(req.urgency() != null ? req.urgency() : "ROUTINE");
        indent.setStatus("PENDING");
        indent.setRequestedBy(req.requestedBy());
        indent.setDoctorName(req.doctorName());
        indent.setClinicalNotes(req.clinicalNotes());

        BigDecimal totalEstimatedBill = BigDecimal.ZERO;

        for (CreateWardIndentItemRequest itemReq : req.items()) {
            PharmacyItem item = itemRepository.findById(itemReq.itemId())
                    .orElseThrow(() -> ApiException.notFound("Pharmacy item not found with id: " + itemReq.itemId()));

            PharmacyWardIndentItem indentItem = new PharmacyWardIndentItem();
            indentItem.setItem(item);
            indentItem.setItemName(item.getName());
            indentItem.setGenericName(item.getGenericName());
            indentItem.setRequestedQty(itemReq.requestedQty() != null ? itemReq.requestedQty() : 1);
            indentItem.setDispensedQty(0);
            indentItem.setDosageInstruction(itemReq.dosageInstruction());
            indentItem.setRoute(itemReq.route() != null ? itemReq.route() : "ORAL");

            // Look up latest batch for unit selling price
            BigDecimal unitPrice = BigDecimal.ZERO;
            List<PharmacyBatch> batches = batchRepository.findAvailableBatchesFefo(item.getId());
            if (!batches.isEmpty()) {
                unitPrice = batches.get(0).getUnitMrp();
            }
            indentItem.setUnitPrice(unitPrice);
            BigDecimal itemTotal = unitPrice.multiply(BigDecimal.valueOf(indentItem.getRequestedQty()));
            indentItem.setTotalPrice(itemTotal);
            totalEstimatedBill = totalEstimatedBill.add(itemTotal);

            indent.addItem(indentItem);
        }

        indent.setTotalBillAmount(totalEstimatedBill);
        PharmacyWardIndent saved = indentRepository.save(indent);
        return toDto(saved);
    }

    @Transactional(readOnly = true)
    public Page<WardIndentDto> searchIndents(String status, String wardName, String urgency, String query, Pageable pageable) {
        String cleanStatus = (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) ? null : status.trim();
        String cleanWard = (wardName == null || wardName.isBlank() || "ALL".equalsIgnoreCase(wardName)) ? null : wardName.trim();
        String cleanUrgency = (urgency == null || urgency.isBlank() || "ALL".equalsIgnoreCase(urgency)) ? null : urgency.trim();
        String cleanQuery = (query == null || query.isBlank()) ? null : query.trim();

        return indentRepository.searchIndents(cleanStatus, cleanWard, cleanUrgency, cleanQuery, pageable)
                .map(this::toDto);
    }

    @Transactional(readOnly = true)
    public WardIndentDto getIndentById(Long id) {
        PharmacyWardIndent indent = indentRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Ward indent not found with id: " + id));
        return toDto(indent);
    }

    @Transactional
    public WardIndentDto fulfillIndent(Long id, FulfillWardIndentRequest req) {
        PharmacyWardIndent indent = indentRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Ward indent not found with id: " + id));

        if ("DISPENSED".equalsIgnoreCase(indent.getStatus())) {
            throw ApiException.conflict("Ward indent " + indent.getIndentNumber() + " has already been dispensed.");
        }
        if ("CANCELLED".equalsIgnoreCase(indent.getStatus())) {
            throw ApiException.conflict("Cannot fulfill a cancelled ward indent.");
        }

        BigDecimal totalCost = BigDecimal.ZERO;
        BigDecimal totalBill = BigDecimal.ZERO;

        for (PharmacyWardIndentItem item : indent.getItems()) {
            int qtyToDispense = item.getRequestedQty();
            String requestedBatchNumber = null;

            if (req.items() != null) {
                for (FulfillWardIndentItemRequest itemReq : req.items()) {
                    if (itemReq.itemId().equals(item.getItem().getId())) {
                        if (itemReq.dispensedQty() != null && itemReq.dispensedQty() > 0) {
                            qtyToDispense = itemReq.dispensedQty();
                        }
                        requestedBatchNumber = itemReq.batchNumber();
                        break;
                    }
                }
            }

            if (qtyToDispense <= 0) {
                continue;
            }

            // Deduct from batches using FEFO allocation
            List<PharmacyBatch> availableBatches = batchRepository.findAvailableBatchesFefo(item.getItem().getId());
            if (availableBatches.isEmpty()) {
                throw ApiException.conflict("No available stock in active batches for drug: " + item.getItemName());
            }

            int remainingToDeduct = qtyToDispense;
            String allocatedBatchNumber = null;
            BigDecimal itemCost = BigDecimal.ZERO;
            BigDecimal itemBill = BigDecimal.ZERO;

            // If user explicitly picked a batch
            if (requestedBatchNumber != null && !requestedBatchNumber.isBlank()) {
                for (PharmacyBatch batch : availableBatches) {
                    if (requestedBatchNumber.equalsIgnoreCase(batch.getBatchNumber())) {
                        int deductNow = Math.min(remainingToDeduct, batch.getRemainingUnits());
                        batch.deductUnits(deductNow);
                        batchRepository.save(batch);

                        allocatedBatchNumber = batch.getBatchNumber();
                        itemCost = itemCost.add(batch.getEffectiveCostPerUnit().multiply(BigDecimal.valueOf(deductNow)));
                        itemBill = itemBill.add(batch.getUnitMrp().multiply(BigDecimal.valueOf(deductNow)));
                        remainingToDeduct -= deductNow;
                        break;
                    }
                }
            }

            // Fallback to FEFO through available batches
            if (remainingToDeduct > 0) {
                for (PharmacyBatch batch : availableBatches) {
                    if (batch.getRemainingUnits() <= 0) continue;
                    int deductNow = Math.min(remainingToDeduct, batch.getRemainingUnits());
                    batch.deductUnits(deductNow);
                    batchRepository.save(batch);

                    if (allocatedBatchNumber == null) {
                        allocatedBatchNumber = batch.getBatchNumber();
                    } else if (!allocatedBatchNumber.contains(batch.getBatchNumber())) {
                        allocatedBatchNumber += ", " + batch.getBatchNumber();
                    }

                    itemCost = itemCost.add(batch.getEffectiveCostPerUnit().multiply(BigDecimal.valueOf(deductNow)));
                    itemBill = itemBill.add(batch.getUnitMrp().multiply(BigDecimal.valueOf(deductNow)));
                    remainingToDeduct -= deductNow;

                    if (remainingToDeduct <= 0) break;
                }
            }

            if (remainingToDeduct > 0) {
                throw ApiException.conflict("Insufficient total batch stock for " + item.getItemName() +
                        ". Short by: " + remainingToDeduct + " units.");
            }

            item.setDispensedQty(qtyToDispense);
            item.setBatchNumber(allocatedBatchNumber);
            item.setTotalPrice(itemBill);
            indentItemRepository.save(item);

            totalCost = totalCost.add(itemCost);
            totalBill = totalBill.add(itemBill);
        }

        indent.setStatus("DISPENSED");
        indent.setDispensedAt(Instant.now());
        indent.setDispensedBy(req.dispensedBy() != null ? req.dispensedBy() : "Central Pharmacist");
        indent.setTotalCostAmount(totalCost);
        indent.setTotalBillAmount(totalBill);

        PharmacyWardIndent saved = indentRepository.save(indent);
        return toDto(saved);
    }

    @Transactional
    public WardIndentDto cancelIndent(Long id, String reason) {
        PharmacyWardIndent indent = indentRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Ward indent not found with id: " + id));

        if ("DISPENSED".equalsIgnoreCase(indent.getStatus())) {
            throw ApiException.conflict("Cannot cancel a ward indent that has already been dispensed.");
        }

        indent.setStatus("CANCELLED");
        if (reason != null && !reason.isBlank()) {
            indent.setClinicalNotes(
                    (indent.getClinicalNotes() != null ? indent.getClinicalNotes() + " | Cancellation Reason: " : "Cancellation Reason: ") + reason
            );
        }
        PharmacyWardIndent saved = indentRepository.save(indent);
        return toDto(saved);
    }

    @Transactional(readOnly = true)
    public WardIndentSummaryDto getSummary() {
        long pending = indentRepository.countByStatus("PENDING");
        long stat = indentRepository.countByUrgency("STAT_EMERGENCY");
        long dispensed = indentRepository.countByStatus("DISPENSED");

        List<PharmacyWardIndent> allDispensed = indentRepository.findByStatusOrderByCreatedAtDesc("DISPENSED");
        BigDecimal totalBillToday = allDispensed.stream()
                .map(PharmacyWardIndent::getTotalBillAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new WardIndentSummaryDto(pending, stat, dispensed, totalBillToday);
    }

    private String generateIndentNumber() {
        String datePart = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String randPart = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        return "IND-" + datePart + "-" + randPart;
    }

    private WardIndentDto toDto(PharmacyWardIndent indent) {
        List<WardIndentItemDto> itemDtos = new ArrayList<>();
        if (indent.getItems() != null) {
            for (PharmacyWardIndentItem item : indent.getItems()) {
                itemDtos.add(new WardIndentItemDto(
                        item.getId(),
                        item.getItem().getId(),
                        item.getItemName(),
                        item.getGenericName(),
                        item.getRequestedQty(),
                        item.getDispensedQty(),
                        item.getDosageInstruction(),
                        item.getRoute(),
                        item.getBatchNumber(),
                        item.getUnitPrice(),
                        item.getTotalPrice()
                ));
            }
        }

        return new WardIndentDto(
                indent.getId(),
                indent.getIndentNumber(),
                indent.getWardName(),
                indent.getBedNumber(),
                indent.getPatientName(),
                indent.getPatientMrn(),
                indent.getUrgency(),
                indent.getStatus(),
                indent.getRequestedBy(),
                indent.getDoctorName(),
                indent.getClinicalNotes(),
                indent.getTotalCostAmount(),
                indent.getTotalBillAmount(),
                indent.getDispensedAt(),
                indent.getDispensedBy(),
                indent.getCreatedAt(),
                itemDtos
        );
    }
}
