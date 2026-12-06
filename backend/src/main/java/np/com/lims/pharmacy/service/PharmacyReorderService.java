package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreatePurchaseOrderItemRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreatePurchaseOrderRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.PurchaseOrderDto;
import np.com.lims.pharmacy.dto.PharmacyDtos.PurchaseOrderItemDto;
import np.com.lims.pharmacy.dto.PharmacyDtos.ReorderIntelligenceSummaryDto;
import np.com.lims.pharmacy.dto.PharmacyDtos.ReorderRecommendationDto;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.entity.PharmacyPurchaseOrder;
import np.com.lims.pharmacy.entity.PharmacyPurchaseOrderItem;
import np.com.lims.pharmacy.entity.PharmacyWholesaler;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import np.com.lims.pharmacy.repository.PharmacyPurchaseOrderRepository;
import np.com.lims.pharmacy.repository.PharmacySaleItemRepository;
import np.com.lims.pharmacy.repository.PharmacyWholesalerRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class PharmacyReorderService {

    private static final String MODULE = "PHARMACY";

    /** Per-organization purchase-order counter; GRNs use {@code PHARM_PURCHASE} — see {@link PharmacyPurchaseService}. */
    private static final String PO_SEQUENCE = "PHARM_PO";
    private static final String PO_PREFIX = "PPO";

    private static final String STATUS_DRAFT = "DRAFT";
    private static final String STATUS_ISSUED = "ISSUED";
    private static final String STATUS_PARTIALLY_RECEIVED = "PARTIALLY_RECEIVED";
    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String STATUS_CANCELLED = "CANCELLED";

    private static final Set<String> KNOWN_STATUSES = Set.of(
            STATUS_DRAFT, STATUS_ISSUED, STATUS_PARTIALLY_RECEIVED, STATUS_COMPLETED, STATUS_CANCELLED);

    /** A completed or cancelled order is a closed document: nothing may move it again. */
    private static final Set<String> TERMINAL_STATUSES = Set.of(STATUS_COMPLETED, STATUS_CANCELLED);

    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final PharmacySaleItemRepository saleItemRepository;
    private final PharmacyPurchaseOrderRepository purchaseOrderRepository;
    private final PharmacyWholesalerRepository wholesalerRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock clock;

    public PharmacyReorderService(PharmacyItemRepository itemRepository,
                                  PharmacyBatchRepository batchRepository,
                                  PharmacySaleItemRepository saleItemRepository,
                                  PharmacyPurchaseOrderRepository purchaseOrderRepository,
                                  PharmacyWholesalerRepository wholesalerRepository,
                                  SequenceService sequenceService,
                                  AuditService auditService,
                                  AppClock clock) {
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.saleItemRepository = saleItemRepository;
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.wholesalerRepository = wholesalerRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ReorderRecommendationDto> getRecommendations(String urgencyFilter, Long wholesalerFilter, String query) {
        List<PharmacyItem> items = itemRepository.findAll();
        Instant thirtyDaysAgo = clock.instant().minus(30, ChronoUnit.DAYS);
        Long organizationId = TenantContext.require();

        List<ReorderRecommendationDto> results = new ArrayList<>();

        for (PharmacyItem item : items) {
            if (Boolean.FALSE.equals(item.getIsActive())) continue;

            // 1. Current available unexpired stock
            List<PharmacyBatch> batches = batchRepository.findAvailableBatchesFefo(item.getId());
            int currentUnits = batches.stream()
                    .mapToInt(b -> b.getRemainingUnits() != null ? b.getRemainingUnits() : 0)
                    .sum();
            int packSize = item.getPackSize() != null && item.getPackSize() > 0 ? item.getPackSize() : 10;
            int currentPacks = currentUnits / packSize;

            // 2. Consumption velocity (ADC)
            Long dispensed30Days = saleItemRepository.sumUnitsDeductedSince(item.getId(), organizationId, thirtyDaysAgo);
            long pastUnits = dispensed30Days != null ? dispensed30Days : 0L;
            double adc = pastUnits > 0 ? (pastUnits / 30.0) : 0.0;

            // 3. Minimum buffer & Reorder Point (ROP)
            int minLevel = item.getMinStockLevel() != null ? item.getMinStockLevel() : 20;
            // ROP = max(minStockLevel, (LeadTime 5 days * ADC) + (SafetyStock 7 days * ADC))
            int dynamicRop = (int) Math.ceil(adc * 12);
            int ropUnits = Math.max(minLevel, dynamicRop);

            // 4. Days of stock remaining
            int daysRemaining;
            if (currentUnits == 0) {
                daysRemaining = 0;
            } else if (adc > 0) {
                daysRemaining = (int) Math.floor(currentUnits / adc);
            } else {
                daysRemaining = 999;
            }

            // 5. Urgency classification
            String urgency;
            if (currentUnits == 0) {
                urgency = "OUT_OF_STOCK";
            } else if (daysRemaining <= 3 || currentUnits <= (minLevel / 2)) {
                urgency = "CRITICAL_URGENT";
            } else if (currentUnits <= ropUnits) {
                urgency = "REORDER_RECOMMENDED";
            } else {
                urgency = "OPTIMAL";
            }

            // 6. Recommended Reorder Packs (replenish to 30 days buffer)
            int targetUnits = Math.max(ropUnits * 2, (int) Math.ceil(adc * 30));
            int deficitUnits = Math.max(0, targetUnits - currentUnits);
            int recommendedPacks = Math.max(1, (int) Math.ceil((double) deficitUnits / packSize));

            // 7. Preferred wholesaler & estimated rate
            PharmacyBatch latestBatch = batchRepository.findFirstByItemIdOrderByCreatedAtDesc(item.getId()).orElse(null);
            Long prefWholesalerId = null;
            String prefWholesalerName = "Standard Hospital Distributor";
            BigDecimal ratePerPack = BigDecimal.valueOf(100);

            if (latestBatch != null) {
                if (latestBatch.getWholesaler() != null) {
                    prefWholesalerId = latestBatch.getWholesaler().getId();
                    prefWholesalerName = latestBatch.getWholesaler().getName();
                }
                if (latestBatch.getPurchaseRatePerPack() != null && latestBatch.getPurchaseRatePerPack().compareTo(BigDecimal.ZERO) > 0) {
                    ratePerPack = latestBatch.getPurchaseRatePerPack();
                } else if (latestBatch.getEffectiveCostPerUnit() != null) {
                    ratePerPack = latestBatch.getEffectiveCostPerUnit().multiply(BigDecimal.valueOf(packSize));
                }
            }

            BigDecimal totalEstAmount = ratePerPack.multiply(BigDecimal.valueOf(recommendedPacks)).setScale(2, RoundingMode.HALF_UP);

            // 8. Filters
            if (urgencyFilter != null && !urgencyFilter.equalsIgnoreCase("ALL")) {
                if (!urgency.equalsIgnoreCase(urgencyFilter)) continue;
            }

            if (wholesalerFilter != null && wholesalerFilter > 0) {
                if (prefWholesalerId == null || !prefWholesalerId.equals(wholesalerFilter)) continue;
            }

            if (query != null && !query.trim().isEmpty()) {
                String q = query.trim().toLowerCase();
                boolean matches = (item.getName() != null && item.getName().toLowerCase().contains(q)) ||
                                  (item.getGenericName() != null && item.getGenericName().toLowerCase().contains(q)) ||
                                  prefWholesalerName.toLowerCase().contains(q);
                if (!matches) continue;
            }

            results.add(new ReorderRecommendationDto(
                    item.getId(),
                    item.getName(),
                    item.getGenericName(),
                    item.getCategory() != null ? item.getCategory().name() : "ALLOPATHIC",
                    item.getPackUnit(),
                    item.getDispensingUnit(),
                    packSize,
                    currentUnits,
                    currentPacks,
                    minLevel,
                    pastUnits,
                    Math.round(adc * 100.0) / 100.0,
                    ropUnits,
                    daysRemaining,
                    urgency,
                    recommendedPacks,
                    prefWholesalerId,
                    prefWholesalerName,
                    ratePerPack,
                    totalEstAmount,
                    item.getRackLocation()
            ));
        }

        // Sort: Out of stock first, then critical, then reorder recommended, then name
        results.sort(Comparator.comparingInt((ReorderRecommendationDto r) -> {
            switch (r.urgency()) {
                case "OUT_OF_STOCK": return 0;
                case "CRITICAL_URGENT": return 1;
                case "REORDER_RECOMMENDED": return 2;
                default: return 3;
            }
        }).thenComparing(ReorderRecommendationDto::itemName));

        return results;
    }

    @Transactional(readOnly = true)
    public ReorderIntelligenceSummaryDto getSummary() {
        List<ReorderRecommendationDto> all = getRecommendations("ALL", null, null);
        long outOfStock = all.stream().filter(r -> "OUT_OF_STOCK".equals(r.urgency())).count();
        long critical = all.stream().filter(r -> "CRITICAL_URGENT".equals(r.urgency())).count();
        long recommended = all.stream().filter(r -> "REORDER_RECOMMENDED".equals(r.urgency())).count();
        long optimal = all.stream().filter(r -> "OPTIMAL".equals(r.urgency())).count();

        BigDecimal estCost = all.stream()
                .filter(r -> !"OPTIMAL".equals(r.urgency()))
                .map(ReorderRecommendationDto::estimatedTotalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new ReorderIntelligenceSummaryDto(
                all.size(),
                outOfStock,
                critical,
                recommended,
                optimal,
                estCost
        );
    }

    /**
     * Raises a purchase order to a wholesaler. The order is created straight into {@code ISSUED}
     * (the UI sends it to the supplier in the same gesture), so this is both PO_CREATE and the
     * point the document becomes binding — which is why it gets a gap-free number and an audit row.
     */
    @Transactional
    public PurchaseOrderDto createPurchaseOrder(CreatePurchaseOrderRequest req, String username) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("Purchase order must contain at least one medicine line item");
        }
        Long organizationId = TenantContext.require();

        PharmacyWholesaler wholesaler = TenantGuard.owned(
                        wholesalerRepository.findById(req.wholesalerId()), PharmacyWholesaler::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Wholesaler", req.wholesalerId()));

        LocalDate today = clock.today();

        PharmacyPurchaseOrder po = new PharmacyPurchaseOrder();
        po.setOrganizationId(organizationId);
        // Gap-free per-organization counter (row-locked) — a random 4-digit suffix per day both
        // collided under concurrent use and let two clinics share a number.
        po.setPoNumber(sequenceService.nextFormatted(PO_SEQUENCE, PO_PREFIX, 6));
        po.setWholesaler(wholesaler);
        po.setOrderDate(today);
        po.setExpectedDeliveryDate(req.expectedDeliveryDate() != null ? req.expectedDeliveryDate() : today.plusDays(3));
        po.setStatus(STATUS_ISSUED);
        po.setNotes(req.notes());
        po.setCreatedBy(username != null ? username : "Hospital Pharmacist");

        BigDecimal grandTotal = BigDecimal.ZERO;

        for (CreatePurchaseOrderItemRequest line : req.items()) {
            PharmacyItem item = TenantGuard.owned(
                            itemRepository.findById(line.itemId()), PharmacyItem::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Pharmacy item", line.itemId()));

            PharmacyPurchaseOrderItem poi = new PharmacyPurchaseOrderItem();
            poi.setItem(item);
            poi.setPackUnit(line.packUnit() != null ? line.packUnit() : item.getPackUnit());
            poi.setPackSize(line.packSize() != null ? line.packSize() : item.getPackSize());
            poi.setRecommendedPackQty(line.recommendedPackQty() != null ? line.recommendedPackQty() : 1);
            poi.setOrderedPackQty(line.orderedPackQty() != null ? line.orderedPackQty() : 1);
            poi.setEstimatedRatePerPack(line.estimatedRatePerPack() != null ? line.estimatedRatePerPack() : BigDecimal.ZERO);

            BigDecimal lineTotal = poi.getEstimatedRatePerPack().multiply(BigDecimal.valueOf(poi.getOrderedPackQty()));
            poi.setEstimatedTotalAmount(lineTotal);
            poi.setRemarks(line.remarks());

            po.addItem(poi);
            grandTotal = grandTotal.add(lineTotal);
        }

        po.setTotalEstimatedAmount(grandTotal.setScale(2, RoundingMode.HALF_UP));
        PharmacyPurchaseOrder saved = purchaseOrderRepository.save(po);

        PurchaseOrderDto dto = toDto(saved);
        auditService.record(MODULE, "PO_CREATE", "PharmacyPurchaseOrder", saved.getId(),
                "Issued purchase order " + saved.getPoNumber() + " to " + wholesaler.getName()
                        + ": " + dto.items().size() + " line(s), est. " + saved.getTotalEstimatedAmount(),
                null, dto);
        return dto;
    }

    @Transactional(readOnly = true)
    public Page<PurchaseOrderDto> listPurchaseOrders(String status, Long wholesalerId, String query, Pageable pageable) {
        return purchaseOrderRepository.searchOrders(
                (status != null && !status.equalsIgnoreCase("ALL")) ? status : null,
                wholesalerId,
                (query != null && !query.trim().isEmpty()) ? query.trim() : null,
                pageable
        ).map(this::toDto);
    }

    @Transactional(readOnly = true)
    public PurchaseOrderDto getPurchaseOrder(Long id) {
        return toDto(loadOwnedOrder(id));
    }

    /**
     * Moves a purchase order through its lifecycle. Closed orders (completed/cancelled) are
     * immutable so the purchase register can be reconciled against supplier statements; a
     * same-state request is a no-op rather than an error so a double-click does not fail the UI.
     */
    @Transactional
    public PurchaseOrderDto updateStatus(Long id, String status) {
        String target = status == null ? null : status.trim().toUpperCase(Locale.ROOT);
        if (target == null || !KNOWN_STATUSES.contains(target)) {
            throw ApiException.badRequest("Unknown purchase order status: " + status);
        }

        PharmacyPurchaseOrder po = loadOwnedOrder(id);
        String current = po.getStatus();
        if (target.equals(current)) {
            return toDto(po);
        }
        if (TERMINAL_STATUSES.contains(current)) {
            throw ApiException.invalidTransition(
                    "Purchase order " + po.getPoNumber() + " is " + current + " and can no longer be changed");
        }

        po.setStatus(target);
        PharmacyPurchaseOrder saved = purchaseOrderRepository.save(po);
        auditService.record(MODULE, auditActionFor(target), "PharmacyPurchaseOrder", id,
                "Purchase order " + saved.getPoNumber() + ": " + current + " -> " + target,
                Map.of("status", current), Map.of("status", target));
        return toDto(saved);
    }

    private static String auditActionFor(String targetStatus) {
        switch (targetStatus) {
            case STATUS_ISSUED: return "PO_SUBMIT";
            case STATUS_PARTIALLY_RECEIVED:
            case STATUS_COMPLETED: return "PO_RECEIVE";
            case STATUS_CANCELLED: return "PO_CANCEL";
            default: return "PO_STATUS_CHANGE";
        }
    }

    /**
     * {@code findById} is a primary-key load that bypasses the Hibernate tenant filter, so the
     * result is checked against the caller's organization before anything is read or changed.
     */
    private PharmacyPurchaseOrder loadOwnedOrder(Long id) {
        return TenantGuard.owned(purchaseOrderRepository.findById(id), PharmacyPurchaseOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Purchase order", id));
    }

    private PurchaseOrderDto toDto(PharmacyPurchaseOrder po) {
        List<PurchaseOrderItemDto> items = po.getItems().stream().map(i -> new PurchaseOrderItemDto(
                i.getId(),
                i.getItem().getId(),
                i.getItem().getName(),
                i.getItem().getGenericName(),
                i.getPackUnit(),
                i.getPackSize(),
                i.getRecommendedPackQty(),
                i.getOrderedPackQty(),
                i.getReceivedPackQty(),
                i.getEstimatedRatePerPack(),
                i.getEstimatedTotalAmount(),
                i.getRemarks()
        )).collect(Collectors.toList());

        return new PurchaseOrderDto(
                po.getId(),
                po.getPoNumber(),
                po.getWholesaler() != null ? po.getWholesaler().getId() : null,
                po.getWholesaler() != null ? po.getWholesaler().getName() : "Unknown Distributor",
                po.getWholesaler() != null ? po.getWholesaler().getPhone() : null,
                po.getWholesaler() != null ? po.getWholesaler().getPanVatNumber() : null,
                po.getOrderDate(),
                po.getExpectedDeliveryDate(),
                po.getStatus(),
                po.getTotalEstimatedAmount(),
                po.getNotes(),
                po.getCreatedBy(),
                po.getCreatedAt(),
                items
        );
    }
}
