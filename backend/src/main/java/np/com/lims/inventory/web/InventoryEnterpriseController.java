package np.com.lims.inventory.web;

import jakarta.validation.Valid;
import np.com.lims.inventory.InventoryEnterpriseService;
import np.com.lims.inventory.dto.InventoryDtos.*;
import np.com.lims.inventory.entity.InventoryRequisition;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.RequestPart;
import np.com.lims.inventory.ReagentBomCsvWriter;
import np.com.lims.inventory.ReagentBomImportService;
import np.com.lims.inventory.ReagentConsumptionService;
import np.com.lims.inventory.dto.InventoryDtos.ConsumptionShortfallRow;
import np.com.lims.inventory.dto.InventoryDtos.BomImportResult;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/inventory")
public class InventoryEnterpriseController {

    private final InventoryEnterpriseService service;
    private final ReagentBomImportService importService;
    private final ReagentConsumptionService consumptionService;

    public InventoryEnterpriseController(InventoryEnterpriseService service,
                                         ReagentBomImportService importService,
                                         ReagentConsumptionService consumptionService) {
        this.service = service;
        this.importService = importService;
        this.consumptionService = consumptionService;
    }

    @GetMapping("/lots")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<LotQueueRow> listLotQueue(@RequestParam(defaultValue = "ATTENTION") String filter) {
        return service.listLotQueue(filter);
    }

    @GetMapping("/bom")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<TestBomResponse> listBom(
            @RequestParam(required = false) Long testId,
            @RequestParam(required = false) Long itemId) {
        return service.listBom(testId, itemId);
    }

    @PostMapping("/bom")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public TestBomResponse upsertBom(@Valid @RequestBody TestBomUpsertRequest request) {
        return service.upsertBom(request);
    }

    /**
     * The current recipes, or — with {@code includeUnmapped} — a worksheet with a row for every
     * analyte test that has none yet. The worksheet is how a lab with a large catalogue actually
     * gets started: fill the quantities in Excel and upload it back.
     */
    @GetMapping("/bom/export")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public ResponseEntity<byte[]> exportBom(@RequestParam(defaultValue = "false") boolean includeUnmapped) {
        return download("reagent-bom.csv", service.exportBomCsv(includeUnmapped));
    }

    @GetMapping("/bom/import/template")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public ResponseEntity<byte[]> bomTemplate() {
        return download("reagent-bom-template.csv", ReagentBomCsvWriter.template());
    }

    /**
     * Previews by default. The commit path upserts on (test, item), so a slightly wrong file would
     * overwrite every recipe with no undo — the caller previews, then applies.
     */
    @PostMapping(value = "/bom/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public BomImportResult importBom(@RequestPart("file") MultipartFile file,
                                     @RequestParam(defaultValue = "true") boolean dryRun) {
        return importService.importCsv(file, dryRun);
    }

    @GetMapping("/consumption/shortfalls")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<ConsumptionShortfallRow> shortfalls(@RequestParam(defaultValue = "7") int days) {
        return consumptionService.recentShortfalls(days);
    }

    @DeleteMapping("/bom/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public void deleteBom(@PathVariable Long id) {
        service.deleteBom(id);
    }

    @GetMapping("/analytics/cost-per-test")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<CostPerTestRow> costPerTest() {
        return service.costPerTestReport();
    }

    @GetMapping("/analytics/valuation")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public InventoryValuationReport valuation() {
        return service.valuationReport();
    }

    @GetMapping("/requisitions")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<RequisitionResponse> listRequisitions(
            @RequestParam(required = false) InventoryRequisition.Status status) {
        return service.listRequisitions(status);
    }

    @PostMapping("/requisitions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public RequisitionResponse createRequisition(@Valid @RequestBody RequisitionCreateRequest request) {
        return service.createRequisition(request);
    }

    @PostMapping("/requisitions/{id}/issue")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public RequisitionResponse issueRequisition(
            @PathVariable Long id,
            @RequestBody(required = false) RequisitionActionRequest request) {
        return service.issueRequisition(id, request);
    }

    @PostMapping("/requisitions/{id}/reject")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public RequisitionResponse rejectRequisition(
            @PathVariable Long id,
            @RequestBody(required = false) RequisitionActionRequest request) {
        return service.rejectRequisition(id, request);
    }

    @GetMapping("/cold-chain")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<ColdChainLogResponse> listColdChain() {
        return service.listColdChainLogs();
    }

    @PostMapping("/cold-chain")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public ColdChainLogResponse logColdChain(@Valid @RequestBody ColdChainCreateRequest request) {
        return service.logColdChainTemp(request);
    }

    @GetMapping("/cycle-counts")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public List<CycleCountResponse> listCycleCounts() {
        return service.listCycleCounts();
    }

    @PostMapping("/cycle-counts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public CycleCountResponse recordCycleCount(@Valid @RequestBody CycleCountRequest request) {
        return service.recordCycleCount(request);
    }

    private static ResponseEntity<byte[]> download(String filename, String body) {
        byte[] bytes = body.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + filename + "\"")
                .header(org.springframework.http.HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
                .body(bytes);
    }
}
