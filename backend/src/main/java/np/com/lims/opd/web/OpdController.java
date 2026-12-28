package np.com.lims.opd.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.opd.dto.OpdDtos.*;
import np.com.lims.opd.dto.OpdProcedureDtos.*;
import np.com.lims.opd.service.OpdEnterpriseService;
import np.com.lims.opd.service.OpdProcedureService;
import np.com.lims.opd.service.OpdService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/opd")
public class OpdController {

    private final OpdService service;
    private final OpdEnterpriseService enterpriseService;
    private final OpdProcedureService procedureService;

    public OpdController(OpdService service, OpdEnterpriseService enterpriseService, OpdProcedureService procedureService) {
        this.service = service;
        this.enterpriseService = enterpriseService;
        this.procedureService = procedureService;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public OpdStatsResponse stats(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.getStats(date);
    }

    @GetMapping("/visits")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public PageResponse<OpdVisitResponse> listVisits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate visitDate,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long doctorId,
            @RequestParam(required = false) String triagePriority,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 30) Pageable pageable) {
        return PageResponse.from(service.listVisits(visitDate, status, doctorId, triagePriority, search, pageable));
    }

    @GetMapping("/queue")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<OpdVisitResponse> queue(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.getQueue(date);
    }

    @GetMapping("/visits/by-patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<OpdVisitResponse> byPatient(@PathVariable Long patientId) {
        return service.getByPatient(patientId);
    }

    @GetMapping("/visits/{id}")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public OpdVisitDetailResponse detail(@PathVariable Long id) {
        return service.getVisitDetail(id);
    }

    @PostMapping("/visits")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public OpdVisitResponse createVisit(@Valid @RequestBody CreateVisitRequest req) {
        return service.createVisit(req);
    }

    @PatchMapping("/visits/{id}/status")
    @PreAuthorize("hasAnyAuthority('PERM_OPD_WRITE', 'PERM_OPD_TRIAGE', 'PERM_OPD_CONSULT')")
    public OpdVisitResponse updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateVisitStatusRequest req) {
        return service.updateStatus(id, req);
    }

    @PostMapping("/visits/{id}/collect-fee")
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public OpdVisitResponse collectFee(@PathVariable Long id, @Valid @RequestBody CollectFeeRequest req) {
        return service.collectFee(id, req);
    }

    @PostMapping("/visits/{id}/issue-invoice")
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public OpdVisitResponse issueInvoice(@PathVariable Long id) {
        return service.issueInvoice(id);
    }

    @GetMapping("/analytics")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public OpdAnalyticsResponse analytics(@RequestParam(defaultValue = "14") int days) {
        return enterpriseService.getAnalytics(days);
    }

    @GetMapping("/follow-ups")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<OpdFollowUpRow> dueFollowUps(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return enterpriseService.listDueFollowUps(fromDate, toDate);
    }

    @GetMapping("/patients/{patientId}/history")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<PatientHistoryVisitResponse> patientHistory(@PathVariable Long patientId) {
        return enterpriseService.getPatientHistory(patientId);
    }

    @GetMapping("/templates")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<ClinicalTemplateResponse> listTemplates() {
        return enterpriseService.listTemplates();
    }

    @PostMapping("/templates")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public ClinicalTemplateResponse createTemplate(@Valid @RequestBody ClinicalTemplateRequest req) {
        return enterpriseService.createTemplate(req);
    }

    @PostMapping("/templates/seed-defaults")
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public List<ClinicalTemplateResponse> seedTemplates() {
        return enterpriseService.seedDefaultTemplates();
    }

    @DeleteMapping("/templates/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public void deleteTemplate(@PathVariable Long id) {
        enterpriseService.deleteTemplate(id);
    }

    @PostMapping("/visits/{id}/vitals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_TRIAGE')")
    public OpdVitalResponse recordVitals(@PathVariable Long id, @Valid @RequestBody RecordVitalsRequest req) {
        return service.recordVitals(id, req);
    }

    @PutMapping("/visits/{id}/consultation")
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public OpdConsultationResponse saveConsultation(@PathVariable Long id, @Valid @RequestBody SaveConsultationRequest req) {
        return service.saveConsultation(id, req);
    }

    @PostMapping("/visits/{id}/orders/lab")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public OpdOrderLinkResponse orderLab(@PathVariable Long id, @Valid @RequestBody CreateOpdLabOrderRequest req) {
        return service.orderLabTests(id, req);
    }

    @PostMapping("/visits/{id}/orders/radiology")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public OpdOrderLinkResponse orderRadiology(@PathVariable Long id, @Valid @RequestBody CreateOpdRadiologyOrderRequest req) {
        return service.orderRadiology(id, req);
    }

    @PostMapping("/visits/{id}/orders/procedure")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public OpdOrderLinkResponse orderProcedures(@PathVariable Long id, @Valid @RequestBody CreateOpdProcedureOrderRequest req) {
        return service.orderProcedures(id, req);
    }

    @PostMapping("/visits/{id}/orders/prescription")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public OpdOrderLinkResponse createPrescription(@PathVariable Long id, @Valid @RequestBody CreateOpdPrescriptionRequest req) {
        return service.createPrescription(id, req);
    }

    @PostMapping("/visits/{id}/admit-ipd")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_CONSULT')")
    public OpdOrderLinkResponse admitIpd(@PathVariable Long id, @Valid @RequestBody AdmitFromOpdRequest req) {
        return service.admitToIpd(id, req);
    }

    // ================= GENERAL CLINIC / MINOR OPD PROCEDURES =================

    @GetMapping("/procedures/catalog")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<ProcedureCatalogResponse> listProcedureCatalog(
            @RequestParam(defaultValue = "false") boolean activeOnly) {
        return procedureService.listCatalog(activeOnly);
    }

    @PostMapping("/procedures/catalog")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public ProcedureCatalogResponse createProcedureCatalogItem(@Valid @RequestBody ProcedureCatalogRequest req) {
        return procedureService.createCatalogItem(req);
    }

    @PutMapping("/procedures/catalog/{id}")
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public ProcedureCatalogResponse updateProcedureCatalogItem(
            @PathVariable Long id, @Valid @RequestBody ProcedureCatalogRequest req) {
        return procedureService.updateCatalogItem(id, req);
    }

    @PostMapping("/procedures/catalog/seed-defaults")
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public List<ProcedureCatalogResponse> seedDefaultClinicProcedures() {
        return procedureService.seedDefaultClinicProcedures();
    }

    @GetMapping("/procedures/orders")
    @PreAuthorize("hasAuthority('PERM_OPD_READ')")
    public List<ProcedureOrderResponse> listProcedureOrders(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate orderDate) {
        return procedureService.listOrders(orderDate);
    }

    @PostMapping("/procedures/orders")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_OPD_WRITE', 'PERM_OPD_CONSULT')")
    public ProcedureOrderResponse createProcedureOrder(@Valid @RequestBody CreateProcedureOrderRequest req) {
        return procedureService.createOrder(req);
    }

    @PatchMapping("/procedures/orders/{id}/status")
    @PreAuthorize("hasAnyAuthority('PERM_OPD_WRITE', 'PERM_OPD_CONSULT')")
    public ProcedureOrderResponse updateProcedureOrderStatus(
            @PathVariable Long id, @RequestParam String status) {
        return procedureService.updateStatus(id, status);
    }

    @PostMapping("/procedures/orders/{id}/collect")
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public ProcedureOrderResponse collectProcedurePayment(
            @PathVariable Long id, @Valid @RequestBody CollectProcedurePaymentRequest req) {
        return procedureService.collectPayment(id, req);
    }

    @PostMapping("/procedures/orders/{id}/issue-invoice")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_OPD_WRITE')")
    public ProcedureOrderResponse issueProcedureInvoice(@PathVariable Long id) {
        return procedureService.issueInvoice(id);
    }
}
