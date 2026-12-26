package np.com.lims.pharmacy.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.calendar.BikramSambatCalendar;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.dto.PharmacyDtos.CollectSalePaymentRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreateDispenseRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.DispenseItemRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.SaleReceiptDto;
import np.com.lims.pharmacy.dto.PharmacyDtos.SaleReceiptItemDto;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.entity.PharmacyReseller;
import np.com.lims.pharmacy.entity.PharmacySale;
import np.com.lims.pharmacy.entity.PharmacySaleItem;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import np.com.lims.pharmacy.repository.PharmacyResellerRepository;
import np.com.lims.pharmacy.repository.PharmacySaleRepository;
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
public class PharmacyDispenseService {

    private static final String MODULE = "PHARMACY";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final PharmacySaleRepository saleRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final PharmacyResellerRepository resellerRepository;
    private final IpdService ipdService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    public PharmacyDispenseService(PharmacySaleRepository saleRepository,
                                   PharmacyItemRepository itemRepository,
                                   PharmacyBatchRepository batchRepository,
                                   PatientRepository patientRepository,
                                   DoctorRepository doctorRepository,
                                   PharmacyResellerRepository resellerRepository,
                                   IpdService ipdService,
                                   SequenceService sequenceService,
                                   AuditService auditService,
                                   AppClock appClock) {
        this.saleRepository = saleRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.resellerRepository = resellerRepository;
        this.ipdService = ipdService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    @Transactional(readOnly = true)
    public Page<SaleReceiptDto> listSales(Pageable pageable) {
        return saleRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(this::toReceiptDto);
    }

    @Transactional(readOnly = true)
    public Page<SaleReceiptDto> searchSales(String search, boolean unpaidOnly, Pageable pageable) {
        String norm = (search != null && !search.isBlank()) ? search.trim() : null;
        return saleRepository.searchSales(norm, unpaidOnly, pageable)
                .map(this::toReceiptDto);
    }

    @Transactional(readOnly = true)
    public List<SaleReceiptDto> listSalesByPatient(Long patientId) {
        return saleRepository.findByPatientIdOrderByCreatedAtDesc(patientId)
                .stream()
                .map(this::toReceiptDto)
                .toList();
    }

    @Transactional
    public SaleReceiptDto collectPayment(Long saleId, CollectSalePaymentRequest req) {
        if (req.amount() == null || req.amount().signum() <= 0) {
            throw ApiException.badRequest("Payment amount must be greater than zero");
        }
        PharmacySale sale = loadSale(saleId);
        if ("BILLED_TO_IPD".equals(sale.getStatus())) {
            throw ApiException.conflict("This pharmacy bill was posted to IPD Folio. Collect payment via IPD Billing.");
        }
        BigDecimal currentPaid = sale.getPaidAmount() != null ? sale.getPaidAmount() : BigDecimal.ZERO;
        String previousStatus = sale.getStatus();
        BigDecimal updatedPaid = currentPaid.add(req.amount());
        sale.setPaidAmount(updatedPaid);
        if (updatedPaid.compareTo(sale.getNetTotal()) >= 0) {
            sale.setChangeAmount(updatedPaid.subtract(sale.getNetTotal()));
            sale.setStatus("COMPLETED");
        } else {
            sale.setStatus("PARTIAL");
        }
        if (req.paymentMethod() != null && !req.paymentMethod().isBlank()) {
            sale.setPaymentMethod(req.paymentMethod().toUpperCase());
        }
        PharmacySale saved = saleRepository.save(sale);
        BigDecimal netTotal = saved.getNetTotal() != null ? saved.getNetTotal() : BigDecimal.ZERO;
        BigDecimal applied = updatedPaid.min(netTotal).subtract(currentPaid.min(netTotal));
        if (accountingBridgeService != null && applied.signum() > 0) {
            accountingBridgeService.onPharmacySalePaymentCollected(saved, applied, saved.getPaymentMethod());
        }
        auditService.record(MODULE, "SALE_PAYMENT", "PharmacySale", saved.getId(),
                "Collected " + saved.getPaymentMethod() + " payment of " + req.amount()
                        + " against pharmacy invoice " + saved.getInvoiceNumber()
                        + " (paid " + updatedPaid + " of " + saved.getNetTotal() + ")",
                snapshot(currentPaid, previousStatus),
                snapshot(updatedPaid, saved.getStatus()));
        return toReceiptDto(saved);
    }

    @Transactional(readOnly = true)
    public SaleReceiptDto getSaleById(Long id) {
        return toReceiptDto(loadSale(id));
    }

    @Transactional
    public SaleReceiptDto dispense(CreateDispenseRequest req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("Dispensing order must contain at least one medicine/item");
        }

        PharmacySale sale = new PharmacySale();
        // A pharmacy sale is a VAT tax invoice: IRD requires its number to be gap-free and
        // continuous within the fiscal year, per organization. The sequence is drawn inside
        // this transaction so a failed dispense never burns a number.
        String fiscalYear = BikramSambatCalendar.currentFiscalYear(appClock.instant());
        String invoiceNo = sequenceService.nextOrCreateFormatted(
                "PHARM_SALE:" + fiscalYear, "PH-" + fiscalYear + "-%06d");
        sale.setInvoiceNumber(invoiceNo);

        String saleType = req.saleType() != null ? req.saleType().toUpperCase() : "RETAIL";
        sale.setSaleType(saleType);

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            sale.setPatient(p);
            if (req.customerName() == null || req.customerName().isBlank()) {
                sale.setCustomerName(p.getFullName());
                sale.setCustomerPhone(p.getPhone());
            }
        }
        if (sale.getCustomerName() == null || sale.getCustomerName().isBlank()) {
            sale.setCustomerName(req.customerName() != null ? req.customerName() : "Walk-in Customer");
            sale.setCustomerPhone(req.customerPhone());
        }

