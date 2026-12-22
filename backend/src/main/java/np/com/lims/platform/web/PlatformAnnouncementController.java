package np.com.lims.platform.web;

import jakarta.validation.Valid;
import np.com.lims.platform.PlatformAnnouncementService;
import np.com.lims.platform.PlatformAnnouncementService.AnnouncementDto;
import np.com.lims.platform.PlatformAnnouncementService.CreateAnnouncementRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class PlatformAnnouncementController {

    private final PlatformAnnouncementService service;

    public PlatformAnnouncementController(PlatformAnnouncementService service) {
        this.service = service;
    }

    /** Active banners for the currently signed-in clinic (shown in AppShell). */
    @GetMapping("/announcements/active")
    @PreAuthorize("isAuthenticated()")
    public List<AnnouncementDto> activeForTenant() {
        return service.activeForCurrentTenant();
    }

    @GetMapping("/platform/announcements")
    @PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")
    public List<AnnouncementDto> listAll() {
        return service.listAll();
    }

    @PostMapping("/platform/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")
    public AnnouncementDto create(@Valid @RequestBody CreateAnnouncementRequest req) {
        return service.create(req);
    }

    @PostMapping("/platform/announcements/{id}/toggle")
    @PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")
    public AnnouncementDto toggle(@PathVariable Long id) {
        return service.toggle(id);
    }

    @DeleteMapping("/platform/announcements/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
