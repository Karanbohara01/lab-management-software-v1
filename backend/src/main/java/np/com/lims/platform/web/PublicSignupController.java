package np.com.lims.platform.web;

import jakarta.validation.Valid;
import np.com.lims.platform.PlatformService;
import np.com.lims.platform.dto.PlatformDtos.OrganizationDetail;
import np.com.lims.platform.dto.PlatformDtos.PlanDto;
import np.com.lims.platform.dto.PlatformDtos.PublicSignupRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Public, unauthenticated signup — a clinic can create its own trial account without a platform
 * admin's involvement. Deliberately a separate controller/path from {@code PlatformController}
 * (which stays entirely behind {@code PERM_PLATFORM_MANAGE}) rather than exempting one method,
 * so the permit-all surface is a single, obviously-named path — see {@code SecurityConfig}'s
 * {@code PUBLIC_ENDPOINTS}.
 */
@RestController
@RequestMapping("/public")
public class PublicSignupController {

    private final PlatformService service;

    public PublicSignupController(PlatformService service) {
        this.service = service;
    }

    @GetMapping("/plans")
    public List<PlanDto> plans() {
        return service.publicPlans();
    }

    /**
     * Binds {@link PublicSignupRequest}, never {@code CreateOrganizationRequest}. That record
     * carries no {@code organizationType} and no {@code modules} component at all, so this
     * anonymous endpoint has nothing through which a caller could ask for an entitlement — a
     * {@code "modules"} key in the body is simply not a property of the bound type. The clinic's
     * type and module set are chosen by {@link PlatformService#selfSignup} alone, fixed to
     * {@code OrganizationType.SELF_SIGNUP_DEFAULT} and that type's preset.
     */
    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    public OrganizationDetail signup(@Valid @RequestBody PublicSignupRequest request) {
        OrganizationDetail detail = service.selfSignup(request);
        service.recordSelfSignupAudit(detail.id());
        return detail;
    }
}
