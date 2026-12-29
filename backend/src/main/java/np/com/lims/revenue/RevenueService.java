package np.com.lims.revenue;

import np.com.lims.billing.entity.Payment;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.PaymentStatus;
import np.com.lims.billing.entity.Refund;
import np.com.lims.catalog.entity.TestType;
import np.com.lims.common.api.PageResponse;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.patient.PatientPrivacy;
import np.com.lims.patient.entity.PatientCategory;
import np.com.lims.patient.entity.PayerType;
import np.com.lims.revenue.RevenueDtos.AgingBucket;
import np.com.lims.revenue.RevenueDtos.BillingSummary;
import np.com.lims.revenue.RevenueDtos.Breakdown;
import np.com.lims.revenue.RevenueDtos.CancelledSummary;
import np.com.lims.revenue.RevenueDtos.CashierMethodTotal;
import np.com.lims.revenue.RevenueDtos.CashierTotal;
import np.com.lims.revenue.RevenueDtos.CollectionSummary;
import np.com.lims.revenue.RevenueDtos.Comparison;
import np.com.lims.revenue.RevenueDtos.DepartmentRevenue;
import np.com.lims.revenue.RevenueDtos.DoctorCommissionRow;
import np.com.lims.revenue.RevenueDtos.Granularity;
import np.com.lims.revenue.RevenueDtos.GroupRow;
import np.com.lims.revenue.RevenueDtos.HospitalRevenueSummary;
import np.com.lims.revenue.RevenueDtos.LabHeader;
import np.com.lims.revenue.RevenueDtos.MethodTotal;
import np.com.lims.revenue.RevenueDtos.OutstandingRow;
import np.com.lims.revenue.RevenueDtos.OutstandingScope;
import np.com.lims.revenue.RevenueDtos.OutstandingSummary;
import np.com.lims.revenue.RevenueDtos.PatientCategoryRow;
import np.com.lims.revenue.RevenueDtos.PatientOutstandingRow;
import np.com.lims.revenue.RevenueDtos.PayerRow;
import np.com.lims.revenue.RevenueDtos.PaymentRow;
import np.com.lims.revenue.RevenueDtos.Period;
import np.com.lims.revenue.RevenueDtos.ProfitabilitySummary;
import np.com.lims.revenue.RevenueDtos.ReferrerRow;
import np.com.lims.revenue.RevenueDtos.RefundRow;
import np.com.lims.revenue.RevenueDtos.RefundSummary;
import np.com.lims.revenue.RevenueDtos.Register;
import np.com.lims.revenue.RevenueDtos.Report;
import np.com.lims.revenue.RevenueDtos.Summary;
import np.com.lims.revenue.RevenueDtos.TestRow;
import np.com.lims.revenue.RevenueDtos.Trend;
import np.com.lims.revenue.RevenueDtos.TrendPoint;
import np.com.lims.revenue.RevenuePeriod.Range;
import np.com.lims.revenue.RevenueQueries.Filters;
import np.com.lims.revenue.RevenueQueries.Scope;
import np.com.lims.settings.LaboratoryProfileService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import static np.com.lims.revenue.RevenueQueries.count;
import static np.com.lims.revenue.RevenueQueries.day;
import static np.com.lims.revenue.RevenueQueries.money;

/**
 * The revenue figures, assembled from {@link RevenueQueries}. The dashboard,
 * the registers and the
 * printed report all come through here with the same {@link Range}, which is
 * what guarantees the
 * printout shows exactly what the screen showed.
 */
@Service
public class RevenueService {

    /**
     * Same ceiling as invoice export: beyond this a register is cut and flagged,
     * never silently.
     */
    static final int REGISTER_LIMIT = 10_000;
    private static final int TOP_REFERRERS = 25;
    private static final int TOP_PATIENTS = 20;
    private static final int MAX_PAGE_SIZE = 200;

    private final RevenueQueries queries;
    private final LaboratoryProfileService laboratoryProfileService;

