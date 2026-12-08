package np.com.lims.pathologyops.web;

import jakarta.validation.Valid;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.*;
import np.com.lims.pathologyops.service.PathologyOpsService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * Public, token-authenticated B2B Client Hospital / Collection Center / Reference Lab Portal.
 *
 * <p>Allows external partner clinics and hospitals to:
 * <ul>
 *   <li>Browse the host lab's active test catalog with their negotiated B2B discount rates</li>
 *   <li>Send samples (INBOUND transfers), mark courier dispatch, track live lab status, and view/download reports</li>
 *   <li>Receive samples sent from the host hospital (OUTBOUND transfers), confirm receipt, update status, and submit/upload reports</li>
 * </ul>
 * Scoped strictly to the partner's owning tenant via {@code portalToken} (see {@code PathologyOpsService.runWithPartnerToken}).
 */
@RestController
@RequestMapping("/partner-portal")
public class PartnerPortalController {

    private final PathologyOpsService service;

    public PartnerPortalController(PathologyOpsService service) {
        this.service = service;
    }

    @GetMapping("/{token}")
    public PartnerPortalSummary summary(@PathVariable String token) {
        return service.getPartnerPortalSummary(token);
    }

    @PostMapping("/{token}/samples")
    @ResponseStatus(HttpStatus.CREATED)
    public OutsourceOrderResponse submitSample(
            @PathVariable String token,
            @Valid @RequestBody PartnerSendSampleRequest req) {
        return service.partnerSubmitSample(token, req);
    }

    @PatchMapping("/{token}/samples/{id}/status")
    public OutsourceOrderResponse updateTransfer(
            @PathVariable String token,
            @PathVariable Long id,
            @Valid @RequestBody PartnerUpdateTransferRequest req) {
        return service.partnerUpdateTransfer(token, id, req);
    }
}
