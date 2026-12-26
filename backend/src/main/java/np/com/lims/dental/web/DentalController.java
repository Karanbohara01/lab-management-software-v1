package np.com.lims.dental.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.dental.dto.DentalDtos.*;
import np.com.lims.dental.service.DentalService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/dental")
public class DentalController {

    private final DentalService service;

    public DentalController(DentalService service) {
        this.service = service;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public DentalStatsResponse stats(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.getStats(date);
    }

    @GetMapping("/analytics")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public DentalAnalyticsResponse analytics(@RequestParam(defaultValue = "14") int days) {
        return service.getAnalytics(days);
    }

    // --- Catalog ---

    @GetMapping("/catalog")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public List<CatalogResponse> listCatalog(
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "false") boolean activeOnly) {
        return service.listCatalog(category, activeOnly);
    }

    @PostMapping("/catalog")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_BILLING')")
    public CatalogResponse createCatalogItem(@Valid @RequestBody CatalogRequest req) {
        return service.createCatalogItem(req);
    }

    @PutMapping("/catalog/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_BILLING')")
    public CatalogResponse updateCatalogItem(@PathVariable Long id, @Valid @RequestBody CatalogRequest req) {
        return service.updateCatalogItem(id, req);
    }

    @PatchMapping("/catalog/{id}/toggle-active")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_BILLING')")
    public CatalogResponse toggleCatalogActive(@PathVariable Long id) {
        return service.toggleCatalogActive(id);
    }

    @PostMapping("/catalog/seed-defaults")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_BILLING')")
    public List<CatalogResponse> seedStarterProtocols() {
        return service.seedStarterProtocols();
    }

    // --- Visits & Odontogram EMR ---

