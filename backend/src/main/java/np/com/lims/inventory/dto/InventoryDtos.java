package np.com.lims.inventory.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import np.com.lims.inventory.entity.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class InventoryDtos {

    private InventoryDtos() {
    }

    // ===== suppliers ===============================================

    public record SupplierRequest(
            @NotBlank @Size(max = 200) String name,
            @Size(max = 160) String contactPerson,
            @Size(max = 48) String phone,
            @Size(max = 160) String email,
            @Size(max = 300) String address,
            @Size(max = 40) String panNumber
    ) {}

    public record SupplierResponse(Long id, String name, String contactPerson, String phone, String email,
                                   String address, String panNumber, boolean active) {
        public static SupplierResponse from(Supplier s) {
            return new SupplierResponse(s.getId(), s.getName(), s.getContactPerson(), s.getPhone(), s.getEmail(),
                    s.getAddress(), s.getPanNumber(), s.isActive());
        }
    }

    // ===== items ==================================================

    public record ItemCreateRequest(
            @NotBlank @Size(max = 40) @Pattern(regexp = "[A-Za-z0-9._-]+") String code,
            @NotBlank @Size(max = 200) String name,
            @NotNull ItemCategory category,
            @NotBlank @Size(max = 24) String unit,
            @PositiveOrZero BigDecimal minimumStock,
            Long departmentId,
            @Size(max = 1000) String notes,
            @Size(max = 160) String manufacturer,
            @Size(max = 80) String catalogNumber,
            StorageCondition storageCondition,
            Integer openStabilityDays,
            Boolean requiresLotQc,
            @PositiveOrZero BigDecimal reorderQuantity,
            Long preferredSupplierId,
            @Size(max = 120) String analyzerName,
            @Size(max = 80) String barcode
    ) {}

    public record ItemUpdateRequest(
            @NotBlank @Size(max = 200) String name,
            @NotNull ItemCategory category,
            @NotBlank @Size(max = 24) String unit,
            @PositiveOrZero BigDecimal minimumStock,
            Long departmentId,
            @Size(max = 1000) String notes,
            @Size(max = 160) String manufacturer,
            @Size(max = 80) String catalogNumber,
            StorageCondition storageCondition,
            Integer openStabilityDays,
            Boolean requiresLotQc,
            @PositiveOrZero BigDecimal reorderQuantity,
            Long preferredSupplierId,
            @Size(max = 120) String analyzerName,
            @Size(max = 80) String barcode
    ) {}

    public record ReceiveStockRequest(
            @NotBlank @Size(max = 80) String batchNumber,
            Long supplierId,
            LocalDate receivedDate,
            LocalDate expiryDate,
            @NotNull @Positive BigDecimal quantity,
            @PositiveOrZero BigDecimal unitCost,
            @Size(max = 500) String notes,
            @Size(max = 120) String reference,
            @Size(max = 120) String storageLocation,
            @Size(max = 80) String manufacturerLot
    ) {}

    /** Kept strictly 3-arg for DentalService and DermatologyService compatibility! */
    public record IssueStockRequest(
            @NotNull @Positive BigDecimal quantity,
            @NotBlank @Size(max = 300) String reason,
            @Size(max = 120) String reference
    ) {}

    public record AdjustBatchRequest(
            @NotNull @PositiveOrZero BigDecimal newQuantity,
            @NotBlank @Size(max = 300) String reason
    ) {}

    public record DiscardBatchRequest(@NotBlank @Size(max = 300) String reason) {}

    public record VerifyLotQcRequest(
            @NotNull BatchQcStatus status,
            @Size(max = 300) String qcNotes
    ) {}

    public record OpenVialRequest(
            LocalDate openedDate,
            Integer stabilityDays
    ) {}

    public record BatchDto(
            Long id,
            String batchNumber,
            String manufacturerLot,
            String supplierName,
            LocalDate receivedDate,
            LocalDate expiryDate,
            LocalDate openedDate,
            LocalDate openVialExpiryDate,
            LocalDate effectiveExpiryDate,
            BigDecimal initialQuantity,
            BigDecimal remainingQuantity,
            BigDecimal unitCost,
            BigDecimal remainingValue,
            BatchQcStatus qcStatus,
            String qcVerifiedBy,
            Instant qcVerifiedAt,
            String qcNotes,
            String storageLocation,
            boolean expired,
            boolean expiringSoon,
            boolean usable
    ) {
        public static BatchDto from(InventoryBatch b, LocalDate today, int alertDays) {
            return new BatchDto(
                    b.getId(), b.getBatchNumber(), b.getManufacturerLot(),
                    b.getSupplier() == null ? null : b.getSupplier().getName(),
                    b.getReceivedDate(), b.getExpiryDate(),
                    b.getOpenedDate(), b.getOpenVialExpiryDate(), b.effectiveExpiryDate(),
                    b.getInitialQuantity(), b.getRemainingQuantity(),
                    b.getUnitCost(), b.remainingValue(),
                    b.getQcStatus(), b.getQcVerifiedBy(), b.getQcVerifiedAt(), b.getQcNotes(),
                    b.getStorageLocation(),
                    b.isExpired(today), b.isExpiringWithin(today, alertDays), b.isUsable(today)
            );
        }
    }

    public record TransactionDto(
            Long id,
            String type,
            BigDecimal quantity,
            BigDecimal balanceAfter,
            BigDecimal unitCost,
            BigDecimal totalCost,
            String batchNumber,
            String reason,
            String reference,
            String departmentName,
            String performedBy,
            Instant occurredAt
    ) {
        public static TransactionDto from(StockTransaction t) {
            return new TransactionDto(
                    t.getId(), t.getType().name(), t.getQuantity(), t.getBalanceAfter(),
                    t.getUnitCost(), t.getTotalCost(),
                    t.getBatch() == null ? null : t.getBatch().getBatchNumber(),
                    t.getReason(), t.getReference(), t.getDepartmentName(),
                    t.getPerformedBy(), t.getOccurredAt()
            );
        }
    }

    public record ItemListItem(
            Long id,
            String code,
            String name,
            String manufacturer,
            String catalogNumber,
            ItemCategory category,
            String unit,
            StorageCondition storageCondition,
            Integer openStabilityDays,
            boolean requiresLotQc,
            BigDecimal quantityOnHand,
            BigDecimal quarantinedQuantity,
            BigDecimal expiredQuantity,
            BigDecimal minimumStock,
            BigDecimal reorderQuantity,
            BigDecimal stockValuation,
            BigDecimal latestUnitCost,
            String departmentName,
            String preferredSupplierName,
            String analyzerName,
            StockStatus status,
            boolean active
    ) {
        public static ItemListItem from(InventoryItem i, LocalDate today, int alertDays) {
            return new ItemListItem(
                    i.getId(), i.getCode(), i.getName(), i.getManufacturer(), i.getCatalogNumber(),
                    i.getCategory(), i.getUnit(), i.getStorageCondition(), i.getOpenStabilityDays(), i.isRequiresLotQc(),
                    i.usableQuantity(today), i.quarantinedQuantity(), i.expiredQuantity(today),
                    i.getMinimumStock(), i.getReorderQuantity(),
                    i.usableValuation(today), i.latestUnitCost(),
                    i.getDepartment() == null ? null : i.getDepartment().getName(),
                    i.getPreferredSupplier() == null ? null : i.getPreferredSupplier().getName(),
                    i.getAnalyzerName(),
                    i.status(today, alertDays), i.isActive()
            );
        }
    }

    public record ItemDetail(
            Long id,
            String code,
            String name,
            String manufacturer,
            String catalogNumber,
            ItemCategory category,
            String unit,
            StorageCondition storageCondition,
            Integer openStabilityDays,
            boolean requiresLotQc,
            BigDecimal quantityOnHand,
            BigDecimal quarantinedQuantity,
            BigDecimal expiredQuantity,
            BigDecimal minimumStock,
            BigDecimal reorderQuantity,
            BigDecimal stockValuation,
            BigDecimal latestUnitCost,
            Long departmentId,
            String departmentName,
            Long preferredSupplierId,
            String preferredSupplierName,
            String analyzerName,
            String barcode,
            String notes,
            StockStatus status,
            boolean active,
            List<BatchDto> batches
    ) {
        public static ItemDetail from(InventoryItem i, LocalDate today, int alertDays) {
            return new ItemDetail(
                    i.getId(), i.getCode(), i.getName(), i.getManufacturer(), i.getCatalogNumber(),
                    i.getCategory(), i.getUnit(), i.getStorageCondition(), i.getOpenStabilityDays(), i.isRequiresLotQc(),
                    i.usableQuantity(today), i.quarantinedQuantity(), i.expiredQuantity(today),
                    i.getMinimumStock(), i.getReorderQuantity(),
                    i.usableValuation(today), i.latestUnitCost(),
                    i.getDepartment() == null ? null : i.getDepartment().getId(),
                    i.getDepartment() == null ? null : i.getDepartment().getName(),
                    i.getPreferredSupplier() == null ? null : i.getPreferredSupplier().getId(),
                    i.getPreferredSupplier() == null ? null : i.getPreferredSupplier().getName(),
                    i.getAnalyzerName(), i.getBarcode(),
                    i.getNotes(), i.status(today, alertDays), i.isActive(),
                    i.getBatches().stream()
                            .sorted((a, b) -> {
                                LocalDate ea = a.effectiveExpiryDate();
                                LocalDate eb = b.effectiveExpiryDate();
                                if (ea == null) return eb == null ? 0 : 1;
                                if (eb == null) return -1;
                                return ea.compareTo(eb);
                            })
                            .map(b -> BatchDto.from(b, today, alertDays)).toList()
            );
        }
    }

    public record InventorySummary(Map<String, Long> statusCounts, List<ItemListItem> alerts) {}

    // ===== Enterprise ISO 15189: Lot Queue, BOM, CPT, Requisitions, Cold Chain, Cycle Count, Valuation ====

    public record LotQueueRow(
            Long batchId,
            Long itemId,
            String itemCode,
            String itemName,
            String unit,
            StorageCondition storageCondition,
            String batchNumber,
            String supplierName,
            LocalDate receivedDate,
            LocalDate expiryDate,
            LocalDate openedDate,
            LocalDate openVialExpiryDate,
            LocalDate effectiveExpiryDate,
            BigDecimal remainingQuantity,
            BigDecimal remainingValue,
            BatchQcStatus qcStatus,
            String storageLocation,
            boolean expired,
            boolean expiringSoon
    ) {}

    /** A recipe line a verified result could not fully take off the shelf. */
    public record ConsumptionShortfallRow(Long id, String accessionNumber, String testCode,
                                          String itemCode, String itemName, String unit,
                                          BigDecimal requested, BigDecimal issued, BigDecimal shortfall,
                                          String status, String departmentName, Instant consumedAt) {
    }

    public record BomImportRowError(int rowNumber, String testCode, String itemCode, String message) {
    }

    /** Dry-run and commit share this shape so the preview and the result read identically. */
    /**
     * @param rowsSkipped worksheet rows carrying a test but no reagent — tests the lab chose not
     *                    to map. Reported so the preview can say so plainly instead of staying
     *                    silent about most of the file.
     */
    public record BomImportResult(boolean dryRun, int rowsRead, int rowsSkipped, List<String> created,
                                  List<String> updated, List<String> unchanged,
                                  List<BomImportRowError> errors) {
    }

    public record TestBomUpsertRequest(
            @NotNull Long labTestId,
            @NotNull Long inventoryItemId,
            @NotNull @DecimalMin("0.0001") BigDecimal quantityPerTest,
            boolean autoDeductOnVerify,
            @Size(max = 300) String notes
    ) {}

    public record TestBomResponse(
            Long id,
            Long labTestId,
            String testCode,
            String testName,
            BigDecimal testPrice,
            Long inventoryItemId,
            String itemCode,
            String itemName,
            String unit,
            BigDecimal quantityPerTest,
            BigDecimal latestUnitCost,
            BigDecimal estimatedLineCost,
            boolean autoDeductOnVerify,
            String notes
    ) {}

    public record CostPerTestRow(
            Long labTestId,
            String testCode,
            String testName,
            String departmentName,
            BigDecimal testPrice,
            int reagentCount,
            BigDecimal reagentCostPerTest,
            BigDecimal grossMargin,
            BigDecimal marginPercent
    ) {}

    public record RequisitionCreateRequest(
            Long departmentId,
            Long branchId,
            @NotNull Long inventoryItemId,
            @NotNull @Positive BigDecimal requestedQty,
            InventoryRequisition.Priority priority,
            @Size(max = 300) String purpose
    ) {}

    public record RequisitionActionRequest(
            BigDecimal issueQty,
            @Size(max = 300) String reviewNote
    ) {}

    public record RequisitionResponse(
            Long id,
            String reqNumber,
            Long departmentId,
            String departmentName,
            Long branchId,
            String branchName,
            Long inventoryItemId,
            String itemCode,
            String itemName,
            String unit,
            BigDecimal requestedQty,
            BigDecimal issuedQty,
            InventoryRequisition.Status status,
            InventoryRequisition.Priority priority,
            String purpose,
            String requestedBy,
            String reviewedBy,
            Instant reviewedAt,
            String issuedBy,
            Instant issuedAt,
            String reviewNote,
            Instant createdAt
    ) {
        public static RequisitionResponse from(InventoryRequisition r) {
            return new RequisitionResponse(
                    r.getId(), r.getReqNumber(),
                    r.getDepartment() == null ? null : r.getDepartment().getId(),
                    r.getDepartment() == null ? null : r.getDepartment().getName(),
                    r.getBranch() == null ? null : r.getBranch().getId(),
                    r.getBranch() == null ? null : r.getBranch().getName(),
                    r.getItem().getId(), r.getItem().getCode(), r.getItem().getName(), r.getItem().getUnit(),
                    r.getRequestedQty(), r.getIssuedQty(), r.getStatus(), r.getPriority(), r.getPurpose(),
                    r.getRequestedBy(), r.getReviewedBy(), r.getReviewedAt(),
                    r.getIssuedBy(), r.getIssuedAt(), r.getReviewNote(), r.getCreatedAt()
            );
        }
    }

    public record ColdChainCreateRequest(
            @NotBlank @Size(max = 120) String equipmentName,
            StorageCondition storageCondition,
            @NotNull BigDecimal minTempC,
            @NotNull BigDecimal maxTempC,
            @NotNull BigDecimal recordedTempC,
            @Size(max = 400) String correctiveAction
    ) {}

    public record ColdChainLogResponse(
            Long id,
            String equipmentName,
            StorageCondition storageCondition,
            BigDecimal minTempC,
            BigDecimal maxTempC,
            BigDecimal recordedTempC,
            boolean inRange,
            String correctiveAction,
            String recordedBy,
            Instant recordedAt
    ) {
        public static ColdChainLogResponse from(InventoryColdChainLog c) {
            return new ColdChainLogResponse(
                    c.getId(), c.getEquipmentName(), c.getStorageCondition(),
                    c.getMinTempC(), c.getMaxTempC(), c.getRecordedTempC(),
                    c.isInRange(), c.getCorrectiveAction(), c.getRecordedBy(), c.getRecordedAt()
            );
        }
    }

    public record CycleCountRequest(
            @NotNull Long batchId,
            @NotNull @PositiveOrZero BigDecimal countedQty,
            @NotBlank @Size(max = 300) String reason
    ) {}

    public record CycleCountResponse(
            Long id,
            String auditNumber,
            LocalDate auditDate,
            Long itemId,
            String itemCode,
            String itemName,
            String unit,
            Long batchId,
            String batchNumber,
            BigDecimal systemQty,
            BigDecimal countedQty,
            BigDecimal varianceQty,
            BigDecimal varianceCost,
            String reason,
            String countedBy
    ) {
        public static CycleCountResponse from(InventoryCycleCount c) {
            return new CycleCountResponse(
                    c.getId(), c.getAuditNumber(), c.getAuditDate(),
                    c.getItem().getId(), c.getItem().getCode(), c.getItem().getName(), c.getItem().getUnit(),
                    c.getBatch().getId(), c.getBatchNumber(),
                    c.getSystemQty(), c.getCountedQty(), c.getVarianceQty(), c.getVarianceCost(),
                    c.getReason(), c.getCountedBy()
            );
        }
    }

    public record CategoryValuationRow(String category, int itemCount, BigDecimal usableValue) {}
    public record DepartmentValuationRow(String departmentName, int itemCount, BigDecimal usableValue) {}

    public record InventoryValuationReport(
            int totalActiveItems,
            BigDecimal totalUsableValue,
            BigDecimal quarantinedValue,
            BigDecimal expiredAtRiskValue,
            int quarantinedBatchCount,
            int expiredBatchCount,
            int expiringSoonBatchCount,
            long pendingRequisitionCount,
            long coldChainBreaches7d,
            BigDecimal consumptionCost30d,
            BigDecimal wastageCost30d,
            List<CategoryValuationRow> byCategory,
            List<DepartmentValuationRow> byDepartment
    ) {}

    // ===== purchase orders =======================================

    public record PoLineRequest(
            @NotNull Long itemId,
            @NotNull @Positive BigDecimal quantity,
            @PositiveOrZero BigDecimal estimatedUnitCost
    ) {}

    public record PoUpsertRequest(
            @NotNull Long supplierId,
            LocalDate expectedDate,
            @Size(max = 1000) String notes,
            @NotEmpty @Valid List<PoLineRequest> lines,
            @PositiveOrZero BigDecimal vatRate
    ) {}

    public record PoReceiveLine(
            @NotNull Long poItemId,
            @NotBlank @Size(max = 80) String batchNumber,
            LocalDate expiryDate,
            @NotNull @Positive BigDecimal quantity,
            @PositiveOrZero BigDecimal unitCost,
            @Size(max = 120) String storageLocation,
            @Size(max = 80) String manufacturerLot
    ) {}

    public record PoReceiveRequest(
            @NotEmpty @Valid List<PoReceiveLine> lines,
            @Size(max = 80) String supplierInvoiceNo,
            @PositiveOrZero BigDecimal vatRate
    ) {}

    public record PoCancelRequest(@NotBlank @Size(max = 500) String reason) {}

    public record AutoPoRequest(Long fallbackSupplierId) {}

    public record PoLineDto(Long id, Long itemId, String itemCode, String itemName, String unit,
                            BigDecimal quantityOrdered, BigDecimal quantityReceived, BigDecimal estimatedUnitCost) {
        static PoLineDto from(PurchaseOrderItem i) {
            return new PoLineDto(i.getId(), i.getItem().getId(), i.getItemCode(), i.getItemName(), i.getUnit(),
                    i.getQuantityOrdered(), i.getQuantityReceived(), i.getEstimatedUnitCost());
        }
    }

    public record PoListItem(
            Long id,
            String poNumber,
            Long supplierId,
            String supplierName,
            PurchaseOrderStatus status,
            int lineCount,
            BigDecimal grandTotal,
            String grnNumber,
            LocalDate expectedDate,
            Instant createdAt
    ) {
        public static PoListItem from(PurchaseOrder p) {
            return new PoListItem(
                    p.getId(), p.getPoNumber(), p.getSupplier().getId(), p.getSupplier().getName(),
                    p.getStatus(), p.getItems().size(), p.getGrandTotal(), p.getGrnNumber(),
                    p.getExpectedDate(), p.getCreatedAt()
            );
        }
    }

    public record PoDetail(
            Long id,
            String poNumber,
            Long supplierId,
            String supplierName,
            String supplierPan,
            String supplierAddress,
            String supplierPhone,
            PurchaseOrderStatus status,
            LocalDate expectedDate,
            BigDecimal vatRate,
            BigDecimal subtotalAmount,
            BigDecimal vatAmount,
            BigDecimal grandTotal,
            String supplierInvoiceNo,
            String grnNumber,
            Long journalEntryId,
            String notes,
            String cancelReason,
            Instant submittedAt,
            String submittedBy,
            Instant receivedAt,
            String receivedBy,
            List<PoLineDto> lines
    ) {
        public static PoDetail from(PurchaseOrder p) {
            return new PoDetail(
                    p.getId(), p.getPoNumber(), p.getSupplier().getId(), p.getSupplier().getName(),
                    p.getSupplier().getPanNumber(), p.getSupplier().getAddress(), p.getSupplier().getPhone(),
                    p.getStatus(), p.getExpectedDate(),
                    p.getVatRate(), p.getSubtotalAmount(), p.getVatAmount(), p.getGrandTotal(),
                    p.getSupplierInvoiceNo(), p.getGrnNumber(), p.getJournalEntryId(),
                    p.getNotes(), p.getCancelReason(),
                    p.getSubmittedAt(), p.getSubmittedBy(), p.getReceivedAt(), p.getReceivedBy(),
                    p.getItems().stream().map(PoLineDto::from).toList()
            );
        }
    }

    // ---- supplier ledger ---------------------------------------------------------------------

    public record SupplierLedgerRow(
            Long id, String entryType, java.time.LocalDate entryDate, BigDecimal amount,
            BigDecimal runningBalance, String referenceNo, String description, String postedBy) {

        public static SupplierLedgerRow from(np.com.lims.inventory.entity.SupplierLedgerEntry e) {
            return new SupplierLedgerRow(e.getId(), e.getEntryType(), e.getEntryDate(), e.getAmount(),
                    e.getRunningBalance(), e.getReferenceNo(), e.getDescription(), e.getPostedBy());
        }
    }

    /**
     * @param openingBalance what was owed before the first row in this window, so a dated
     *                       statement adds up without the reader going back for earlier pages.
     */
    public record SupplierStatementResponse(
            Long supplierId, String supplierName, java.time.LocalDate fromDate, java.time.LocalDate toDate,
            BigDecimal openingBalance, BigDecimal totalBilled, BigDecimal totalPaid,
            BigDecimal closingBalance, List<SupplierLedgerRow> entries) {}

    public record SupplierPaymentRequest(
            @NotNull @DecimalMin(value = "0.01", message = "A payment must be greater than zero") BigDecimal amount,
            java.time.LocalDate paidOn,
            @Size(max = 120) String referenceNo,
            @Size(max = 500) String description) {}

    public record SupplierOpeningBalanceRequest(
            @NotNull @DecimalMin(value = "0.01", message = "An opening balance must be greater than zero") BigDecimal amount,
            java.time.LocalDate asOf,
            @Size(max = 500) String note) {}

    // ---- goods receipt: receive a supplier bill with several items in one go ------------------

    /**
     * @param unitCost      list/invoice unit rate before discount; zero is allowed for bonus items.
     * @param discountType  optional per-line discount mode: {@code PERCENT} or {@code FLAT}.
     * @param discountValue optional per-line discount (% or flat NPR on the line gross amount).
     * @param vatRate       optional per-line VAT % (e.g. 0 or 13); when null, falls back to the bill-level vatRate.
     */
    public record GoodsReceiptLineRequest(
            @NotNull Long itemId,
            @NotBlank @Size(max = 80) String batchNumber,
            LocalDate expiryDate,
            @NotNull @Positive BigDecimal quantity,
            @NotNull @PositiveOrZero BigDecimal unitCost,
            @Size(max = 120) String storageLocation,
            @Size(max = 80) String manufacturerLot,
            @Size(max = 16) String discountType,
            @PositiveOrZero BigDecimal discountValue,
            @PositiveOrZero BigDecimal vatRate
    ) {
        public GoodsReceiptLineRequest(Long itemId, String batchNumber, LocalDate expiryDate,
                                       BigDecimal quantity, BigDecimal unitCost,
                                       String storageLocation, String manufacturerLot) {
            this(itemId, batchNumber, expiryDate, quantity, unitCost, storageLocation, manufacturerLot,
                    null, null, null);
        }
    }

    /**
     * @param vatRate      default VAT percent for lines that omit an explicit line vatRate.
     * @param receivedDate when the goods actually arrived; null defaults to today.
     */
    public record GoodsReceiptRequest(
            @NotNull Long supplierId,
            @NotBlank @Size(max = 120) String supplierInvoiceNo,
            @NotNull LocalDate invoiceDate,
            LocalDate receivedDate,
            @PositiveOrZero BigDecimal vatRate,
            @Size(max = 500) String notes,
            @NotEmpty List<GoodsReceiptLineRequest> lines
    ) {}

    public record GoodsReceiptLineRow(
            Long itemId, String itemCode, String itemName, String batchNumber,
            LocalDate expiryDate, BigDecimal quantity, String unit, BigDecimal unitCost,
            String discountType, BigDecimal discountValue, BigDecimal discountAmount,
            BigDecimal vatRate, BigDecimal vatAmount, BigDecimal lineTotal) {}

    public record GoodsReceiptResponse(
            Long id, String grnNumber, Long supplierId, String supplierName, String supplierInvoiceNo,
            LocalDate invoiceDate, LocalDate receivedDate, BigDecimal vatRate,
            BigDecimal subtotalAmount, BigDecimal discountAmount, BigDecimal vatAmount, BigDecimal grandTotal,
            String notes, List<GoodsReceiptLineRow> lines) {}

    public record GoodsReceiptListRow(
            Long id, String grnNumber, String supplierName, String supplierInvoiceNo,
            LocalDate receivedDate, BigDecimal grandTotal, int itemCount) {}
}
