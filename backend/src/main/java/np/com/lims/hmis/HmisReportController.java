package np.com.lims.hmis;

import np.com.lims.hmis.HmisDhis2Service.Dhis2ConfigResponse;
import np.com.lims.hmis.HmisDhis2Service.Dhis2PayloadPreview;
import np.com.lims.hmis.HmisDhis2Service.Dhis2SubmissionRow;
import np.com.lims.hmis.HmisDhis2Service.Dhis2SubmitRequest;
import np.com.lims.hmis.HmisDhis2Service.Dhis2TestResponse;
import np.com.lims.hmis.HmisDhis2Service.SaveDhis2ConfigRequest;
import np.com.lims.hmis.HmisReportDtos.MonthlyReportResponse;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/hmis")
public class HmisReportController {

    private final HmisReportService service;
    private final HmisDhis2Service dhis2Service;

    public HmisReportController(HmisReportService service, HmisDhis2Service dhis2Service) {
        this.service = service;
        this.dhis2Service = dhis2Service;
    }

    @GetMapping("/monthly-report")
    @PreAuthorize("hasAnyAuthority('PERM_REPORT_READ','PERM_OPD_READ','PERM_IPD_READ','PERM_PHYSIO_READ','PERM_DENTAL_READ','PERM_DERMATOLOGY_READ','PERM_ANALYTICS_READ')")
    public MonthlyReportResponse monthlyReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.generate(from, to);
    }

    @GetMapping("/dhis2/config")
    @PreAuthorize("hasAnyAuthority('PERM_SETTINGS_READ','PERM_REPORT_READ','PERM_OPD_READ','PERM_IPD_READ','PERM_PHYSIO_READ','PERM_DENTAL_READ','PERM_DERMATOLOGY_READ')")
    public Dhis2ConfigResponse getDhis2Config() {
        return dhis2Service.getConfig();
    }

    @PutMapping("/dhis2/config")
    @PreAuthorize("hasAnyAuthority('PERM_SETTINGS_WRITE','PERM_REPORT_WRITE','PERM_OPD_WRITE','PERM_IPD_WRITE')")
    public Dhis2ConfigResponse saveDhis2Config(@RequestBody SaveDhis2ConfigRequest req) {
        return dhis2Service.saveConfig(req);
    }

    @PostMapping("/dhis2/test")
    @PreAuthorize("hasAnyAuthority('PERM_SETTINGS_WRITE','PERM_REPORT_WRITE','PERM_OPD_WRITE','PERM_IPD_WRITE')")
    public Dhis2TestResponse testDhis2Connection() {
        return dhis2Service.testConnection();
    }

    @GetMapping("/dhis2/metadata")
    @PreAuthorize("hasAnyAuthority('PERM_SETTINGS_READ','PERM_REPORT_READ','PERM_OPD_READ','PERM_IPD_READ')")
    public Map<String, Object> fetchDhis2Metadata(@RequestParam(required = false) String dataSetUid) {
        return dhis2Service.fetchDatasetMetadata(dataSetUid);
    }

    @PostMapping("/dhis2/preview-payload")
    @PreAuthorize("hasAnyAuthority('PERM_REPORT_READ','PERM_OPD_READ','PERM_IPD_READ','PERM_PHYSIO_READ','PERM_DENTAL_READ','PERM_DERMATOLOGY_READ')")
    public Dhis2PayloadPreview previewDhis2Payload(@RequestBody Dhis2SubmitRequest req) {
        return dhis2Service.previewPayload(req);
    }

    @PostMapping("/dhis2/submit")
    @PreAuthorize("hasAnyAuthority('PERM_SETTINGS_WRITE','PERM_REPORT_WRITE','PERM_OPD_WRITE','PERM_IPD_WRITE')")
    public Dhis2SubmissionRow submitToDhis2(@RequestBody Dhis2SubmitRequest req) {
        return dhis2Service.submit(req);
    }

    @GetMapping("/dhis2/submissions")
    @PreAuthorize("hasAnyAuthority('PERM_REPORT_READ','PERM_OPD_READ','PERM_IPD_READ','PERM_PHYSIO_READ','PERM_DENTAL_READ','PERM_DERMATOLOGY_READ')")
    public List<Dhis2SubmissionRow> listDhis2Submissions() {
        return dhis2Service.listSubmissions();
    }
}
