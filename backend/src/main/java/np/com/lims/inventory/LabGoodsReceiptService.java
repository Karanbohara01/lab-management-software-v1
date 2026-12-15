package np.com.lims.inventory;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptLineRequest;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptLineRow;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptListRow;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptRequest;
import np.com.lims.inventory.dto.InventoryDtos.GoodsReceiptResponse;
import np.com.lims.inventory.entity.InventoryItem;
import np.com.lims.inventory.entity.LabGoodsReceipt;
import np.com.lims.inventory.entity.StockTransaction;
import np.com.lims.inventory.entity.Supplier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Receiving a supplier's bill as a whole: several items, one invoice number, one posting.
 *
 * <p>Before this, a lab item could only be received one at a time from its own detail screen —
 * nothing matched the delivery note on the client's counter, which routinely lists half a dozen
 * reagents against one invoice. Pharmacy already had exactly this shape ({@code
 * PharmacyPurchaseService.createPurchase}); this mirrors it for the lab side, minus the retail
 * concerns (packs, per-line VAT, free goods) that reagents and kits do not have.
 *
 * <p>One bill produces one supplier-ledger entry and one journal entry for its grand total, not
 * one of each per item — which is what "the supplier ledger should be updated accordingly" means
 * here: a six-item delivery against one invoice is one charge, because that is what the supplier
 * actually billed.
 */
@Service
public class LabGoodsReceiptService {

    private static final String MODULE = "INVENTORY";
    private static final String REF_TYPE = "LAB_GOODS_RECEIPT";

    private final LabGoodsReceiptRepository receiptRepository;
    private final SupplierService supplierService;
    private final InventoryItemService itemService;
    private final StockTransactionRepository txnRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AccountingBridgeService accountingBridgeService;
    private final SupplierLedgerService supplierLedgerService;

    public LabGoodsReceiptService(LabGoodsReceiptRepository receiptRepository,
                                  SupplierService supplierService,
                                  InventoryItemService itemService,
                                  StockTransactionRepository txnRepository,
                                  SequenceService sequenceService,
                                  AuditService auditService,
                                  AccountingBridgeService accountingBridgeService,
                                  SupplierLedgerService supplierLedgerService) {
        this.receiptRepository = receiptRepository;
        this.supplierService = supplierService;
        this.itemService = itemService;
        this.txnRepository = txnRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.accountingBridgeService = accountingBridgeService;
        this.supplierLedgerService = supplierLedgerService;
    }

    @Transactional
    public GoodsReceiptResponse receive(GoodsReceiptRequest request) {
        Supplier supplier = supplierService.require(request.supplierId());
        String invoiceNo = request.supplierInvoiceNo().trim();

        // The real defence against a double-submitted form: receiptRepository.save below also
        // enforces this at the database (V154's unique key), but checking first gives a message
        // that says what happened rather than a raw constraint violation.
        if (receiptRepository.existsBySupplierIdAndSupplierInvoiceNo(supplier.getId(), invoiceNo)) {
            throw ApiException.conflict("Invoice " + invoiceNo + " from " + supplier.getName()
                    + " has already been received. If this is genuinely a second delivery against the"
                    + " same paper invoice, enter it with a distinguishing suffix (e.g. \"" + invoiceNo + "-2\").");
        }

        LocalDate receivedDate = request.receivedDate() != null ? request.receivedDate() : LocalDate.now();
        BigDecimal vatRate = request.vatRate() != null ? request.vatRate() : BigDecimal.ZERO;

        LabGoodsReceipt receipt = new LabGoodsReceipt();
        receipt.setGrnNumber(nextGrnNumber());
        receipt.setSupplier(supplier);
        receipt.setSupplierInvoiceNo(invoiceNo);
        receipt.setInvoiceDate(request.invoiceDate());
        receipt.setReceivedDate(receivedDate);
        receipt.setVatRate(vatRate);
        receipt.setNotes(trimToNull(request.notes()));
        // Saved before the loop so its id exists to tag onto each stock transaction below.
        receipt = receiptRepository.save(receipt);

        BigDecimal subtotal = BigDecimal.ZERO;
        List<GoodsReceiptLineRow> lineRows = new ArrayList<>();
        for (GoodsReceiptLineRequest line : request.lines()) {
            InventoryItem item = itemService.load(line.itemId());
            BigDecimal lineTotal = line.quantity().multiply(line.unitCost()).setScale(2, RoundingMode.HALF_UP);
            subtotal = subtotal.add(lineTotal);

            itemService.receiveIntoItem(item, line.batchNumber().trim(), supplier, line.expiryDate(),
                    line.quantity(), line.unitCost(), receipt.getGrnNumber(),
                    trimToNull(line.storageLocation()), trimToNull(line.manufacturerLot()),
                    REF_TYPE, receipt.getId());

            lineRows.add(new GoodsReceiptLineRow(item.getId(), item.getCode(), item.getName(),
                    line.batchNumber().trim(), line.expiryDate(), line.quantity(), item.getUnit(),
                    line.unitCost(), lineTotal));
        }

        subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
        BigDecimal vatAmount = subtotal.multiply(vatRate)
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal grandTotal = subtotal.add(vatAmount);

        receipt.setSubtotalAmount(subtotal);
        receipt.setVatAmount(vatAmount);
        receipt.setGrandTotal(grandTotal);

        if (grandTotal.signum() > 0) {
            Long jeId = accountingBridgeService.onLabGoodsReceipt(receipt.getId(), receipt.getGrnNumber(),
                    invoiceNo, supplier.getName(), subtotal, vatAmount, grandTotal);
            receipt.setJournalEntryId(jeId);

            int n = request.lines().size();
            supplierLedgerService.recordBill(supplier, grandTotal, receivedDate, REF_TYPE, receipt.getId(),
                    receipt.getGrnNumber(),
                    "Goods received: " + receipt.getGrnNumber() + " (invoice " + invoiceNo + ", "
                            + n + (n == 1 ? " item" : " items") + ")");
        }

        auditService.record(MODULE, "GOODS_RECEIPT", "LabGoodsReceipt", receipt.getId(),
                "Received " + request.lines().size() + " item(s) from " + supplier.getName()
                        + " against invoice " + invoiceNo + " (" + receipt.getGrnNumber() + "), total " + grandTotal,
                null, null);

        return toResponse(receipt, lineRows);
    }

