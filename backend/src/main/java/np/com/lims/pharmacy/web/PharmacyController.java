package np.com.lims.pharmacy.web;

import jakarta.validation.Valid;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.service.PharmacyBatchService;
import np.com.lims.pharmacy.service.PharmacyDashboardService;
import np.com.lims.pharmacy.service.PharmacyDispenseService;
import np.com.lims.pharmacy.service.PharmacyItemService;
import np.com.lims.pharmacy.service.PharmacyPurchaseService;
import np.com.lims.pharmacy.service.PharmacyResellerService;
import np.com.lims.pharmacy.service.PharmacyReturnService;
import np.com.lims.pharmacy.service.PharmacyWholesalerService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/pharmacy")
public class PharmacyController {

    private final PharmacyItemService itemService;
    private final PharmacyBatchService batchService;
    private final PharmacyWholesalerService wholesalerService;
    private final PharmacyResellerService resellerService;
    private final PharmacyPurchaseService purchaseService;
    private final PharmacyDispenseService dispenseService;
    private final PharmacyDashboardService dashboardService;
    private final PharmacyReturnService returnService;
    private final np.com.lims.pharmacy.service.PharmacyNarcoticService narcoticService;
    private final np.com.lims.pharmacy.service.PharmacyPrescriptionService prescriptionService;
    private final np.com.lims.pharmacy.service.PharmacySafetyService safetyService;
    private final np.com.lims.pharmacy.service.PharmacyRefillService refillService;
    private final np.com.lims.pharmacy.service.PharmacyReorderService reorderService;
    private final np.com.lims.pharmacy.service.PharmacyWardIndentService wardIndentService;
    private final np.com.lims.pharmacy.service.PharmacyStockTransferService stockTransferService;

    public PharmacyController(PharmacyItemService itemService,
                              PharmacyBatchService batchService,
                              PharmacyWholesalerService wholesalerService,
                              PharmacyResellerService resellerService,
                              PharmacyPurchaseService purchaseService,
                              PharmacyDispenseService dispenseService,
                              PharmacyDashboardService dashboardService,
                              PharmacyReturnService returnService,
                              np.com.lims.pharmacy.service.PharmacyNarcoticService narcoticService,
                              np.com.lims.pharmacy.service.PharmacyPrescriptionService prescriptionService,
                              np.com.lims.pharmacy.service.PharmacySafetyService safetyService,
                              np.com.lims.pharmacy.service.PharmacyRefillService refillService,
                              np.com.lims.pharmacy.service.PharmacyReorderService reorderService,
                              np.com.lims.pharmacy.service.PharmacyWardIndentService wardIndentService,
                              np.com.lims.pharmacy.service.PharmacyStockTransferService stockTransferService) {
        this.itemService = itemService;
        this.batchService = batchService;
        this.wholesalerService = wholesalerService;
        this.resellerService = resellerService;
        this.purchaseService = purchaseService;
        this.dispenseService = dispenseService;
        this.dashboardService = dashboardService;
        this.returnService = returnService;
        this.narcoticService = narcoticService;
        this.prescriptionService = prescriptionService;
        this.safetyService = safetyService;
        this.refillService = refillService;
        this.reorderService = reorderService;
        this.wardIndentService = wardIndentService;
        this.stockTransferService = stockTransferService;
    }

    // --- Statistics ---
    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public PharmacyDashboardStats getStats() {
        return dashboardService.getStats();
    }

    // --- Medicines & Items ---
    @GetMapping("/items")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<ItemDto> listItems(@RequestParam(required = false) String query,
                                  @PageableDefault(size = 50) Pageable pageable) {
        return itemService.list(query, pageable);
    }

    @GetMapping("/items/{id}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public ItemDto getItem(@PathVariable Long id) {
        return itemService.getById(id);
    }

