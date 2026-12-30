package np.com.lims.hmis;

import np.com.lims.hmis.HmisReportDtos.MonthlyReportResponse;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/hmis")
public class HmisReportController {

    private final HmisReportService service;

    public HmisReportController(HmisReportService service) {
        this.service = service;
    }

    @GetMapping("/monthly-report")
    @PreAuthorize("hasAnyAuthority('PERM_REPORT_READ','PERM_OPD_READ','PERM_IPD_READ','PERM_PHYSIO_READ','PERM_DENTAL_READ','PERM_DERMATOLOGY_READ','PERM_ANALYTICS_READ')")
    public MonthlyReportResponse monthlyReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.generate(from, to);
    }
}
