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

    @PutMapping("/wards/{id}")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public WardResponse updateWard(@PathVariable Long id, @Valid @RequestBody WardRequest req) {
        return service.updateWard(id, req);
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

    @PutMapping("/beds/{id}")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedResponse updateBed(@PathVariable Long id, @Valid @RequestBody BedRequest req) {
        return service.updateBed(id, req);
    }

    @GetMapping("/nursing-worklist")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public NursingWorklistResponse nursingWorklist(@RequestParam(required = false) Long wardId) {
        return service.getNursingWorklist(wardId);
    }

    @PatchMapping("/beds/{id}/status")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public BedResponse bedStatus(@PathVariable Long id, @RequestParam String status) {
        return service.updateBedStatus(id, status);
    }

    // Admissions & clinical safety profile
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

    @GetMapping("/admissions/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<AdmissionResponse> admissionsByPatient(@PathVariable Long patientId) {
        return service.getAdmissionsByPatient(patientId);
    }

    @PostMapping("/admissions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_ADMIT')")
    public AdmissionResponse admit(@Valid @RequestBody AdmissionCreateRequest req) {
        return service.admit(req);
    }

    @PatchMapping("/admissions/{id}/clinical-profile")
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public AdmissionResponse updateClinicalProfile(@PathVariable Long id, @RequestBody ClinicalProfileRequest req) {
        return service.updateClinicalProfile(id, req);
    }

    // Transfers
    @GetMapping("/admissions/{id}/transfers")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<BedTransferResponse> transfers(@PathVariable Long id) {
        return service.getTransfers(id);
    }

    @PostMapping("/transfers")
    @PreAuthorize("hasAuthority('PERM_IPD_WRITE')")
    public AdmissionResponse transfer(@Valid @RequestBody BedTransferRequest req) {
        return service.transfer(req);
    }

    // Clinical Notes, Vitals, MAR, SBAR Handovers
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

    @GetMapping("/admissions/{id}/handovers")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<HandoverResponse> handovers(@PathVariable Long id) {
        return service.getHandovers(id);
    }

    @PostMapping("/admissions/{id}/handovers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_CLINICAL')")
    public HandoverResponse addHandover(@PathVariable Long id, @Valid @RequestBody HandoverRequest req) {
        return service.addHandover(id, req);
    }

    // Billing: Charges, Voiding, Interim Deposits & Daily Bed Tariff Posting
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

    @PatchMapping("/charges/{chargeId}/void")
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public ChargeResponse voidCharge(@PathVariable Long chargeId, @Valid @RequestBody VoidChargeRequest req) {
        return service.voidCharge(chargeId, req);
    }

    @GetMapping("/admissions/{id}/deposits")
    @PreAuthorize("hasAuthority('PERM_IPD_READ')")
    public List<DepositResponse> deposits(@PathVariable Long id) {
        return service.getDeposits(id);
    }

    @PostMapping("/admissions/{id}/deposits")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public DepositResponse addDeposit(@PathVariable Long id, @Valid @RequestBody DepositRequest req) {
        return service.addDeposit(id, req);
    }

    @PostMapping("/admissions/{id}/settle-bill")
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public AdmissionResponse settleBill(@PathVariable Long id, @RequestBody SettleBillRequest req) {
        return service.settleBill(id, req);
    }

    @PostMapping("/billing/post-daily-bed-charges")
    @PreAuthorize("hasAuthority('PERM_IPD_BILLING')")
    public DailyBillingRunResponse postDailyBedCharges() {
        return service.postDailyBedCharges();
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
