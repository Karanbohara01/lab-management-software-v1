package np.com.lims.settings.web;

import jakarta.validation.Valid;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.dto.LaboratoryProfileDtos.Branding;
import np.com.lims.settings.dto.LaboratoryProfileDtos.Response;
import np.com.lims.settings.dto.LaboratoryProfileDtos.UpdateRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/settings/laboratory")
public class LaboratoryProfileController {

    private final LaboratoryProfileService service;

    public LaboratoryProfileController(LaboratoryProfileService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('PERM_SETTINGS_READ')")
    public Response get() {
        return service.get();
    }

    /**
     * The clinic's own letterhead, open to every signed-in user — deliberately wider than the
     * "name and logo" an earlier version of this javadoc described. {@code Branding} carries the
     * address, city, phone, email, PAN, accreditation number, report footer and the two
     * print-letterhead flags as well, and {@code PrintLetterhead} renders every one of them.
     *
     * <p>Which is why the gate is {@code isAuthenticated()} rather than {@code PERM_SETTINGS_READ}
     * like the full profile above. These fields are printed on every report and invoice the clinic
     * produces, so the people who need them are the clinical staff doing the printing — a
     * technician or receptionist who has no business in Settings. Narrowing this to match the old
     * javadoc would leave their letterheads blank, which is the kind of fix that reads as tightening
     * and lands as an outage.
     *
     * <p>Nothing here is patient data or another tenant's data: it is the clinic's own identity, as
     * printed at the top of documents it hands to patients. {@code PERM_SETTINGS_READ} still gates
     * {@link #get}, which is where the editable profile lives.
     */
    @GetMapping("/branding")
    @PreAuthorize("isAuthenticated()")
    public Branding branding() {
        return service.branding();
    }

    @PutMapping
    @PreAuthorize("hasAuthority('PERM_SETTINGS_WRITE')")
    public Response update(@Valid @RequestBody UpdateRequest request) {
        return service.update(request);
    }
}
