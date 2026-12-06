package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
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
import java.util.ArrayList;
import java.util.List;

/**
 * Ward-to-pharmacy medication indents (a ward requests drugs for an admitted patient; the central
 * pharmacy issues them against FEFO batches and the cost flows to the patient's bill).
 *
 * <p>Indent numbers come from {@link SequenceService} ("PHARM_INDENT", per organization) rather than
 * the date plus four hex characters of a UUID the module shipped with: with ~65k possible suffixes
 * per day a busy hospital's wards collide within weeks, and the indent number is what the ward
 * nurse and the pharmacist reconcile against on paper.
 *
 * <p>Every primary-key load goes through {@link TenantGuard} because {@code findById} bypasses the
 * Hibernate tenant filter; every state change is written to the audit trail under module
 * {@value #MODULE} because an issued indent moves controlled stock out of the store.
 */
@Service
public class PharmacyWardIndentService {

    private static final String MODULE = "PHARMACY";
    private static final String INDENT_SEQUENCE = "PHARM_INDENT";

    private final PharmacyWardIndentRepository indentRepository;
    private final PharmacyWardIndentItemRepository indentItemRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    public PharmacyWardIndentService(
            PharmacyWardIndentRepository indentRepository,
            PharmacyWardIndentItemRepository indentItemRepository,
            PharmacyItemRepository itemRepository,
            PharmacyBatchRepository batchRepository,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.indentRepository = indentRepository;
        this.indentItemRepository = indentItemRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    @Transactional
    public WardIndentDto createIndent(CreateWardIndentRequest req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("At least one medication must be included in the ward indent request.");
        }

        PharmacyWardIndent indent = new PharmacyWardIndent();
        indent.setIndentNumber(sequenceService.nextFormatted(INDENT_SEQUENCE, "IND", 6));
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
            PharmacyItem item = TenantGuard.owned(itemRepository.findById(itemReq.itemId()), PharmacyItem::getOrganizationId)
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
        WardIndentDto dto = toDto(saved);
        auditService.record(MODULE, "INDENT_CREATE", "PharmacyWardIndent", saved.getId(),
                "Raised ward indent " + saved.getIndentNumber() + " for " + saved.getWardName()
                        + (saved.getPatientMrn() != null ? " / " + saved.getPatientMrn() : "")
                        + " (" + saved.getItems().size() + " items, est. " + totalEstimatedBill + ")",
                null, dto);
        return dto;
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
        return toDto(loadIndent(id));
    }

    @Transactional
    public WardIndentDto fulfillIndent(Long id, FulfillWardIndentRequest req) {
        PharmacyWardIndent indent = loadIndent(id);

        if ("DISPENSED".equalsIgnoreCase(indent.getStatus())) {
            throw ApiException.conflict("Ward indent " + indent.getIndentNumber() + " has already been dispensed.");
        }
        if ("CANCELLED".equalsIgnoreCase(indent.getStatus())) {
            throw ApiException.conflict("Cannot fulfill a cancelled ward indent.");
        }
        WardIndentDto before = toDto(indent);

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
        WardIndentDto after = toDto(saved);
        auditService.record(MODULE, "INDENT_ISSUE", "PharmacyWardIndent", saved.getId(),
                "Issued ward indent " + saved.getIndentNumber() + " to " + saved.getWardName()
                        + " (bill " + totalBill + ", cost " + totalCost + ")",
                before, after);
        return after;
    }

    @Transactional
    public WardIndentDto cancelIndent(Long id, String reason) {
        PharmacyWardIndent indent = loadIndent(id);

        if ("DISPENSED".equalsIgnoreCase(indent.getStatus())) {
            throw ApiException.conflict("Cannot cancel a ward indent that has already been dispensed.");
        }
        WardIndentDto before = toDto(indent);

        indent.setStatus("CANCELLED");
        if (reason != null && !reason.isBlank()) {
            indent.setClinicalNotes(
                    (indent.getClinicalNotes() != null ? indent.getClinicalNotes() + " | Cancellation Reason: " : "Cancellation Reason: ") + reason
            );
        }
        PharmacyWardIndent saved = indentRepository.save(indent);
        WardIndentDto after = toDto(saved);
        auditService.record(MODULE, "INDENT_CANCEL", "PharmacyWardIndent", saved.getId(),
                "Cancelled ward indent " + saved.getIndentNumber()
                        + (reason == null || reason.isBlank() ? "" : " - " + reason.trim()),
                before, after);
        return after;
    }

    @Transactional(readOnly = true)
    public WardIndentSummaryDto getSummary() {
        long pending = indentRepository.countByStatus("PENDING");
        long stat = indentRepository.countByUrgency("STAT_EMERGENCY");
        long dispensed = indentRepository.countByStatus("DISPENSED");

        // "Today" is the clinic's calendar day in Asia/Kathmandu, not the container's UTC day.
        LocalDate today = appClock.today();
        Instant startOfToday = today.atStartOfDay(appClock.zone()).toInstant();
        Instant startOfTomorrow = today.plusDays(1).atStartOfDay(appClock.zone()).toInstant();
        BigDecimal totalBillToday = indentRepository.sumDispensedBillBetween(startOfToday, startOfTomorrow);
        if (totalBillToday == null) {
            totalBillToday = BigDecimal.ZERO;
        }

        return new WardIndentSummaryDto(pending, stat, dispensed, totalBillToday);
    }

    /** Tenant-guarded primary-key load: {@code findById} alone would hand back another clinic's indent. */
    private PharmacyWardIndent loadIndent(Long id) {
        return TenantGuard.owned(indentRepository.findById(id), PharmacyWardIndent::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Ward indent not found with id: " + id));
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
