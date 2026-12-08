package np.com.lims.inventory;

import np.com.lims.branch.BranchRepository;
import np.com.lims.branch.entity.Branch;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.inventory.dto.InventoryDtos.*;
import np.com.lims.inventory.entity.*;
import np.com.lims.result.TestResultVerifiedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class InventoryEnterpriseService {

    private static final Logger log = LoggerFactory.getLogger(InventoryEnterpriseService.class);
    private static final String MODULE = "INVENTORY";

    private final InventoryItemRepository itemRepository;
    private final InventoryBatchRepository batchRepository;
    private final StockTransactionRepository txnRepository;
    private final InventoryTestBomRepository bomRepository;
    private final InventoryRequisitionRepository requisitionRepository;
    private final InventoryColdChainLogRepository coldChainRepository;
    private final InventoryCycleCountRepository cycleCountRepository;
    private final InventoryItemService itemService;
    private final LabTestRepository labTestRepository;
    private final DepartmentRepository departmentRepository;
    private final BranchRepository branchRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public InventoryEnterpriseService(
            InventoryItemRepository itemRepository,
            InventoryBatchRepository batchRepository,
            StockTransactionRepository txnRepository,
            InventoryTestBomRepository bomRepository,
            InventoryRequisitionRepository requisitionRepository,
            InventoryColdChainLogRepository coldChainRepository,
            InventoryCycleCountRepository cycleCountRepository,
            InventoryItemService itemService,
            LabTestRepository labTestRepository,
            DepartmentRepository departmentRepository,
            BranchRepository branchRepository,
            SequenceService sequenceService,
            AuditService auditService) {
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.txnRepository = txnRepository;
        this.bomRepository = bomRepository;
        this.requisitionRepository = requisitionRepository;
        this.coldChainRepository = coldChainRepository;
        this.cycleCountRepository = cycleCountRepository;
        this.itemService = itemService;
        this.labTestRepository = labTestRepository;
        this.departmentRepository = departmentRepository;
        this.branchRepository = branchRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    // --- 1. Automatic Test-to-Reagent Consumption on Clinical Result Verify ---

    @EventListener
    @Transactional
    public void onTestResultVerified(TestResultVerifiedEvent event) {
        if (event == null || event.testId() == null) return;
        List<InventoryTestBom> boms = bomRepository.findByLabTestId(event.testId());
        if (boms.isEmpty()) return;

        for (InventoryTestBom bom : boms) {
            if (!bom.isAutoDeductOnVerify() || bom.getQuantityPerTest() == null || bom.getQuantityPerTest().signum() <= 0) {
                continue;
            }
            try {
                String reason = "Auto-consumed on test verify: " + event.testCode() + " (" + event.testName() + ")";
                String ref = event.accessionNumber() != null ? event.accessionNumber() : "RES-" + event.resultId();
                itemService.issueStockWithDepartment(
                        bom.getItem().getId(),
                        new IssueStockRequest(bom.getQuantityPerTest(), reason, ref),
                        event.departmentName());
            } catch (Exception ex) {
                // Never block clinical test verification if reagent stock is temporarily depleted; log audit warning!
                log.warn("Auto-reagent deduction skipped for test {} (item {}): {}",
                        event.testCode(), bom.getItem().getCode(), ex.getMessage());
                auditService.record(MODULE, "AUTO_CONSUME_SHORTAGE", "InventoryItem", bom.getItem().getId(),
                        "Insufficient usable stock for auto-deduction of " + bom.getItem().getCode()
                                + " (" + bom.getQuantityPerTest() + " " + bom.getItem().getUnit()
                                + ") on verified test " + event.testCode() + ": " + ex.getMessage(),
                        null, null);
            }
        }
    }

    // --- 2. ISO 15189 Lot QC, Open-Vial & Expiry Queue ---

    @Transactional(readOnly = true)
    public List<LotQueueRow> listLotQueue(String filter) {
        LocalDate today = LocalDate.now();
        int alertDays = itemService.alertDays();
        String mode = filter != null ? filter.trim().toUpperCase() : "ATTENTION";

        List<LotQueueRow> rows = new ArrayList<>();
        for (InventoryItem item : itemRepository.findByActiveTrue()) {
            for (InventoryBatch b : item.getBatches()) {
                if (!b.hasStock()) continue;
                boolean expired = b.isExpired(today);
                boolean expiring = b.isExpiringWithin(today, alertDays);
                boolean quarantine = b.getQcStatus() == BatchQcStatus.QUARANTINE;
                boolean opened = b.getOpenedDate() != null;

                boolean include = switch (mode) {
                    case "QUARANTINE" -> quarantine;
                    case "EXPIRED" -> expired;
                    case "EXPIRING" -> expiring;
                    case "OPENED" -> opened;
                    case "ALL" -> true;
                    default -> quarantine || expired || expiring || opened;
                };
                if (!include) continue;

                rows.add(new LotQueueRow(
                        b.getId(), item.getId(), item.getCode(), item.getName(), item.getUnit(),
                        item.getStorageCondition(), b.getBatchNumber(),
                        b.getSupplier() != null ? b.getSupplier().getName() : null,
                        b.getReceivedDate(), b.getExpiryDate(), b.getOpenedDate(), b.getOpenVialExpiryDate(),
                        b.effectiveExpiryDate(), b.getRemainingQuantity(), b.remainingValue(),
                        b.getQcStatus(), b.getStorageLocation(), expired, expiring
                ));
            }
        }
        rows.sort(Comparator
                .comparing((LotQueueRow r) -> r.qcStatus() == BatchQcStatus.QUARANTINE ? 0 : (r.expired() ? 1 : 2))
                .thenComparing(LotQueueRow::effectiveExpiryDate, Comparator.nullsLast(Comparator.naturalOrder())));
        return rows;
    }

    // --- 3. Test-to-Reagent BOM & Cost-Per-Test (CPT) Analytics ---

    @Transactional(readOnly = true)
    public List<TestBomResponse> listBom(Long testId, Long itemId) {
        List<InventoryTestBom> list;
        if (testId != null) list = bomRepository.findByLabTestId(testId);
        else if (itemId != null) list = bomRepository.findByItemId(itemId);
        else list = bomRepository.findAllByOrderByLabTestNameAscItemNameAsc();
        return list.stream().map(this::toBomResponse).toList();
    }

    @Transactional
    public TestBomResponse upsertBom(TestBomUpsertRequest req) {
        LabTest test = TenantGuard.owned(labTestRepository.findById(req.labTestId()), LabTest::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Lab test", req.labTestId()));
        InventoryItem item = itemService.load(req.inventoryItemId());

        InventoryTestBom bom = bomRepository.findByLabTestIdAndItemId(test.getId(), item.getId())
                .orElseGet(() -> {
                    InventoryTestBom n = new InventoryTestBom();
                    n.setLabTest(test);
                    n.setItem(item);
                    return n;
                });
        bom.setQuantityPerTest(req.quantityPerTest());
        bom.setAutoDeductOnVerify(req.autoDeductOnVerify());
        bom.setNotes(trimToNull(req.notes()));
        InventoryTestBom saved = bomRepository.save(bom);
        auditService.record(MODULE, "BOM_UPSERT", "InventoryTestBom", saved.getId(),
                "Configured BOM: " + test.getCode() + " consumes " + req.quantityPerTest() + " " + item.getUnit() + " of " + item.getCode(),
                null, null);
        return toBomResponse(saved);
    }

    @Transactional
    public void deleteBom(Long id) {
        InventoryTestBom bom = TenantGuard.owned(bomRepository.findById(id), InventoryTestBom::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Reagent BOM rule", id));
        bomRepository.delete(bom);
        auditService.record(MODULE, "BOM_DELETE", "InventoryTestBom", id,
                "Removed reagent BOM link for " + bom.getLabTest().getCode() + " -> " + bom.getItem().getCode(), null, null);
    }

    @Transactional(readOnly = true)
    public List<CostPerTestRow> costPerTestReport() {
        List<InventoryTestBom> all = bomRepository.findAllByOrderByLabTestNameAscItemNameAsc();
        Map<Long, List<InventoryTestBom>> byTest = new LinkedHashMap<>();
        for (InventoryTestBom b : all) {
            byTest.computeIfAbsent(b.getLabTest().getId(), k -> new ArrayList<>()).add(b);
        }

        List<CostPerTestRow> rows = new ArrayList<>();
        for (var entry : byTest.entrySet()) {
            List<InventoryTestBom> lines = entry.getValue();
            LabTest test = lines.get(0).getLabTest();
            BigDecimal price = test.getPrice() != null ? test.getPrice() : BigDecimal.ZERO;
            BigDecimal totalReagentCost = BigDecimal.ZERO;
            for (InventoryTestBom l : lines) {
                BigDecimal uc = l.getItem().latestUnitCost();
                totalReagentCost = totalReagentCost.add(l.getQuantityPerTest().multiply(uc));
            }
            totalReagentCost = totalReagentCost.setScale(2, RoundingMode.HALF_UP);
            BigDecimal margin = price.subtract(totalReagentCost).setScale(2, RoundingMode.HALF_UP);
            BigDecimal marginPct = price.signum() > 0
                    ? margin.multiply(BigDecimal.valueOf(100)).divide(price, 1, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;

            rows.add(new CostPerTestRow(
                    test.getId(), test.getCode(), test.getName(),
                    test.getDepartment() != null ? test.getDepartment().getName() : null,
                    price, lines.size(), totalReagentCost, margin, marginPct
            ));
        }
        return rows;
    }

    private TestBomResponse toBomResponse(InventoryTestBom b) {
        BigDecimal uc = b.getItem().latestUnitCost();
        BigDecimal est = b.getQuantityPerTest().multiply(uc).setScale(2, RoundingMode.HALF_UP);
        return new TestBomResponse(
                b.getId(), b.getLabTest().getId(), b.getLabTest().getCode(), b.getLabTest().getName(),
                b.getLabTest().getPrice(),
                b.getItem().getId(), b.getItem().getCode(), b.getItem().getName(), b.getItem().getUnit(),
                b.getQuantityPerTest(), uc, est, b.isAutoDeductOnVerify(), b.getNotes()
        );
    }

    // --- 4. Department & Branch Internal Stock Requisitions ---

    @Transactional(readOnly = true)
    public List<RequisitionResponse> listRequisitions(InventoryRequisition.Status status) {
        List<InventoryRequisition> list = status != null
                ? requisitionRepository.findByStatusOrderByCreatedAtDesc(status)
                : requisitionRepository.findAllByOrderByCreatedAtDesc();
        return list.stream().map(RequisitionResponse::from).toList();
    }

    @Transactional
    public RequisitionResponse createRequisition(RequisitionCreateRequest req) {
        InventoryItem item = itemService.load(req.inventoryItemId());
        Department dept = req.departmentId() == null ? null
                : TenantGuard.owned(departmentRepository.findById(req.departmentId()), Department::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Department", req.departmentId()));
        Branch branch = req.branchId() == null ? null
                : TenantGuard.owned(branchRepository.findById(req.branchId()), Branch::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Branch", req.branchId()));

        long seq = sequenceService.nextOrCreate("INV_REQ:" + LocalDate.now().getYear());
        InventoryRequisition r = new InventoryRequisition();
        r.setReqNumber("REQ-%d-%04d".formatted(LocalDate.now().getYear(), seq));
        r.setDepartment(dept);
        r.setBranch(branch);
        r.setItem(item);
        r.setRequestedQty(req.requestedQty());
        r.setPriority(req.priority() != null ? req.priority() : InventoryRequisition.Priority.ROUTINE);
        r.setPurpose(trimToNull(req.purpose()));
        r.setRequestedBy(CurrentUser.username());
        r.setStatus(InventoryRequisition.Status.PENDING);

        InventoryRequisition saved = requisitionRepository.save(r);
        auditService.record(MODULE, "REQ_CREATE", "InventoryRequisition", saved.getId(),
                "Created stock requisition " + saved.getReqNumber() + " for " + req.requestedQty() + " " + item.getUnit() + " of " + item.getCode(),
                null, null);
        return RequisitionResponse.from(saved);
    }

    @Transactional
    public RequisitionResponse issueRequisition(Long id, RequisitionActionRequest req) {
        InventoryRequisition r = requisitionRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Requisition", id));
        if (r.getStatus() != InventoryRequisition.Status.PENDING) {
            throw ApiException.invalidTransition("Only PENDING requisitions can be issued");
        }
        BigDecimal qty = (req != null && req.issueQty() != null && req.issueQty().signum() > 0)
                ? req.issueQty()
                : r.getRequestedQty();
        String targetLabel = r.getBranch() != null
                ? "Branch: " + r.getBranch().getName()
                : (r.getDepartment() != null ? "Dept: " + r.getDepartment().getName() : "Lab Bench");
        String reason = "Issued against " + r.getReqNumber() + " (" + targetLabel + ")"
                + (StringUtils.hasText(r.getPurpose()) ? " — " + r.getPurpose() : "");

        itemService.issueStockWithDepartment(
                r.getItem().getId(),
                new IssueStockRequest(qty, reason, r.getReqNumber()),
                r.getDepartment() != null ? r.getDepartment().getName() : null);

        r.setIssuedQty(qty);
        r.setStatus(InventoryRequisition.Status.ISSUED);
        r.setReviewedBy(CurrentUser.username());
        r.setReviewedAt(Instant.now());
        r.setIssuedBy(CurrentUser.username());
        r.setIssuedAt(Instant.now());
        if (req != null) r.setReviewNote(trimToNull(req.reviewNote()));
        auditService.record(MODULE, "REQ_ISSUE", "InventoryRequisition", id,
                "Issued " + qty + " " + r.getItem().getUnit() + " against " + r.getReqNumber(), null, null);
        return RequisitionResponse.from(r);
    }

    @Transactional
    public RequisitionResponse rejectRequisition(Long id, RequisitionActionRequest req) {
        InventoryRequisition r = requisitionRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Requisition", id));
        if (r.getStatus() != InventoryRequisition.Status.PENDING) {
            throw ApiException.invalidTransition("Only PENDING requisitions can be rejected");
        }
        r.setStatus(InventoryRequisition.Status.REJECTED);
        r.setReviewedBy(CurrentUser.username());
        r.setReviewedAt(Instant.now());
        r.setReviewNote(req != null ? trimToNull(req.reviewNote()) : null);
        return RequisitionResponse.from(r);
    }

    // --- 5. ISO 15189 Cold-Chain Temperature Monitoring ---

    @Transactional(readOnly = true)
    public List<ColdChainLogResponse> listColdChainLogs() {
        return coldChainRepository.findTop100ByOrderByRecordedAtDesc()
                .stream().map(ColdChainLogResponse::from).toList();
    }

    @Transactional
    public ColdChainLogResponse logColdChainTemp(ColdChainCreateRequest req) {
        if (req.maxTempC().compareTo(req.minTempC()) < 0) {
            throw ApiException.badRequest("Max temperature must be >= min temperature");
        }
        boolean inRange = req.recordedTempC().compareTo(req.minTempC()) >= 0
                && req.recordedTempC().compareTo(req.maxTempC()) <= 0;
        if (!inRange && !StringUtils.hasText(req.correctiveAction())) {
            throw ApiException.badRequest("Temperature excursion detected (" + req.recordedTempC()
                    + "°C outside " + req.minTempC() + "–" + req.maxTempC() + "°C) — corrective action is mandatory for ISO 15189");
        }
        InventoryColdChainLog entry = new InventoryColdChainLog();
        entry.setEquipmentName(req.equipmentName().trim());
        entry.setStorageCondition(req.storageCondition() != null ? req.storageCondition() : StorageCondition.COLD_2_8);
        entry.setMinTempC(req.minTempC());
        entry.setMaxTempC(req.maxTempC());
        entry.setRecordedTempC(req.recordedTempC());
        entry.setInRange(inRange);
        entry.setCorrectiveAction(trimToNull(req.correctiveAction()));
        entry.setRecordedBy(CurrentUser.username());
        entry.setRecordedAt(Instant.now());
        InventoryColdChainLog saved = coldChainRepository.save(entry);
        if (!inRange) {
            auditService.record(MODULE, "COLD_CHAIN_EXCURSION", "InventoryColdChainLog", saved.getId(),
                    "TEMP EXCURSION on " + entry.getEquipmentName() + ": " + entry.getRecordedTempC()
                            + "°C (limit " + entry.getMinTempC() + ".." + entry.getMaxTempC() + "°C)", null, null);
        }
        return ColdChainLogResponse.from(saved);
    }

    // --- 6. Physical Stock Audit / Cycle Count Reconciliation ---

    @Transactional(readOnly = true)
    public List<CycleCountResponse> listCycleCounts() {
        return cycleCountRepository.findTop100ByOrderByAuditDateDescIdDesc()
                .stream().map(CycleCountResponse::from).toList();
    }

    @Transactional
    public CycleCountResponse recordCycleCount(CycleCountRequest req) {
        InventoryBatch batch = batchRepository.findWithItemById(req.batchId())
                .orElseThrow(() -> ApiException.notFound("Batch", req.batchId()));
        InventoryItem item = itemService.load(batch.getItem().getId());
        InventoryBatch managed = item.getBatches().stream().filter(b -> b.getId().equals(req.batchId())).findFirst()
                .orElseThrow(() -> ApiException.notFound("Batch", req.batchId()));

        BigDecimal systemQty = managed.getRemainingQuantity();
        BigDecimal variance = req.countedQty().subtract(systemQty);
        BigDecimal uc = managed.getUnitCost() != null ? managed.getUnitCost() : BigDecimal.ZERO;
        BigDecimal varianceCost = variance.multiply(uc).setScale(2, RoundingMode.HALF_UP);

        if (variance.signum() != 0) {
            itemService.adjustBatch(managed.getId(), new AdjustBatchRequest(req.countedQty(), "Cycle count: " + req.reason().trim()));
        }

        long seq = sequenceService.nextOrCreate("INV_AUDIT:" + LocalDate.now().getYear());
        InventoryCycleCount cc = new InventoryCycleCount();
        cc.setAuditNumber("AUD-%d-%04d".formatted(LocalDate.now().getYear(), seq));
        cc.setAuditDate(LocalDate.now());
        cc.setItem(item);
        cc.setBatch(managed);
        cc.setBatchNumber(managed.getBatchNumber());
        cc.setSystemQty(systemQty);
        cc.setCountedQty(req.countedQty());
        cc.setVarianceQty(variance);
        cc.setVarianceCost(varianceCost);
        cc.setReason(req.reason().trim());
        cc.setCountedBy(CurrentUser.username());
        return CycleCountResponse.from(cycleCountRepository.save(cc));
    }

    // --- 7. Enterprise Stock Valuation & Consumption Analytics ---

    @Transactional(readOnly = true)
    public InventoryValuationReport valuationReport() {
        LocalDate today = LocalDate.now();
        int alertDays = itemService.alertDays();
        Long orgId = TenantContext.require();

        List<InventoryItem> items = itemRepository.findByActiveTrue();
        BigDecimal totalUsableVal = BigDecimal.ZERO;
        BigDecimal quarantinedVal = BigDecimal.ZERO;
        BigDecimal expiredVal = BigDecimal.ZERO;
        int quarBatches = 0, expBatches = 0, soonBatches = 0;

        Map<String, BigDecimal> valByCat = new TreeMap<>();
        Map<String, Integer> cntByCat = new TreeMap<>();
        Map<String, BigDecimal> valByDept = new TreeMap<>();
        Map<String, Integer> cntByDept = new TreeMap<>();

        for (InventoryItem item : items) {
            BigDecimal itemUsableVal = item.usableValuation(today);
            totalUsableVal = totalUsableVal.add(itemUsableVal);

            String cat = item.getCategory().name();
            valByCat.merge(cat, itemUsableVal, BigDecimal::add);
            cntByCat.merge(cat, 1, Integer::sum);

            String dept = item.getDepartment() != null ? item.getDepartment().getName() : "Central Store";
            valByDept.merge(dept, itemUsableVal, BigDecimal::add);
            cntByDept.merge(dept, 1, Integer::sum);

            for (InventoryBatch b : item.getBatches()) {
                if (!b.hasStock()) continue;
                if (b.getQcStatus() == BatchQcStatus.QUARANTINE) {
                    quarBatches++;
                    quarantinedVal = quarantinedVal.add(b.remainingValue());
                } else if (b.isExpired(today)) {
                    expBatches++;
                    expiredVal = expiredVal.add(b.remainingValue());
                } else if (b.isExpiringWithin(today, alertDays)) {
                    soonBatches++;
                }
            }
        }

        Instant ago30 = Instant.now().minus(30, ChronoUnit.DAYS);
        Instant ago7 = Instant.now().minus(7, ChronoUnit.DAYS);
        BigDecimal cons30 = txnRepository.sumCostByOrgAndTypeSince(orgId, StockTransactionType.ISSUE, ago30);
        BigDecimal waste30 = txnRepository.sumCostByOrgAndTypeSince(orgId, StockTransactionType.WASTAGE, ago30);
        long pendingReqs = requisitionRepository.countByStatus(InventoryRequisition.Status.PENDING);
        long breaches7d = coldChainRepository.countByInRangeFalseAndRecordedAtAfter(ago7);

        List<CategoryValuationRow> catRows = valByCat.entrySet().stream()
                .map(e -> new CategoryValuationRow(e.getKey(), cntByCat.get(e.getKey()), e.getValue().setScale(2, RoundingMode.HALF_UP)))
                .toList();
        List<DepartmentValuationRow> deptRows = valByDept.entrySet().stream()
                .map(e -> new DepartmentValuationRow(e.getKey(), cntByDept.get(e.getKey()), e.getValue().setScale(2, RoundingMode.HALF_UP)))
                .toList();

        return new InventoryValuationReport(
                items.size(),
                totalUsableVal.setScale(2, RoundingMode.HALF_UP),
                quarantinedVal.setScale(2, RoundingMode.HALF_UP),
                expiredVal.setScale(2, RoundingMode.HALF_UP),
                quarBatches, expBatches, soonBatches,
                pendingReqs, breaches7d,
                cons30 != null ? cons30.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                waste30 != null ? waste30.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                catRows, deptRows
        );
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
