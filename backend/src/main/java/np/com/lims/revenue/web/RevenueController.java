package np.com.lims.revenue.web;

import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.api.PageResponse;
import np.com.lims.common.audit.AuditService;
import np.com.lims.revenue.RevenueDtos.Breakdown;
import np.com.lims.revenue.RevenueDtos.Granularity;
import np.com.lims.revenue.RevenueDtos.HospitalRevenueSummary;
import np.com.lims.revenue.RevenueDtos.OutstandingRow;
import np.com.lims.revenue.RevenueDtos.OutstandingScope;
import np.com.lims.revenue.RevenueDtos.PaymentRow;
import np.com.lims.revenue.RevenueDtos.RefundRow;
import np.com.lims.revenue.RevenueDtos.Report;
import np.com.lims.revenue.RevenueDtos.Summary;
import np.com.lims.revenue.RevenueDtos.Trend;
import np.com.lims.revenue.RevenuePeriod;
import np.com.lims.revenue.RevenuePeriod.Preset;
import np.com.lims.revenue.RevenuePeriod.Range;
import np.com.lims.revenue.RevenueQueries.Filters;
import np.com.lims.revenue.RevenueService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Revenue management and reporting. Every endpoint takes the same window — either a
 * {@code preset} resolved on the laboratory's calendar, or an explicit inclusive {@code from}/{@code to}
 * — plus optional global filters ({@code branchId}, {@code sourceModule}, {@code payerMode},
 * {@code partnerId}, {@code doctorId}, {@code payMethod}, {@code cashier}).
 */
@RestController
@RequestMapping("/revenue")
public class RevenueController {

    private final RevenueService service;
    private final AuditService auditService;

    public RevenueController(RevenueService service, AuditService auditService) {
        this.service = service;
        this.auditService = auditService;
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public Summary summary(@RequestParam(required = false) Preset preset,
                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                           @RequestParam(required = false) Long branchId,
                           @RequestParam(required = false) String sourceModule,
                           @RequestParam(required = false) String payerMode,
                           @RequestParam(required = false) Long partnerId,
                           @RequestParam(required = false) Long doctorId,
                           @RequestParam(required = false) PaymentMethod payMethod,
                           @RequestParam(required = false) String cashier) {
        return service.summary(RevenuePeriod.resolve(preset, from, to), branchId,
                Filters.of(sourceModule, payerMode, partnerId, doctorId, payMethod, cashier));
    }

    @GetMapping("/breakdown")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public Breakdown breakdown(@RequestParam(required = false) Preset preset,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                               @RequestParam(required = false) Long branchId,
                               @RequestParam(required = false) String sourceModule,
                               @RequestParam(required = false) String payerMode,
                               @RequestParam(required = false) Long partnerId,
                               @RequestParam(required = false) Long doctorId,
                               @RequestParam(required = false) PaymentMethod payMethod,
                               @RequestParam(required = false) String cashier) {
        return service.breakdown(RevenuePeriod.resolve(preset, from, to), branchId,
                Filters.of(sourceModule, payerMode, partnerId, doctorId, payMethod, cashier));
    }

    @GetMapping("/trend")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public Trend trend(@RequestParam(required = false) Preset preset,
                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                       @RequestParam(required = false) Long branchId,
                       @RequestParam(required = false) String sourceModule,
                       @RequestParam(required = false) String payerMode,
                       @RequestParam(required = false) Long partnerId,
                       @RequestParam(required = false) Long doctorId,
                       @RequestParam(required = false) PaymentMethod payMethod,
                       @RequestParam(required = false) String cashier,
                       @RequestParam(required = false) Granularity granularity) {
        Range range = RevenuePeriod.resolve(preset, from, to);
        return service.trend(range, branchId,
                granularity != null ? granularity : RevenueService.defaultGranularity(range),
                Filters.of(sourceModule, payerMode, partnerId, doctorId, payMethod, cashier));
    }

    @GetMapping("/payments")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public PageResponse<PaymentRow> payments(@RequestParam(required = false) Preset preset,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                             @RequestParam(required = false) Long branchId,
                                             @RequestParam(required = false) String sourceModule,
                                             @RequestParam(required = false) String payerMode,
                                             @RequestParam(required = false) Long partnerId,
                                             @RequestParam(required = false) Long doctorId,
                                             @RequestParam(required = false) PaymentMethod payMethod,
                                             @RequestParam(required = false) String cashier,
                                             @RequestParam(required = false) PaymentMethod method,
                                             @RequestParam(required = false) String receivedBy,
                                             @RequestParam(required = false) String search,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "20") int size,
                                             @RequestParam(required = false) String sort,
                                             @RequestParam(defaultValue = "desc") String dir) {
        return service.payments(RevenuePeriod.resolve(preset, from, to), branchId,
                Filters.of(sourceModule, payerMode, partnerId, doctorId, payMethod, cashier),
                method, receivedBy, search,
                Math.max(0, page), size, sort, !"asc".equalsIgnoreCase(dir));
    }

