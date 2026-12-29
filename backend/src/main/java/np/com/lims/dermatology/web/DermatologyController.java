package np.com.lims.dermatology.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.dermatology.dto.DermatologyDtos.*;
import np.com.lims.dermatology.service.DermatologyEnterpriseService;
import np.com.lims.dermatology.service.DermatologyService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/dermatology")
public class DermatologyController {

    private final DermatologyService service;
    private final DermatologyEnterpriseService enterpriseService;

    public DermatologyController(DermatologyService service, DermatologyEnterpriseService enterpriseService) {
        this.service = service;
        this.enterpriseService = enterpriseService;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public DermStatsResponse stats(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.getStats(date);
    }

    // --- Catalog ---

    @GetMapping("/catalog")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public List<CatalogResponse> listCatalog(
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "false") boolean activeOnly) {
        return service.listCatalog(category, activeOnly);
    }

    @PostMapping("/catalog")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public CatalogResponse createCatalogItem(@Valid @RequestBody CatalogRequest req) {
        return service.createCatalogItem(req);
    }

    @PutMapping("/catalog/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public CatalogResponse updateCatalogItem(@PathVariable Long id, @Valid @RequestBody CatalogRequest req) {
        return service.updateCatalogItem(id, req);
    }

    @PatchMapping("/catalog/{id}/toggle-active")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public CatalogResponse toggleCatalogActive(@PathVariable Long id) {
        return service.toggleCatalogActive(id);
    }

    @PostMapping("/catalog/seed-defaults")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public List<CatalogResponse> seedStarterProtocols() {
        return service.seedStarterProtocols();
    }

    // --- Visits & EMR ---

