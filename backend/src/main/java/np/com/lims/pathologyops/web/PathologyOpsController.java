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

    public PathologyOpsController(PathologyOpsService service) {
        this.service = service;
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

    // --- 5. Histopathology & Cytology ---

    @GetMapping("/histopathology")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public List<HistopathResponse> listHistopathReports() {
        return service.listHistopathReports();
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