    public RevenueService(RevenueQueries queries, LaboratoryProfileService laboratoryProfileService) {
        this.queries = queries;
        this.laboratoryProfileService = laboratoryProfileService;
    }

    // ----- summary
    // -------------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public Summary summary(Range range, Long branchId) {
        return summary(range, branchId, Filters.EMPTY);
    }

    @Transactional(readOnly = true)
    public Summary summary(Range range, Long branchId, Filters filters) {
        Scope scope = scope(range, branchId, filters);
        BillingSummary billing = billing(scope);
        CollectionSummary collections = collections(scope);
        RefundSummary refunds = refunds(scope);
        Object[] cancelled = queries.cancelledTotals(scope);
        Object[] voidedLater = queries.issuedThenCancelled(scope);
        Object[] open = queries.allTimeOutstanding(scope.orgId(), scope.branchId(), scope.safeFilters());
        Object[] agingRow = queries.outstandingAging(scope.orgId(), scope.branchId(), scope.safeFilters());
        List<AgingBucket> aging = List.of(
                new AgingBucket("0_30", "0–30 days", 0, 30, count(agingRow[0]), money(agingRow[1])),
                new AgingBucket("31_60", "31–60 days", 31, 60, count(agingRow[2]), money(agingRow[3])),
                new AgingBucket("61_90", "61–90 days", 61, 90, count(agingRow[4]), money(agingRow[5])),
                new AgingBucket("91_PLUS", "90+ days", 91, null, count(agingRow[6]), money(agingRow[7]))
        );

        BigDecimal netCollected = collections.grossCollected().subtract(refunds.amount());
        ProfitabilitySummary profitability = profitability(scope, range, billing, netCollected);

        return new Summary(
                Period.from(range),
                billing,
                collections,
                refunds,
                netCollected,
                new CancelledSummary(count(cancelled[0]), money(cancelled[1]),
                        count(voidedLater[0]), money(voidedLater[1]),
                        billing.totalBilled().add(money(voidedLater[1]))),
                new OutstandingSummary(money(open[0]), count(open[1]), aging),
                profitability,
                comparison(range.previous(), scope.branchId(), scope.safeFilters()),
                LabHeader.from(laboratoryProfileService.require()),
                Instant.now(),
                CurrentUser.username());
    }

    private ProfitabilitySummary profitability(Scope scope, Range range, BillingSummary billing, BigDecimal netCollected) {
        // Net earned revenue excludes VAT (held for IRD) and B2B wholesale discounts, and includes
        // direct uninvoiced B2B transfer charges posted to 4010 so Revenue reconciles with Accounting.
        boolean orgWide = scope.branchId() == null && !scope.safeFilters().hasInvoiceSlice();
        BigDecimal b2bCharges = orgWide
                ? queries.b2bUninvoicedCharges(scope.orgId(), range.from(), range.to())
                : BigDecimal.ZERO.setScale(2);
        BigDecimal b2bSettlements = orgWide
                ? queries.b2bDirectSettlements(scope.orgId(), range.from(), range.to())
                : BigDecimal.ZERO.setScale(2);
        BigDecimal wastageCogs = orgWide
                ? queries.labStockWastageCogs(scope.orgId(), range.from(), range.to())
                : BigDecimal.ZERO.setScale(2);

        BigDecimal netRevenue = billing.taxableAmount().subtract(billing.b2bDiscounts()).add(b2bCharges);
        if (netRevenue.compareTo(BigDecimal.ZERO) < 0) {
            netRevenue = BigDecimal.ZERO.setScale(2);
        }

        BigDecimal reagentCogs = queries.reagentCogs(scope).add(wastageCogs);
        BigDecimal pharmacyCogs = queries.pharmacyCogs(scope);
        BigDecimal commissionEarned = queries.doctorCommissionEarned(scope);
        Object[] commPaidRow = queries.doctorCommissionPaid(scope);
        BigDecimal commissionPaid = money(commPaidRow[0]);
        BigDecimal commissionTds = money(commPaidRow[1]);
        BigDecimal commissionNetPaid = money(commPaidRow[2]);
        BigDecimal commissionPayableAllTime = queries.doctorCommissionPayableAllTime(scope.orgId());

        Object[] expRow = queries.operatingExpenses(scope.orgId(), range.from(), range.to());
        BigDecimal operatingExpenses = money(expRow[0]);
        BigDecimal operatingExpensesPaid = money(expRow[1]);

        Object[] payrollRow = queries.payrollCosts(scope);
        BigDecimal payrollCost = money(payrollRow[0]);
        BigDecimal payrollNetPaid = money(payrollRow[1]);

        BigDecimal totalDirectCosts = reagentCogs.add(pharmacyCogs).add(commissionEarned);
        BigDecimal grossProfit = netRevenue.subtract(totalDirectCosts);
        BigDecimal grossMarginPct = pct(grossProfit, netRevenue);

        BigDecimal netOperatingProfit = grossProfit.subtract(operatingExpenses).subtract(payrollCost);
        BigDecimal netMarginPct = pct(netOperatingProfit, netRevenue);

        BigDecimal netCashAfterOutflows = netCollected
                .add(b2bSettlements)
                .subtract(commissionNetPaid)
                .subtract(operatingExpensesPaid)
                .subtract(payrollNetPaid);

        List<DoctorCommissionRow> topDoctors = queries.topDoctorCommissions(scope, 15).stream()
                .map(r -> new DoctorCommissionRow(
                        ((Number) r[0]).longValue(),
                        (String) r[1],
                        money(r[2]),
                        money(r[3]),
                        money(r[4]),
                        money(r[5]),
                        money(r[6])))
                .toList();

        return new ProfitabilitySummary(
                netRevenue,
                reagentCogs,
                pharmacyCogs,
                commissionEarned,
                commissionPaid,
                commissionTds,
                commissionNetPaid,
                commissionPayableAllTime,
                totalDirectCosts,
                grossProfit,
                grossMarginPct,
                operatingExpenses,
                operatingExpensesPaid,
                payrollCost,
                payrollNetPaid,
                netOperatingProfit,
                netMarginPct,
                netCashAfterOutflows,
                topDoctors);
    }

    private static BigDecimal pct(BigDecimal part, BigDecimal whole) {
        if (whole == null || whole.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }
        return part.multiply(BigDecimal.valueOf(100))
                .divide(whole, 1, java.math.RoundingMode.HALF_UP);
    }

    private BillingSummary billing(Scope scope) {
        Object[] inv = queries.billingTotals(scope);
        Object[] items = queries.itemTotals(scope);
        BigDecimal lineDiscounts = money(items[1]);
        BigDecimal invoiceDiscounts = money(inv[2]);
        BigDecimal b2bDiscounts = money(inv[9]);
        return new BillingSummary(
                count(inv[0]), count(items[3]), count(items[2]),
                money(items[0]), lineDiscounts, invoiceDiscounts, b2bDiscounts, lineDiscounts.add(invoiceDiscounts),
                money(inv[1]), money(inv[3]), money(inv[4]), money(inv[5]),
                money(inv[6]), money(inv[7]), count(inv[8]));
    }

    private CollectionSummary collections(Scope scope) {
        Object[] total = queries.collectionTotals(scope);
        List<MethodTotal> byMethod = queries.collectionsByMethod(scope).stream()
                .map(r -> new MethodTotal((PaymentMethod) r[0], count(r[1]), money(r[2]))).toList();
        List<CashierTotal> byCashier = queries.collectionsByCashier(scope).stream()
                .map(r -> new CashierTotal((String) r[0], count(r[1]), money(r[2]))).toList();
        List<CashierMethodTotal> byCashierMethod = queries.collectionsByCashierAndMethod(scope).stream()
                .map(r -> new CashierMethodTotal((String) r[0], (PaymentMethod) r[1], count(r[2]), money(r[3]))).toList();
        BigDecimal onAccount = byMethod.stream().filter(m -> m.method() == PaymentMethod.CREDIT)
                .map(MethodTotal::amount).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2);
        BigDecimal gross = money(total[1]);
        return new CollectionSummary(count(total[0]), gross, gross.subtract(onAccount), onAccount,
                byMethod, byCashier, byCashierMethod);
    }

    private RefundSummary refunds(Scope scope) {
        Object[] r = queries.refundTotals(scope);
        return new RefundSummary(count(r[0]), money(r[1]));
    }

    private Comparison comparison(Range range, Long branchId, Filters filters) {
        Scope scope = scope(range, branchId, filters);
        Object[] inv = queries.billingTotals(scope);
        Object[] paid = queries.collectionTotals(scope);
        Object[] refunded = queries.refundTotals(scope);
        BigDecimal gross = money(paid[1]);
        BigDecimal refunds = money(refunded[1]);
        return new Comparison(Period.from(range), money(inv[5]), gross, refunds, gross.subtract(refunds),
                count(inv[0]), count(paid[0]));
    }

    // ----- breakdown
    // -----------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public Breakdown breakdown(Range range, Long branchId) {
        return breakdown(range, branchId, Filters.EMPTY);
    }

    @Transactional(readOnly = true)
    public Breakdown breakdown(Range range, Long branchId, Filters filters) {
        Scope scope = scope(range, branchId, filters);

        List<TestRow> byTest = queries.byTest(scope).stream().map(r -> new TestRow(
                (String) r[0],
                r[2] != null ? (String) r[2] : (String) r[1],
                (TestType) r[3],
                (String) r[4],
                (String) r[5],
                count(r[6]), count(r[7]),
                money(r[8]), money(r[9]), money(r[10]), money(r[11]), money(r[12]))).toList();

        List<PatientCategoryRow> byPatientCategory = queries.byPatientCategory(scope).stream()
                .map(r -> new PatientCategoryRow((PatientCategory) r[0], count(r[1]), money(r[2]), money(r[3]),
                        money(r[4]), money(r[5])))
                .toList();

        List<PayerRow> byPayer = queries.byPayer(scope).stream()
                .map(r -> new PayerRow((PayerType) r[0], (String) r[1], count(r[2]), money(r[3]), money(r[4]),
                        money(r[5])))
                .toList();

        List<ReferrerRow> byReferrer = new ArrayList<>(queries.byReferrer(scope, TOP_REFERRERS).stream()
                .map(r -> new ReferrerRow((Long) r[0], (String) r[1], count(r[2]), money(r[3]), money(r[4]),
                        money(r[5])))
                .toList());
        Object[] direct = queries.unreferred(scope);
        if (count(direct[0]) > 0) {
            byReferrer.add(new ReferrerRow(null, "Direct (no referring doctor)", count(direct[0]), money(direct[1]),
                    money(direct[2]), money(direct[3])));
        }

        List<PatientOutstandingRow> topPatients = queries.topOutstandingPatients(scope, TOP_PATIENTS).stream()
                .map(r -> new PatientOutstandingRow((Long) r[0], (String) r[1],
                        PatientPrivacy.displayName((String) r[2], Boolean.TRUE.equals(r[3])), count(r[4]), money(r[5])))
                .toList();

        return new Breakdown(
                Period.from(range),
                byTest,
                rollUp(byTest, t -> t.category() != null && !t.category().isBlank() ? t.category() : "Uncategorised"),
                rollUp(byTest, t -> t.department() != null ? t.department() : "Unassigned"),
                rollUp(byTest.stream().filter(t -> t.type() == TestType.PROFILE).toList(), TestRow::name),
                byPatientCategory,
                byPayer,
                byReferrer,
                topPatients);
    }

    /**
     * Sums test rows into labelled groups; the groups therefore always reconcile
     * exactly to the test table.
     */
    private static List<GroupRow> rollUp(List<TestRow> rows, Function<TestRow, String> label) {
        Map<String, BigDecimal[]> sums = new LinkedHashMap<>();
        Map<String, long[]> counts = new LinkedHashMap<>();
        for (TestRow t : rows) {
            String key = label.apply(t);
            BigDecimal[] m = sums.computeIfAbsent(key, k -> new BigDecimal[] {
                    BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO });
            long[] c = counts.computeIfAbsent(key, k -> new long[2]);
            m[0] = m[0].add(t.gross());
            m[1] = m[1].add(t.discount());
            m[2] = m[2].add(t.netBilled());
            m[3] = m[3].add(t.collected());
            m[4] = m[4].add(t.outstanding());
            c[0] += 1;
            c[1] += t.timesOrdered();
        }
        List<GroupRow> out = new ArrayList<>();
        sums.forEach((key, m) -> out.add(new GroupRow(key, counts.get(key)[0], counts.get(key)[1],
                m[0], m[1], m[2], m[3], m[4])));
        out.sort((a, b) -> b.netBilled().compareTo(a.netBilled()));
        return out;
    }

    // ----- trend
    // ---------------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public Trend trend(Range range, Long branchId, Granularity granularity) {
        return trend(range, branchId, granularity, Filters.EMPTY);
    }

    @Transactional(readOnly = true)
    public Trend trend(Range range, Long branchId, Granularity granularity, Filters filters) {
        Scope scope = scope(range, branchId, filters);
        Map<LocalDate, BigDecimal[]> byDay = new HashMap<>();
        for (Object[] r : queries.dailyTrend(scope, range.zoneOffsetLiteral())) {
            byDay.put(day(r[0]), new BigDecimal[] { money(r[1]), money(r[2]), money(r[3]) });
        }

        // Every bucket in the window is present, zero or not, so a chart never silently
        // skips a quiet day.
        Map<LocalDate, BigDecimal[]> buckets = new LinkedHashMap<>();
        for (LocalDate d = range.from(); !d.isAfter(range.to()); d = d.plusDays(1)) {
            LocalDate key = bucketOf(d, granularity);
            BigDecimal[] acc = buckets.computeIfAbsent(key,
                    k -> new BigDecimal[] { BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO });
            BigDecimal[] v = byDay.get(d);
            if (v != null) {
                acc[0] = acc[0].add(v[0]);
                acc[1] = acc[1].add(v[1]);
                acc[2] = acc[2].add(v[2]);
            }
        }
        List<TrendPoint> points = new ArrayList<>();
        buckets.forEach((k, v) -> points.add(new TrendPoint(k, v[0].setScale(2), v[1].setScale(2), v[2].setScale(2),
                v[1].subtract(v[2]).setScale(2))));
        return new Trend(Period.from(range), granularity, points);
    }

    private static LocalDate bucketOf(LocalDate d, Granularity g) {
        return switch (g) {
            case DAY -> d;
            case WEEK -> d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> d.withDayOfMonth(1);
        };
    }

    /** The granularity that keeps a chart readable for a window of this length. */
    public static Granularity defaultGranularity(Range range) {
        long days = range.days();
        return days <= 92 ? Granularity.DAY : days <= 400 ? Granularity.WEEK : Granularity.MONTH;
    }

    // ----- registers
    // -----------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public PageResponse<PaymentRow> payments(Range range, Long branchId, PaymentMethod method, String receivedBy,
            int page, int size, String sort, boolean descending) {
        return payments(range, branchId, Filters.EMPTY, method, receivedBy, null, page, size, sort, descending);
    }

    @Transactional(readOnly = true)
    public PageResponse<PaymentRow> payments(Range range, Long branchId, Filters filters,
            PaymentMethod method, String receivedBy, String search,
            int page, int size, String sort, boolean descending) {
        Scope scope = scope(range, branchId, filters);
        String orderBy = orderBy(RevenueQueries.PAYMENT_SORTS, sort, "receivedAt", descending);
        RevenueQueries.Page<Object[]> p = queries.payments(scope, method, blankToNull(receivedBy), blankToNull(search),
                orderBy, page, clamp(size));
        return pageOf(paymentRows(scope.orgId(), p.rows()), page, clamp(size), p.total());
    }

    private List<PaymentRow> paymentRows(Long orgId, List<Object[]> rows) {
        List<Long> ids = rows.stream().map(r -> ((Payment) r[0]).getId()).toList();
        Map<Long, BigDecimal> refunded = new HashMap<>();
        for (Object[] r : queries.refundedPerPayment(orgId, ids)) {
            refunded.put((Long) r[0], money(r[1]));
        }
        return rows.stream().map(r -> {
            Payment p = (Payment) r[0];
            return new PaymentRow(p.getId(), p.getReceivedAt(), (Long) r[1], (String) r[2],
                    (np.com.lims.billing.entity.InvoiceStatus) r[3],
                    (Long) r[4], (String) r[5], PatientPrivacy.displayName((String) r[6], Boolean.TRUE.equals(r[7])),
                    p.getMethod(), p.getAmount(), p.getReference(), p.getNote(), p.getReceivedBy(), p.isReversed(),
                    refunded.getOrDefault(p.getId(), BigDecimal.ZERO.setScale(2)));
        }).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<RefundRow> refunds(Range range, Long branchId, int page, int size, String sort,
            boolean descending) {
        return refunds(range, branchId, Filters.EMPTY, null, page, size, sort, descending);
    }

    @Transactional(readOnly = true)
    public PageResponse<RefundRow> refunds(Range range, Long branchId, Filters filters, String search,
            int page, int size, String sort, boolean descending) {
        Scope scope = scope(range, branchId, filters);
        String orderBy = orderBy(RevenueQueries.REFUND_SORTS, sort, "decidedAt", descending);
        RevenueQueries.Page<Object[]> p = queries.refunds(scope, blankToNull(search), orderBy, page, clamp(size));
        return pageOf(refundRows(p.rows()), page, clamp(size), p.total());
    }

    private static List<RefundRow> refundRows(List<Object[]> rows) {
        return rows.stream().map(r -> {
            Refund f = (Refund) r[0];
            return new RefundRow(f.getId(), f.getDecidedAt(), f.getRequestedAt(), (Long) r[1], (String) r[2],
                    (Long) r[3], (String) r[4], PatientPrivacy.displayName((String) r[5], Boolean.TRUE.equals(r[6])),
                    f.getAmount(), f.getReason(), f.getRequestedBy(), f.getDecidedBy(), (PaymentMethod) r[7]);
        }).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<OutstandingRow> outstanding(Range range, Long branchId, OutstandingScope outstandingScope,
            int page, int size, String sort, boolean descending) {
        return outstanding(range, branchId, Filters.EMPTY, outstandingScope, null, null, null, page, size, sort, descending);
    }

    @Transactional(readOnly = true)
    public PageResponse<OutstandingRow> outstanding(Range range, Long branchId, OutstandingScope outstandingScope,
            Integer minDays, Integer maxDays, int page, int size, String sort, boolean descending) {
        return outstanding(range, branchId, Filters.EMPTY, outstandingScope, minDays, maxDays, null, page, size, sort, descending);
    }

    @Transactional(readOnly = true)
    public PageResponse<OutstandingRow> outstanding(Range range, Long branchId, Filters filters,
            OutstandingScope outstandingScope, Integer minDays, Integer maxDays, String search,
            int page, int size, String sort, boolean descending) {
        Scope scope = scope(range, branchId, filters);
        String orderBy = orderBy(RevenueQueries.OUTSTANDING_SORTS, sort, "balance", descending);
        RevenueQueries.Page<Object[]> p = queries.outstanding(scope, outstandingScope == OutstandingScope.PERIOD,
                minDays, maxDays, blankToNull(search), orderBy, page, clamp(size));
        return pageOf(outstandingRows(p.rows()), page, clamp(size), p.total());
    }

    private static List<OutstandingRow> outstandingRows(List<Object[]> rows) {
        Instant now = Instant.now();
        return rows.stream().map(r -> {
            Instant issuedAt = (Instant) r[2];
            BigDecimal total = money(r[9]);
            BigDecimal netPaid = money(r[10]);
            BigDecimal balance = money(r[11]);
            // Derive status against true payable amount (netPaid + balance) so B2B discounts stay consistent.
            BigDecimal payable = netPaid.add(balance);
            return new OutstandingRow((Long) r[0], (String) r[1], issuedAt,
                    (Long) r[3], (String) r[4], PatientPrivacy.displayName((String) r[5], Boolean.TRUE.equals(r[6])),
                    (PayerType) r[7], (String) r[8], total, netPaid, balance, PaymentStatus.of(payable, netPaid),
                    issuedAt == null ? 0 : Duration.between(issuedAt, now).toDays());
        }).toList();
    }

    // ----- the printable report
    // ------------------------------------------------------------------

    /**
     * Everything the printed report needs in one response, produced by the same
     * methods the
     * dashboard calls.
     *
     * <p>
     * The audit entry for having read it is written by the controller, not here:
     * this is the
     * one request that hands out every transaction and every open balance of the
     * period at once,
     * so it is worth recording — but {@code AuditService} runs in its own
     * transaction, and
     * starting one from inside this read-only transaction would have it contend
     * with the very rows
     * being read.
     */
    @Transactional(readOnly = true)
    public HospitalRevenueSummary hospitalSummary(Range range, Long branchId) {
        Scope scope = scope(range, branchId);
        Object[] labRow = queries.labOnlyRollup(scope);
        DepartmentRevenue pathology = new DepartmentRevenue(
                "PATHOLOGY",
                count(labRow[0]),
                money(labRow[1]),
                money(labRow[2]),
                money(labRow[3]));

        Object[] ipdRow = queries.ipdRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue ipd = new DepartmentRevenue(
                "IPD", count(ipdRow[0]), money(ipdRow[1]), money(ipdRow[2]), money(ipdRow[3]));

        Object[] pharmRow = queries.pharmacyRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue pharmacy = new DepartmentRevenue(
                "PHARMACY", count(pharmRow[0]), money(pharmRow[1]), money(pharmRow[2]), money(pharmRow[3]));

        Object[] radRow = queries.radiologyRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue radiology = new DepartmentRevenue(
                "RADIOLOGY", count(radRow[0]), money(radRow[1]), money(radRow[2]), money(radRow[3]));

        Object[] opdRow = queries.opdRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue opd = new DepartmentRevenue(
                "OPD", count(opdRow[0]), money(opdRow[1]), money(opdRow[2]), money(opdRow[3]));

        Object[] dermRow = queries.dermatologyRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue dermatology = new DepartmentRevenue(
                "DERMATOLOGY", count(dermRow[0]), money(dermRow[1]), money(dermRow[2]), money(dermRow[3]));

        Object[] dentalRow = queries.dentalRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue dental = new DepartmentRevenue(
                "DENTAL", count(dentalRow[0]), money(dentalRow[1]), money(dentalRow[2]), money(dentalRow[3]));

        Object[] physioRow = queries.physioRollup(scope.orgId(), scope.branchId(), scope.from(), scope.to());
        DepartmentRevenue physio = new DepartmentRevenue(
                "PHYSIOTHERAPY", count(physioRow[0]), money(physioRow[1]), money(physioRow[2]), money(physioRow[3]));

        BigDecimal totalBilled = pathology.billed().add(opd.billed()).add(ipd.billed())
                .add(pharmacy.billed()).add(radiology.billed()).add(dermatology.billed()).add(dental.billed()).add(physio.billed());
        BigDecimal totalCollected = pathology.collected().add(opd.collected()).add(ipd.collected())
                .add(pharmacy.collected()).add(radiology.collected()).add(dermatology.collected()).add(dental.collected()).add(physio.collected());
        BigDecimal totalOutstanding = pathology.outstanding().add(opd.outstanding()).add(ipd.outstanding())
                .add(pharmacy.outstanding()).add(radiology.outstanding()).add(dermatology.outstanding()).add(dental.outstanding()).add(physio.outstanding());

        return new HospitalRevenueSummary(
                Period.from(range), pathology, opd, ipd, pharmacy, radiology, dermatology, dental,
                totalBilled, totalCollected, totalOutstanding);
    }

    @Transactional(readOnly = true)
    public Report report(Range range, Long branchId) {
        return report(range, branchId, Filters.EMPTY);
    }

    @Transactional(readOnly = true)
    public Report report(Range range, Long branchId, Filters filters) {
        Scope scope = scope(range, branchId, filters);
        Summary summary = summary(range, branchId, filters);
        Breakdown breakdown = breakdown(range, branchId, filters);
        Trend trend = trend(range, branchId, defaultGranularity(range), filters);

        RevenueQueries.Page<Object[]> payments = queries.payments(scope, null, null, null,
                orderBy(RevenueQueries.PAYMENT_SORTS, "receivedAt", "receivedAt", false), 0, REGISTER_LIMIT);
        RevenueQueries.Page<Object[]> refunds = queries.refunds(scope, null,
                orderBy(RevenueQueries.REFUND_SORTS, "decidedAt", "decidedAt", false), 0, REGISTER_LIMIT);
        RevenueQueries.Page<Object[]> open = queries.outstanding(scope, true, null, null, null,
                orderBy(RevenueQueries.OUTSTANDING_SORTS, "issuedAt", "issuedAt", false), 0, REGISTER_LIMIT);

        return new Report(summary, breakdown, trend,
                register(paymentRows(scope.orgId(), payments.rows()), payments.total()),
                register(refundRows(refunds.rows()), refunds.total()),
                register(outstandingRows(open.rows()), open.total()));
    }

    private static <T> Register<T> register(List<T> rows, long total) {
        return new Register<>(rows, total, total > rows.size());
    }

    // ----- helpers
    // -------------------------------------------------------------------------------

    /**
     * A branch-restricted user sees their branch whatever the request says, the
     * same override the
     * invoice list applies; the tenant always comes from the authenticated request,
     * so an
     * unscoped call fails rather than reading across clinics.
     *
     * <p>
     * A referring-doctor login is refused outright. Every other list narrows itself
     * to that
     * doctor's own referrals, but these are whole-laboratory figures: narrowing
     * them would hand
     * back a number labelled "total collected" that is nothing of the sort, and not
     * narrowing them
     * would disclose the laboratory's finances to an outside physician. No doctor
     * role holds
     * REPORTING_READ today — this keeps that true if one is ever granted it by
     * mistake.
     */
    private static Scope scope(Range range, Long requestedBranchId) {
        return scope(range, requestedBranchId, Filters.EMPTY);
    }

    private static Scope scope(Range range, Long requestedBranchId, Filters filters) {
        if (CurrentUser.doctorId() != null) {
            throw new ApiException(ErrorCode.ACCESS_DENIED,
                    "Revenue reports cover the whole laboratory and are not available to a referring-doctor login");
        }
        Long branchId = np.com.lims.common.web.BranchScope.effective(requestedBranchId);
        return new Scope(TenantContext.require(), branchId, range.start(), range.endExclusive(),
                filters != null ? filters : Filters.EMPTY);
    }

    private static String orderBy(Map<String, String> allowed, String sort, String fallback, boolean descending) {
        String key = sort != null && allowed.containsKey(sort) ? sort : fallback;
        if (sort != null && !allowed.containsKey(sort)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Cannot sort by '" + sort + "'");
        }
        return allowed.get(key) + (descending ? " DESC" : " ASC");
    }

    private static int clamp(int size) {
        return Math.max(1, Math.min(size, MAX_PAGE_SIZE));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static <T> PageResponse<T> pageOf(List<T> content, int page, int size, long total) {
        int totalPages = (int) Math.max(1, (total + size - 1) / size);
        return new PageResponse<>(content, page, size, total, totalPages, page == 0, page >= totalPages - 1);
    }
}