    @GetMapping("/visits")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public PageResponse<VisitResponse> listVisits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate visitDate,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 30) Pageable pageable) {
        return PageResponse.from(service.listVisits(visitDate, status, search, pageable));
    }

    @GetMapping("/visits/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public List<VisitResponse> visitsByPatient(@PathVariable Long patientId) {
        return service.getVisitsByPatient(patientId);
    }

    @GetMapping("/visits/{id}")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public VisitDetailResponse visitDetail(@PathVariable Long id) {
        return service.getVisitDetail(id);
    }

    @PostMapping("/visits")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_WRITE')")
    public VisitResponse createVisit(@Valid @RequestBody CreateVisitRequest req) {
        return service.createVisit(req);
    }

    @PatchMapping("/visits/{id}/status")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public VisitResponse updateVisitStatus(@PathVariable Long id, @RequestParam String status) {
        return service.updateVisitStatus(id, status);
    }

    @PutMapping("/visits/{id}/emr")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_CLINICAL')")
    public VisitResponse saveEmr(@PathVariable Long id, @Valid @RequestBody UpdateEmrRequest req) {
        return service.saveEmr(id, req);
    }

    @PostMapping("/visits/{id}/collect-fee")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public VisitResponse collectVisitFee(@PathVariable Long id, @Valid @RequestBody CollectPaymentRequest req) {
        return service.collectVisitFee(id, req);
    }

    @PostMapping("/visits/{id}/issue-invoice")
    @ResponseStatus(HttpStatus.CREATED)
    // PERM_INVOICE_WRITE used to be accepted here as well, which made module entitlement a no-op on
    // this endpoint: INVOICE_WRITE belongs to ModuleName.BILLING, and BILLING on with DERMATOLOGY off is
    // exactly the PATHOLOGY_LAB preset — so a RECEPTIONIST or ACCOUNTANT at a clinic whose dermatology
    // module is switched off could still invoice a pre-existing dermatology visit. Dropping it costs no
    // real path: every role that holds INVOICE_WRITE and can reach dermatology at all also holds
    // DERMATOLOGY_BILLING (ACCOUNTANT, RECEPTIONIST, LAB_ADMINISTRATOR, SUPER_ADMIN), and the one role
    // that does not — PATHOLOGY_ADMIN — has no DERMATOLOGY_READ either, so it could never list a visit
    // to invoice. PreAuthorizeModuleBoundaryTest keeps every disjunction inside one module.
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_BILLING', 'PERM_DERMATOLOGY_WRITE')")
    public VisitResponse issueVisitInvoice(@PathVariable Long id,
                                           @RequestBody(required = false) IssueDermInvoiceRequest req) {
        return service.issueVisitInvoice(id, req);
    }

    @PostMapping("/visits/{id}/prescription")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_CLINICAL')")
    public PrescriptionLinkResponse createPrescription(@PathVariable Long id, @Valid @RequestBody CreateDermPrescriptionRequest req) {
        return service.createPrescription(id, req);
    }

    @PostMapping("/visits/{id}/lab-order")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_CLINICAL')")
    public PrescriptionLinkResponse orderLab(@PathVariable Long id, @Valid @RequestBody CreateDermLabOrderRequest req) {
        return service.orderLabTests(id, req);
    }

    @PostMapping("/visits/{id}/link-patient")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public VisitResponse linkPatient(@PathVariable Long id, @Valid @RequestBody LinkPatientRequest req) {
        return service.linkPatient(id, req.patientId());
    }

    // --- Laser & Procedure Sessions ---

    @GetMapping("/sessions")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public PageResponse<SessionResponse> listSessions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Long patientId,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 30) Pageable pageable) {
        return PageResponse.from(service.listSessions(status, category, patientId, search, pageable));
    }

    @PostMapping("/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public SessionResponse createSession(@Valid @RequestBody CreateSessionRequest req) {
        return service.createSession(req);
    }

    @PutMapping("/sessions/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public SessionResponse updateSession(@PathVariable Long id, @Valid @RequestBody UpdateSessionRequest req) {
        return service.updateSession(id, req);
    }

    @PostMapping("/sessions/{id}/collect-payment")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public SessionResponse collectSessionPayment(@PathVariable Long id, @Valid @RequestBody CollectPaymentRequest req) {
        return service.collectSessionPayment(id, req);
    }

    @PostMapping("/sessions/{id}/issue-invoice")
    @ResponseStatus(HttpStatus.CREATED)
    // PERM_INVOICE_WRITE used to be accepted here as well, which made module entitlement a no-op on
    // this endpoint: INVOICE_WRITE belongs to ModuleName.BILLING, and BILLING on with DERMATOLOGY off is
    // exactly the PATHOLOGY_LAB preset — so a RECEPTIONIST or ACCOUNTANT at a clinic whose dermatology
    // module is switched off could still invoice a pre-existing dermatology visit. Dropping it costs no
    // real path: every role that holds INVOICE_WRITE and can reach dermatology at all also holds
    // DERMATOLOGY_BILLING (ACCOUNTANT, RECEPTIONIST, LAB_ADMINISTRATOR, SUPER_ADMIN), and the one role
    // that does not — PATHOLOGY_ADMIN — has no DERMATOLOGY_READ either, so it could never list a visit
    // to invoice. PreAuthorizeModuleBoundaryTest keeps every disjunction inside one module.
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_BILLING', 'PERM_DERMATOLOGY_WRITE')")
    public SessionResponse issueSessionInvoice(@PathVariable Long id,
                                               @RequestBody(required = false) IssueDermInvoiceRequest req) {
        return service.issueSessionInvoice(id, req);
    }

    @PostMapping("/sessions/{id}/sign-consent")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public SessionResponse signConsent(@PathVariable Long id, @Valid @RequestBody SignConsentRequest req) {
        return service.signConsent(id, req);
    }

    @PostMapping("/sessions/{id}/next-session")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public SessionResponse bookNextPackageSession(
            @PathVariable Long id,
            @RequestBody(required = false) BookNextPackageSessionRequest req) {
        return service.bookNextPackageSession(id, req);
    }

    // --- Clinical Photos ---

    @GetMapping("/photos")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public List<PhotoResponse> listPhotos(
            @RequestParam(required = false) Long patientId,
            @RequestParam(required = false) Long visitId,
            @RequestParam(required = false) String phase) {
        return service.listPhotos(patientId, visitId, phase);
    }

    @PostMapping(value = "/photos/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public PhotoResponse uploadPhoto(
            @RequestParam Long patientId,
            @RequestParam(required = false) Long visitId,
            @RequestParam(required = false) Long sessionId,
            @RequestParam(defaultValue = "BEFORE") String phase,
            @RequestParam(required = false) String bodyArea,
            @RequestParam(required = false) String caption,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate takenDate,
            @RequestPart("file") MultipartFile file) {
        return service.uploadPhoto(visitId, sessionId, patientId, phase, bodyArea, caption, takenDate, file);
    }

    /**
     * The service hands back bytes plus metadata ({@link DermatologyService.PhotoFile}) and this
     * method turns them into the HTTP response. The split is deliberate: the service performs the
     * possibly slow S3 / NAS read with no database transaction open, and header shapes belong to
     * the web layer. {@code nosniff} together with the image-only upload filter means a stored
     * file can never be interpreted as HTML or script inside the application's own origin.
     */
    @GetMapping("/photos/{id}/file")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public ResponseEntity<Resource> servePhotoFile(@PathVariable Long id) {
        DermatologyService.PhotoFile photo = service.getPhotoFile(id);
        String disposition = "inline; filename*=UTF-8''"
                + URLEncoder.encode(photo.fileName(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .header("X-Content-Type-Options", "nosniff")
                .contentType(storedMediaType(photo.contentType()))
                .contentLength(photo.bytes().length)
                .body(new ByteArrayResource(photo.bytes()));
    }

    /**
     * Stored types were validated as {@code image/*} at upload time, but a malformed value on a
     * legacy row must degrade to a generic download rather than turn a chart view into a 500.
     */
    private static MediaType storedMediaType(String stored) {
        try {
            return MediaType.parseMediaType(stored);
        } catch (InvalidMediaTypeException e) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    @DeleteMapping("/photos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public void deletePhoto(@PathVariable Long id) {
        service.deletePhoto(id);
    }

    // --- Enterprise Analytics ---

    @GetMapping("/analytics")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public DermAnalyticsResponse analytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return enterpriseService.getAnalytics(fromDate, toDate);
    }

    // --- Hair Transplant (FUE / DHI) Operative Registry ---

    @GetMapping("/hair-transplants")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public List<HairTransplantResponse> listHairTransplants() {
        return enterpriseService.listHairTransplants();
    }

    @GetMapping("/hair-transplants/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public List<HairTransplantResponse> listHairTransplantsByPatient(@PathVariable Long patientId) {
        return enterpriseService.listHairTransplantsByPatient(patientId);
    }

    @PostMapping("/hair-transplants")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public HairTransplantResponse createHairTransplant(@Valid @RequestBody HairTransplantRequest req) {
        return enterpriseService.createHairTransplant(req);
    }

    @PutMapping("/hair-transplants/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_CLINICAL')")
    public HairTransplantResponse updateHairTransplant(
            @PathVariable Long id,
            @Valid @RequestBody HairTransplantRequest req) {
        return enterpriseService.updateHairTransplant(id, req);
    }

    @PostMapping("/hair-transplants/{id}/collect-payment")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public HairTransplantResponse collectHairTransplantPayment(
            @PathVariable Long id,
            @Valid @RequestBody CollectPaymentRequest req) {
        return enterpriseService.collectHairTransplantPayment(id, req);
    }

    @PostMapping("/hair-transplants/{id}/issue-invoice")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_BILLING', 'PERM_DERMATOLOGY_WRITE')")
    public HairTransplantResponse issueHairTransplantInvoice(
            @PathVariable Long id,
            @RequestBody(required = false) IssueDermInvoiceRequest req) {
        return enterpriseService.issueHairTransplantInvoice(id, req);
    }

    // --- Provider Commission & Payout Ledger ---

    @GetMapping("/payouts")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public List<DermPayoutResponse> listPayouts() {
        return enterpriseService.listPayouts();
    }

    @GetMapping("/payouts/preview")
    @PreAuthorize("hasAuthority('PERM_DERMATOLOGY_READ')")
    public DermPayoutPreviewResponse previewPayout(
            @RequestParam(required = false) Long providerId,
            @RequestParam String providerName,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) java.math.BigDecimal commissionPct,
            @RequestParam(required = false) java.math.BigDecimal consumableDeduction,
            @RequestParam(required = false) java.math.BigDecimal tdsPct) {
        return enterpriseService.previewPayout(providerId, providerName, fromDate, toDate, commissionPct, consumableDeduction, tdsPct);
    }

    @PostMapping("/payouts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public DermPayoutResponse createPayout(@Valid @RequestBody DermPayoutRequest req) {
        return enterpriseService.createPayout(req);
    }

    @PostMapping("/payouts/{id}/pay")
    @PreAuthorize("hasAnyAuthority('PERM_DERMATOLOGY_WRITE', 'PERM_DERMATOLOGY_BILLING')")
    public DermPayoutResponse payPayout(
            @PathVariable Long id,
            @RequestBody(required = false) PayDermPayoutRequest req) {
        return enterpriseService.payPayout(id, req);
    }
}
