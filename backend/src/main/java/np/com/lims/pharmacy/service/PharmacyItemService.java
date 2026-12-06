package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreateItemRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.ItemDto;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class PharmacyItemService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final AuditService auditService;

    public PharmacyItemService(PharmacyItemRepository itemRepository,
                               PharmacyBatchRepository batchRepository,
                               AuditService auditService) {
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<ItemDto> list(String query, Pageable pageable) {
        Page<PharmacyItem> page = (query != null && !query.trim().isEmpty())
                ? itemRepository.searchActive(query.trim(), pageable)
                : itemRepository.findByIsActiveTrueOrderByNameAsc(pageable);

        List<Long> itemIds = page.getContent().stream().map(PharmacyItem::getId).toList();
        Map<Long, List<PharmacyBatch>> batchMap = itemIds.isEmpty()
                ? Map.of()
                : batchRepository.findByIsActiveTrueAndItemIdIn(itemIds).stream()
                        .collect(Collectors.groupingBy(b -> b.getItem().getId()));

        List<ItemDto> dtos = page.getContent().stream().map(item -> {
            List<PharmacyBatch> batches = batchMap.getOrDefault(item.getId(), List.of());
            int totalUnits = batches.stream().mapToInt(PharmacyBatch::getRemainingUnits).sum();
            int packSize = item.getPackSize();
            int totalPacks = packSize > 0 ? totalUnits / packSize : totalUnits;

            BigDecimal latestMrpPerPack = batches.stream()
                    .max(PharmacyBatch.FEFO.reversed())
                    .map(PharmacyBatch::getMrpPerPack)
                    .orElse(BigDecimal.ZERO);

            BigDecimal latestUnitMrp = batches.stream()
                    .max(PharmacyBatch.FEFO.reversed())
                    .map(PharmacyBatch::getUnitMrp)
                    .orElse(BigDecimal.ZERO);

            return toDto(item, totalUnits, totalPacks, latestMrpPerPack, latestUnitMrp);
        }).toList();

        return new PageImpl<>(dtos, pageable, page.getTotalElements());
    }

    @Transactional(readOnly = true)
    public ItemDto getById(Long id) {
        PharmacyItem item = loadOwned(id);

        List<PharmacyBatch> batches = batchRepository.findAvailableBatchesFefo(id);
        int totalUnits = batches.stream().mapToInt(PharmacyBatch::getRemainingUnits).sum();
        int packSize = item.getPackSize();
        int totalPacks = packSize > 0 ? totalUnits / packSize : totalUnits;

        BigDecimal latestMrp = batches.isEmpty() ? BigDecimal.ZERO : batches.get(0).getMrpPerPack();
        BigDecimal latestUnitMrp = batches.isEmpty() ? BigDecimal.ZERO : batches.get(0).getUnitMrp();

        return toDto(item, totalUnits, totalPacks, latestMrp, latestUnitMrp);
    }

    @Transactional
    public ItemDto create(CreateItemRequest req) {
        // The entity stamps organization_id from the tenant context on persist; insist on a tenant
        // here so a context-less call fails loudly instead of filing the medicine under a default org.
        TenantContext.require();
        PharmacyItem item = new PharmacyItem();
        applyRequest(item, req);
        PharmacyItem saved = itemRepository.save(item);
        auditService.record(MODULE, "ITEM_CREATE", "PharmacyItem", saved.getId(),
                "Created medicine " + saved.getName(), null, masterSnapshot(saved));
        return toDto(saved, 0, 0, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    @Transactional
    public ItemDto update(Long id, CreateItemRequest req) {
        PharmacyItem item = loadOwned(id);
        Map<String, Object> before = masterSnapshot(item);
        applyRequest(item, req);
        PharmacyItem saved = itemRepository.save(item);
        auditService.record(MODULE, "ITEM_UPDATE", "PharmacyItem", id,
                "Updated medicine " + saved.getName(), before, masterSnapshot(saved));
        return getById(saved.getId());
    }

    @Transactional
    public void delete(Long id) {
        PharmacyItem item = loadOwned(id);
        Map<String, Object> before = masterSnapshot(item);
        item.setIsActive(false);
        itemRepository.save(item);
        auditService.record(MODULE, "ITEM_DELETE", "PharmacyItem", id,
                "Deactivated medicine " + item.getName(), before, masterSnapshot(item));
    }

    /**
     * {@code findById} is a primary-key load that bypasses the Hibernate tenant filter, so the
     * result is checked against the caller's organization before anything is read or changed.
     */
    private PharmacyItem loadOwned(Long id) {
        return TenantGuard.owned(itemRepository.findById(id), PharmacyItem::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Pharmacy item", id));
    }

    /**
     * Master-data fields only (no stock figures) for the audit trail. Stock belongs to batches, and
     * including it here would make a plain rename look like an inventory movement.
     */
    private static Map<String, Object> masterSnapshot(PharmacyItem i) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", i.getName());
        m.put("genericName", i.getGenericName());
        m.put("category", i.getCategory());
        m.put("dosageForm", i.getDosageForm());
        m.put("strength", i.getStrength());
        m.put("manufacturer", i.getManufacturer());
        m.put("packUnit", i.getPackUnit());
        m.put("dispensingUnit", i.getDispensingUnit());
        m.put("packSize", i.getPackSize());
        m.put("hsCode", i.getHsCode());
        m.put("isVatApplicable", i.getIsVatApplicable());
        m.put("vatPercentage", i.getVatPercentage());
        m.put("schedule", i.getSchedule());
        m.put("rackLocation", i.getRackLocation());
        m.put("minStockLevel", i.getMinStockLevel());
        m.put("isNarcotic", i.getIsNarcotic());
        m.put("requiresPrescription", i.getRequiresPrescription());
        m.put("barcode", i.getBarcode());
        m.put("isActive", i.getIsActive());
        return m;
    }

    private void applyRequest(PharmacyItem item, CreateItemRequest req) {
        item.setName(req.name());
        item.setGenericName(req.genericName());
        if (req.category() != null) item.setCategory(req.category());
        if (req.dosageForm() != null) item.setDosageForm(req.dosageForm());
        item.setStrength(req.strength());
        item.setManufacturer(req.manufacturer());
        if (req.packUnit() != null) item.setPackUnit(req.packUnit());
        if (req.dispensingUnit() != null) item.setDispensingUnit(req.dispensingUnit());
        if (req.packSize() != null) item.setPackSize(req.packSize());
        item.setHsCode(req.hsCode());
        item.setIsVatApplicable(req.isVatApplicable());
        item.setVatPercentage(req.vatPercentage());
        if (req.schedule() != null) item.setSchedule(req.schedule());
        item.setRackLocation(req.rackLocation());
        item.setMinStockLevel(req.minStockLevel());
        if (req.isNarcotic() != null) item.setIsNarcotic(req.isNarcotic());
        if (req.requiresPrescription() != null) item.setRequiresPrescription(req.requiresPrescription());
        item.setBarcode(req.barcode());
    }

    private ItemDto toDto(PharmacyItem i, int units, int packs, BigDecimal mrpPack, BigDecimal unitMrp) {
        return new ItemDto(
                i.getId(),
                i.getName(),
                i.getGenericName(),
                i.getCategory(),
                i.getDosageForm(),
                i.getStrength(),
                i.getManufacturer(),
                i.getPackUnit(),
                i.getDispensingUnit(),
                i.getPackSize(),
                i.getHsCode(),
                i.getIsVatApplicable(),
                i.getVatPercentage(),
                i.getSchedule(),
                i.getRackLocation(),
                i.getMinStockLevel(),
                i.getIsActive(),
                i.getIsNarcotic(),
                i.getRequiresPrescription(),
                i.getBarcode(),
                units,
                packs,
                mrpPack,
                unitMrp
        );
    }
}
