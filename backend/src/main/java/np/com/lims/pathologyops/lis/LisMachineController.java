package np.com.lims.pathologyops.lis;

import np.com.lims.pathologyops.dto.PathologyOpsDtos.*;
import np.com.lims.pathologyops.service.PathologyOpsService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Machine-to-cloud LIS interface consumed directly by local lab edge bridge agents
 * (ASTM E1381/E1394 serial/TCP or HL7 v2.x MLLP listeners).
 *
 * <p>Authenticated strictly via the per-analyzer {@code X-Analyzer-Key} header (never relies on
 * user JWTs), which resolves both the active {@code LabAnalyzer} and its owning tenant
 * {@code organizationId}, enabling Hibernate's {@code tenantFilter} before touching any sample or
 * result rows.
 */
@RestController
@RequestMapping("/lis")
public class LisMachineController {

    private final PathologyOpsService service;

    public LisMachineController(PathologyOpsService service) {
        this.service = service;
    }

    @PostMapping("/heartbeat")
    public MachineHeartbeatResponse heartbeat(@RequestHeader(value = "X-Analyzer-Key", required = false) String apiKey) {
        return service.machineHeartbeat(apiKey);
    }

    @PostMapping(value = "/ingest", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public List<AnalyzerMessageResponse> ingestJson(
            @RequestHeader(value = "X-Analyzer-Key", required = false) String apiKey,
            @RequestBody MachineIngestRequest req) {
        return service.machineIngest(apiKey, req.format(), req.sampleBarcode(), req.rawPayload(), req.results());
    }

    @PostMapping(value = "/ingest", consumes = { MediaType.TEXT_PLAIN_VALUE, "application/hl7-v2", "application/astm" })
    @ResponseStatus(HttpStatus.CREATED)
    public List<AnalyzerMessageResponse> ingestRawText(
            @RequestHeader(value = "X-Analyzer-Key", required = false) String apiKey,
            @RequestParam(required = false) String format,
            @RequestParam(required = false) String barcode,
            @RequestBody String rawPayload) {
        return service.machineIngest(apiKey, format, barcode, rawPayload, null);
    }

    /** Bidirectional Host-Query endpoint: returns ordered tests & machine codes for a scanned tube barcode. */
    @GetMapping("/worklist/{barcode}")
    public WorklistResponse queryWorklist(
            @RequestHeader(value = "X-Analyzer-Key", required = false) String apiKey,
            @PathVariable String barcode) {
        return service.machineQueryWorklist(apiKey, barcode);
    }
}
