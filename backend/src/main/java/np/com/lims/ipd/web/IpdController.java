package np.com.lims.ipd.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.ipd.dto.IpdDtos.*;
import np.com.lims.ipd.service.IpdService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/ipd")
public class IpdController {

    private final IpdService service;

    public IpdController(IpdService service) {
        this.service = service;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public IpdStatsResponse stats() {
        return service.getStats();
    }

    // Wards & beds
    @GetMapping("/wards")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<WardResponse> wards() {
        return service.getWards();
    }

    @PostMapping("/wards")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public WardResponse createWard(@Valid @RequestBody WardRequest req) {
        return service.createWard(req);
    }

    @GetMapping("/beds")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<BedResponse> beds(@RequestParam(required = false) Long wardId) {
        return service.getBeds(wardId);
    }

    @PostMapping("/beds")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedResponse createBed(@Valid @RequestBody BedRequest req) {
        return service.createBed(req);
    }

    @PatchMapping("/beds/{id}/status")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedResponse bedStatus(@PathVariable Long id, @RequestParam String status) {
        return service.updateBedStatus(id, status);
    }

    // Admissions
    @GetMapping("/admissions")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public PageResponse<AdmissionResponse> admissions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long wardId,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return PageResponse.from(service.searchAdmissions(status, wardId, search, pageable));
    }

    @GetMapping("/admissions/{id}")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public AdmissionResponse admission(@PathVariable Long id) {
        return service.getAdmission(id);
    }

    @PostMapping("/admissions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_ADMIT')")
    public AdmissionResponse admit(@Valid @RequestBody AdmissionCreateRequest req) {
        return service.admit(req);
    }

    @PostMapping("/transfers")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public AdmissionResponse transfer(@Valid @RequestBody BedTransferRequest req) {
        return service.transfer(req);
    }

    // Clinical
    @GetMapping("/admissions/{id}/notes")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<ClinicalNoteResponse> notes(@PathVariable Long id) {
        return service.getNotes(id);
    }

    @PostMapping("/admissions/{id}/notes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public ClinicalNoteResponse addNote(@PathVariable Long id, @Valid @RequestBody ClinicalNoteRequest req) {
        return service.addNote(id, req);
    }

    @GetMapping("/admissions/{id}/vitals")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<VitalSignResponse> vitals(@PathVariable Long id) {
        return service.getVitals(id);
    }

    @PostMapping("/admissions/{id}/vitals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public VitalSignResponse addVital(@PathVariable Long id, @Valid @RequestBody VitalSignRequest req) {
        return service.addVital(id, req);
    }

    @GetMapping("/admissions/{id}/medications")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<MedicationAdminResponse> medications(@PathVariable Long id) {
        return service.getMedications(id);
    }

    @PostMapping("/admissions/{id}/medications")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public MedicationAdminResponse schedule(@PathVariable Long id, @Valid @RequestBody MedicationAdminRequest req) {
        return service.scheduleMedication(id, req);
    }

    @PatchMapping("/medications/{medId}/administer")
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public MedicationAdminResponse administer(@PathVariable Long medId, @RequestBody MedicationAdminRequest req) {
        return service.administerMedication(medId, req);
    }

    // Billing
    @GetMapping("/admissions/{id}/charges")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<ChargeResponse> charges(@PathVariable Long id) {
        return service.getCharges(id);
    }

    @PostMapping("/admissions/{id}/charges")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public ChargeResponse addCharge(@PathVariable Long id, @Valid @RequestBody ChargeRequest req) {
        return service.addCharge(id, req);
    }

    // Discharge
    @GetMapping("/admissions/{id}/discharge-summary")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public DischargeSummaryResponse dischargeSummary(@PathVariable Long id) {
        return service.getDischargeSummary(id);
    }

    @PostMapping("/admissions/{id}/discharge-summary")
    @PreAuthorize("hasAuthority('PERM_IPD_DISCHARGE')")
    public DischargeSummaryResponse saveDischargeSummary(@PathVariable Long id, @Valid @RequestBody DischargeSummaryRequest req) {
        return service.saveDischargeSummary(id, req);
    }

    @PostMapping("/admissions/{id}/discharge")
    @PreAuthorize("hasAuthority('PERM_IPD_DISCHARGE')")
    public AdmissionResponse discharge(@PathVariable Long id) {
        return service.finalizeDischarge(id);
    }
}
