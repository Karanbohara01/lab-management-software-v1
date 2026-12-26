package np.com.lims.pharmacy.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.calendar.BikramSambatCalendar;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.entity.*;
import np.com.lims.pharmacy.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class PharmacyReturnService {

    private static final String MODULE = "PHARMACY";

    private final PharmacySaleRepository saleRepository;
    private final PharmacySaleReturnRepository saleReturnRepository;
    private final PharmacySupplierReturnRepository supplierReturnRepository;
    private final PharmacyWholesalerRepository wholesalerRepository;
    private final PharmacyBatchRepository batchRepository;
    private final PharmacyItemRepository itemRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;
    private final np.com.lims.ipd.service.IpdService ipdService;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    public PharmacyReturnService(
            PharmacySaleRepository saleRepository,
            PharmacySaleReturnRepository saleReturnRepository,
            PharmacySupplierReturnRepository supplierReturnRepository,
            PharmacyWholesalerRepository wholesalerRepository,
            PharmacyBatchRepository batchRepository,
            PharmacyItemRepository itemRepository,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock,
            np.com.lims.ipd.service.IpdService ipdService
    ) {
        this.saleRepository = saleRepository;
        this.saleReturnRepository = saleReturnRepository;
        this.supplierReturnRepository = supplierReturnRepository;
        this.wholesalerRepository = wholesalerRepository;
        this.batchRepository = batchRepository;
        this.itemRepository = itemRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
        this.ipdService = ipdService;
    }

    private static BigDecimal zeroIfNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private static boolean isVatable(PharmacySaleItem saleItem) {
        return Boolean.TRUE.equals(saleItem.getIsVatApplicable())
                && saleItem.getVatPercentage() != null
                && saleItem.getVatPercentage().compareTo(BigDecimal.ZERO) > 0;
    }

    /**
     * {@code part / of} of {@code whole}, with the final part absorbing the rounding remainder.
     *
     * <p>Returning three units of a 100.00 line one at a time would otherwise refund 33.33 three
     * times and strand a paisa; here the third unit settles the balance to exactly 100.00.
     */
    static BigDecimal shareOf(BigDecimal whole, int part, int of) {
        if (of <= 0 || part <= 0) return BigDecimal.ZERO;
        if (part >= of) return whole;
        return whole.multiply(BigDecimal.valueOf(part))
                .divide(BigDecimal.valueOf(of), 2, RoundingMode.HALF_UP);
    }

    /**
     * Issues an IRD-compliant Credit Note (फिर्ता बिल) and restores returned medicines back to batch stock.
     */
    public SaleReturnDto createSaleReturn(CreateSaleReturnRequest req) {
        PharmacySale sale = TenantGuard.owned(saleRepository.findById(req.saleId()), PharmacySale::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Sale bill", req.saleId()));

        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("At least one line item must be selected for return");
        }

        // The guard above has already proven the sale belongs to the current tenant, so the
        // credit note is stamped with the request's tenant — never a hard-coded fallback.
        Long orgId = TenantContext.require();

        PharmacySaleReturn saleReturn = new PharmacySaleReturn();
        saleReturn.setOrganizationId(orgId);
        saleReturn.setSale(sale);
        saleReturn.setOriginalInvoiceNumber(sale.getInvoiceNumber());
        saleReturn.setCustomerName(sale.getCustomerName());
        saleReturn.setCustomerPhone(sale.getCustomerPhone());
        saleReturn.setPatient(sale.getPatient());
        saleReturn.setReturnReason(req.returnReason());
        saleReturn.setRefundMethod(req.refundMethod() != null ? req.refundMethod() : "CASH");
        saleReturn.setNotes(req.notes());
        saleReturn.setCreditNoteNumber(nextCreditNoteNumber());

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxable = BigDecimal.ZERO;
        BigDecimal nonTaxable = BigDecimal.ZERO;
        BigDecimal vatTotal = BigDecimal.ZERO;
        BigDecimal restoredCogs = BigDecimal.ZERO;

        List<PharmacySaleReturnItem> returnItems = new ArrayList<>();

        for (ReturnLineItemRequest lineReq : req.items()) {
            PharmacySaleItem saleItem = sale.getItems().stream()
                    .filter(si -> si.getId().equals(lineReq.saleItemId()))
                    .findFirst()
                    .orElseThrow(() -> ApiException.badRequest("Invalid sale item ID: " + lineReq.saleItemId()));

            int returnQty = lineReq.returnQuantity();
            int remainingReturnable = saleItem.getQuantity() - saleItem.getReturnedQuantity();
            if (returnQty <= 0) {
                continue;
            }
            if (returnQty > remainingReturnable) {
                throw ApiException.badRequest(String.format(
                        "Cannot return %d of %s. Maximum returnable remaining: %d",
                        returnQty, saleItem.getItem().getName(), remainingReturnable
                ));
            }

            PharmacyItem item = saleItem.getItem();
            PharmacyBatch batch = saleItem.getBatch();
            int packSize = item.getPackSize() != null && item.getPackSize() > 0 ? item.getPackSize() : 1;

            int unitsToRestore;
            if ("PACK".equalsIgnoreCase(saleItem.getUnitType())) {
                unitsToRestore = returnQty * packSize;
            } else {
                unitsToRestore = returnQty;
            }

            // Refund what the customer was actually charged for these units, not the sticker price.
            //
            // A bill-level discount is spread across the lines at sale time and only survives in
            // totalPrice (PharmacyDispenseService allocates it there; the per-line discountAmount
            // column is never written). Pricing the return off unitPrice therefore handed back the
            // undiscounted MRP — on a 3,000 sale discounted to 2,700, returning everything refunded
            // 3,000 and the lab ate the 300.
            //
            // Measured cumulatively against quantity already returned so that returning a line one
            // unit at a time adds up to exactly what was charged, with no paisa left drifting.
            int soldQty = saleItem.getQuantity() == null ? 0 : saleItem.getQuantity();
            BigDecimal chargedIncVat = zeroIfNull(saleItem.getTotalPrice());
            BigDecimal chargedVat = zeroIfNull(saleItem.getVatAmount());
            BigDecimal chargedBase = chargedIncVat.subtract(chargedVat);

            BigDecimal lineSubtotal;
            BigDecimal lineVat;
            if (soldQty <= 0 || chargedIncVat.signum() <= 0) {
                // A sale written before totalPrice was populated: fall back to the sticker price so
                // an old bill can still be returned, accepting that its discount is unrecoverable.
                lineSubtotal = zeroIfNull(saleItem.getUnitPrice()).multiply(BigDecimal.valueOf(returnQty));
                lineVat = isVatable(saleItem)
                        ? lineSubtotal.multiply(saleItem.getVatPercentage())
                                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO;
            } else {
                int returnedBeforeQty = saleItem.getReturnedQuantity() == null ? 0 : saleItem.getReturnedQuantity();
                int returnedAfterQty = returnedBeforeQty + returnQty;
                lineSubtotal = shareOf(chargedBase, returnedAfterQty, soldQty)
                        .subtract(shareOf(chargedBase, returnedBeforeQty, soldQty));
                lineVat = shareOf(chargedVat, returnedAfterQty, soldQty)
                        .subtract(shareOf(chargedVat, returnedBeforeQty, soldQty));
            }

            if (isVatable(saleItem)) {
                taxable = taxable.add(lineSubtotal);
                vatTotal = vatTotal.add(lineVat);
            } else {
                lineVat = BigDecimal.ZERO;
                nonTaxable = nonTaxable.add(lineSubtotal);
            }
            subtotal = subtotal.add(lineSubtotal);

            // Restore batch units (remainingUnits drives all item-level stock calculations)
            batch.setRemainingUnits(batch.getRemainingUnits() + unitsToRestore);
            batchRepository.save(batch);

            BigDecimal unitCost = batch.getEffectiveCostPerUnit() != null && batch.getEffectiveCostPerUnit().signum() > 0
                    ? batch.getEffectiveCostPerUnit()
                    : (batch.getPurchaseRatePerPack() != null && batch.getPurchaseRatePerPack().signum() > 0
                            ? batch.getPurchaseRatePerPack().divide(BigDecimal.valueOf(packSize), 4, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO);
            if (unitCost.signum() > 0) {
                restoredCogs = restoredCogs.add(unitCost.multiply(BigDecimal.valueOf(unitsToRestore))
                        .setScale(2, RoundingMode.HALF_UP));
            }

            // Update sale item returned tracker
            saleItem.setReturnedQuantity(saleItem.getReturnedQuantity() + returnQty);
            saleItem.setReturnedUnits(saleItem.getReturnedUnits() + unitsToRestore);

            PharmacySaleReturnItem retItem = new PharmacySaleReturnItem();
            retItem.setSaleReturn(saleReturn);
            retItem.setSaleItem(saleItem);
            retItem.setItem(item);
            retItem.setBatch(batch);
            retItem.setUnitType(saleItem.getUnitType());
            retItem.setReturnQuantity(returnQty);
            retItem.setUnitsRestored(unitsToRestore);
            retItem.setUnitPrice(saleItem.getUnitPrice());
            retItem.setIsVatApplicable(saleItem.getIsVatApplicable());
            retItem.setVatPercentage(saleItem.getVatPercentage());
            retItem.setVatAmount(lineVat);
            retItem.setTotalRefund(lineSubtotal.add(lineVat));
            returnItems.add(retItem);
        }

        if (returnItems.isEmpty()) {
            throw ApiException.badRequest("No valid items to return");
        }

        BigDecimal netRefund = subtotal.add(vatTotal);
        saleReturn.setSubtotal(subtotal);
        saleReturn.setTaxableAmount(taxable);
        saleReturn.setNonTaxableAmount(nonTaxable);
        saleReturn.setVatAmount(vatTotal);
        saleReturn.setNetRefundAmount(netRefund);
        saleReturn.setItems(returnItems);

        // Update parent sale's returned amount and status
        // Sales written before the returns feature existed carry a null returned amount.
        BigDecimal returnedBefore = sale.getReturnedAmount() != null ? sale.getReturnedAmount() : BigDecimal.ZERO;
        // Defence in depth behind the per-line arithmetic: a credit note can never be worth more
        // than the bill it reverses. Reachable only through the legacy sticker-price fallback
        // above, where an old bill's discount cannot be recovered.
        BigDecimal billTotal = zeroIfNull(sale.getNetTotal());
        if (billTotal.signum() > 0 && returnedBefore.add(netRefund).compareTo(billTotal) > 0) {
            throw ApiException.badRequest(String.format(
                    "Refund of %s would take total returns past the bill value of %s (already returned: %s)",
                    netRefund, billTotal, returnedBefore));
        }
        String returnStatusBefore = sale.getReturnStatus();
        sale.setReturnedAmount(returnedBefore.add(netRefund));
        if (sale.getReturnedAmount().compareTo(sale.getNetTotal()) >= 0) {
            sale.setReturnStatus("FULL_RETURN");
        } else {
            sale.setReturnStatus("PARTIAL_RETURN");
        }
        saleRepository.save(sale);

        // A sale billed to an IPD folio was never paid in cash — the charge sits on the patient's
        // bill. Returning the medicine therefore has to come off that bill, or the patient is
        // handed a refund and still billed for what they gave back. Done before the return is
        // saved so a closed folio refuses the whole thing rather than restocking and printing a
        // credit note nobody can honour.
        if ("BILLED_TO_IPD".equalsIgnoreCase(sale.getStatus()) && sale.getIpdAdmissionId() != null) {
            ipdService.creditCrossDepartmentCharge(sale.getIpdAdmissionId(), "MEDICATION",
                    "Pharmacy return " + saleReturn.getCreditNoteNumber() + " against " + sale.getInvoiceNumber(),
                    netRefund);
            // Says plainly on the credit note that the money came off the folio, not out of the till.
            saleReturn.setRefundMethod("IPD_FOLIO");
        }

        PharmacySaleReturn saved = saleReturnRepository.save(saleReturn);
        if (accountingBridgeService != null) {
            accountingBridgeService.onPharmacySaleReturned(saved, restoredCogs);
        }

        Map<String, Object> before = new LinkedHashMap<>();
        before.put("returnedAmount", returnedBefore);
        before.put("returnStatus", returnStatusBefore);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("creditNoteNumber", saved.getCreditNoteNumber());
        after.put("netRefundAmount", saved.getNetRefundAmount());
        after.put("returnedAmount", sale.getReturnedAmount());
        after.put("returnStatus", sale.getReturnStatus());
        auditService.record(MODULE, "SALE_RETURN", "PharmacySaleReturn", saved.getId(),
                "Issued credit note " + saved.getCreditNoteNumber() + " against pharmacy invoice "
                        + sale.getInvoiceNumber() + ": " + returnItems.size() + " line(s), refund "
                        + netRefund + " via " + saved.getRefundMethod() + " (" + req.returnReason() + ")",
                before, after);
        return toSaleReturnDto(saved);
    }

    @Transactional(readOnly = true)
    public Page<SaleReturnDto> listSaleReturns(Pageable pageable) {
        return saleReturnRepository.findByOrganizationIdOrderByCreatedAtDesc(TenantContext.require(), pageable)
                .map(this::toSaleReturnDto);
    }

    @Transactional(readOnly = true)
    public SaleReturnDto getSaleReturn(Long id) {
        PharmacySaleReturn ret = TenantGuard.owned(saleReturnRepository.findById(id), PharmacySaleReturn::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Credit note", id));
        return toSaleReturnDto(ret);
    }

    /**
     * Issues a Wholesaler Debit Note for expired / damaged batches being returned to distributor.
     */
    public SupplierReturnDto createSupplierReturn(CreateSupplierReturnRequest req) {
        PharmacyWholesaler wholesaler = TenantGuard.owned(wholesalerRepository.findById(req.wholesalerId()),
                        PharmacyWholesaler::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Wholesaler", req.wholesalerId()));

        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("At least one batch item must be selected for supplier return");
        }

        Long orgId = TenantContext.require();

        PharmacySupplierReturn supReturn = new PharmacySupplierReturn();
        supReturn.setOrganizationId(orgId);
        supReturn.setWholesaler(wholesaler);
        supReturn.setWholesalerName(wholesaler.getName());
        supReturn.setReturnDate(appClock.today());
        supReturn.setReason(req.reason());
        supReturn.setNotes(req.notes());
        supReturn.setDebitNoteNumber(nextDebitNoteNumber());

        BigDecimal totalAmount = BigDecimal.ZERO;
        List<PharmacySupplierReturnItem> items = new ArrayList<>();

        for (SupplierReturnItemRequest line : req.items()) {
            PharmacyBatch batch = TenantGuard.owned(batchRepository.findById(line.batchId()), PharmacyBatch::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Batch", line.batchId()));

            PharmacyItem item = batch.getItem();
            int packSize = item.getPackSize() != null && item.getPackSize() > 0 ? item.getPackSize() : 1;
            int returnPacks = line.packQuantity();
            int unitsToDeduct = returnPacks * packSize;

            if (unitsToDeduct > batch.getRemainingUnits()) {
                throw ApiException.badRequest(String.format(
                        "Cannot return %d packs from batch %s. Available remaining: %d units (%d packs)",
                        returnPacks, batch.getBatchNumber(), batch.getRemainingUnits(), batch.getRemainingUnits() / packSize
                ));
            }

            BigDecimal ratePerPack = batch.getPurchaseRatePerPack() != null ? batch.getPurchaseRatePerPack() : BigDecimal.ZERO;
            BigDecimal lineTotal = ratePerPack.multiply(BigDecimal.valueOf(returnPacks));
            totalAmount = totalAmount.add(lineTotal);

            // Deduct stock from batch
            batch.setRemainingUnits(batch.getRemainingUnits() - unitsToDeduct);
            batchRepository.save(batch);

            PharmacySupplierReturnItem itemEntity = new PharmacySupplierReturnItem();
            itemEntity.setSupplierReturn(supReturn);
            itemEntity.setItem(item);
            itemEntity.setBatch(batch);
            itemEntity.setBatchNumber(batch.getBatchNumber());
            itemEntity.setExpiryDate(batch.getExpiryDate());
            itemEntity.setPackQuantity(returnPacks);
            itemEntity.setRatePerPack(ratePerPack);
            itemEntity.setLineTotal(lineTotal);
            items.add(itemEntity);
        }

        supReturn.setTotalAmount(totalAmount);
        supReturn.setItems(items);

        PharmacySupplierReturn saved = supplierReturnRepository.save(supReturn);
        if (accountingBridgeService != null) {
            accountingBridgeService.onPharmacySupplierReturned(saved);
        }

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("debitNoteNumber", saved.getDebitNoteNumber());
        after.put("wholesalerId", wholesaler.getId());
        after.put("totalAmount", saved.getTotalAmount());
        after.put("lineCount", items.size());
        auditService.record(MODULE, "SUPPLIER_RETURN", "PharmacySupplierReturn", saved.getId(),
                "Issued debit note " + saved.getDebitNoteNumber() + " to wholesaler " + wholesaler.getName()
                        + ": " + items.size() + " batch line(s), value " + totalAmount + " (" + req.reason() + ")",
                null, after);
        return toSupplierReturnDto(saved);
    }

    @Transactional(readOnly = true)
    public Page<SupplierReturnDto> listSupplierReturns(Pageable pageable) {
        return supplierReturnRepository.findByOrganizationIdOrderByCreatedAtDesc(TenantContext.require(), pageable)
                .map(this::toSupplierReturnDto);
    }

    // ----- numbering ------------------------------------------------

    /**
     * Credit and debit notes are tax documents, so like the sale invoice their numbers must be
     * gap-free and continuous within the fiscal year, per organization. {@link SequenceService}
     * takes a row lock inside this transaction; the old {@code COUNT(*) + 1} approach handed two
     * concurrent returns the same number and restarted at 1 every day.
     */
    private String nextCreditNoteNumber() {
        String fiscalYear = BikramSambatCalendar.currentFiscalYear(appClock.instant());
        return sequenceService.nextOrCreateFormatted("PHARM_CREDIT_NOTE:" + fiscalYear, "PCN-" + fiscalYear + "-%06d");
    }

    private String nextDebitNoteNumber() {
        String fiscalYear = BikramSambatCalendar.currentFiscalYear(appClock.instant());
        return sequenceService.nextOrCreateFormatted("PHARM_DEBIT_NOTE:" + fiscalYear, "PDN-" + fiscalYear + "-%06d");
    }

    private SaleReturnDto toSaleReturnDto(PharmacySaleReturn r) {
        List<SaleReturnItemDto> itemDtos = r.getItems().stream().map(i -> new SaleReturnItemDto(
                i.getId(),
                i.getSaleItem().getId(),
                i.getItem().getId(),
                i.getItem().getName(),
                i.getBatch().getBatchNumber(),
                i.getBatch().getExpiryDate(),
                i.getUnitType(),
                i.getReturnQuantity(),
                i.getUnitsRestored(),
                i.getUnitPrice(),
                i.getIsVatApplicable(),
                i.getVatAmount(),
                i.getTotalRefund()
        )).toList();

        return new SaleReturnDto(
                r.getId(),
                r.getCreditNoteNumber(),
                r.getSale().getId(),
                r.getOriginalInvoiceNumber(),
                r.getCustomerName(),
                r.getCustomerPhone(),
                r.getPatient() != null ? r.getPatient().getId() : null,
                r.getReturnReason(),
                r.getRefundMethod(),
                r.getSubtotal(),
                r.getTaxableAmount(),
                r.getNonTaxableAmount(),
                r.getVatAmount(),
                r.getNetRefundAmount(),
                r.getNotes(),
                r.getCreatedAt(),
                itemDtos
        );
    }

    private SupplierReturnDto toSupplierReturnDto(PharmacySupplierReturn r) {
        List<SupplierReturnItemDto> itemDtos = r.getItems().stream().map(i -> new SupplierReturnItemDto(
                i.getId(),
                i.getItem().getId(),
                i.getItem().getName(),
                i.getBatch().getId(),
                i.getBatchNumber(),
                i.getExpiryDate(),
                i.getPackQuantity(),
                i.getRatePerPack(),
                i.getLineTotal()
        )).toList();

        return new SupplierReturnDto(
                r.getId(),
                r.getDebitNoteNumber(),
                r.getWholesaler().getId(),
                r.getWholesalerName(),
                r.getReturnDate(),
                r.getReason(),
                r.getTotalAmount(),
                r.getNotes(),
                r.getCreatedAt(),
                itemDtos
        );
    }
}
