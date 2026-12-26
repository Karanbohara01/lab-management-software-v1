package np.com.lims.pharmacy.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreatePurchaseRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.PayPurchaseRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.PurchaseItemRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.PurchaseSummaryDto;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.entity.PharmacyPurchase;
import np.com.lims.pharmacy.entity.PharmacyPurchaseItem;
import np.com.lims.pharmacy.entity.PharmacyWholesaler;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import np.com.lims.pharmacy.repository.PharmacyPurchaseRepository;
import np.com.lims.pharmacy.repository.PharmacyWholesalerRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
public class PharmacyPurchaseService {

    private static final String MODULE = "PHARMACY";

    /**
     * Per-organization goods-received-note counter. Named distinctly from {@code PHARM_PO}
     * (purchase orders raised in {@link PharmacyReorderService}) because a GRN is the receipt of
     * stock against a supplier invoice, not the order for it — the two are different documents
     * with different legal weight for the IRD purchase register.
     */
    private static final String GRN_SEQUENCE = "PHARM_PURCHASE";
    private static final String GRN_PREFIX = "PGRN";

    private final PharmacyPurchaseRepository purchaseRepository;
    private final PharmacyWholesalerRepository wholesalerRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock clock;
    private final AccountingBridgeService accountingBridgeService;

    public PharmacyPurchaseService(PharmacyPurchaseRepository purchaseRepository,
                                   PharmacyWholesalerRepository wholesalerRepository,
                                   PharmacyItemRepository itemRepository,
                                   PharmacyBatchRepository batchRepository,
                                   SequenceService sequenceService,
                                   AuditService auditService,
                                   AppClock clock,
                                   @org.springframework.beans.factory.annotation.Autowired(required = false)
                                   AccountingBridgeService accountingBridgeService) {
        this.purchaseRepository = purchaseRepository;
        this.wholesalerRepository = wholesalerRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.clock = clock;
        this.accountingBridgeService = accountingBridgeService;
    }

    @Transactional(readOnly = true)
    public Page<PurchaseSummaryDto> list(Pageable pageable) {
        return purchaseRepository.findAllByOrderByReceivedDateDesc(pageable)
                .map(this::toSummary);
    }

    /**
     * Records a goods receipt (GRN) against a wholesaler invoice and opens one stock batch per
     * line. Runs in one transaction so the GRN number, the batches and the purchase rows commit or
     * roll back together — {@link SequenceService} is MANDATORY-propagation for exactly that reason.
     */
    @Transactional
    public PurchaseSummaryDto createPurchase(CreatePurchaseRequest req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("Purchase must have at least one line item");
        }
        // The purchase and every batch it opens stamp organization_id from the tenant context on
        // persist; insist on a tenant up front so stock can never be filed under a default org.
        TenantContext.require();

