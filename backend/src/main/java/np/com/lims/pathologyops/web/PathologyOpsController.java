package np.com.lims.pathologyops.web;

import jakarta.validation.Valid;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.*;
import np.com.lims.pathologyops.service.PathologyOpsService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/pathology-ops")
public class PathologyOpsController {

    private final PathologyOpsService service;
    private final np.com.lims.pathologyops.service.ClientLedgerService clientLedgerService;
    private final np.com.lims.pathologyops.service.ClientRateService clientRateService;

    public PathologyOpsController(PathologyOpsService service,
                                  np.com.lims.pathologyops.service.ClientLedgerService clientLedgerService,
                                  np.com.lims.pathologyops.service.ClientRateService clientRateService) {
        this.service = service;
        this.clientLedgerService = clientLedgerService;
        this.clientRateService = clientRateService;
    }

    // --- 1. Analyzers & LIS Bridge ---

    @GetMapping("/analyzers")
    @PreAuthorize("hasAuthority('PERM_RESULT_READ')")
    public List<AnalyzerResponse> listAnalyzers() {
        return service.listAnalyzers();
    }

    @PostMapping("/analyzers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_TEST_CATALOG_WRITE')")
    public AnalyzerResponse createAnalyzer(@Valid @RequestBody AnalyzerRequest req) {
        return service.createAnalyzer(req);
    }

    @PutMapping("/analyzers/{id}")
    @PreAuthorize("hasAuthority('PERM_TEST_CATALOG_WRITE')")
    public AnalyzerResponse updateAnalyzer(@PathVariable Long id, @Valid @RequestBody AnalyzerRequest req) {
        return service.updateAnalyzer(id, req);
    }

    @PostMapping("/analyzers/{id}/rotate-key")
    @PreAuthorize("hasAuthority('PERM_TEST_CATALOG_WRITE')")
    public AnalyzerResponse rotateAnalyzerKey(@PathVariable Long id) {
        return service.rotateAnalyzerKey(id);
    }

    @GetMapping("/analyzers/{id}/worklist")
    @PreAuthorize("hasAuthority('PERM_RESULT_READ')")
    public WorklistResponse queryWorklist(@PathVariable Long id, @RequestParam String barcode) {
        return service.queryWorklistForAnalyzer(id, barcode);
    }

    @GetMapping("/analyzers/messages")
    @PreAuthorize("hasAuthority('PERM_RESULT_READ')")
    public List<AnalyzerMessageResponse> listAnalyzerMessages() {
        return service.listAnalyzerMessages();
    }

    @PostMapping("/analyzers/ingest")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RESULT_ENTER')")
    public List<AnalyzerMessageResponse> ingestAnalyzerPayload(@Valid @RequestBody AnalyzerIngestRequest req) {
        return service.ingestAnalyzerPayload(req);
    }

    @PostMapping("/analyzers/messages/{id}/apply")
    @PreAuthorize("hasAuthority('PERM_RESULT_ENTER')")
    public AnalyzerMessageResponse markMessageApplied(@PathVariable Long id) {
        return service.markMessageApplied(id);
    }

    // --- 2. B2B Partners & Sample Outsourcing ---

    @GetMapping("/partners")
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_READ')")
    public List<B2bPartnerResponse> listPartners(@RequestParam(required = false) String type) {
        return service.listPartners(type);
    }

    @PostMapping("/partners")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_WRITE')")
    public B2bPartnerResponse createPartner(@Valid @RequestBody B2bPartnerRequest req) {
        return service.createPartner(req);
    }

    @PostMapping("/partners/{id}/rotate-portal-token")
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_WRITE')")
    public B2bPartnerResponse rotatePartnerPortalToken(@PathVariable Long id) {
        return service.rotatePartnerPortalToken(id);
    }

    @PatchMapping("/partners/{id}/portal-toggle")
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_WRITE')")
    public B2bPartnerResponse setPartnerPortalEnabled(@PathVariable Long id, @RequestParam boolean enabled) {
        return service.setPartnerPortalEnabled(id, enabled);
    }

    @PatchMapping("/partners/{id}/settings")
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_WRITE')")
    public B2bPartnerResponse updatePartnerSettings(
            @PathVariable Long id,
            @RequestBody B2bPartnerSettingsRequest req) {
        return service.updatePartnerSettings(id, req);
    }

    /**
     * Commercial B2B data — negotiated prices and the receivables book — reads at
     * {@code PERM_REPORTING_READ}, the same authority {@code /revenue/*} uses for the same class of
     * data. It was {@code PERM_LAB_ORDER_READ}, which all nine seeded roles hold, so a sample
     * collector or a referring doctor could pull every client's negotiated price list and the aged
     * receivables book straight out of the API.
     */
    @GetMapping("/partners/{id}/rates")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public List<PartnerRateResponse> listPartnerRates(@PathVariable Long id) {
        return service.listPartnerRates(id);
    }

    /**
     * Rewriting a negotiated contract price is a commercial act, not order entry, so it needs a
     * financial authority rather than {@code PERM_LAB_ORDER_WRITE} — which exists so a desk can
     * key in a requisition.
     */
    @PutMapping("/partners/{id}/rates")
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public PartnerRateResponse upsertPartnerRate(
            @PathVariable Long id,
            @Valid @RequestBody PartnerRateRequest req) {
        return service.upsertPartnerRate(id, req);
    }

    /** Reverts a test to the partner's default discount — priced data, see {@link #upsertPartnerRate}. */
    @DeleteMapping("/partners/{id}/rates/{testId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public void deletePartnerRate(@PathVariable Long id, @PathVariable Long testId) {
        service.deletePartnerRate(id, testId);
    }

