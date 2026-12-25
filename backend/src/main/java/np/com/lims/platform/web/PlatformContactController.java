package np.com.lims.platform.web;

import jakarta.validation.Valid;
import np.com.lims.platform.WebsiteContactService;
import np.com.lims.platform.dto.WebsiteContactDtos.UpdateWebsiteContactsRequest;
import np.com.lims.platform.dto.WebsiteContactDtos.WebsiteContactsResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Platform administrator editor for the public landing page's contact numbers and team contacts. */
@RestController
@RequestMapping("/platform/contacts")
@PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")
public class PlatformContactController {

    private final WebsiteContactService service;

    public PlatformContactController(WebsiteContactService service) {
        this.service = service;
    }

    @GetMapping
    public WebsiteContactsResponse get() {
        return service.getContacts();
    }

    @PutMapping
    public WebsiteContactsResponse update(@Valid @RequestBody UpdateWebsiteContactsRequest request) {
        return service.updateContacts(request);
    }
}
