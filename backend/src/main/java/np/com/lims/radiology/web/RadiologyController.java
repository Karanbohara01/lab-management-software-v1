package np.com.lims.radiology.web;

import jakarta.validation.Valid;
import np.com.lims.radiology.dto.RadiologyDtos.*;
import np.com.lims.radiology.service.RadiologyService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/radiology")
public class RadiologyController {

    private final RadiologyService radiologyService;

    public RadiologyController(RadiologyService radiologyService) {
        this.radiologyService = radiologyService;
    }

    // --- Telemetry & Stats ---
    @GetMapping("/stats")
    public RadiologyStatsResponse getStats() {
        return radiologyService.getStats();
    }

    // --- Modalities ---
    @GetMapping("/modalities")
    public List<ModalityResponse> getModalities() {
        return radiologyService.getAllModalities();
    }

    @PostMapping("/modalities")
    @ResponseStatus(HttpStatus.CREATED)
    public ModalityResponse createModality(@Valid @RequestBody ModalityRequest req) {
        return radiologyService.createModality(req);
    }

    // --- Procedures ---
    @GetMapping("/procedures")
    public List<ProcedureResponse> getProcedures(@RequestParam(required = false) String modalityCode) {
        return radiologyService.getAllProcedures(modalityCode);
    }

    @PostMapping("/procedures")
    @ResponseStatus(HttpStatus.CREATED)
    public ProcedureResponse createProcedure(@Valid @RequestBody ProcedureRequest req) {
        return radiologyService.createProcedure(req);
    }

    // --- Orders ---
    @GetMapping("/orders")
    public Page<OrderResponse> getOrders(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String urgency,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return radiologyService.getOrders(status, urgency, search, pageable);
    }

    @GetMapping("/orders/{id}")
    public OrderResponse getOrder(@PathVariable Long id) {
        return radiologyService.getOrderById(id);
    }

    @GetMapping("/orders/by-patient/{patientId}")
    public List<OrderResponse> getOrdersByPatient(@PathVariable Long patientId) {
        return radiologyService.getOrdersByPatient(patientId);
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createOrder(@Valid @RequestBody OrderCreateRequest req) {
        return radiologyService.createOrder(req);
    }

    @PostMapping("/orders/{id}/record-payment")
    public OrderResponse recordOrderPayment(@PathVariable Long id, @Valid @RequestBody OrderPaymentRequest req) {
        return radiologyService.recordPayment(id, req);
    }

    @PatchMapping("/orders/{id}/status")
    public OrderResponse updateOrderStatus(@PathVariable Long id, @RequestParam String status) {
        return radiologyService.updateOrderStatus(id, status);
    }

    // --- Studies & Acquisition ---
    @GetMapping("/studies")
    public Page<StudyResponse> getStudies(
            @RequestParam(required = false) String modalityCode,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return radiologyService.getStudies(modalityCode, status, search, pageable);
    }

    @GetMapping("/studies/{id}")
    public StudyResponse getStudy(@PathVariable Long id) {
        return radiologyService.getStudyById(id);
    }

    @PostMapping("/studies/acquire")
    @ResponseStatus(HttpStatus.CREATED)
    public StudyResponse acquireStudy(@Valid @RequestBody StudyAcquireRequest req) {
        return radiologyService.acquireStudy(req);
    }

    // --- Diagnostic Reports ---
    @GetMapping("/reports")
    public Page<ReportResponse> getReports(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean isCritical,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20) Pageable pageable) {
        return radiologyService.getReports(status, isCritical, search, pageable);
    }

    @GetMapping("/reports/{id}")
    public ReportResponse getReport(@PathVariable Long id) {
        return radiologyService.getReportById(id);
    }

    @GetMapping("/reports/study/{studyId}")
    public ReportResponse getReportByStudy(@PathVariable Long studyId) {
        return radiologyService.getReportByStudyId(studyId);
    }

    @PostMapping("/reports")
    public ReportResponse saveReport(@Valid @RequestBody ReportSaveRequest req) {
        return radiologyService.saveReport(req);
    }

    // --- Templates ---
    @GetMapping("/templates")
    public List<TemplateResponse> getTemplates(@RequestParam(required = false) String modalityCode) {
        return radiologyService.getTemplates(modalityCode);
    }

    @PostMapping("/templates")
    @ResponseStatus(HttpStatus.CREATED)
    public TemplateResponse createTemplate(@Valid @RequestBody TemplateRequest req) {
        return radiologyService.createTemplate(req);
    }
}
