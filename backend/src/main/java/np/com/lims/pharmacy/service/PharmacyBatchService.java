package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.pharmacy.dto.PharmacyDtos.BatchDto;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PharmacyBatchService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyBatchRepository batchRepository;
    private final AuditService auditService;
    private final AppClock clock;

    public PharmacyBatchService(PharmacyBatchRepository batchRepository,
                               AuditService auditService,
                               AppClock clock) {
        this.batchRepository = batchRepository;
        this.auditService = auditService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<BatchDto> listAvailable() {
        return batchRepository.findByRemainingUnitsGreaterThanOrderByExpiryDateAsc(0).stream()
                .filter(PharmacyBatch::getIsActive)
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BatchDto> listByItem(Long itemId) {
        return batchRepository.findAvailableBatchesFefo(itemId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BatchDto> listExpiring(int withinDays) {
        LocalDate today = clock.today();
        LocalDate target = today.plusDays(withinDays);
        return batchRepository.findNearExpiryBatches(today, target).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BatchDto> listExpired() {
        LocalDate today = clock.today();
        return batchRepository.findExpiredBatches(today).stream()
                .map(this::toDto)
                .toList();
    }

    /**
     * Writes a batch off (expired / damaged / recalled stock). Zeroes the remaining units and
     * deactivates the batch so FEFO picking and the dashboard stop seeing it.
     *
     * <p>Loaded through {@link TenantGuard} because {@code findById} is a primary-key load that the
     * Hibernate tenant filter does not cover — without it a user in one clinic could zero another
     * clinic's stock by guessing a numeric id. The before/after snapshot is audited because a
     * discard destroys stock value and is the classic cover for pilferage.
     */
    @Transactional
    public void discardBatch(Long id) {
        PharmacyBatch b = loadOwned(id);
        Map<String, Object> before = snapshot(b);
        int writtenOff = b.getRemainingUnits() != null ? b.getRemainingUnits() : 0;
        b.setRemainingUnits(0);
        b.setIsActive(false);
        batchRepository.save(b);
        auditService.record(MODULE, "BATCH_DISCARD", "PharmacyBatch", id,
                "Discarded batch " + b.getBatchNumber() + " of " + b.getItem().getName()
                        + " (" + writtenOff + " units written off)",
                before, snapshot(b));
    }

    private PharmacyBatch loadOwned(Long id) {
        return TenantGuard.owned(batchRepository.findById(id), PharmacyBatch::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Batch", id));
    }

    /** Small, secret-free view of the stock-bearing fields for the audit trail. */
    private static Map<String, Object> snapshot(PharmacyBatch b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("itemId", b.getItem() != null ? b.getItem().getId() : null);
        m.put("batchNumber", b.getBatchNumber());
        m.put("expiryDate", b.getExpiryDate());
        m.put("remainingUnits", b.getRemainingUnits());
        m.put("isActive", b.getIsActive());
        return m;
    }

    public BatchDto toDto(PharmacyBatch b) {
        LocalDate today = clock.today();
        int packSize = b.getPackSize() > 0 ? b.getPackSize() : 1;
        int remUnits = b.getRemainingUnits();
        int remPacks = remUnits / packSize;
        int remLoose = remUnits % packSize;

        return new BatchDto(
                b.getId(),
                b.getItem().getId(),
                b.getItem().getName(),
                b.getItem().getGenericName(),
                b.getWholesaler() != null ? b.getWholesaler().getId() : null,
                b.getWholesaler() != null ? b.getWholesaler().getName() : "Direct",
                b.getBatchNumber(),
                b.getMfgDate(),
                b.getExpiryDate(),
                packSize,
                b.getInitialUnits(),
                remUnits,
                remPacks,
                remLoose,
                b.getPurchaseRatePerPack(),
                b.getEffectiveCostPerUnit(),
                b.getMrpPerPack(),
                b.getUnitMrp(),
                b.getWholesaleRatePerPack(),
                b.getRackLocation() != null ? b.getRackLocation() : b.getItem().getRackLocation(),
                b.isExpired(today),
                b.isExpiringWithin(today, 60)
        );
    }
}