    @Transactional(readOnly = true)
    public GoodsReceiptResponse get(Long id) {
        LabGoodsReceipt receipt = require(id);
        List<GoodsReceiptLineRow> lines = txnRepository
                .findByReferenceTypeAndReferenceIdOrderByIdAsc(REF_TYPE, id).stream()
                .map(this::toLineRow)
                .toList();
        return toResponse(receipt, lines);
    }

    @Transactional(readOnly = true)
    public Page<GoodsReceiptListRow> search(Long supplierId, Pageable pageable) {
        return receiptRepository.search(supplierId, pageable).map(r -> new GoodsReceiptListRow(
                r.getId(), r.getGrnNumber(), r.getSupplier().getName(), r.getSupplierInvoiceNo(),
                r.getReceivedDate(), r.getGrandTotal(),
                txnRepository.findByReferenceTypeAndReferenceIdOrderByIdAsc(REF_TYPE, r.getId()).size()));
    }

    // ---- internals ---------------------------------------------------------------------------

    private String nextGrnNumber() {
        // Shared with PurchaseOrderService.receive, so both ways of receiving lab stock number
        // their GRNs from one sequence rather than two series that could collide.
        long seq = sequenceService.nextOrCreate("LAB_GRN:" + LocalDate.now().getYear());
        return "GRN-%d-%04d".formatted(LocalDate.now().getYear(), seq);
    }

    private GoodsReceiptLineRow toLineRow(StockTransaction txn) {
        BigDecimal quantity = txn.getQuantity().abs();
        BigDecimal unitCost = txn.getUnitCost() != null ? txn.getUnitCost() : BigDecimal.ZERO;
        return new GoodsReceiptLineRow(
                txn.getItem().getId(), txn.getItem().getCode(), txn.getItem().getName(),
                txn.getBatch() != null ? txn.getBatch().getBatchNumber() : null,
                txn.getBatch() != null ? txn.getBatch().getExpiryDate() : null,
                quantity, txn.getItem().getUnit(), unitCost,
                quantity.multiply(unitCost).setScale(2, RoundingMode.HALF_UP));
    }

    private GoodsReceiptResponse toResponse(LabGoodsReceipt r, List<GoodsReceiptLineRow> lines) {
        return new GoodsReceiptResponse(r.getId(), r.getGrnNumber(), r.getSupplier().getId(),
                r.getSupplier().getName(), r.getSupplierInvoiceNo(), r.getInvoiceDate(), r.getReceivedDate(),
                r.getVatRate(), r.getSubtotalAmount(), r.getVatAmount(), r.getGrandTotal(), r.getNotes(), lines);
    }

    private LabGoodsReceipt require(Long id) {
        return TenantGuard.owned(receiptRepository.findById(id), LabGoodsReceipt::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Goods receipt", id));
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
