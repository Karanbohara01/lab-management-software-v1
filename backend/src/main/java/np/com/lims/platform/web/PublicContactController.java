package np.com.lims.platform.web;

import np.com.lims.platform.WebsiteContactService;
import np.com.lims.platform.dto.WebsiteContactDtos.WebsiteContactsResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Unauthenticated, read-only public website contact numbers (top navbar strip, floating WhatsApp
 * button, footer, and "More" team contacts dropdown). Separate controller so SecurityConfig's
 * PUBLIC_ENDPOINTS stays explicit and minimal.
 */
@RestController
@RequestMapping("/public/contacts")
public class PublicContactController {

    private final WebsiteContactService service;

    public PublicContactController(WebsiteContactService service) {
        this.service = service;
    }

    @GetMapping
    public WebsiteContactsResponse contacts() {
        return service.getContacts();
    }
}
