package np.com.lims.insurance;

import np.com.lims.insurance.InsuranceClaimService.BatchSubmitRequest;
import np.com.lims.insurance.InsuranceClaimService.ClaimRow;
import np.com.lims.insurance.InsuranceClaimService.ClaimSummary;
import np.com.lims.insurance.InsuranceClaimService.CreateClaimRequest;
import np.com.lims.insurance.InsuranceClaimService.UpdateStatusRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/insurance-claims")
public class InsuranceClaimController {

    private final InsuranceClaimService service;

    public InsuranceClaimController(InsuranceClaimService service) {
        this.service = service;
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAnyAuthority('PERM_INVOICE_READ','PERM_REPORTING_READ','PERM_ACCOUNTING_READ')")
    public ClaimSummary summary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.summary(from, to);
    }

    @GetMapping
    @PreAuthorize("hasAnyAuthority('PERM_INVOICE_READ','PERM_REPORTING_READ','PERM_ACCOUNTING_READ')")
    public List<ClaimRow> list(
            @RequestParam(required = false) String schemeType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String query) {
        return service.list(schemeType, status, from, to, query);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('PERM_INVOICE_WRITE','PERM_PAYMENT_WRITE','PERM_ACCOUNTING_WRITE')")
    public ClaimRow create(@RequestBody CreateClaimRequest req) {
        return service.create(req);
    }

    @PostMapping("/{id}/status")
    @PreAuthorize("hasAnyAuthority('PERM_INVOICE_WRITE','PERM_PAYMENT_WRITE','PERM_ACCOUNTING_WRITE')")
    public ClaimRow updateStatus(@PathVariable Long id, @RequestBody UpdateStatusRequest req) {
        return service.updateStatus(id, req);
    }

    @PostMapping("/batch-submit")
    @PreAuthorize("hasAnyAuthority('PERM_INVOICE_WRITE','PERM_PAYMENT_WRITE','PERM_ACCOUNTING_WRITE')")
    public List<ClaimRow> batchSubmit(@RequestBody BatchSubmitRequest req) {
        return service.batchSubmit(req);
    }
}
