package np.com.lims.platform.web;

import np.com.lims.common.api.PageResponse;
import np.com.lims.platform.PlatformOpsService;
import np.com.lims.platform.dto.PlatformOpsDtos.CrossTenantAuditItem;
import np.com.lims.platform.dto.PlatformOpsDtos.SystemHealthResponse;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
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
