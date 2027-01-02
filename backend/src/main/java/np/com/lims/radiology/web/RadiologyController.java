package np.com.lims.radiology.web;

import jakarta.validation.Valid;
import np.com.lims.radiology.dto.RadiologyDtos.*;
import np.com.lims.radiology.service.RadiologyService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.parameters.P;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST surface for the radiology module.
 *
 * <p>Every endpoint is gated by one of the five RADIOLOGY_* permissions seeded in
 * {@code V102__radiology_imaging_and_pacs.sql}: READ for all lookups, WRITE for
 * order/catalogue management and payment capture (receptionist scope), ACQUIRE for
 * scan logging and image upload (technician scope), REPORT for drafting findings and
 * VERIFY for releasing a FINAL report (radiologist/pathologist scope). The split matters
 * because the role grants deliberately give technicians no WRITE and receptionists no
 * REPORT; a blanket module permission would collapse that separation of duties.
 */
@RestController
@RequestMapping("/radiology")
public class RadiologyController {

    private final RadiologyService radiologyService;

    public RadiologyController(RadiologyService radiologyService) {
        this.radiologyService = radiologyService;
    }

    // --- Telemetry & Stats ---
    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public RadiologyStatsResponse getStats() {
        return radiologyService.getStats();
    }

    // --- Modalities ---
    @GetMapping("/modalities")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public List<ModalityResponse> getModalities() {
        return radiologyService.getAllModalities();
    }

    @PostMapping("/modalities")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_WRITE')")
    public ModalityResponse createModality(@Valid @RequestBody ModalityRequest req) {
        return radiologyService.createModality(req);
    }

    // --- Procedures ---
    @GetMapping("/procedures")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public List<ProcedureResponse> getProcedures(@RequestParam(required = false) String modalityCode) {
        return radiologyService.getAllProcedures(modalityCode);
    }

    @PostMapping("/procedures")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_WRITE')")
    public ProcedureResponse createProcedure(@Valid @RequestBody ProcedureRequest req) {
        return radiologyService.createProcedure(req);
    }

    // --- Orders ---
    @GetMapping("/orders")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public Page<OrderResponse> getOrders(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String urgency,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return radiologyService.getOrders(status, urgency, search, pageable);
    }

    @GetMapping("/orders/{id}")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public OrderResponse getOrder(@PathVariable Long id) {
        return radiologyService.getOrderById(id);
    }

    @GetMapping("/orders/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public List<OrderResponse> getOrdersByPatient(@PathVariable Long patientId) {
        return radiologyService.getOrdersByPatient(patientId);
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_WRITE')")
    public OrderResponse createOrder(@Valid @RequestBody OrderCreateRequest req) {
        return radiologyService.createOrder(req);
    }

    @PostMapping("/orders/{id}/record-payment")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_WRITE')")
    public OrderResponse recordOrderPayment(@PathVariable Long id, @Valid @RequestBody OrderPaymentRequest req) {
        return radiologyService.recordPayment(id, req);
    }

    @PatchMapping("/orders/{id}/status")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_WRITE')")
    public OrderResponse updateOrderStatus(@PathVariable Long id, @RequestParam String status) {
        return radiologyService.updateOrderStatus(id, status);
    }

    // --- Studies & Acquisition ---
    @GetMapping("/studies")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public Page<StudyResponse> getStudies(
            @RequestParam(required = false) String modalityCode,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return radiologyService.getStudies(modalityCode, status, search, pageable);
    }

    @GetMapping("/studies/{id}")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public StudyResponse getStudy(@PathVariable Long id) {
        return radiologyService.getStudyById(id);
    }

    @PostMapping("/studies/acquire")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_ACQUIRE')")
    public StudyResponse acquireStudy(@Valid @RequestBody StudyAcquireRequest req) {
        return radiologyService.acquireStudy(req);
    }

    // --- Diagnostic Reports ---
    @GetMapping("/reports")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public Page<ReportResponse> getReports(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean isCritical,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return radiologyService.getReports(status, isCritical, search, pageable);
    }

    @GetMapping("/reports/{id}")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public ReportResponse getReport(@PathVariable Long id) {
        return radiologyService.getReportById(id);
    }

    @GetMapping("/reports/study/{studyId}")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public ReportResponse getReportByStudy(@PathVariable Long studyId) {
        return radiologyService.getReportByStudyId(studyId);
    }

    /**
     * Authors or finalizes a diagnostic report through one endpoint.
     *
     * <p>The service treats a missing status as {@code FINAL} and stamps {@code verifiedAt}
     * whenever the status is FINAL, so this single call is both "edit draft" and "sign off".
     * The guard therefore follows the payload: VERIFY may do anything, while REPORT is only
     * accepted when the caller explicitly asks for a non-FINAL status (DRAFT, PRELIMINARY).
     * Omitting the status is treated as a finalize and requires VERIFY, which keeps a
     * REPORT-only radiologist from releasing a report by accident.
     */
    @PostMapping("/reports")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_VERIFY') or "
            + "(hasAuthority('PERM_RADIOLOGY_REPORT') and #req.status() != null "
            + "and !#req.status().equalsIgnoreCase('FINAL'))")
    public ReportResponse saveReport(@P("req") @Valid @RequestBody ReportSaveRequest req) {
        return radiologyService.saveReport(req);
    }

    // --- DICOM Modality Worklist (MWL) & PACS Manifest ---
    @GetMapping("/mwl")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public List<Map<String, Object>> getModalityWorklist(
            @RequestParam(required = false) String modalityCode) {
        return radiologyService.getModalityWorklist(modalityCode);
    }

    @GetMapping("/studies/{id}/dicom-manifest")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public Map<String, Object> getDicomManifest(@PathVariable Long id) {
        return radiologyService.getDicomManifest(id);
    }

    // --- Templates ---
    @GetMapping("/templates")
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_READ')")
    public List<TemplateResponse> getTemplates(@RequestParam(required = false) String modalityCode) {
        return radiologyService.getTemplates(modalityCode);
    }

    @PostMapping("/templates")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_RADIOLOGY_WRITE')")
    public TemplateResponse createTemplate(@Valid @RequestBody TemplateRequest req) {
        return radiologyService.createTemplate(req);
    }
}