    /** Commercial data — see the note on {@link #listPartnerRates}. */
    @GetMapping("/partners/{id}/ledger")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public B2bStatementResponse getPartnerStatement(
            @PathVariable Long id,
            @RequestParam(required = false) java.time.LocalDate from,
            @RequestParam(required = false) java.time.LocalDate to) {
        return service.getPartnerStatement(id, from, to);
    }

    /**
     * The catalogue priced for one client, so the order builder's test picker can show the price
     * that will actually be charged rather than the walk-in price.
     */
    @GetMapping("/partners/{id}/price-list")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public List<PartnerCatalogItem> clientPriceList(@PathVariable Long id) {
        return clientRateService.priceCatalogueFor(id);
    }

    /** Who owes money and how late it is, worst first. Clients who are square are omitted. */
    @GetMapping("/partners/receivables")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public List<np.com.lims.pathologyops.service.ClientLedgerService.Ageing> clientReceivables() {
        return clientLedgerService.ageingForAllClients();
    }

    /** Commercial data — see the note on {@link #listPartnerRates}. */
    @GetMapping("/partners/{id}/receivables")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public np.com.lims.pathologyops.service.ClientLedgerService.Ageing clientReceivable(@PathVariable Long id) {
        return clientLedgerService.ageingFor(id);
    }

    /**
     * Posts against a client's receivables ledger. {@code B2bPaymentRequest} accepts
     * {@code PAYMENT | CREDIT_NOTE | ADJUSTMENT | CHARGE}: a PAYMENT settles invoices oldest-first,
     * and a CREDIT_NOTE or ADJUSTMENT writes an arbitrary signed delta against what the client owes
     * — an unapproved write-off by another name. {@code PERM_LAB_ORDER_WRITE} was therefore the
     * wrong gate; every comparable path in the codebase requires a financial authority
     * ({@code PERM_PAYMENT_WRITE}, {@code PERM_REFUND_APPROVE}, {@code PERM_ACCOUNTING_POST}).
     */
    @PostMapping("/partners/{id}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public B2bLedgerEntryResponse recordPartnerPayment(
            @PathVariable Long id,
            @Valid @RequestBody B2bPaymentRequest req) {
        return service.recordPartnerPayment(id, req);
    }

    @GetMapping("/outsource")
    @PreAuthorize("hasAuthority('PERM_SAMPLE_READ')")
    public List<OutsourceOrderResponse> listOutsourceOrders() {
        return service.listOutsourceOrders();
    }

    @PostMapping("/outsource")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_WRITE')")
    public OutsourceOrderResponse createOutsourceOrder(@Valid @RequestBody OutsourceOrderRequest req) {
        return service.createOutsourceOrder(req);
    }

    @PatchMapping("/outsource/{id}/status")
    @PreAuthorize("hasAuthority('PERM_SAMPLE_RECEIVE')")
    public OutsourceOrderResponse updateOutsourceStatus(@PathVariable Long id, @Valid @RequestBody OutsourceStatusRequest req) {
        return service.updateOutsourceStatus(id, req);
    }

    @PostMapping("/outsource/{id}/accession")
    @PreAuthorize("hasAuthority('PERM_SAMPLE_RECEIVE')")
    public OutsourceOrderResponse accessionInboundTransfer(@PathVariable Long id) {
        return service.accessionInboundTransfer(id);
    }

    // --- 3. Home Sample Collection ---

    @GetMapping("/home-collections")
    @PreAuthorize("hasAuthority('PERM_SAMPLE_READ')")
    public List<HomeCollectionResponse> listHomeCollections() {
        return service.listHomeCollections();
    }

    @PostMapping("/home-collections")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_LAB_ORDER_WRITE')")
    public HomeCollectionResponse createHomeCollection(@Valid @RequestBody HomeCollectionRequest req) {
        return service.createHomeCollection(req);
    }

    @PatchMapping("/home-collections/{id}/status")
    @PreAuthorize("hasAuthority('PERM_SAMPLE_COLLECT')")
    public HomeCollectionResponse updateHomeCollectionStatus(@PathVariable Long id, @Valid @RequestBody HomeCollectionStatusRequest req) {
        return service.updateHomeCollectionStatus(id, req);
    }

    // --- 4. WhatsApp Delivery ---

    @GetMapping("/whatsapp")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public List<WhatsappDispatchResponse> listWhatsappDispatches() {
        return service.listWhatsappDispatches();
    }

    @PostMapping("/whatsapp/send")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_REPORT_DELIVER')")
    public WhatsappDispatchResponse logWhatsappDispatch(@Valid @RequestBody WhatsappDispatchRequest req) {
        return service.logWhatsappDispatch(req);
    }

    // --- 5. Histopathology, IHC & Molecular Pathology ---

    @GetMapping("/histopathology")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public List<HistopathResponse> listHistopathReports(@RequestParam(required = false) String category) {
        return service.listHistopathReports(category);
    }

    @PostMapping("/histopathology")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RESULT_ENTER')")
    public HistopathResponse createHistopathReport(@Valid @RequestBody HistopathRequest req) {
        return service.createHistopathReport(req);
    }

    @PutMapping("/histopathology/{id}")
    @PreAuthorize("hasAuthority('PERM_RESULT_ENTER')")
    public HistopathResponse updateHistopathReport(@PathVariable Long id, @Valid @RequestBody HistopathRequest req) {
        return service.updateHistopathReport(id, req);
    }

    @PostMapping("/histopathology/{id}/finalize")
    @PreAuthorize("hasAuthority('PERM_RESULT_APPROVE')")
    public HistopathResponse finalizeHistopathReport(@PathVariable Long id) {
        return service.finalizeHistopathReport(id);
    }
}