        if (req.doctorId() != null) {
            Doctor d = TenantGuard.owned(doctorRepository.findById(req.doctorId()), Doctor::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Doctor", req.doctorId()));
            sale.setDoctor(d);
            sale.setDoctorName(d.getFullName());
        } else if (req.doctorName() != null && !req.doctorName().isBlank()) {
            sale.setDoctorName(req.doctorName());
        }

        if ("RESELLER_WHOLESALE".equals(saleType) && req.resellerId() != null) {
            PharmacyReseller reseller = TenantGuard.owned(resellerRepository.findById(req.resellerId()),
                            PharmacyReseller::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Reseller", req.resellerId()));
            sale.setReseller(reseller);
        }

        sale.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod().toUpperCase() : "CASH");
        sale.setRefillReminderDays(req.refillReminderDays());
        sale.setNotes(req.notes());

        // Pass 1: resolve stock, deduct it and price each line at its gross (pre-discount) value.
        // VAT is deliberately NOT computed here — a bill-level discount changes every line's taxable
        // base, and the discount can only be clamped once the full subtotal is known.
        List<PricedLine> lines = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal totalCogs = BigDecimal.ZERO;

        for (DispenseItemRequest itemReq : req.items()) {
            PharmacyItem item = TenantGuard.owned(itemRepository.findById(itemReq.itemId()), PharmacyItem::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Item", itemReq.itemId()));

            // Select Batch (FEFO if batchId not explicitly chosen)
            PharmacyBatch batch;
            if (itemReq.batchId() != null) {
                batch = TenantGuard.owned(batchRepository.findById(itemReq.batchId()), PharmacyBatch::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("Batch", itemReq.batchId()));
                if (batch.getItem() == null || !item.getId().equals(batch.getItem().getId())) {
                    throw ApiException.badRequest("Batch " + batch.getBatchNumber() + " does not belong to item " + item.getName());
                }
            } else {
                List<PharmacyBatch> available = batchRepository.findAvailableBatchesFefo(item.getId());
                if (available.isEmpty()) {
                    throw ApiException.conflict("Out of stock for item: " + item.getName());
                }
                batch = available.get(0);
            }

            String unitType = itemReq.unitType() != null ? itemReq.unitType().toUpperCase() : "UNIT";
            int quantity = itemReq.quantity();
            if (quantity <= 0) {
                throw ApiException.badRequest("Quantity must be greater than zero");
            }

            int packSize = batch.getPackSize() > 0 ? batch.getPackSize() : 1;
            int unitsToDeduct = "PACK".equals(unitType) ? (quantity * packSize) : quantity;

            // Deduct stock safely
            batch.deductUnits(unitsToDeduct);
            batchRepository.save(batch);

            BigDecimal unitCost = batch.getEffectiveCostPerUnit() != null && batch.getEffectiveCostPerUnit().signum() > 0
                    ? batch.getEffectiveCostPerUnit()
                    : (batch.getPurchaseRatePerPack() != null && batch.getPurchaseRatePerPack().signum() > 0
                            ? batch.getPurchaseRatePerPack().divide(BigDecimal.valueOf(packSize), 4, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO);
            if (unitCost.signum() > 0) {
                totalCogs = totalCogs.add(unitCost.multiply(BigDecimal.valueOf(unitsToDeduct))
                        .setScale(2, RoundingMode.HALF_UP));
            }

            // Calculate Unit Price based on unit type and sale tier
            BigDecimal unitPrice;
            if ("RESELLER_WHOLESALE".equals(saleType) && batch.getWholesaleRatePerPack() != null) {
                BigDecimal packRate = batch.getWholesaleRatePerPack();
                unitPrice = "PACK".equals(unitType) ? packRate : packRate.divide(BigDecimal.valueOf(packSize), 2, RoundingMode.HALF_UP);
            } else {
                unitPrice = "PACK".equals(unitType) ? batch.getMrpPerPack() : batch.getUnitMrp();
            }

            BigDecimal lineGross = unitPrice.multiply(BigDecimal.valueOf(quantity));
            subtotal = subtotal.add(lineGross);

            // Check VAT applicability (e.g. 13% on skincare vs 0% on medicines)
            boolean isVat = Boolean.TRUE.equals(item.getIsVatApplicable());
            BigDecimal vatPct = isVat && item.getVatPercentage() != null ? item.getVatPercentage() : BigDecimal.ZERO;

            PharmacySaleItem saleItem = new PharmacySaleItem();
            saleItem.setItem(item);
            saleItem.setBatch(batch);
            saleItem.setUnitType(unitType);
            saleItem.setQuantity(quantity);
            saleItem.setUnitsDeducted(unitsToDeduct);
            saleItem.setUnitPrice(unitPrice);
            saleItem.setIsVatApplicable(isVat);
            saleItem.setVatPercentage(vatPct);
            saleItem.setDosageInstruction(itemReq.dosageInstruction());

            lines.add(new PricedLine(saleItem, lineGross, isVat && vatPct.compareTo(BigDecimal.ZERO) > 0, vatPct));
        }

        BigDecimal discount = clampDiscount(requestedDiscount(req, subtotal), subtotal);

        // Pass 2: spread the bill discount across lines in proportion to their gross value (the
        // last line absorbs the rounding residue so the line discounts sum exactly to the bill
        // discount), then compute each line's VAT on its discounted base. Per-line VAT stays the
        // source of truth; the header figures are its sums, so receipt and sales book agree.
        BigDecimal taxableAmount = BigDecimal.ZERO;
        BigDecimal nonTaxableAmount = BigDecimal.ZERO;
        BigDecimal vatAmount = BigDecimal.ZERO;
        BigDecimal discountAllocated = BigDecimal.ZERO;

        for (int i = 0; i < lines.size(); i++) {
            PricedLine line = lines.get(i);
            BigDecimal lineDiscount;
            if (discount.signum() == 0) {
                lineDiscount = BigDecimal.ZERO;
            } else if (i == lines.size() - 1) {
                lineDiscount = discount.subtract(discountAllocated);
            } else {
                lineDiscount = line.gross().multiply(discount).divide(subtotal, 2, RoundingMode.HALF_UP);
            }
            discountAllocated = discountAllocated.add(lineDiscount);

            BigDecimal lineBase = line.gross().subtract(lineDiscount);
            BigDecimal lineVat = BigDecimal.ZERO;
            if (line.vatable()) {
                taxableAmount = taxableAmount.add(lineBase);
                lineVat = lineBase.multiply(line.vatPct()).divide(HUNDRED, 2, RoundingMode.HALF_UP);
                vatAmount = vatAmount.add(lineVat);
            } else {
                nonTaxableAmount = nonTaxableAmount.add(lineBase);
            }

            PharmacySaleItem saleItem = line.saleItem();
            saleItem.setVatAmount(lineVat);
            saleItem.setTotalPrice(lineBase.add(lineVat));
            sale.addItem(saleItem);
        }

        sale.setSubtotal(subtotal);
        sale.setDiscountAmount(discount);
        sale.setTaxableAmount(taxableAmount);
        sale.setNonTaxableAmount(nonTaxableAmount);
        sale.setVatAmount(vatAmount);

        BigDecimal netTotal = subtotal.subtract(discount).add(vatAmount);
        sale.setNetTotal(netTotal);

        if (Boolean.TRUE.equals(req.chargeToIpd()) && (req.ipdAdmissionId() != null || req.patientId() != null)) {
            var postedAdmId = ipdService.postCrossDepartmentCharge(
                    req.ipdAdmissionId(),
                    req.patientId(),
                    "MEDICATION",
                    "Pharmacy Bill: " + invoiceNo + " (" + sale.getItems().size() + " items)",
                    netTotal);
            if (postedAdmId.isPresent()) {
                sale.setIpdAdmissionId(postedAdmId.get());
                ipdService.encounterIdForAdmission(postedAdmId.get()).ifPresent(sale::setEncounterId);
                sale.setPaymentMethod("IPD_FOLIO");
                sale.setPaidAmount(BigDecimal.ZERO);
                sale.setChangeAmount(BigDecimal.ZERO);
                sale.setStatus("BILLED_TO_IPD");
                PharmacySale savedIpd = saleRepository.save(sale);
                if (accountingBridgeService != null) {
                    accountingBridgeService.onPharmacySaleDispensed(savedIpd, totalCogs);
                }
                recordDispenseAudit(savedIpd);
                return toReceiptDto(savedIpd);
            }
        }

        boolean isCredit = "CREDIT".equalsIgnoreCase(sale.getPaymentMethod());
        BigDecimal paid = req.paidAmount() != null
                ? (isCredit ? req.paidAmount() : (req.paidAmount().compareTo(BigDecimal.ZERO) > 0 ? req.paidAmount() : netTotal))
                : (isCredit ? BigDecimal.ZERO : netTotal);
        sale.setPaidAmount(paid);
        sale.setChangeAmount(paid.compareTo(netTotal) > 0 ? paid.subtract(netTotal) : BigDecimal.ZERO);
        sale.setStatus(paid.compareTo(netTotal) >= 0 ? "COMPLETED" : "CREDIT_DUE");

        PharmacySale saved = saleRepository.save(sale);
        if (accountingBridgeService != null) {
            accountingBridgeService.onPharmacySaleDispensed(saved, totalCogs);
        }
        recordDispenseAudit(saved);
        return toReceiptDto(saved);
    }

    @Transactional(readOnly = true)
    public SaleReceiptDto getSaleByInvoiceNumber(String invoiceNumber) {
        PharmacySale sale = saleRepository.findByInvoiceNumber(invoiceNumber.trim())
                .orElseThrow(() -> ApiException.notFound("Sale receipt not found for invoice: " + invoiceNumber));
        return toReceiptDto(sale);
    }

    // ----- helpers --------------------------------------------------

    /**
     * A sale is loaded by primary key from several entry points (payment, print, lookup); every one
     * must go through the tenant guard because {@code findById} bypasses the Hibernate tenant filter.
     */
    private PharmacySale loadSale(Long id) {
        return TenantGuard.owned(saleRepository.findById(id), PharmacySale::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Sale invoice", id));
    }

    /**
     * The bill-level discount the counter asked for, as an absolute amount. The request DTO does
     * not yet carry a discount field (see the DTO change requested alongside this service); until
     * it does, no discount is requested and the pricing path below behaves exactly as before. When
     * the field lands, return {@code req.discountAmount()} (or {@code subtotal × percent / 100} for
     * a percentage) from here — nothing else in {@link #dispense} needs to change.
     */
    /**
     * The bill discount the counter asked for, before clamping: an explicit rupee amount wins, a
     * percentage of the subtotal is used only when no amount was given, and neither means zero.
     */
    private BigDecimal requestedDiscount(CreateDispenseRequest req, BigDecimal subtotal) {
        if (req.discountAmount() != null) {
            return req.discountAmount();
        }
        if (req.discountPercent() != null) {
            return subtotal.multiply(req.discountPercent()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        }
        return BigDecimal.ZERO;
    }

    /** Clamps a requested discount to {@code [0, subtotal]} — a bill can never go negative or be discounted below zero. */
    private static BigDecimal clampDiscount(BigDecimal requested, BigDecimal subtotal) {
        if (requested == null || requested.signum() <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal scaled = requested.setScale(2, RoundingMode.HALF_UP);
        return scaled.compareTo(subtotal) > 0 ? subtotal : scaled;
    }

    private void recordDispenseAudit(PharmacySale saved) {
        String who = saved.getPatient() != null && saved.getPatient().getMrn() != null
                ? "patient MRN " + saved.getPatient().getMrn()
                : "customer " + saved.getCustomerName();
        auditService.record(MODULE, "DISPENSE", "PharmacySale", saved.getId(),
                "Dispensed pharmacy invoice " + saved.getInvoiceNumber() + " (" + saved.getSaleType() + ", "
                        + saved.getItems().size() + " lines, net " + saved.getNetTotal()
                        + (saved.getDiscountAmount() != null && saved.getDiscountAmount().signum() > 0
                                ? ", discount " + saved.getDiscountAmount() : "")
                        + ") to " + who + " via " + saved.getPaymentMethod() + " — status " + saved.getStatus(),
                null,
                snapshot(saved.getPaidAmount(), saved.getStatus()));
    }

    /**
     * Small audit snapshot of the money-and-state fields a payment or dispense changes. A
     * {@link LinkedHashMap} rather than {@code Map.of} because legacy rows can carry a null status
     * or paid amount and {@code Map.of} rejects null values.
     */
    private static Map<String, Object> snapshot(BigDecimal paidAmount, String status) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("paidAmount", paidAmount);
        snap.put("status", status);
        return snap;
    }

    /** A sale line after stock deduction and gross pricing, before the bill discount and VAT are applied. */
    private record PricedLine(PharmacySaleItem saleItem, BigDecimal gross, boolean vatable, BigDecimal vatPct) {
    }

    public SaleReceiptDto toReceiptDto(PharmacySale s) {
        List<SaleReceiptItemDto> items = s.getItems().stream().map(i -> new SaleReceiptItemDto(
                i.getId(),
                i.getItem().getId(),
                i.getItem().getName(),
                i.getItem().getGenericName(),
                i.getBatch().getBatchNumber(),
                i.getBatch().getExpiryDate(),
                i.getUnitType(),
                i.getQuantity(),
                i.getUnitsDeducted(),
                i.getReturnedQuantity(),
                i.getUnitPrice(),
                i.getIsVatApplicable(),
                i.getVatAmount(),
                i.getTotalPrice(),
                i.getDosageInstruction()
        )).toList();

        return new SaleReceiptDto(
                s.getId(),
                s.getInvoiceNumber(),
                s.getSaleType(),
                s.getPatient() != null ? s.getPatient().getId() : null,
                s.getCustomerName(),
                s.getCustomerPhone(),
                s.getDoctor() != null ? s.getDoctor().getId() : null,
                s.getDoctorName(),
                s.getReseller() != null ? s.getReseller().getId() : null,
                s.getReseller() != null ? s.getReseller().getName() : null,
                s.getSubtotal(),
                s.getDiscountAmount(),
                s.getTaxableAmount(),
                s.getNonTaxableAmount(),
                s.getVatAmount(),
                s.getNetTotal(),
                s.getPaidAmount(),
                s.getChangeAmount(),
                s.getReturnedAmount(),
                s.getReturnStatus(),
                s.getPaymentMethod(),
                s.getStatus(),
                s.getRefillReminderDays(),
                s.getIpdAdmissionId(),
                s.getNotes(),
                s.getCreatedAt(),
                items
        );
    }
}
