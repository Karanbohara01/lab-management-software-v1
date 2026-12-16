package np.com.lims.report.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.report.ReportService;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.dto.ReportDtos.DeliverRequest;
import np.com.lims.report.dto.ReportDtos.GenerateRequest;
import np.com.lims.report.dto.ReportDtos.ListItem;
import np.com.lims.report.dto.ReportDtos.SignReleaseRequest;
import np.com.lims.report.dto.ReportDtos.VerificationResult;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.pdf.ReportPdfHtml.PageLayout;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/reports")
public class ReportController {

    private final ReportService service;

    public ReportController(ReportService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public PageResponse<ListItem> list(
            @RequestParam(required = false) ReportStatus status,
            @RequestParam(required = false) Long patientId,
            @RequestParam(required = false) Long branchId,
            @RequestParam(required = false) String query,
            @PageableDefault(size = 20, sort = "generatedAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return PageResponse.from(service.search(status, patientId, branchId, query, pageable));
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public np.com.lims.report.dto.ReportDtos.StatusSummary summary() {
        return service.statusSummary();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public Detail get(@PathVariable Long id) {
        return service.get(id);
    }

    @GetMapping("/by-order/{orderId}")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public Detail getByOrder(@PathVariable Long orderId) {
        return service.getByOrder(orderId);
    }

    @GetMapping("/by-order/{orderId}/all")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public java.util.List<Detail> listByOrder(@PathVariable Long orderId) {
        return service.listByOrder(orderId);
    }

    @PostMapping("/generate")
    @PreAuthorize("hasAuthority('PERM_REPORT_GENERATE')")
    public Detail generate(@Valid @RequestBody GenerateRequest request) {
        return service.generate(request);
    }

    @PostMapping("/{id}/release")
    @PreAuthorize("hasAuthority('PERM_REPORT_GENERATE')")
    public Detail release(@PathVariable Long id, @RequestBody(required = false) SignReleaseRequest request) {
        return service.release(
                id,
                request == null ? null : request.signerCredentials(),
                request == null ? null : request.selectedSignatoryIds()
        );
    }

    /**
     * Confirm a report's authenticity from its verification token (printed on the report, and the
     * link sent to patients by SMS/WhatsApp). Deliberately public — a patient opening this link
     * has no LabOS login — so, unlike every other endpoint here, this one carries no
     * {@code @PreAuthorize} at all (same pattern as {@code AuthController}'s login/refresh) and is
     * listed in {@code SecurityConfig.PUBLIC_ENDPOINTS}. Safe to leave unauthenticated: the
     * 128-bit random token IS the credential (unguessable, one per report), and
     * {@code ReportService.verify} only ever returns verification metadata (report number,
     * version, signer, content hash) — never full patient identity or result values.
     */
    @GetMapping("/verify/{token}")
    public VerificationResult verify(@PathVariable String token) {
        return service.verify(token);
    }

    /**
     * Public diagnostic report document by unguessable 128-bit verification token.
     * Allows patients and clinicians scanning the report's QR code to view and print the official document.
     */
    @GetMapping("/verify/{token}/document")
    public Detail getDocumentByToken(@PathVariable String token,
                                     @RequestParam(required = false) Boolean letterhead) {
        return service.getDocumentByVerificationToken(token, letterhead);
    }

    /**
     * The report as a PDF file. Inline rather than an attachment so a click opens the browser's
     * viewer — the operator is usually checking it before sending, not filing it.
     *
     * <p>{@code layout=TEST_PER_PAGE} starts every test on its own sheet, for labs that distribute
     * results by department or hand a referring doctor only the test they asked for.
     */
    @GetMapping("/{id}/pdf")
    @PreAuthorize("hasAuthority('PERM_REPORT_READ')")
    public ResponseEntity<byte[]> pdf(@PathVariable Long id,
                                      @RequestParam(defaultValue = "CONTINUOUS") PageLayout layout,
                                      @RequestParam(required = false) Boolean letterhead) {
        String fileName = applyLetterheadSuffix(service.pdfFileName(service.get(id)), letterhead);
        return pdfResponse(service.pdf(id, layout, letterhead), fileName);
    }

    /**
     * The same PDF by public verification token — what a patient's SMS link and a referring
     * clinic's portal link resolve to. Public for the reason given on {@link #verify}: the
     * 128-bit token is the credential. Unlike the staff route above it carries no critical-callback
     * record, because whoever the lab phoned is a third party's details.
     */
    @GetMapping("/verify/{token}/document.pdf")
    public ResponseEntity<byte[]> pdfByToken(@PathVariable String token,
                                             @RequestParam(defaultValue = "CONTINUOUS") PageLayout layout,
                                             @RequestParam(required = false) Boolean letterhead) {
        Detail report = service.getDocumentByVerificationToken(token, letterhead);
        String fileName = applyLetterheadSuffix(service.pdfFileName(report), letterhead);
        return pdfResponse(service.pdfByVerificationToken(token, layout, letterhead), fileName);
    }

    private static String applyLetterheadSuffix(String fileName, Boolean letterhead) {
        if (Boolean.FALSE.equals(letterhead) && fileName != null && fileName.endsWith(".pdf")) {
            return fileName.substring(0, fileName.length() - 4) + "-no-letterhead.pdf";
        }
        return fileName;
    }

    private static ResponseEntity<byte[]> pdfResponse(byte[] pdf, String fileName) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(fileName).build().toString())
                // A released report is immutable; an amended one is a new report number.
                .cacheControl(CacheControl.noCache())
                .body(pdf);
    }

    @PostMapping("/{id}/deliver")
    @PreAuthorize("hasAuthority('PERM_REPORT_DELIVER')")
    public Detail deliver(@PathVariable Long id, @Valid @RequestBody DeliverRequest request) {
        return service.markDelivered(id, request.method(), request.recipient());
    }
}
