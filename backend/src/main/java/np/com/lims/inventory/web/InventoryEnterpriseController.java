package np.com.lims.inventory.web;

import jakarta.validation.Valid;
import np.com.lims.inventory.InventoryEnterpriseService;
import np.com.lims.inventory.dto.InventoryDtos.*;
import np.com.lims.inventory.entity.InventoryRequisition;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/inventory")
public class InventoryEnterpriseController {

    private final InventoryEnterpriseService service;

    public InventoryEnterpriseController(InventoryEnterpriseService service) {
        this.service = service;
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
}
