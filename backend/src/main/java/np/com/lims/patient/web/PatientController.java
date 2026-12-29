package np.com.lims.patient.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.patient.PatientMergeService;
import np.com.lims.patient.PatientPortalService;
import np.com.lims.patient.PatientService;
import np.com.lims.patient.dto.PatientPortalDtos.PortalLinkResponse;
import np.com.lims.patient.dto.PatientDtos.Detail;
import np.com.lims.patient.dto.PatientDtos.ListItem;
import np.com.lims.patient.dto.PatientDtos.MatchCandidate;
import np.com.lims.patient.dto.PatientDtos.MatchRequest;
import np.com.lims.patient.dto.PatientDtos.MergePreview;
import np.com.lims.patient.dto.PatientDtos.MergeRequest;
import np.com.lims.patient.dto.PatientDtos.Summary;
import np.com.lims.patient.dto.PatientDtos.UpsertRequest;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.IdentifierType;
import np.com.lims.patient.entity.PatientCategory;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/patients")
public class PatientController {

    private final PatientService service;
    private final PatientMergeService mergeService;
    private final PatientPortalService portalService;

    public PatientController(PatientService service, PatientMergeService mergeService, PatientPortalService portalService) {
        this.service = service;
        this.mergeService = mergeService;
        this.portalService = portalService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public PageResponse<ListItem> list(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) PatientCategory category,
            @RequestParam(defaultValue = "true") boolean activeOnly,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Gender gender,
            @RequestParam(defaultValue = "false") boolean vipOnly,
            @RequestParam(defaultValue = "false") boolean missingPhoneOnly,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate to,
            @RequestParam(required = false) Long branchId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return PageResponse.from(service.searchFiltered(
                query, category, activeOnly, status, gender, vipOnly, missingPhoneOnly, from, to, branchId, pageable));
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public Summary summary(@RequestParam(required = false) Long branchId) {
        return service.summary(branchId);
    }

    /** Real-time duplicate detection for the registration screen. */
    @PostMapping("/match")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public List<MatchCandidate> match(@Valid @RequestBody MatchRequest request) {
        return service.findPotentialDuplicates(request);
    }

    @GetMapping("/by-identifier")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public List<ListItem> byIdentifier(@RequestParam IdentifierType type, @RequestParam String value) {
        return service.findByIdentifier(type, value);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public Detail get(@PathVariable Long id) {
        return service.view(id);
    }

    /**
     * Staff-facing: get (generating on first request) this patient's self-service portal link, to
     * share manually.
     *
     * <h2>Minting this token is a delegation of report access, so it is gated as one</h2>
     * The token this returns is a bearer credential for the patient's <em>entire</em> released
     * report history and every non-draft invoice. {@code PERM_PATIENT_READ} alone was the wrong
     * gate for that: every seeded role holds it, so a {@code SAMPLE_COLLECTION_STAFF} who holds
     * neither {@code PERM_REPORT_READ} nor {@code PERM_INVOICE_READ} could mint a link that reads
     * both and hand it to anybody. {@code PERM_REPORT_READ} is therefore required as well — an
     * {@code and}, so the caller must already be allowed to see what the token exposes.
     *
     * <p>Two scopes the token deliberately does not carry, and callers must understand that
     * issuing it is a conscious act of delegation rather than a lookup:
     * <ul>
     *   <li>{@code ReportService.guardDoctorScope} confines a {@code DOCTOR} to their own
     *       referrals; the portal applies no such filter.</li>
     *   <li>{@code BranchScope.assertVisible} confines a branch-restricted user to their branch;
     *       the portal applies no such filter either.</li>
     * </ul>
     * Neither is a bug in the portal and neither should be "fixed" there: the portal's audience is
     * the patient, who is not a doctor of their own case and belongs to no branch, and narrowing it
     * would leave the patient unable to see their own results. The gate belongs here, on the act of
     * handing the credential out.
     */
    @GetMapping("/{id}/portal-link")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ') and hasAnyAuthority('PERM_REPORT_READ', 'PERM_PHYSIO_READ', 'PERM_DENTAL_READ', 'PERM_DERMATOLOGY_READ', 'PERM_OPD_READ')")
    public PortalLinkResponse portalLink(@PathVariable Long id) {
        return portalService.linkFor(id);
    }

    /**
     * Staff-facing: issue a fresh portal token, revoking every link previously shared for this
     * patient — for when a link went to the wrong number. Same authority as fetching the link:
     * whoever may hand the credential out may also take it back, and rotating mints a new
     * credential of exactly the same reach — see {@link #portalLink} for what that reach is and
     * why it is not doctor- or branch-scoped.
     */
    @PostMapping("/{id}/portal-link/rotate")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ') and hasAnyAuthority('PERM_REPORT_READ', 'PERM_PHYSIO_READ', 'PERM_DENTAL_READ', 'PERM_DERMATOLOGY_READ', 'PERM_OPD_READ')")
    public PortalLinkResponse rotatePortalLink(@PathVariable Long id) {
        return portalService.rotatePortalToken(id);
    }

    @GetMapping("/{id}/merge-preview")
    @PreAuthorize("hasAuthority('PERM_PATIENT_MERGE')")
    public MergePreview mergePreview(@PathVariable Long id, @RequestParam Long duplicateId) {
        return mergeService.preview(id, duplicateId);
    }

    /** Merge {@code duplicateId} into the patient at {@code id} (the survivor). */
    @PostMapping("/{id}/merge")
    @PreAuthorize("hasAuthority('PERM_PATIENT_MERGE')")
    public Detail merge(@PathVariable Long id, @Valid @RequestBody MergeRequest request) {
        return mergeService.merge(id, request);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_PATIENT_WRITE')")
    public Detail register(@Valid @RequestBody UpsertRequest request) {
        return service.register(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_PATIENT_WRITE')")
    public Detail update(@PathVariable Long id, @Valid @RequestBody UpsertRequest request) {
        return service.update(id, request);
    }

    @PatchMapping("/{id}/active")
    @PreAuthorize("hasAuthority('PERM_PATIENT_WRITE')")
    public Detail setActive(@PathVariable Long id, @RequestParam boolean value) {
        service.setActive(id, value);
        return service.get(id);
    }
}