        PharmacyWholesaler wholesaler = TenantGuard.owned(
                        wholesalerRepository.findById(req.wholesalerId()), PharmacyWholesaler::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Wholesaler", req.wholesalerId()));

        PharmacyPurchase p = new PharmacyPurchase();
        // Gap-free per-organization counter (row-locked) — a random suffix collided across
        // concurrent receipts and across clinics, and gave the purchase register no order.
        p.setPurchaseNumber(sequenceService.nextFormatted(GRN_SEQUENCE, GRN_PREFIX, 6));
        p.setWholesaler(wholesaler);
        p.setWholesalerInvoiceNo(req.wholesalerInvoiceNo());
        p.setInvoiceDate(req.invoiceDate());
        p.setReceivedDate(req.receivedDate() != null ? req.receivedDate() : clock.today());

        BigDecimal carrierCharges = req.carrierCharges() != null ? req.carrierCharges() : BigDecimal.ZERO;
        BigDecimal otherCharges = req.otherCharges() != null ? req.otherCharges() : BigDecimal.ZERO;
        p.setCarrierCharges(carrierCharges);
        p.setOtherCharges(otherCharges);
        p.setNotes(req.notes());

        BigDecimal totalSubtotal = BigDecimal.ZERO;
        BigDecimal totalDiscount = BigDecimal.ZERO;
        BigDecimal totalTaxable = BigDecimal.ZERO;
        BigDecimal totalNonTaxable = BigDecimal.ZERO;
        BigDecimal totalVat = BigDecimal.ZERO;

        // First pass: compute total gross for proportional freight/carrier allocation
        BigDecimal totalGross = BigDecimal.ZERO;
        for (PurchaseItemRequest itemReq : req.items()) {
            BigDecimal lineGross = itemReq.purchaseRatePerPack().multiply(BigDecimal.valueOf(itemReq.billedPackQty()));
            totalGross = totalGross.add(lineGross);
        }

        for (PurchaseItemRequest itemReq : req.items()) {
            PharmacyItem item = TenantGuard.owned(
                            itemRepository.findById(itemReq.itemId()), PharmacyItem::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Medicine", itemReq.itemId()));

            int billedPacks = itemReq.billedPackQty();
            int freePacks = itemReq.freePackQty() != null ? itemReq.freePackQty() : 0;
            int totalPacks = billedPacks + freePacks;
            int packSize = itemReq.packSize() != null && itemReq.packSize() > 0 ? itemReq.packSize() : item.getPackSize();
            int totalUnitsReceived = totalPacks * packSize;

            BigDecimal rate = itemReq.purchaseRatePerPack();
            BigDecimal lineGross = rate.multiply(BigDecimal.valueOf(billedPacks));
            totalSubtotal = totalSubtotal.add(lineGross);

            BigDecimal discPct = itemReq.discountPercentage() != null ? itemReq.discountPercentage() : BigDecimal.ZERO;
            BigDecimal lineDisc = lineGross.multiply(discPct).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            totalDiscount = totalDiscount.add(lineDisc);

            BigDecimal lineAfterDisc = lineGross.subtract(lineDisc);

            boolean isVat = itemReq.isVatApplicable() != null ? itemReq.isVatApplicable() : item.getIsVatApplicable();
            BigDecimal vatPct = isVat
                    ? (itemReq.vatPercentage() != null ? itemReq.vatPercentage() : item.getVatPercentage())
                    : BigDecimal.ZERO;

            BigDecimal lineVat = BigDecimal.ZERO;
            if (isVat && vatPct.compareTo(BigDecimal.ZERO) > 0) {
                totalTaxable = totalTaxable.add(lineAfterDisc);
                lineVat = lineAfterDisc.multiply(vatPct).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                totalVat = totalVat.add(lineVat);
            } else {
                totalNonTaxable = totalNonTaxable.add(lineAfterDisc);
            }

            BigDecimal lineTotal = lineAfterDisc.add(lineVat);

            // Calculate landed/effective unit cost accounting for carrier charges and free bonus packs
            BigDecimal allocatedCharges = BigDecimal.ZERO;
            if (totalGross.compareTo(BigDecimal.ZERO) > 0 && carrierCharges.add(otherCharges).compareTo(BigDecimal.ZERO) > 0) {
                allocatedCharges = (carrierCharges.add(otherCharges))
                        .multiply(lineGross)
                        .divide(totalGross, 4, RoundingMode.HALF_UP);
            }

            BigDecimal effectiveUnitCost = totalUnitsReceived > 0
                    ? lineAfterDisc.add(allocatedCharges).divide(BigDecimal.valueOf(totalUnitsReceived), 4, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;

            // Create/Record Batch in Inventory
            PharmacyBatch batch = new PharmacyBatch();
            batch.setItem(item);
            batch.setWholesaler(wholesaler);
            batch.setBatchNumber(itemReq.batchNumber().trim().toUpperCase());
            batch.setMfgDate(itemReq.mfgDate());
            batch.setExpiryDate(itemReq.expiryDate());
            batch.setPackSize(packSize);
            batch.setInitialUnits(totalUnitsReceived);
            batch.setRemainingUnits(totalUnitsReceived);
            batch.setPurchaseRatePerPack(rate);
            batch.setEffectiveCostPerUnit(effectiveUnitCost);
            batch.setMrpPerPack(itemReq.mrpPerPack());
            batch.setUnitMrp(itemReq.mrpPerPack().divide(BigDecimal.valueOf(packSize), 2, RoundingMode.HALF_UP));
            batch.setWholesaleRatePerPack(itemReq.wholesaleRatePerPack());
            batch.setRackLocation(item.getRackLocation());
            PharmacyBatch savedBatch = batchRepository.save(batch);

            // Create Purchase Line Item
            PharmacyPurchaseItem pi = new PharmacyPurchaseItem();
            pi.setItem(item);
            pi.setBatch(savedBatch);
            pi.setBatchNumber(itemReq.batchNumber());
            pi.setMfgDate(itemReq.mfgDate());
            pi.setExpiryDate(itemReq.expiryDate());
            pi.setPackSize(packSize);
            pi.setBilledPackQty(billedPacks);
            pi.setFreePackQty(freePacks);
            pi.setPurchaseRatePerPack(rate);
            pi.setDiscountPercentage(discPct);
            pi.setDiscountAmount(lineDisc);
            pi.setIsVatApplicable(isVat);
            pi.setVatPercentage(vatPct);
            pi.setVatAmount(lineVat);
            pi.setMrpPerPack(itemReq.mrpPerPack());
            pi.setWholesaleRatePerPack(itemReq.wholesaleRatePerPack());
            pi.setLineTotal(lineTotal);
            pi.setEffectiveUnitCost(effectiveUnitCost);

            p.addItem(pi);
        }

        p.setSubtotal(totalSubtotal);
        p.setDiscountAmount(totalDiscount);
        p.setTaxableAmount(totalTaxable);
        p.setNonTaxableAmount(totalNonTaxable);
        p.setVatAmount(totalVat);

        BigDecimal netTotal = totalSubtotal.subtract(totalDiscount)
                .add(totalVat)
                .add(carrierCharges)
                .add(otherCharges);
        p.setNetTotal(netTotal);
        p.setPaymentStatus("UNPAID");

        PharmacyPurchase saved = purchaseRepository.save(p);
        if (accountingBridgeService != null) accountingBridgeService.onPharmacyPurchaseReceived(saved);
        PurchaseSummaryDto summary = toSummary(saved);
        auditService.record(MODULE, "PURCHASE_RECEIVE", "PharmacyPurchase", saved.getId(),
                "Received GRN " + saved.getPurchaseNumber() + " from " + wholesaler.getName()
                        + " (invoice " + saved.getWholesalerInvoiceNo() + "): " + summary.itemCount()
                        + " line(s), net " + saved.getNetTotal(),
                null, summary);
        return summary;
    }

    @Transactional
    public PurchaseSummaryDto payPurchase(Long id, PayPurchaseRequest req) {
        if (req.amount() == null || req.amount().signum() <= 0) {
            throw ApiException.badRequest("Settlement amount must be greater than zero");
        }
        PharmacyPurchase p = TenantGuard.owned(purchaseRepository.findById(id), PharmacyPurchase::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Pharmacy purchase", id));
        BigDecimal net = p.getNetTotal() != null ? p.getNetTotal() : BigDecimal.ZERO;
        BigDecimal prevPaid = p.getPaidAmount() != null ? p.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal remaining = net.subtract(prevPaid);
        if (remaining.signum() <= 0) {
            throw ApiException.conflict("This pharmacy purchase bill is already fully settled.");
        }
        if (req.amount().compareTo(remaining) > 0) {
            throw ApiException.badRequest("Payment amount (" + req.amount() + ") exceeds remaining balance (" + remaining + ").");
        }
        BigDecimal tds = req.tdsAmount() != null && req.tdsAmount().signum() > 0 ? req.tdsAmount() : BigDecimal.ZERO;
        if (tds.compareTo(req.amount()) > 0) {
            throw ApiException.badRequest("TDS amount cannot exceed settlement amount.");
        }
        String method = req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase() : "BANK_TRANSFER";
        BigDecimal updatedPaid = prevPaid.add(req.amount());
        p.setPaidAmount(updatedPaid);
        p.setPaymentMethod(method);
        if (req.paymentReference() != null && !req.paymentReference().isBlank()) {
            p.setPaymentReference(req.paymentReference().trim());
        }
        p.setPaidAt(java.time.Instant.now());
        p.setPaymentStatus(updatedPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
        PharmacyPurchase saved = purchaseRepository.save(p);

        if (accountingBridgeService != null) {
            accountingBridgeService.onPharmacyPurchasePaid(saved, req.amount(), tds, method, req.paymentReference());
        }
        PurchaseSummaryDto summary = toSummary(saved);
        auditService.record(MODULE, "PURCHASE_PAY", "PharmacyPurchase", saved.getId(),
                "Paid " + req.amount() + " (" + method + ") toward GRN " + saved.getPurchaseNumber()
                        + " (" + saved.getWholesaler().getName() + "), status: " + saved.getPaymentStatus(),
                null, summary);
        return summary;
    }

    private PurchaseSummaryDto toSummary(PharmacyPurchase p) {
        BigDecimal net = p.getNetTotal() != null ? p.getNetTotal() : BigDecimal.ZERO;
        BigDecimal paid = p.getPaidAmount() != null ? p.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
        return new PurchaseSummaryDto(
                p.getId(),
                p.getPurchaseNumber(),
                p.getWholesaler().getId(),
                p.getWholesaler().getName(),
                p.getWholesalerInvoiceNo(),
                p.getInvoiceDate(),
                p.getReceivedDate(),
                p.getSubtotal(),
                p.getDiscountAmount(),
                p.getCarrierCharges(),
                p.getVatAmount(),
                p.getNetTotal(),
                p.getPaymentStatus(),
                p.getItems() != null ? p.getItems().size() : 0,
                paid,
                bal,
                p.getPaymentMethod(),
                p.getPaymentReference()
        );
    }
}