    @GetMapping("/refunds")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public PageResponse<RefundRow> refunds(@RequestParam(required = false) Preset preset,
                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                           @RequestParam(required = false) Long branchId,
                                           @RequestParam(required = false) String sourceModule,
                                           @RequestParam(required = false) String payerMode,
                                           @RequestParam(required = false) Long partnerId,
                                           @RequestParam(required = false) Long doctorId,
                                           @RequestParam(required = false) String search,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size,
                                           @RequestParam(required = false) String sort,
                                           @RequestParam(defaultValue = "desc") String dir) {
        return service.refunds(RevenuePeriod.resolve(preset, from, to), branchId,
                Filters.of(sourceModule, payerMode, partnerId, doctorId, null, null),
                search, Math.max(0, page), size, sort, !"asc".equalsIgnoreCase(dir));
    }

    @GetMapping("/outstanding")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public PageResponse<OutstandingRow> outstanding(@RequestParam(required = false) Preset preset,
                                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                    @RequestParam(required = false) Long branchId,
                                                    @RequestParam(required = false) String sourceModule,
                                                    @RequestParam(required = false) String payerMode,
                                                    @RequestParam(required = false) Long partnerId,
                                                    @RequestParam(required = false) Long doctorId,
                                                    @RequestParam(defaultValue = "PERIOD") OutstandingScope scope,
                                                    @RequestParam(required = false) Integer minDays,
                                                    @RequestParam(required = false) Integer maxDays,
                                                    @RequestParam(required = false) String search,
                                                    @RequestParam(defaultValue = "0") int page,
                                                    @RequestParam(defaultValue = "20") int size,
                                                    @RequestParam(required = false) String sort,
                                                    @RequestParam(defaultValue = "desc") String dir) {
        return service.outstanding(RevenuePeriod.resolve(preset, from, to), branchId,
                Filters.of(sourceModule, payerMode, partnerId, doctorId, null, null),
                scope, minDays, maxDays, search,
                Math.max(0, page), size, sort, !"asc".equalsIgnoreCase(dir));
    }

    @GetMapping("/hospital-summary")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public HospitalRevenueSummary hospitalSummary(@RequestParam(required = false) Preset preset,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                  @RequestParam(required = false) Long branchId) {
        return service.hospitalSummary(RevenuePeriod.resolve(preset, from, to), branchId);
    }

    @GetMapping("/report")
    @PreAuthorize("hasAuthority('PERM_REPORTING_READ')")
    public Report report(@RequestParam(required = false) Preset preset,
                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                         @RequestParam(required = false) Long branchId,
                         @RequestParam(required = false) String sourceModule,
                         @RequestParam(required = false) String payerMode,
                         @RequestParam(required = false) Long partnerId,
                         @RequestParam(required = false) Long doctorId,
                         @RequestParam(required = false) PaymentMethod payMethod,
                         @RequestParam(required = false) String cashier) {
        Range range = RevenuePeriod.resolve(preset, from, to);
        Filters filters = Filters.of(sourceModule, payerMode, partnerId, doctorId, payMethod, cashier);
        Report report = service.report(range, branchId, filters);
        auditService.record("REVENUE", "REPORT", "RevenueReport", null,
                "Generated revenue report for " + range.from() + " to " + range.to()
                        + (branchId != null ? " (branch " + branchId + ")" : " (all branches)")
                        + (!filters.isEmpty() ? " [filtered]" : ""), null, null);
        return report;
    }
}
