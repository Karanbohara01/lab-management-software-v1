package np.com.lims.platform.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.platform.PlatformOpsService;
import np.com.lims.platform.dto.PlatformOpsDtos.CrossTenantAuditItem;
import np.com.lims.platform.dto.PlatformOpsDtos.RevenueIntelligenceResponse;
import np.com.lims.platform.dto.PlatformOpsDtos.SupportSessionRequest;
import np.com.lims.platform.dto.PlatformOpsDtos.SupportSessionResponse;
import np.com.lims.platform.dto.PlatformOpsDtos.SystemHealthResponse;
import np.com.lims.platform.dto.PlatformOpsDtos.TenantHealthProfile;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/platform/ops")
@PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")
public class PlatformOpsController {

    private final PlatformOpsService opsService;

    public PlatformOpsController(PlatformOpsService opsService) {
        this.opsService = opsService;
    }

    @GetMapping("/health")
    public SystemHealthResponse systemHealth() {
        return opsService.systemHealth();
    }

    @GetMapping("/revenue")
    public RevenueIntelligenceResponse revenueIntelligence() {
        return opsService.revenueIntelligence();
    }

    @GetMapping("/organizations/{id}/health")
    public TenantHealthProfile tenantHealth(@PathVariable Long id) {
        return opsService.tenantHealthProfile(id);
    }

    @PostMapping("/organizations/{orgId}/users/{userId}/revoke-sessions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeUserSessions(@PathVariable Long orgId, @PathVariable Long userId) {
        opsService.revokeTenantUserSessions(orgId, userId);
    }

    @PostMapping("/organizations/{id}/support-session")
    public SupportSessionResponse startSupportSession(
            @PathVariable Long id,
            @Valid @RequestBody SupportSessionRequest request) {
        return opsService.startReadOnlySupportSession(id, request.reason());
    }

    @GetMapping("/audit")
    public PageResponse<CrossTenantAuditItem> globalAudit(
            @RequestParam(required = false) Long organizationId,
            @RequestParam(required = false) String module,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 25) Pageable pageable) {
        return opsService.searchGlobalAudit(organizationId, module, action, query, pageable);
    }
}
