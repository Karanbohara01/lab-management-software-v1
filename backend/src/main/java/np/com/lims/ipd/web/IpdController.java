package np.com.lims.ipd.web;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import np.com.lims.common.api.PageResponse;
import np.com.lims.ipd.dto.IpdDtos.*;
import np.com.lims.ipd.service.IpdService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/ipd")
@RequiredArgsConstructor
public class IpdController {

    private final IpdService ipdService;

    // --- Stats & Telemetry ---
    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public IpdStatsResponse getDashboardStats() {
        return ipdService.getDashboardStats();
    }

    // --- Wards & Beds Census ---
    @GetMapping("/wards")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<WardResponse> getAllWardsWithBeds() {
        return ipdService.getAllWardsWithBeds();
    }

    @PostMapping("/wards")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public WardResponse createWard(@Valid @RequestBody CreateWardRequest req) {
        return ipdService.createWard(req);
    }

    @PostMapping("/beds")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedResponse createBed(@Valid @RequestBody CreateBedRequest req) {
        return ipdService.createBed(req);
    }

    @PatchMapping("/beds/{bedId}/status")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedResponse updateBedStatus(@PathVariable Long bedId, @Valid @RequestBody UpdateBedStatusRequest req) {
        return ipdService.updateBedStatus(bedId, req);
    }

    // --- Admissions ---
    @GetMapping("/admissions")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public PageResponse<AdmissionListResponse> searchAdmissions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long wardId,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AdmissionListResponse> page = ipdService.searchAdmissions(status, wardId, search, pageable);
        return PageResponse.from(page);
    }

    @GetMapping("/admissions/{id}")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public AdmissionDetailResponse getAdmissionDetail(@PathVariable Long id) {
        return ipdService.getAdmissionDetail(id);
    }

    @PostMapping("/admissions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_ADMIT')")
    public AdmissionDetailResponse admitPatient(@Valid @RequestBody AdmitPatientRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "ADMIN";
        return ipdService.admitPatient(req, username);
    }

    // --- Bed Transfers ---
    @PostMapping("/admissions/{id}/transfers")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedTransferResponse transferBed(@PathVariable Long id, @Valid @RequestBody BedTransferRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "ADMIN";
        return ipdService.transferBed(id, req, username);
    }

    // --- Clinical Notes (SOAP) ---
    @PostMapping("/admissions/{id}/notes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public ClinicalNoteResponse addClinicalNote(@PathVariable Long id, @Valid @RequestBody CreateClinicalNoteRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "DOCTOR";
        return ipdService.addClinicalNote(id, req, username);
    }

    @GetMapping("/admissions/{id}/notes")
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public List<ClinicalNoteResponse> getClinicalNotes(@PathVariable Long id) {
        return ipdService.getClinicalNotes(id);
    }

    // --- Vitals & I/O Chart ---
    @PostMapping("/admissions/{id}/vitals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public VitalSignResponse recordVitals(@PathVariable Long id, @Valid @RequestBody RecordVitalsRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "NURSE";
        return ipdService.recordVitals(id, req, username);
    }

    @GetMapping("/admissions/{id}/vitals")
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public List<VitalSignResponse> getVitals(@PathVariable Long id) {
        return ipdService.getVitals(id);
    }

    // --- Medication Administration Record (MAR) ---
    @PostMapping("/admissions/{id}/medications")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public MedicationAdminResponse scheduleMedication(@PathVariable Long id, @Valid @RequestBody ScheduleMedicationRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "DOCTOR";
        return ipdService.scheduleMedication(id, req, username);
    }

    @PatchMapping("/medications/{adminId}/administer")
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public MedicationAdminResponse recordAdministration(@PathVariable Long adminId, @Valid @RequestBody AdministerMedicationRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "NURSE";
        return ipdService.recordAdministration(adminId, req, username);
    }

    @GetMapping("/admissions/{id}/medications")
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public List<MedicationAdminResponse> getMar(@PathVariable Long id) {
        return ipdService.getMar(id);
    }

    // --- Inpatient Charges & Folio ---
    @PostMapping("/admissions/{id}/charges")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public ChargeResponse addCharge(@PathVariable Long id, @Valid @RequestBody AddChargeRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "BILLING";
        return ipdService.addCharge(id, req, username);
    }

    @GetMapping("/admissions/{id}/charges")
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public List<ChargeResponse> getCharges(@PathVariable Long id) {
        return ipdService.getCharges(id);
    }

    // --- Discharge & Summary ---
    @PostMapping("/admissions/{id}/discharge-summary")
    @PreAuthorize("hasAuthority('PERM_IPD_DISCHARGE')")
    public DischargeSummaryResponse createOrUpdateDischargeSummary(@PathVariable Long id, @Valid @RequestBody DischargeSummaryRequest req, Principal principal) {
        String username = principal != null ? principal.getName() : "DOCTOR";
        return ipdService.createOrUpdateDischargeSummary(id, req, username);
    }

    @PostMapping("/admissions/{id}/finalize-discharge")
    @PreAuthorize("hasAuthority('PERM_IPD_DISCHARGE')")
    public AdmissionDetailResponse finalizeDischarge(@PathVariable Long id, Principal principal) {
        String username = principal != null ? principal.getName() : "ADMIN";
        return ipdService.finalizeDischarge(id, username);
    }
}