    @PostMapping("/items")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_CATALOG', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public ItemDto createItem(@Valid @RequestBody CreateItemRequest req) {
        return itemService.create(req);
    }

    @PutMapping("/items/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_CATALOG', 'PERM_PHARMACY_MANAGE')")
    public ItemDto updateItem(@PathVariable Long id, @Valid @RequestBody CreateItemRequest req) {
        return itemService.update(id, req);
    }

    @DeleteMapping("/items/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_CATALOG', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(@PathVariable Long id) {
        itemService.delete(id);
    }

    // --- Batches & Expiry ---
    @GetMapping("/batches")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<BatchDto> listBatches() {
        return batchService.listAvailable();
    }

    @GetMapping("/batches/item/{itemId}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<BatchDto> listBatchesByItem(@PathVariable Long itemId) {
        return batchService.listByItem(itemId);
    }

    @GetMapping("/batches/expiring")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<BatchDto> listExpiringBatches(@RequestParam(defaultValue = "60") int days) {
        return batchService.listExpiring(days);
    }

    @GetMapping("/batches/expired")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<BatchDto> listExpiredBatches() {
        return batchService.listExpired();
    }

    @PostMapping("/batches/{id}/discard")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_CATALOG', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void discardBatch(@PathVariable Long id) {
        batchService.discardBatch(id);
    }

    // --- Wholesalers ---
    @GetMapping("/wholesalers")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<WholesalerDto> listWholesalers() {
        return wholesalerService.list();
    }

    @PostMapping("/wholesalers")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public WholesalerDto createWholesaler(@Valid @RequestBody CreateWholesalerRequest req) {
        return wholesalerService.create(req);
    }

    @PutMapping("/wholesalers/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    public WholesalerDto updateWholesaler(@PathVariable Long id, @Valid @RequestBody CreateWholesalerRequest req) {
        return wholesalerService.update(id, req);
    }

    @DeleteMapping("/wholesalers/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteWholesaler(@PathVariable Long id) {
        wholesalerService.delete(id);
    }

    // --- Resellers ---
    @GetMapping("/resellers")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<ResellerDto> listResellers() {
        return resellerService.list();
    }

    @PostMapping("/resellers")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public ResellerDto createReseller(@Valid @RequestBody CreateResellerRequest req) {
        return resellerService.create(req);
    }

    @PutMapping("/resellers/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    public ResellerDto updateReseller(@PathVariable Long id, @Valid @RequestBody CreateResellerRequest req) {
        return resellerService.update(id, req);
    }

    @DeleteMapping("/resellers/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteReseller(@PathVariable Long id) {
        resellerService.delete(id);
    }

    // --- Purchases (Inward GRN) ---
    @GetMapping("/purchases")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE', 'PERM_PHARMACY_READ')")
    public Page<PurchaseSummaryDto> listPurchases(@PageableDefault(size = 20) Pageable pageable) {
        return purchaseService.list(pageable);
    }

    @PostMapping("/purchases")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public PurchaseSummaryDto createPurchase(@Valid @RequestBody CreatePurchaseRequest req) {
        return purchaseService.createPurchase(req);
    }

    @PostMapping("/purchases/{id}/pay")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE', 'PERM_ACCOUNTING_WRITE', 'PERM_ACCOUNTING_POST')")
    public PurchaseSummaryDto payPurchase(@PathVariable Long id, @Valid @RequestBody PayPurchaseRequest req) {
        return purchaseService.payPurchase(id, req);
    }

    // --- Dispense / Counter Sales (POS) ---
    @GetMapping("/sales")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<SaleReceiptDto> listSales(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "false") boolean unpaidOnly,
            @PageableDefault(size = 20) Pageable pageable) {
        if ((search != null && !search.isBlank()) || unpaidOnly) {
            return dispenseService.searchSales(search, unpaidOnly, pageable);
        }
        return dispenseService.listSales(pageable);
    }

    @GetMapping("/sales/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<SaleReceiptDto> listSalesByPatient(@PathVariable Long patientId) {
        return dispenseService.listSalesByPatient(patientId);
    }

    @PostMapping("/sales/{id}/collect-payment")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    public SaleReceiptDto collectSalePayment(@PathVariable Long id, @Valid @RequestBody CollectSalePaymentRequest req) {
        return dispenseService.collectPayment(id, req);
    }

    @GetMapping("/sales/{id}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public SaleReceiptDto getSale(@PathVariable Long id) {
        return dispenseService.getSaleById(id);
    }

    @GetMapping("/sales/by-invoice")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public SaleReceiptDto getSaleByInvoice(@RequestParam String invoiceNumber) {
        return dispenseService.getSaleByInvoiceNumber(invoiceNumber);
    }

    @PostMapping("/dispense")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    @ResponseStatus(HttpStatus.CREATED)
    public SaleReceiptDto dispense(@Valid @RequestBody CreateDispenseRequest req) {
        return dispenseService.dispense(req);
    }

    // --- Customer Sales Returns / IRD Credit Notes (फिर्ता बिल) ---
    @GetMapping("/returns/sales")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<SaleReturnDto> listSaleReturns(@PageableDefault(size = 20) Pageable pageable) {
        return returnService.listSaleReturns(pageable);
    }

    @GetMapping("/returns/sales/{id}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public SaleReturnDto getSaleReturn(@PathVariable Long id) {
        return returnService.getSaleReturn(id);
    }

    @PostMapping("/returns/sales")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    @ResponseStatus(HttpStatus.CREATED)
    public SaleReturnDto createSaleReturn(@Valid @RequestBody CreateSaleReturnRequest req) {
        return returnService.createSaleReturn(req);
    }

    // --- Supplier Expiry / Debit Notes ---
    @GetMapping("/returns/suppliers")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<SupplierReturnDto> listSupplierReturns(@PageableDefault(size = 20) Pageable pageable) {
        return returnService.listSupplierReturns(pageable);
    }

    @PostMapping("/returns/suppliers")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public SupplierReturnDto createSupplierReturn(@Valid @RequestBody CreateSupplierReturnRequest req) {
        return returnService.createSupplierReturn(req);
    }

    // --- Narcotics & Schedule H / G Controlled Drug Register ---
    @GetMapping("/narcotics/logs")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_NARCOTICS', 'PERM_PHARMACY_MANAGE')")
    public Page<NarcoticLogDto> listNarcoticLogs(@RequestParam(required = false) String query,
                                                 @PageableDefault(size = 20) Pageable pageable) {
        return narcoticService.listLogs(query, pageable);
    }

    @PostMapping("/narcotics/logs")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_NARCOTICS', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public NarcoticLogDto recordNarcoticLog(@Valid @RequestBody RecordNarcoticLogRequest req) {
        return narcoticService.recordLog(req);
    }

    // --- Doctor E-Prescription Direct Dispense Queue ---
    @GetMapping("/prescriptions")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<PrescriptionDto> listPrescriptions(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String status,
            @PageableDefault(size = 20) Pageable pageable) {
        return prescriptionService.list(query, status, pageable);
    }

    @GetMapping("/prescriptions/{number}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public PrescriptionDto getPrescription(@PathVariable String number) {
        return prescriptionService.getByNumber(number);
    }

    @GetMapping("/prescriptions/patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<PrescriptionDto> getPatientPrescriptions(@PathVariable Long patientId) {
        return prescriptionService.getPendingByPatient(patientId);
    }

    @GetMapping("/prescriptions/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<PrescriptionDto> getAllPatientPrescriptions(@PathVariable Long patientId) {
        return prescriptionService.getAllByPatient(patientId);
    }

    @PostMapping("/prescriptions")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    @ResponseStatus(HttpStatus.CREATED)
    public PrescriptionDto createPrescription(@Valid @RequestBody CreatePrescriptionRequest req) {
        return prescriptionService.createPrescription(req);
    }

    @PostMapping("/prescriptions/{number}/dispensed")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    public void markPrescriptionDispensed(@PathVariable String number) {
        prescriptionService.markDispensed(number);
    }

    // --- Clinical Drug-Drug Interactions (DDI) & Allergy Safety Alerts ---
    @PostMapping("/safety/check")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_READ', 'PERM_PHARMACY_DISPENSE')")
    public DrugSafetyCheckResponse checkSafety(@RequestBody CheckSafetyRequest req) {
        return safetyService.checkSafety(req);
    }

    @GetMapping("/safety/interactions")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<np.com.lims.pharmacy.entity.PharmacyDrugInteraction> listInteractionRules() {
        return safetyService.listAllRules();
    }

    // --- Chronic Patient Medication Refill Tracker & SMS Reminders ---
    @GetMapping("/refills")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<RefillScheduleDto> listRefills(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 20) Pageable pageable) {
        return refillService.searchRefills(status, query, pageable);
    }

    @GetMapping("/refills/stats")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public RefillStatsDto getRefillStats() {
        return refillService.getStats();
    }

    @PostMapping("/refills")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    @ResponseStatus(HttpStatus.CREATED)
    public RefillScheduleDto createRefillSchedule(@Valid @RequestBody CreateRefillRequest req) {
        return refillService.createSchedule(req);
    }

    @PostMapping("/refills/{id}/send-reminder")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    public RefillScheduleDto sendRefillReminder(@PathVariable Long id) {
        return refillService.sendSmsReminder(id);
    }

    @PostMapping("/refills/{id}/refilled")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_DISPENSE')")
    public RefillScheduleDto markRefilled(@PathVariable Long id) {
        return refillService.markRefilled(id);
    }

    // --- Smart Re-Order Intelligence & Purchase Orders ---
    @GetMapping("/reorder/recommendations")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<ReorderRecommendationDto> getReorderRecommendations(
            @RequestParam(required = false, defaultValue = "ALL") String urgency,
            @RequestParam(required = false) Long wholesalerId,
            @RequestParam(required = false) String query) {
        return reorderService.getRecommendations(urgency, wholesalerId, query);
    }

    @GetMapping("/reorder/summary")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public ReorderIntelligenceSummaryDto getReorderSummary() {
        return reorderService.getSummary();
    }

    @PostMapping("/purchase-orders")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public PurchaseOrderDto createPurchaseOrder(@Valid @RequestBody CreatePurchaseOrderRequest req,
                                                java.security.Principal principal) {
        String username = principal != null ? principal.getName() : "Pharmacist";
        return reorderService.createPurchaseOrder(req, username);
    }

    @GetMapping("/purchase-orders")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<PurchaseOrderDto> listPurchaseOrders(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long wholesalerId,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 20) Pageable pageable) {
        return reorderService.listPurchaseOrders(status, wholesalerId, query, pageable);
    }

    @GetMapping("/purchase-orders/{id}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public PurchaseOrderDto getPurchaseOrder(@PathVariable Long id) {
        return reorderService.getPurchaseOrder(id);
    }

    @PatchMapping("/purchase-orders/{id}/status")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    public PurchaseOrderDto updatePurchaseOrderStatus(@PathVariable Long id, @RequestParam String status) {
        return reorderService.updateStatus(id, status);
    }

    // Inpatient (IPD) Ward Drug Requisitions & Indenting
    @PostMapping("/ward-indents")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_WARD_INDENT', 'PERM_PHARMACY_MANAGE', 'PERM_PHARMACY_DISPENSE')")
    @ResponseStatus(HttpStatus.CREATED)
    public WardIndentDto createWardIndent(@Valid @RequestBody CreateWardIndentRequest req) {
        return wardIndentService.createIndent(req);
    }

    @GetMapping("/ward-indents")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<WardIndentDto> listWardIndents(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String wardName,
            @RequestParam(required = false) String urgency,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 20) Pageable pageable) {
        return wardIndentService.searchIndents(status, wardName, urgency, query, pageable);
    }

    @GetMapping("/ward-indents/{id}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public WardIndentDto getWardIndent(@PathVariable Long id) {
        return wardIndentService.getIndentById(id);
    }

    @PostMapping("/ward-indents/{id}/fulfill")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_DISPENSE', 'PERM_PHARMACY_MANAGE')")
    public WardIndentDto fulfillWardIndent(@PathVariable Long id,
                                           @RequestBody(required = false) FulfillWardIndentRequest req,
                                           java.security.Principal principal) {
        String username = (req != null && req.dispensedBy() != null)
                ? req.dispensedBy()
                : (principal != null ? principal.getName() : "Central Pharmacist");
        FulfillWardIndentRequest payload = new FulfillWardIndentRequest(
                username,
                req != null ? req.notes() : null,
                req != null ? req.items() : null
        );
        return wardIndentService.fulfillIndent(id, payload);
    }

    @PostMapping("/ward-indents/{id}/cancel")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_MANAGE', 'PERM_PHARMACY_DISPENSE')")
    public WardIndentDto cancelWardIndent(@PathVariable Long id,
                                          @RequestParam(required = false) String reason) {
        return wardIndentService.cancelIndent(id, reason);
    }

    @GetMapping("/ward-indents/summary")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public WardIndentSummaryDto getWardIndentSummary() {
        return wardIndentService.getSummary();
    }

    // Satellite Dispensaries & Stock Transfers (STO)
    @GetMapping("/stores")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public List<PharmacyStoreDto> listStores() {
        return stockTransferService.listStores();
    }

    @PostMapping("/stock-transfers")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public StockTransferDto createStockTransfer(@Valid @RequestBody CreateStockTransferRequest req) {
        return stockTransferService.createTransfer(req);
    }

    @GetMapping("/stock-transfers")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public Page<StockTransferDto> listStockTransfers(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long sourceStoreId,
            @RequestParam(required = false) Long destStoreId,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 20) Pageable pageable) {
        return stockTransferService.searchTransfers(status, sourceStoreId, destStoreId, query, pageable);
    }

    @GetMapping("/stock-transfers/{id}")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public StockTransferDto getStockTransfer(@PathVariable Long id) {
        return stockTransferService.getTransferById(id);
    }

    @PostMapping("/stock-transfers/{id}/dispatch")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE', 'PERM_PHARMACY_DISPENSE')")
    public StockTransferDto dispatchStockTransfer(@PathVariable Long id,
                                                  @RequestBody(required = false) DispatchStockTransferRequest req,
                                                  java.security.Principal principal) {
        String username = (req != null && req.dispatchedBy() != null)
                ? req.dispatchedBy()
                : (principal != null ? principal.getName() : "Central Dispatch Pharmacist");
        DispatchStockTransferRequest payload = new DispatchStockTransferRequest(
                username,
                req != null ? req.notes() : null,
                req != null ? req.items() : null
        );
        return stockTransferService.dispatchTransfer(id, payload);
    }

    @PostMapping("/stock-transfers/{id}/receive")
    @PreAuthorize("hasAnyAuthority('PERM_PHARMACY_PURCHASE', 'PERM_PHARMACY_MANAGE', 'PERM_PHARMACY_DISPENSE')")
    public StockTransferDto receiveStockTransfer(@PathVariable Long id,
                                                 @RequestBody(required = false) ReceiveStockTransferRequest req,
                                                 java.security.Principal principal) {
        String username = (req != null && req.receivedBy() != null)
                ? req.receivedBy()
                : (principal != null ? principal.getName() : "Satellite In-Charge");
        ReceiveStockTransferRequest payload = new ReceiveStockTransferRequest(
                username,
                req != null ? req.notes() : null
        );
        return stockTransferService.receiveTransfer(id, payload);
    }

    @GetMapping("/stock-transfers/summary")
    @PreAuthorize("hasAuthority('PERM_PHARMACY_READ')")
    public StockTransferSummaryDto getStockTransferSummary() {
        return stockTransferService.getSummary();
    }
}