    @GetMapping("/visits")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public PageResponse<VisitResponse> listVisits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate visitDate,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 30) Pageable pageable) {
        return PageResponse.from(service.listVisits(visitDate, status, search, pageable));
    }

    @GetMapping("/visits/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public List<VisitResponse> visitsByPatient(@PathVariable Long patientId) {
        return service.getVisitsByPatient(patientId);
    }

    @GetMapping("/visits/{id}")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public VisitDetailResponse visitDetail(@PathVariable Long id) {
        return service.getVisitDetail(id);
    }

    @PostMapping("/visits")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DENTAL_WRITE')")
    public VisitResponse createVisit(@Valid @RequestBody CreateVisitRequest req) {
        return service.createVisit(req);
    }

    @PatchMapping("/visits/{id}/status")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public VisitResponse updateVisitStatus(@PathVariable Long id, @RequestParam String status) {
        return service.updateVisitStatus(id, status);
    }

    @PutMapping("/visits/{id}/emr")
    @PreAuthorize("hasAuthority('PERM_DENTAL_CLINICAL')")
    public VisitResponse saveEmr(@PathVariable Long id, @Valid @RequestBody UpdateEmrRequest req) {
        return service.saveEmr(id, req);
    }

    @PostMapping("/visits/{id}/collect-fee")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_BILLING')")
    public VisitResponse collectVisitFee(@PathVariable Long id, @Valid @RequestBody CollectPaymentRequest req) {
        return service.collectVisitFee(id, req);
    }

    @PostMapping("/visits/{id}/issue-invoice")
    @ResponseStatus(HttpStatus.CREATED)
    // PERM_INVOICE_WRITE used to be accepted here as well, which made module entitlement a no-op on
    // this endpoint: INVOICE_WRITE belongs to ModuleName.BILLING, and BILLING on with DENTAL off is
    // exactly the PATHOLOGY_LAB preset — so a RECEPTIONIST or ACCOUNTANT at a clinic whose dental
    // module is switched off could still invoice a pre-existing dental visit. Dropping it costs no
    // real path: every role that holds INVOICE_WRITE and can reach dental at all also holds
    // DENTAL_BILLING (ACCOUNTANT, RECEPTIONIST, LAB_ADMINISTRATOR, SUPER_ADMIN), and the one role
    // that does not — PATHOLOGY_ADMIN — has no DENTAL_READ either, so it could never list a visit
    // to invoice. PreAuthorizeModuleBoundaryTest keeps every disjunction inside one module.
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_BILLING', 'PERM_DENTAL_WRITE')")
    public VisitResponse issueVisitInvoice(@PathVariable Long id,
                                           @RequestBody(required = false) IssueDentalInvoiceRequest req) {
        return service.issueVisitInvoice(id, req);
    }

    @PostMapping("/visits/{id}/prescription")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DENTAL_CLINICAL')")
    public PrescriptionLinkResponse createPrescription(@PathVariable Long id, @Valid @RequestBody CreateDentalPrescriptionRequest req) {
        return service.createPrescription(id, req);
    }

    @PostMapping("/visits/{id}/lab-order")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DENTAL_CLINICAL')")
    public PrescriptionLinkResponse orderLab(@PathVariable Long id, @Valid @RequestBody CreateDentalLabOrderRequest req) {
        return service.orderLabTests(id, req);
    }

    @PostMapping("/visits/{id}/radiology-order")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_DENTAL_CLINICAL')")
    public PrescriptionLinkResponse orderRadiology(@PathVariable Long id, @Valid @RequestBody CreateDentalRadiologyOrderRequest req) {
        return service.orderRadiology(id, req);
    }

    @PostMapping("/visits/{id}/link-patient")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public VisitResponse linkPatient(@PathVariable Long id, @Valid @RequestBody LinkPatientRequest req) {
        return service.linkPatient(id, req.patientId());
    }

    // --- Treatments & Ortho/Implant Packages ---

    @GetMapping("/treatments")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public PageResponse<TreatmentResponse> listTreatments(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Long patientId,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 30) Pageable pageable) {
        return PageResponse.from(service.listTreatments(status, category, patientId, search, pageable));
    }

    @PostMapping("/treatments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public TreatmentResponse createTreatment(@Valid @RequestBody CreateTreatmentRequest req) {
        return service.createTreatment(req);
    }

    @PutMapping("/treatments/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public TreatmentResponse updateTreatment(@PathVariable Long id, @Valid @RequestBody UpdateTreatmentRequest req) {
        return service.updateTreatment(id, req);
    }

    @PostMapping("/treatments/{id}/collect-payment")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_BILLING')")
    public TreatmentResponse collectTreatmentPayment(@PathVariable Long id, @Valid @RequestBody CollectPaymentRequest req) {
        return service.collectTreatmentPayment(id, req);
    }

    @PostMapping("/treatments/{id}/issue-invoice")
    @ResponseStatus(HttpStatus.CREATED)
    // PERM_INVOICE_WRITE used to be accepted here as well, which made module entitlement a no-op on
    // this endpoint: INVOICE_WRITE belongs to ModuleName.BILLING, and BILLING on with DENTAL off is
    // exactly the PATHOLOGY_LAB preset — so a RECEPTIONIST or ACCOUNTANT at a clinic whose dental
    // module is switched off could still invoice a pre-existing dental visit. Dropping it costs no
    // real path: every role that holds INVOICE_WRITE and can reach dental at all also holds
    // DENTAL_BILLING (ACCOUNTANT, RECEPTIONIST, LAB_ADMINISTRATOR, SUPER_ADMIN), and the one role
    // that does not — PATHOLOGY_ADMIN — has no DENTAL_READ either, so it could never list a visit
    // to invoice. PreAuthorizeModuleBoundaryTest keeps every disjunction inside one module.
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_BILLING', 'PERM_DENTAL_WRITE')")
    public TreatmentResponse issueTreatmentInvoice(@PathVariable Long id,
                                                   @RequestBody(required = false) IssueDentalInvoiceRequest req) {
        return service.issueTreatmentInvoice(id, req);
    }

    @PostMapping("/treatments/{id}/sign-consent")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public TreatmentResponse signConsent(@PathVariable Long id, @Valid @RequestBody SignConsentRequest req) {
        return service.signConsent(id, req);
    }

    @PostMapping("/treatments/{id}/next-session")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public TreatmentResponse bookNextPackageSession(
            @PathVariable Long id,
            @RequestBody(required = false) BookNextPackageSessionRequest req) {
        return service.bookNextPackageSession(id, req);
    }

    // --- Dental Lab / Prosthetics Cases ---

    @GetMapping("/lab-cases")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public PageResponse<LabCaseResponse> listLabCases(
            @RequestParam(required = false) String stage,
            @RequestParam(required = false) Long patientId,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 30) Pageable pageable) {
        return PageResponse.from(service.listLabCases(stage, patientId, search, pageable));
    }

    @PostMapping("/lab-cases")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public LabCaseResponse createLabCase(@Valid @RequestBody LabCaseRequest req) {
        return service.createLabCase(req);
    }

    @PutMapping("/lab-cases/{id}")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public LabCaseResponse updateLabCase(@PathVariable Long id, @Valid @RequestBody UpdateLabCaseRequest req) {
        return service.updateLabCase(id, req);
    }

    // --- Dental X-Ray & Intraoral Clinical Photos ---

    @GetMapping("/photos")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public List<DentalPhotoResponse> listPhotos(
            @RequestParam(required = false) Long visitId,
            @RequestParam(required = false) Long patientId) {
        return service.listPhotos(visitId, patientId);
    }

    @PostMapping(value = "/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public DentalPhotoResponse uploadPhoto(
            @RequestParam(required = false) Long visitId,
            @RequestParam(required = false) Long patientId,
            @RequestParam(required = false) String toothNumber,
            @RequestParam(defaultValue = "IOPA_XRAY") String modality,
            @RequestParam(required = false) String caption,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate takenDate,
            @RequestPart("file") MultipartFile file) {
        return service.uploadPhoto(visitId, patientId, toothNumber, modality, caption, takenDate, file);
    }

    @GetMapping("/photos/{id}/image")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public ResponseEntity<byte[]> getPhotoImage(@PathVariable Long id) {
        DentalService.PhotoBinary bin = service.loadPhotoBytes(id);
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(bin.contentType());
        } catch (Exception ignored) {
            mediaType = MediaType.IMAGE_JPEG;
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + bin.fileName().replace("\"", "") + "\"")
                .body(bin.bytes());
    }

    @DeleteMapping("/photos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public void deletePhoto(@PathVariable Long id) {
        service.deletePhoto(id);
    }

    // --- Specialist Payouts & Commission Split ---

    @GetMapping("/payouts/summary")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public DentalPayoutSummaryResponse payoutSummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.getPayoutSummary(from, to);
    }

    @PutMapping("/payouts/rules")
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_BILLING', 'PERM_DENTAL_WRITE')")
    public SpecialistRuleResponse saveSpecialistRule(@Valid @RequestBody SpecialistRuleRequest req) {
        return service.saveSpecialistRule(req);
    }

    @PostMapping("/payouts/settle")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_BILLING', 'PERM_DENTAL_WRITE')")
    public PayoutSettlementResponse settleDoctorPayout(@Valid @RequestBody PayoutSettlementRequest req) {
        return service.settleDoctorPayout(req);
    }

    // --- WhatsApp / SMS Patient Recalls & Lab-Ready Notifications ---

    @GetMapping("/recalls")
    @PreAuthorize("hasAuthority('PERM_DENTAL_READ')")
    public List<RecallLogResponse> listRecallLogs() {
        return service.listRecallLogs();
    }

    @PostMapping("/recalls")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_DENTAL_WRITE', 'PERM_DENTAL_CLINICAL')")
    public RecallLogResponse recordRecallLog(@Valid @RequestBody CreateRecallLogRequest req) {
        return service.recordRecallLog(req);
    }
}
