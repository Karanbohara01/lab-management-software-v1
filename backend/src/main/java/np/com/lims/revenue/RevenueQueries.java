package np.com.lims.revenue;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import np.com.lims.billing.entity.PaymentMethod;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * Every revenue aggregate, as JPQL rooted at {@code Invoice} (or {@code Refund}) — the two
 * tenant-filtered entities — plus native queries for day-by-day trends, aging buckets, and
 * cross-department hospital rollups.
 *
 * <p>Three rules keep these honest, and every query here follows all three:
 * <ol>
 *   <li><b>Explicit tenant &amp; branch predicates.</b> Every query filters by {@code organizationId}
 *       explicitly and resolves branch via {@code COALESCE(order.branch, patient.branch)} so both
 *       lab and non-lab invoices respect branch isolation.</li>
 *   <li><b>One date column per fact.</b> Billing uses {@code issuedAt}, collections
 *       {@code receivedAt}, refunds {@code decidedAt}, cancellations {@code cancelledAt}.</li>
 *   <li><b>No money from the {@code reversed} flag &amp; true B2B payable balances.</b> Payments are
 *       summed in full, approved refunds are subtracted on their own date, and open balances use
 *       {@code payable = totalAmount - b2bDiscountAmount} so settled B2B invoices never show
 *       phantom dues.</li>
 * </ol>
 */
@Repository
public class RevenueQueries {

    /** Optional global filters applied consistently across summary, trend, breakdowns, registers & reports. */
    public record Filters(
            String sourceModule,
            String payerMode,
            Long partnerId,
            Long doctorId,
            PaymentMethod method,
            String cashier
    ) {
        public static final Filters EMPTY = new Filters(null, null, null, null, null, null);

        public boolean isEmpty() {
            return sourceModule == null && payerMode == null && partnerId == null
                    && doctorId == null && method == null && cashier == null;
        }

        public boolean hasInvoiceSlice() {
            return sourceModule != null || payerMode != null || partnerId != null || doctorId != null;
        }

        public static Filters of(String sourceModule, String payerMode, Long partnerId,
                                 Long doctorId, PaymentMethod method, String cashier) {
            String sm = (sourceModule != null && !sourceModule.isBlank()) ? sourceModule.trim().toUpperCase() : null;
            String pm = (payerMode != null && !payerMode.isBlank()) ? payerMode.trim().toUpperCase() : null;
            if (pm != null && !"SELF_PAY".equals(pm) && !"B2B".equals(pm)) {
                pm = null;
            }
            String cash = (cashier != null && !cashier.isBlank()) ? cashier.trim() : null;
            return new Filters(sm, pm, partnerId, doctorId, method, cash);
        }
    }

    /** The window, tenancy and optional global filters every query is cut by. */
    public record Scope(Long orgId, Long branchId, Instant from, Instant to, Filters filters) {
        public Scope(Long orgId, Long branchId, Instant from, Instant to) {
            this(orgId, branchId, from, to, Filters.EMPTY);
        }

        public Filters safeFilters() {
            return filters != null ? filters : Filters.EMPTY;
        }
    }

    /** Joins order branch, referring doctor, and patient branch so both lab and non-lab invoices scope cleanly. */
    private static final String INV_BRANCH_JOINS =
            " LEFT JOIN i.order o LEFT JOIN o.branch ob LEFT JOIN o.referringDoctor odoc JOIN i.patient pt LEFT JOIN pt.branch pb ";

    private static final String BRANCH =
            " AND (:branchId IS NULL OR COALESCE(ob.id, pb.id) = :branchId) ";

    private static final String INV_FILTERS =
            " AND (:sourceModule IS NULL OR UPPER(i.sourceModule) = :sourceModule)"
            + " AND (:payerMode IS NULL OR (:payerMode = 'B2B' AND i.billToPartnerId IS NOT NULL) OR (:payerMode = 'SELF_PAY' AND i.billToPartnerId IS NULL))"
            + " AND (:partnerId IS NULL OR i.billToPartnerId = :partnerId)"
            + " AND (:doctorId IS NULL OR odoc.id = :doctorId) ";

    private static final String PAY_FILTERS =
            " AND (:payMethod IS NULL OR p.method = :payMethod)"
            + " AND (:cashier IS NULL OR LOWER(COALESCE(p.receivedBy, '')) LIKE LOWER(CONCAT('%', :cashier, '%'))) ";

    private static final String ISSUED_IN_RANGE = " i.organizationId = :orgId AND i.status = 'ISSUED'"
            + " AND i.issuedAt >= :from AND i.issuedAt < :to" + BRANCH + INV_FILTERS;

    private static final String PAID_IN_RANGE = " i.organizationId = :orgId"
            + " AND p.receivedAt >= :from AND p.receivedAt < :to" + BRANCH + INV_FILTERS + PAY_FILTERS;

    private static final String REFUNDED_IN_RANGE = " r.organizationId = :orgId AND r.status = 'APPROVED'"
            + " AND r.decidedAt >= :from AND r.decidedAt < :to" + BRANCH + INV_FILTERS;

    /** True payable amount after B2B wholesale discount (matches Invoice.payableAmount()). */
    private static final String PAYABLE = "(i.totalAmount - i.b2bDiscountAmount)";
    private static final String NET_PAID = "(i.amountPaid - i.amountRefunded)";
    private static final String BALANCE = "(" + PAYABLE + " - i.amountPaid + i.amountRefunded)";
    /** An invoice's open balance, or zero when it is paid up (or overpaid). */
    private static final String OUTSTANDING = "CASE WHEN " + PAYABLE + " > " + NET_PAID + " THEN " + BALANCE + " ELSE 0 END";
    private static final String HAS_BALANCE = PAYABLE + " > " + NET_PAID;

    /** A line's pro-rata share of what its invoice has actually been paid. */
    private static final String LINE_COLLECTED = "CASE WHEN i.subtotal > 0 THEN ii.lineTotal * " + NET_PAID + " / i.subtotal ELSE 0 END";
    /** A line's pro-rata share of what its invoice still owes. */
    private static final String LINE_OUTSTANDING = "CASE WHEN i.subtotal > 0 AND " + HAS_BALANCE
            + " THEN ii.lineTotal * " + BALANCE + " / i.subtotal ELSE 0 END";

    private static final DateTimeFormatter MYSQL_UTC = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss.SSSSSS")
            .withZone(ZoneOffset.UTC);

    @PersistenceContext
    private EntityManager em;

    // ----- billing (accrual: by issuedAt) ------------------------------------------------

    /**
     * @return count, subtotal, invoiceDiscount, taxable, tax, total, netPaidToDate, outstanding,
     *         outstandingInvoiceCount, b2bDiscounts
     */
    public Object[] billingTotals(Scope s) {
        return single(bind(em.createQuery("SELECT COUNT(i),"
                + " COALESCE(SUM(i.subtotal), 0), COALESCE(SUM(i.discountAmount), 0),"
                + " COALESCE(SUM(i.taxableAmount), 0), COALESCE(SUM(i.taxAmount), 0), COALESCE(SUM(i.totalAmount), 0),"
                + " COALESCE(SUM(" + NET_PAID + "), 0), COALESCE(SUM(" + OUTSTANDING + "), 0),"
                + " COALESCE(SUM(CASE WHEN " + HAS_BALANCE + " THEN 1 ELSE 0 END), 0),"
                + " COALESCE(SUM(i.b2bDiscountAmount), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + ISSUED_IN_RANGE, Object[].class), s));
    }

    /** @return grossCharges (unit price x quantity), lineDiscounts, testsOrdered (sum of quantity), itemCount */
    public Object[] itemTotals(Scope s) {
        return single(bind(em.createQuery("SELECT COALESCE(SUM(ii.unitPrice * ii.quantity), 0),"
                + " COALESCE(SUM(ii.lineDiscount), 0), COALESCE(SUM(ii.quantity), 0), COUNT(ii)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.items ii WHERE" + ISSUED_IN_RANGE, Object[].class), s));
    }

    /** @return count, totalAmount — invoices cancelled in the window, by cancelledAt */
    public Object[] cancelledTotals(Scope s) {
        return single(bind(em.createQuery("SELECT COUNT(i), COALESCE(SUM(i.totalAmount), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE i.organizationId = :orgId AND i.status = 'CANCELLED'"
                + " AND i.cancelledAt >= :from AND i.cancelledAt < :to" + BRANCH + INV_FILTERS, Object[].class), s));
    }

    /**
     * Invoices ISSUED in the window that have since been cancelled — the bridge between what the
     * period was billed at the time and what it reports now.
     *
     * @return count, totalAmount
     */
    public Object[] issuedThenCancelled(Scope s) {
        return single(bind(em.createQuery("SELECT COUNT(i), COALESCE(SUM(i.totalAmount), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE i.organizationId = :orgId AND i.status = 'CANCELLED'"
                + " AND i.issuedAt >= :from AND i.issuedAt < :to" + BRANCH + INV_FILTERS, Object[].class), s));
    }

    /** @return outstanding amount, invoice count — every issued invoice with a balance, as of now */
    public Object[] allTimeOutstanding(Long orgId, Long branchId) {
        return allTimeOutstanding(orgId, branchId, Filters.EMPTY);
    }

    public Object[] allTimeOutstanding(Long orgId, Long branchId, Filters filters) {
        TypedQuery<Object[]> q = em.createQuery("SELECT COALESCE(SUM(" + OUTSTANDING + "), 0),"
                + " COALESCE(SUM(CASE WHEN " + HAS_BALANCE + " THEN 1 ELSE 0 END), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS
                + "WHERE i.organizationId = :orgId AND i.status = 'ISSUED'" + BRANCH + INV_FILTERS, Object[].class);
        q.setParameter("orgId", orgId);
        q.setParameter("branchId", branchId);
        bindInvoiceFilters(q, filters);
        return single(q);
    }

    /**
     * Receivables aging buckets across every currently unpaid issued invoice (as of now).
     *
     * @return single row of (c0_30, a0_30, c31_60, a31_60, c61_90, a61_90, c91p, a91p)
     */
    public Object[] outstandingAging(Long orgId, Long branchId) {
        return outstandingAging(orgId, branchId, Filters.EMPTY);
    }

    public Object[] outstandingAging(Long orgId, Long branchId, Filters filters) {
        Filters f = filters != null ? filters : Filters.EMPTY;
        String payable = "(i.total_amount - i.b2b_discount_amount)";
        String netPaid = "(i.amount_paid - i.amount_refunded)";
        String bal = "(" + payable + " - " + netPaid + ")";
        String age = "TIMESTAMPDIFF(DAY, i.issued_at, UTC_TIMESTAMP())";
        String sql = "SELECT"
                + " COALESCE(SUM(CASE WHEN " + age + " <= 30 THEN 1 ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " <= 30 THEN " + bal + " ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " BETWEEN 31 AND 60 THEN 1 ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " BETWEEN 31 AND 60 THEN " + bal + " ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " BETWEEN 61 AND 90 THEN 1 ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " BETWEEN 61 AND 90 THEN " + bal + " ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " > 90 THEN 1 ELSE 0 END), 0),"
                + " COALESCE(SUM(CASE WHEN " + age + " > 90 THEN " + bal + " ELSE 0 END), 0)"
                + " FROM invoice i"
                + " LEFT JOIN lab_order o ON o.id = i.lab_order_id"
                + " LEFT JOIN patient pt ON pt.id = i.patient_id"
                + " WHERE i.organization_id = :orgId AND i.status = 'ISSUED'"
                + " AND " + payable + " > " + netPaid
                + " AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)"
                + " AND (:sourceModule IS NULL OR UPPER(i.source_module) = :sourceModule)"
                + " AND (:payerMode IS NULL OR (:payerMode = 'B2B' AND i.bill_to_partner_id IS NOT NULL) OR (:payerMode = 'SELF_PAY' AND i.bill_to_partner_id IS NULL))"
                + " AND (:partnerId IS NULL OR i.bill_to_partner_id = :partnerId)"
                + " AND (:doctorId IS NULL OR o.referring_doctor_id = :doctorId)";
        Query q = em.createNativeQuery(sql);
        q.setParameter("orgId", orgId);
        q.setParameter("branchId", branchId);
        q.setParameter("sourceModule", f.sourceModule());
        q.setParameter("payerMode", f.payerMode());
        q.setParameter("partnerId", f.partnerId());
        q.setParameter("doctorId", f.doctorId());
        return (Object[]) q.getSingleResult();
    }

    // ----- collections (cash: by receivedAt) ----------------------------------------------

    /** @return paymentCount, grossCollected */
    public Object[] collectionTotals(Scope s) {
        return single(bindPayment(em.createQuery("SELECT COUNT(p), COALESCE(SUM(p.amount), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE" + PAID_IN_RANGE, Object[].class), s));
    }

    /** @return rows of (method, count, amount) */
    public List<Object[]> collectionsByMethod(Scope s) {
        return bindPayment(em.createQuery("SELECT p.method, COUNT(p), SUM(p.amount)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE" + PAID_IN_RANGE
                + " GROUP BY p.method ORDER BY SUM(p.amount) DESC", Object[].class), s).getResultList();
    }

    /** @return rows of (receivedBy, count, amount) */
    public List<Object[]> collectionsByCashier(Scope s) {
        return bindPayment(em.createQuery("SELECT p.receivedBy, COUNT(p), SUM(p.amount)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE" + PAID_IN_RANGE
                + " GROUP BY p.receivedBy ORDER BY SUM(p.amount) DESC", Object[].class), s).getResultList();
    }

    /** @return rows of (receivedBy, method, count, amount) for shift handover reconciliation */
    public List<Object[]> collectionsByCashierAndMethod(Scope s) {
        return bindPayment(em.createQuery("SELECT p.receivedBy, p.method, COUNT(p), SUM(p.amount)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE" + PAID_IN_RANGE
                + " GROUP BY p.receivedBy, p.method ORDER BY p.receivedBy ASC, SUM(p.amount) DESC", Object[].class), s)
                .getResultList();
    }

    // ----- refunds (by decidedAt, APPROVED only) ---------------------------------------------

    /** @return count, amount */
    public Object[] refundTotals(Scope s) {
        return single(bind(em.createQuery("SELECT COUNT(r), COALESCE(SUM(r.amount), 0)"
                + " FROM Refund r JOIN r.invoice i" + INV_BRANCH_JOINS + "WHERE" + REFUNDED_IN_RANGE, Object[].class), s));
    }

    // ----- breakdowns (over invoices issued in the window) -----------------------------------

    /**
     * One row per billed test code.
     *
     * @return rows of (code, snapshotName, catalogName, type, departmentName, category,
     *         timesOrdered, invoices, gross, lineDiscount, netBilled, collectedAllocated,
     *         outstandingAllocated)
     */
    public List<Object[]> byTest(Scope s) {
        return bind(em.createQuery("SELECT ii.testCode, MAX(ii.testName), t.name, t.type, d.name, t.category,"
                + " SUM(ii.quantity), COUNT(DISTINCT i.id),"
                + " SUM(ii.unitPrice * ii.quantity), SUM(ii.lineDiscount), SUM(ii.lineTotal),"
                + " SUM(" + LINE_COLLECTED + "), SUM(" + LINE_OUTSTANDING + ")"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.items ii"
                + " LEFT JOIN LabTest t ON t.organizationId = i.organizationId AND t.code = ii.testCode"
                + " LEFT JOIN t.department d"
                + " WHERE" + ISSUED_IN_RANGE
                + " GROUP BY ii.testCode, t.name, t.type, d.name, t.category"
                + " ORDER BY SUM(ii.lineTotal) DESC, ii.testCode ASC", Object[].class), s).getResultList();
    }

    /** @return rows of (patientCategory, invoices, billed, invoiceDiscount, netPaid, outstanding) */
    public List<Object[]> byPatientCategory(Scope s) {
        return bind(em.createQuery("SELECT pt.category, COUNT(i), SUM(i.totalAmount), SUM(i.discountAmount),"
                + " SUM(" + NET_PAID + "), SUM(" + OUTSTANDING + ")"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + ISSUED_IN_RANGE
                + " GROUP BY pt.category ORDER BY SUM(i.totalAmount) DESC", Object[].class), s).getResultList();
    }

    /** @return rows of (payerType, payerName, invoices, billed, netPaid, outstanding) */
    public List<Object[]> byPayer(Scope s) {
        return bind(em.createQuery("SELECT pt.payer.type, pt.payer.name, COUNT(i), SUM(i.totalAmount),"
                + " SUM(" + NET_PAID + "), SUM(" + OUTSTANDING + ")"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + ISSUED_IN_RANGE
                + " GROUP BY pt.payer.type, pt.payer.name ORDER BY SUM(i.totalAmount) DESC", Object[].class), s)
                .getResultList();
    }

    /** @return rows of (doctorId, doctorName, invoices, billed, netPaid, outstanding), best first */
    public List<Object[]> byReferrer(Scope s, int limit) {
        return bind(em.createQuery("SELECT odoc.id, odoc.fullName, COUNT(i), SUM(i.totalAmount),"
                + " SUM(" + NET_PAID + "), SUM(" + OUTSTANDING + ")"
                + " FROM Invoice i JOIN i.order o LEFT JOIN o.branch ob JOIN i.patient pt LEFT JOIN pt.branch pb"
                + " JOIN o.referringDoctor odoc WHERE" + ISSUED_IN_RANGE
                + " GROUP BY odoc.id, odoc.fullName ORDER BY SUM(i.totalAmount) DESC", Object[].class), s)
                .setMaxResults(limit).getResultList();
    }

    /** @return invoices, billed, netPaid, outstanding — for invoices with no referring doctor */
    public Object[] unreferred(Scope s) {
        return single(bind(em.createQuery("SELECT COUNT(i), COALESCE(SUM(i.totalAmount), 0),"
                + " COALESCE(SUM(" + NET_PAID + "), 0), COALESCE(SUM(" + OUTSTANDING + "), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + ISSUED_IN_RANGE + " AND (o IS NULL OR o.referringDoctor IS NULL)", Object[].class), s));
    }

    /** @return rows of (patientId, mrn, fullName, confidential, invoices, outstanding), largest first */
    public List<Object[]> topOutstandingPatients(Scope s, int limit) {
        return bind(em.createQuery("SELECT pt.id, pt.mrn, pt.fullName, pt.confidential, COUNT(i), SUM(" + BALANCE + ")"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + ISSUED_IN_RANGE + " AND " + HAS_BALANCE
                + " GROUP BY pt.id, pt.mrn, pt.fullName, pt.confidential ORDER BY SUM(" + BALANCE + ") DESC", Object[].class), s)
                .setMaxResults(limit).getResultList();
    }

    // ----- trend ------------------------------------------------------------------------------

    /**
     * Billed, collected and refunded per LOCAL day.
     *
     * @return rows of (java.sql.Date bucket, billed, collected, refunded)
     */
    public List<Object[]> dailyTrend(Scope s, String zoneOffset) {
        Filters f = s.safeFilters();
        String invSqlFilter = """
                       AND (:sourceModule IS NULL OR UPPER(i.source_module) = :sourceModule)
                       AND (:payerMode IS NULL OR (:payerMode = 'B2B' AND i.bill_to_partner_id IS NOT NULL) OR (:payerMode = 'SELF_PAY' AND i.bill_to_partner_id IS NULL))
                       AND (:partnerId IS NULL OR i.bill_to_partner_id = :partnerId)
                       AND (:doctorId IS NULL OR o.referring_doctor_id = :doctorId)
                """;
        String sql = """
                SELECT b.bucket, COALESCE(SUM(b.billed), 0), COALESCE(SUM(b.collected), 0), COALESCE(SUM(b.refunded), 0)
                FROM (
                    SELECT DATE(CONVERT_TZ(i.issued_at, '+00:00', :tz)) AS bucket, i.total_amount AS billed, 0 AS collected, 0 AS refunded
                      FROM invoice i
                      LEFT JOIN lab_order o ON o.id = i.lab_order_id
                      LEFT JOIN patient pt ON pt.id = i.patient_id
                     WHERE i.organization_id = :orgId AND i.status = 'ISSUED'
                       AND i.issued_at >= :fromUtc AND i.issued_at < :toUtc
                       AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)
                """ + invSqlFilter + """
                    UNION ALL
                    SELECT DATE(CONVERT_TZ(p.received_at, '+00:00', :tz)), 0, p.amount, 0
                      FROM payment p
                      JOIN invoice i ON i.id = p.invoice_id
                      LEFT JOIN lab_order o ON o.id = i.lab_order_id
                      LEFT JOIN patient pt ON pt.id = i.patient_id
                     WHERE i.organization_id = :orgId
                       AND p.received_at >= :fromUtc AND p.received_at < :toUtc
                       AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)
                       AND (:payMethod IS NULL OR p.method = :payMethod)
                       AND (:cashier IS NULL OR LOWER(COALESCE(p.received_by, '')) LIKE LOWER(CONCAT('%', :cashier, '%')))
                """ + invSqlFilter + """
                    UNION ALL
                    SELECT DATE(CONVERT_TZ(r.decided_at, '+00:00', :tz)), 0, 0, r.amount
                      FROM refund r
                      JOIN invoice i ON i.id = r.invoice_id
                      LEFT JOIN lab_order o ON o.id = i.lab_order_id
                      LEFT JOIN patient pt ON pt.id = i.patient_id
                     WHERE r.organization_id = :orgId AND r.status = 'APPROVED'
                       AND r.decided_at >= :fromUtc AND r.decided_at < :toUtc
                       AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)
                """ + invSqlFilter + """
                ) b
                GROUP BY b.bucket
                ORDER BY b.bucket
                """;
        Query q = em.createNativeQuery(sql);
        q.setParameter("tz", zoneOffset);
        q.setParameter("orgId", s.orgId());
        q.setParameter("branchId", s.branchId());
        q.setParameter("fromUtc", MYSQL_UTC.format(s.from()));
        q.setParameter("toUtc", MYSQL_UTC.format(s.to()));
        q.setParameter("sourceModule", f.sourceModule());
        q.setParameter("payerMode", f.payerMode());
        q.setParameter("partnerId", f.partnerId());
        q.setParameter("doctorId", f.doctorId());
        q.setParameter("payMethod", f.method() != null ? f.method().name() : null);
        q.setParameter("cashier", f.cashier());
        @SuppressWarnings("unchecked")
        List<Object[]> rows = q.getResultList();
        return rows;
    }

    // ----- registers (paged) -------------------------------------------------------------------

    public record Page<T>(List<T> rows, long total) {
    }

    /** Sortable columns of the payment register, by the names the API exposes. */
    public static final Map<String, String> PAYMENT_SORTS = Map.of(
            "receivedAt", "p.receivedAt", "amount", "p.amount", "method", "p.method",
            "invoice", "i.invoiceNumber", "receivedBy", "p.receivedBy");

    /** @return rows of (Payment, invoiceId, invoiceNumber, invoiceStatus, patientId, mrn, fullName, confidential) */
    public Page<Object[]> payments(Scope s, PaymentMethod method, String receivedBy, String search, String orderBy,
                                   int page, int size) {
        String where = PAID_IN_RANGE
                + (method != null ? " AND p.method = :method" : "")
                + (receivedBy != null ? " AND LOWER(p.receivedBy) LIKE LOWER(CONCAT('%', :receivedBy, '%'))" : "")
                + (search != null
                ? " AND (LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(pt.fullName, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(pt.mrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(p.reference, '')) LIKE LOWER(CONCAT('%', :search, '%')))"
                : "");
        TypedQuery<Object[]> rows = em.createQuery("SELECT p, i.id, i.invoiceNumber, i.status,"
                + " pt.id, pt.mrn, pt.fullName, pt.confidential"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE" + where
                + " ORDER BY " + orderBy + ", p.id DESC", Object[].class);
        TypedQuery<Long> count = em.createQuery("SELECT COUNT(p) FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE" + where, Long.class);
        for (Query q : List.of(rows, count)) {
            bindPayment(q, s);
            if (method != null) {
                q.setParameter("method", method);
            }
            if (receivedBy != null) {
                q.setParameter("receivedBy", receivedBy);
            }
            if (search != null) {
                q.setParameter("search", search);
            }
        }
        return new Page<>(rows.setFirstResult(page * size).setMaxResults(size).getResultList(), count.getSingleResult());
    }

    /** @return rows of (paymentId, approvedRefundTotal) for the given payments */
    public List<Object[]> refundedPerPayment(Long orgId, Collection<Long> paymentIds) {
        if (paymentIds.isEmpty()) {
            return List.of();
        }
        return em.createQuery("SELECT r.payment.id, SUM(r.amount) FROM Refund r"
                + " WHERE r.organizationId = :orgId AND r.status = 'APPROVED' AND r.payment.id IN :ids"
                + " GROUP BY r.payment.id", Object[].class)
                .setParameter("orgId", orgId).setParameter("ids", paymentIds).getResultList();
    }

    public static final Map<String, String> REFUND_SORTS = Map.of(
            "decidedAt", "r.decidedAt", "amount", "r.amount", "invoice", "i.invoiceNumber");

    /** @return rows of (Refund, invoiceId, invoiceNumber, patientId, mrn, fullName, confidential, linkedPaymentMethod) */
    public Page<Object[]> refunds(Scope s, String search, String orderBy, int page, int size) {
        String where = REFUNDED_IN_RANGE
                + (search != null
                ? " AND (LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(pt.fullName, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(pt.mrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(r.reason, '')) LIKE LOWER(CONCAT('%', :search, '%')))"
                : "");
        TypedQuery<Object[]> rows = bind(em.createQuery("SELECT r, i.id, i.invoiceNumber,"
                + " pt.id, pt.mrn, pt.fullName, pt.confidential, pay.method"
                + " FROM Refund r JOIN r.invoice i" + INV_BRANCH_JOINS + "LEFT JOIN r.payment pay WHERE" + where
                + " ORDER BY " + orderBy + ", r.id DESC", Object[].class), s);
        TypedQuery<Long> count = bind(em.createQuery("SELECT COUNT(r) FROM Refund r JOIN r.invoice i" + INV_BRANCH_JOINS + "WHERE"
                + where, Long.class), s);
        if (search != null) {
            rows.setParameter("search", search);
            count.setParameter("search", search);
        }
        return new Page<>(rows.setFirstResult(page * size).setMaxResults(size).getResultList(), count.getSingleResult());
    }

    public static final Map<String, String> OUTSTANDING_SORTS = Map.of(
            "balance", BALANCE, "issuedAt", "i.issuedAt", "total", "i.totalAmount",
            "invoice", "i.invoiceNumber", "patient", "pt.fullName");

    /**
     * @param inPeriod restrict to invoices issued in the window (otherwise every open invoice)
     * @param minDays  optional lower aging bound (inclusive, e.g. 31)
     * @param maxDays  optional upper aging bound (inclusive, e.g. 60)
     * @return rows of (invoiceId, invoiceNumber, issuedAt, patientId, mrn, fullName, confidential,
     *         payerType, payerName, totalAmount, netPaid, balance)
     */
    public Page<Object[]> outstanding(Scope s, boolean inPeriod, Integer minDays, Integer maxDays,
                                      String search, String orderBy, int page, int size) {
        Instant now = Instant.now();
        Instant issuedOnOrBefore = (minDays != null && minDays > 0) ? now.minus(Duration.ofDays(minDays)) : null;
        Instant issuedAfter = (maxDays != null && maxDays >= 0) ? now.minus(Duration.ofDays(maxDays + 1L)) : null;

        String where = " i.organizationId = :orgId AND i.status = 'ISSUED' AND " + HAS_BALANCE + BRANCH + INV_FILTERS
                + (inPeriod ? " AND i.issuedAt >= :from AND i.issuedAt < :to" : "")
                + (issuedOnOrBefore != null ? " AND i.issuedAt <= :issuedOnOrBefore" : "")
                + (issuedAfter != null ? " AND i.issuedAt > :issuedAfter" : "")
                + (search != null
                ? " AND (LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(pt.fullName, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(pt.mrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))"
                + " OR LOWER(COALESCE(i.billToClientName, '')) LIKE LOWER(CONCAT('%', :search, '%')))"
                : "");
        TypedQuery<Object[]> rows = em.createQuery("SELECT i.id, i.invoiceNumber, i.issuedAt,"
                + " pt.id, pt.mrn, pt.fullName, pt.confidential, pt.payer.type, pt.payer.name,"
                + " i.totalAmount, " + NET_PAID + ", " + BALANCE
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + where
                + " ORDER BY " + orderBy + ", i.id DESC", Object[].class);
        TypedQuery<Long> count = em.createQuery("SELECT COUNT(i) FROM Invoice i" + INV_BRANCH_JOINS + "WHERE" + where, Long.class);
        for (Query q : List.of(rows, count)) {
            q.setParameter("orgId", s.orgId());
            q.setParameter("branchId", s.branchId());
            bindInvoiceFilters(q, s.safeFilters());
            if (inPeriod) {
                q.setParameter("from", s.from());
                q.setParameter("to", s.to());
            }
            if (issuedOnOrBefore != null) {
                q.setParameter("issuedOnOrBefore", issuedOnOrBefore);
            }
            if (issuedAfter != null) {
                q.setParameter("issuedAfter", issuedAfter);
            }
            if (search != null) {
                q.setParameter("search", search);
            }
        }
        return new Page<>(rows.setFirstResult(page * size).setMaxResults(size).getResultList(), count.getSingleResult());
    }

    // ----- cross-department hospital rollup (all branch-scoped via patient.branch_id) -----------

    public Object[] ipdRollup(Long orgId, Long branchId, Instant from, Instant to) {
        Object billed = em.createNativeQuery(
                        "SELECT COALESCE(SUM(c.total_amount), 0) FROM ipd_charge c " +
                        "JOIN ipd_admission a ON a.id = c.admission_id " +
                        "LEFT JOIN patient pt ON pt.id = a.patient_id " +
                        "WHERE c.organization_id = :orgId AND c.is_voided = FALSE " +
                        "AND c.charge_date >= :from AND c.charge_date < :to " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", MYSQL_UTC.format(from))
                .setParameter("to", MYSQL_UTC.format(to))
                .getSingleResult();
        Object[] dep = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*), COALESCE(SUM(d.amount), 0) FROM ipd_deposit d " +
                        "JOIN ipd_admission a ON a.id = d.admission_id " +
                        "LEFT JOIN patient pt ON pt.id = a.patient_id " +
                        "WHERE d.organization_id = :orgId " +
                        "AND d.received_at >= :from AND d.received_at < :to " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", MYSQL_UTC.format(from))
                .setParameter("to", MYSQL_UTC.format(to))
                .getSingleResult();
        Object outstanding = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, a.running_charges_total - a.discount_amount - a.total_deposits_paid)), 0) " +
                        "FROM ipd_admission a " +
                        "LEFT JOIN patient pt ON pt.id = a.patient_id " +
                        "WHERE a.organization_id = :orgId " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{dep[0], billed, dep[1], outstanding};
    }

    public Object[] pharmacyRollup(Long orgId, Long branchId, Instant from, Instant to) {
        Object[] period = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*), COALESCE(SUM(s.net_total), 0), COALESCE(SUM(LEAST(s.paid_amount, s.net_total)), 0) " +
                        "FROM pharmacy_sale s " +
                        "LEFT JOIN patient pt ON pt.id = s.patient_id " +
                        "WHERE s.organization_id = :orgId AND s.status <> 'BILLED_TO_IPD' " +
                        "AND s.created_at >= :from AND s.created_at < :to " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", MYSQL_UTC.format(from))
                .setParameter("to", MYSQL_UTC.format(to))
                .getSingleResult();
        Object outstanding = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, s.net_total - s.paid_amount)), 0) " +
                        "FROM pharmacy_sale s " +
                        "LEFT JOIN patient pt ON pt.id = s.patient_id " +
                        "WHERE s.organization_id = :orgId AND s.status <> 'BILLED_TO_IPD' " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{period[0], period[1], period[2], outstanding};
    }

    public Object[] radiologyRollup(Long orgId, Long branchId, Instant from, Instant to) {
        Object[] period = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*), COALESCE(SUM(r.total_amount), 0), COALESCE(SUM(LEAST(r.paid_amount, r.total_amount)), 0) " +
                        "FROM radiology_order r " +
                        "LEFT JOIN patient pt ON pt.id = r.patient_id " +
                        "WHERE r.organization_id = :orgId " +
                        "AND r.status <> 'CANCELLED' AND r.payment_status <> 'BILLED_TO_IPD' " +
                        "AND r.created_at >= :from AND r.created_at < :to " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", MYSQL_UTC.format(from))
                .setParameter("to", MYSQL_UTC.format(to))
                .getSingleResult();
        Object outstanding = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, r.total_amount - r.paid_amount)), 0) " +
                        "FROM radiology_order r " +
                        "LEFT JOIN patient pt ON pt.id = r.patient_id " +
                        "WHERE r.organization_id = :orgId " +
                        "AND r.status <> 'CANCELLED' AND r.payment_status <> 'BILLED_TO_IPD' " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{period[0], period[1], period[2], outstanding};
    }

    public Object[] opdRollup(Long orgId, Long branchId, Instant from, Instant to) {
        Object[] period = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*), COALESCE(SUM(v.net_fee), 0), COALESCE(SUM(LEAST(v.paid_amount, v.net_fee)), 0) " +
                        "FROM opd_visit v " +
                        "LEFT JOIN patient pt ON pt.id = v.patient_id " +
                        "WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED' " +
                        "AND v.checked_in_at >= :from AND v.checked_in_at < :to " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", MYSQL_UTC.format(from))
                .setParameter("to", MYSQL_UTC.format(to))
                .getSingleResult();
        Object outstanding = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, v.net_fee - v.paid_amount)), 0) " +
                        "FROM opd_visit v " +
                        "LEFT JOIN patient pt ON pt.id = v.patient_id " +
                        "WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED' " +
                        "AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{period[0], period[1], period[2], outstanding};
    }

    public Object[] labOnlyRollup(Scope s) {
        Object[] inv = single(bind(em.createQuery("SELECT COUNT(i), COALESCE(SUM(i.totalAmount), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE i.sourceModule = 'LAB' AND" + ISSUED_IN_RANGE,
                Object[].class), s));
        Object[] paid = single(bindPayment(em.createQuery("SELECT COUNT(p), COALESCE(SUM(p.amount), 0)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "JOIN i.payments p WHERE i.sourceModule = 'LAB' AND" + PAID_IN_RANGE,
                Object[].class), s));
        Object[] refunded = single(bind(em.createQuery("SELECT COUNT(r), COALESCE(SUM(r.amount), 0)"
                + " FROM Refund r JOIN r.invoice i" + INV_BRANCH_JOINS + "WHERE i.sourceModule = 'LAB' AND" + REFUNDED_IN_RANGE,
                Object[].class), s));
        TypedQuery<Object[]> openQ = em.createQuery("SELECT COALESCE(SUM(" + OUTSTANDING + "), 0), COUNT(i)"
                + " FROM Invoice i" + INV_BRANCH_JOINS + "WHERE i.organizationId = :orgId AND i.status = 'ISSUED'"
                + " AND i.sourceModule = 'LAB'" + BRANCH + INV_FILTERS, Object[].class);
        openQ.setParameter("orgId", s.orgId());
        openQ.setParameter("branchId", s.branchId());
        bindInvoiceFilters(openQ, s.safeFilters());
        Object[] open = single(openQ);
        BigDecimal netCollected = money(paid[1]).subtract(money(refunded[1]));
        return new Object[]{inv[0], inv[1], netCollected, open[0]};
    }

    public Object[] dermatologyRollup(Long orgId, Long branchId, Instant from, Instant to) {
        String fromStr = MYSQL_UTC.format(from);
        String toStr = MYSQL_UTC.format(to);
        Object[] visitsPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, v.consultation_fee)), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(v.paid_amount, v.consultation_fee))), 0)"
                        + " FROM derm_visit v"
                        + " LEFT JOIN patient pt ON pt.id = v.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = v.invoice_id"
                        + " WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, v.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, v.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object[] sessionsPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, GREATEST(0, s.fee_amount - s.discount_amount))), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(s.paid_amount, GREATEST(0, s.fee_amount - s.discount_amount)))), 0)"
                        + " FROM derm_procedure_session s"
                        + " LEFT JOIN patient pt ON pt.id = s.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = s.invoice_id"
                        + " WHERE s.organization_id = :orgId AND s.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, s.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, s.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object visitsDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, v.consultation_fee)"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), v.paid_amount))), 0)"
                        + " FROM derm_visit v"
                        + " LEFT JOIN patient pt ON pt.id = v.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = v.invoice_id"
                        + " WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        Object sessionsDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, GREATEST(0, s.fee_amount - s.discount_amount))"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), s.paid_amount))), 0)"
                        + " FROM derm_procedure_session s"
                        + " LEFT JOIN patient pt ON pt.id = s.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = s.invoice_id"
                        + " WHERE s.organization_id = :orgId AND s.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{
                count(visitsPeriod[0]) + count(sessionsPeriod[0]),
                money(visitsPeriod[1]).add(money(sessionsPeriod[1])),
                money(visitsPeriod[2]).add(money(sessionsPeriod[2])),
                money(visitsDue).add(money(sessionsDue))
        };
    }

    public Object[] dentalRollup(Long orgId, Long branchId, Instant from, Instant to) {
        String fromStr = MYSQL_UTC.format(from);
        String toStr = MYSQL_UTC.format(to);
        Object[] visitsPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, v.consultation_fee)), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(v.paid_amount, v.consultation_fee))), 0)"
                        + " FROM dental_visit v"
                        + " LEFT JOIN patient pt ON pt.id = v.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = v.invoice_id"
                        + " WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, v.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, v.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object[] sessionsPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, GREATEST(0, s.fee_amount - s.discount_amount))), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(s.paid_amount, GREATEST(0, s.fee_amount - s.discount_amount)))), 0)"
                        + " FROM dental_treatment_session s"
                        + " LEFT JOIN patient pt ON pt.id = s.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = s.invoice_id"
                        + " WHERE s.organization_id = :orgId AND s.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, s.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, s.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object visitsDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, v.consultation_fee)"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), v.paid_amount))), 0)"
                        + " FROM dental_visit v"
                        + " LEFT JOIN patient pt ON pt.id = v.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = v.invoice_id"
                        + " WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        Object sessionsDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, GREATEST(0, s.fee_amount - s.discount_amount))"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), s.paid_amount))), 0)"
                        + " FROM dental_treatment_session s"
                        + " LEFT JOIN patient pt ON pt.id = s.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = s.invoice_id"
                        + " WHERE s.organization_id = :orgId AND s.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{
                count(visitsPeriod[0]) + count(sessionsPeriod[0]),
                money(visitsPeriod[1]).add(money(sessionsPeriod[1])),
                money(visitsPeriod[2]).add(money(sessionsPeriod[2])),
                money(visitsDue).add(money(sessionsDue))
        };
    }

    public Object[] physioRollup(Long orgId, Long branchId, Instant from, Instant to) {
        String fromStr = MYSQL_UTC.format(from);
        String toStr = MYSQL_UTC.format(to);
        Object[] visitsPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, v.net_fee)), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(v.paid_amount, v.net_fee))), 0)"
                        + " FROM physio_visit v"
                        + " LEFT JOIN patient pt ON pt.id = v.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = v.invoice_id"
                        + " WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, v.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, v.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object[] sessionsPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, s.net_amount)), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(s.paid_amount, s.net_amount))), 0)"
                        + " FROM physio_session s"
                        + " LEFT JOIN patient pt ON pt.id = s.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = s.invoice_id"
                        + " WHERE s.organization_id = :orgId AND s.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, s.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, s.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object visitsDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, v.net_fee)"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), v.paid_amount))), 0)"
                        + " FROM physio_visit v"
                        + " LEFT JOIN patient pt ON pt.id = v.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = v.invoice_id"
                        + " WHERE v.organization_id = :orgId AND v.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        Object sessionsDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, s.net_amount)"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), s.paid_amount))), 0)"
                        + " FROM physio_session s"
                        + " LEFT JOIN patient pt ON pt.id = s.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = s.invoice_id"
                        + " WHERE s.organization_id = :orgId AND s.status <> 'CANCELLED'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        Object[] plansPeriod = (Object[]) em.createNativeQuery(
                        "SELECT COUNT(*),"
                        + " COALESCE(SUM(COALESCE(inv.total_amount, p.package_net_amount)), 0),"
                        + " COALESCE(SUM(COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), LEAST(p.package_paid_amount, p.package_net_amount))), 0)"
                        + " FROM physio_treatment_plan p"
                        + " LEFT JOIN patient pt ON pt.id = p.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = p.package_invoice_id"
                        + " WHERE p.organization_id = :orgId AND p.status <> 'DISCONTINUED' AND p.billing_mode = 'PREPAID_PACKAGE'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND COALESCE(inv.issued_at, p.created_at) >= :from"
                        + " AND COALESCE(inv.issued_at, p.created_at) < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .setParameter("from", fromStr)
                .setParameter("to", toStr)
                .getSingleResult();
        Object plansDue = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, COALESCE(inv.total_amount - inv.b2b_discount_amount, p.package_net_amount)"
                        + " - COALESCE(GREATEST(0, inv.amount_paid - inv.amount_refunded), p.package_paid_amount))), 0)"
                        + " FROM physio_treatment_plan p"
                        + " LEFT JOIN patient pt ON pt.id = p.patient_id"
                        + " LEFT JOIN invoice inv ON inv.id = p.package_invoice_id"
                        + " WHERE p.organization_id = :orgId AND p.status <> 'DISCONTINUED' AND p.billing_mode = 'PREPAID_PACKAGE'"
                        + " AND (inv.id IS NULL OR inv.status <> 'CANCELLED')"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", orgId)
                .setParameter("branchId", branchId)
                .getSingleResult();
        return new Object[]{
                count(visitsPeriod[0]) + count(sessionsPeriod[0]) + count(plansPeriod[0]),
                money(visitsPeriod[1]).add(money(sessionsPeriod[1])).add(money(plansPeriod[1])),
                money(visitsPeriod[2]).add(money(sessionsPeriod[2])).add(money(plansPeriod[2])),
                money(visitsDue).add(money(sessionsDue)).add(money(plansDue))
        };
    }

    // ----- profitability: COGS, doctor commissions, operating expenses & payroll ----------------

    /** Reagent BOM cost consumed in the period (branch-scoped via test_result -> order/patient). */
    public BigDecimal reagentCogs(Scope s) {
        Object val = em.createNativeQuery(
                        "SELECT COALESCE(SUM(c.cost_amount), 0)"
                        + " FROM inventory_test_consumption c"
                        + " LEFT JOIN test_result tr ON tr.id = c.test_result_id"
                        + " LEFT JOIN lab_order o ON o.id = tr.lab_order_id"
                        + " LEFT JOIN patient pt ON pt.id = tr.patient_id"
                        + " WHERE c.organization_id = :orgId"
                        + " AND c.status IN ('ISSUED', 'PARTIAL')"
                        + " AND c.consumed_at >= :from AND c.consumed_at < :to"
                        + " AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)")
                .setParameter("orgId", s.orgId())
                .setParameter("branchId", s.branchId())
                .setParameter("from", MYSQL_UTC.format(s.from()))
                .setParameter("to", MYSQL_UTC.format(s.to()))
                .getSingleResult();
        return money(val);
    }

    /** Pharmacy batch cost of goods sold in the period (net of returned units, excluding IPD transfers). */
    public BigDecimal pharmacyCogs(Scope s) {
        Object val = em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, psi.units_deducted - psi.returned_units) * pb.effective_cost_per_unit), 0)"
                        + " FROM pharmacy_sale_item psi"
                        + " JOIN pharmacy_sale ps ON ps.id = psi.sale_id"
                        + " JOIN pharmacy_batch pb ON pb.id = psi.batch_id"
                        + " LEFT JOIN patient pt ON pt.id = ps.patient_id"
                        + " WHERE ps.organization_id = :orgId"
                        + " AND ps.status <> 'BILLED_TO_IPD'"
                        + " AND ps.created_at >= :from AND ps.created_at < :to"
                        + " AND (:branchId IS NULL OR pt.branch_id = :branchId)")
                .setParameter("orgId", s.orgId())
                .setParameter("branchId", s.branchId())
                .setParameter("from", MYSQL_UTC.format(s.from()))
                .setParameter("to", MYSQL_UTC.format(s.to()))
                .getSingleResult();
        return money(val);
    }

    /** Net referring-doctor commission earned in the period (excludes OPENING_BALANCE, includes clawbacks). */
    public BigDecimal doctorCommissionEarned(Scope s) {
        Object val = em.createNativeQuery(
                        "SELECT COALESCE(SUM(ce.commission_amount), 0)"
                        + " FROM commission_entry ce"
                        + " LEFT JOIN invoice i ON i.id = ce.invoice_id"
                        + " LEFT JOIN lab_order o ON o.id = COALESCE(ce.order_id, i.lab_order_id)"
                        + " LEFT JOIN patient pt ON pt.id = i.patient_id"
                        + " WHERE ce.organization_id = :orgId"
                        + " AND ce.entry_type <> 'OPENING_BALANCE'"
                        + " AND ce.earned_at >= :from AND ce.earned_at < :to"
                        + " AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)")
                .setParameter("orgId", s.orgId())
                .setParameter("branchId", s.branchId())
                .setParameter("from", MYSQL_UTC.format(s.from()))
                .setParameter("to", MYSQL_UTC.format(s.to()))
                .getSingleResult();
        return money(val);
    }

    /**
     * Doctor commission payouts recorded in the period.
     *
     * @return (grossPaid, tdsWithheld, netCashDisbursed)
     */
    public Object[] doctorCommissionPaid(Scope s) {
        return (Object[]) em.createNativeQuery(
                        "SELECT COALESCE(SUM(cp.amount), 0), COALESCE(SUM(cp.tds_amount), 0), COALESCE(SUM(cp.net_paid_amount), 0)"
                        + " FROM commission_payout cp"
                        + " WHERE cp.organization_id = :orgId"
                        + " AND cp.paid_at >= :from AND cp.paid_at < :to")
                .setParameter("orgId", s.orgId())
                .setParameter("from", MYSQL_UTC.format(s.from()))
                .setParameter("to", MYSQL_UTC.format(s.to()))
                .getSingleResult();
    }

    /** Total unpaid doctor commission balance across all doctors as of now. */
    public BigDecimal doctorCommissionPayableAllTime(Long orgId) {
        Object earned = em.createNativeQuery(
                        "SELECT COALESCE(SUM(commission_amount), 0) FROM commission_entry WHERE organization_id = :orgId")
                .setParameter("orgId", orgId)
                .getSingleResult();
        Object paid = em.createNativeQuery(
                        "SELECT COALESCE(SUM(amount), 0) FROM commission_payout WHERE organization_id = :orgId")
                .setParameter("orgId", orgId)
                .getSingleResult();
        BigDecimal balance = money(earned).subtract(money(paid));
        return balance.compareTo(BigDecimal.ZERO) > 0 ? balance : BigDecimal.ZERO.setScale(2);
    }

    /**
     * Top doctors by commission activity in the period (earned or paid), plus each doctor's all-time unpaid payable.
     *
     * @return rows of (doctorId, doctorName, earnedInPeriod, paidInPeriod, tdsInPeriod, netPaidInPeriod, allTimePayable)
     */
    @SuppressWarnings("unchecked")
    public List<Object[]> topDoctorCommissions(Scope s, int limit) {
        String sql = """
                SELECT d.id, d.full_name,
                       COALESCE(ep.earned_period, 0) AS earned_period,
                       COALESCE(pp.paid_period, 0) AS paid_period,
                       COALESCE(pp.tds_period, 0) AS tds_period,
                       COALESCE(pp.net_period, 0) AS net_period,
                       GREATEST(0, COALESCE(ea.earned_all, 0) - COALESCE(pa.paid_all, 0)) AS payable_all
                FROM doctor d
                LEFT JOIN (
                    SELECT ce.doctor_id, SUM(ce.commission_amount) AS earned_period
                      FROM commission_entry ce
                      LEFT JOIN invoice i ON i.id = ce.invoice_id
                      LEFT JOIN lab_order o ON o.id = COALESCE(ce.order_id, i.lab_order_id)
                      LEFT JOIN patient pt ON pt.id = i.patient_id
                     WHERE ce.organization_id = :orgId
                       AND ce.entry_type <> 'OPENING_BALANCE'
                       AND ce.earned_at >= :fromUtc AND ce.earned_at < :toUtc
                       AND (:branchId IS NULL OR COALESCE(o.branch_id, pt.branch_id) = :branchId)
                     GROUP BY ce.doctor_id
                ) ep ON ep.doctor_id = d.id
                LEFT JOIN (
                    SELECT cp.doctor_id, SUM(cp.amount) AS paid_period,
                           SUM(cp.tds_amount) AS tds_period, SUM(cp.net_paid_amount) AS net_period
                      FROM commission_payout cp
                     WHERE cp.organization_id = :orgId
                       AND cp.paid_at >= :fromUtc AND cp.paid_at < :toUtc
                     GROUP BY cp.doctor_id
                ) pp ON pp.doctor_id = d.id
                LEFT JOIN (
                    SELECT doctor_id, SUM(commission_amount) AS earned_all
                      FROM commission_entry
                     WHERE organization_id = :orgId
                     GROUP BY doctor_id
                ) ea ON ea.doctor_id = d.id
                LEFT JOIN (
                    SELECT doctor_id, SUM(amount) AS paid_all
                      FROM commission_payout
                     WHERE organization_id = :orgId
                     GROUP BY doctor_id
                ) pa ON pa.doctor_id = d.id
                WHERE d.organization_id = :orgId
                  AND (COALESCE(ep.earned_period, 0) <> 0 OR COALESCE(pp.paid_period, 0) <> 0
                       OR GREATEST(0, COALESCE(ea.earned_all, 0) - COALESCE(pa.paid_all, 0)) > 0)
                ORDER BY GREATEST(COALESCE(ep.earned_period, 0), COALESCE(pp.paid_period, 0)) DESC,
                         payable_all DESC, d.full_name ASC
                """;
        return em.createNativeQuery(sql)
                .setParameter("orgId", s.orgId())
                .setParameter("branchId", s.branchId())
                .setParameter("fromUtc", MYSQL_UTC.format(s.from()))
                .setParameter("toUtc", MYSQL_UTC.format(s.to()))
                .setMaxResults(limit)
                .getResultList();
    }

    /**
     * Operating expenses booked in Accounting during the inclusive local date range.
     *
     * @return (accruedExpenseNetOfRecoverableVat, cashPaid)
     */
    public Object[] operatingExpenses(Long orgId, LocalDate fromDate, LocalDate toDate) {
        return (Object[]) em.createNativeQuery(
                        "SELECT COALESCE(SUM(CASE WHEN e.vat_recoverable THEN e.subtotal ELSE e.total_amount END), 0),"
                        + " COALESCE(SUM(e.paid_amount), 0)"
                        + " FROM acc_expense e"
                        + " WHERE e.organization_id = :orgId"
                        + " AND e.status IN ('APPROVED', 'PARTIALLY_PAID', 'PAID')"
                        + " AND e.expense_date >= :fromDate AND e.expense_date <= :toDate")
                .setParameter("orgId", orgId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getSingleResult();
    }

    /**
     * Approved & paid HR payroll runs in the period.
     *
     * @return (totalEmployerPayrollCost, netCashDisbursed)
     */
    public Object[] payrollCosts(Scope s) {
        return (Object[]) em.createNativeQuery(
                        "SELECT COALESCE(SUM(pr.total_gross + pr.total_bonus + pr.total_ssf_employer + pr.total_pf_employer), 0),"
                        + " COALESCE(SUM(CASE WHEN pr.status = 'PAID' THEN pr.total_net_pay ELSE 0 END), 0)"
                        + " FROM hr_payroll_run pr"
                        + " WHERE pr.organization_id = :orgId"
                        + " AND pr.status IN ('APPROVED', 'PAID')"
                        + " AND COALESCE(pr.paid_at, pr.approved_at) >= :from"
                        + " AND COALESCE(pr.paid_at, pr.approved_at) < :to")
                .setParameter("orgId", s.orgId())
                .setParameter("from", MYSQL_UTC.format(s.from()))
                .setParameter("to", MYSQL_UTC.format(s.to()))
                .getSingleResult();
    }

    /** Direct uninvoiced B2B transfer charges posted to General Ledger revenue (4010) in the period. */
    public BigDecimal b2bUninvoicedCharges(Long orgId, LocalDate fromDate, LocalDate toDate) {
        Object val = em.createNativeQuery(
                        "SELECT COALESCE(SUM(total_debit), 0) FROM acc_journal_entry"
                        + " WHERE organization_id = :orgId AND status = 'POSTED'"
                        + " AND reference_type = 'B2B_CHARGE'"
                        + " AND entry_date >= :fromDate AND entry_date <= :toDate")
                .setParameter("orgId", orgId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getSingleResult();
        return money(val);
    }

    /** Unallocated B2B partner settlements collected directly into Cash/Bank/Wallet (not in payment table). */
    public BigDecimal b2bDirectSettlements(Long orgId, LocalDate fromDate, LocalDate toDate) {
        Object val = em.createNativeQuery(
                        "SELECT COALESCE(SUM(total_debit), 0) FROM acc_journal_entry"
                        + " WHERE organization_id = :orgId AND status = 'POSTED'"
                        + " AND reference_type = 'B2B_PAYMENT'"
                        + " AND entry_date >= :fromDate AND entry_date <= :toDate")
                .setParameter("orgId", orgId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getSingleResult();
        return money(val);
    }

    /** Lab stock wastage / write-off posted to 5020 Lab Reagents & Kits Expense in the period. */
    public BigDecimal labStockWastageCogs(Long orgId, LocalDate fromDate, LocalDate toDate) {
        Object val = em.createNativeQuery(
                        "SELECT COALESCE(SUM(total_debit), 0) FROM acc_journal_entry"
                        + " WHERE organization_id = :orgId AND status = 'POSTED'"
                        + " AND reference_type = 'LAB_STOCK_WASTAGE'"
                        + " AND entry_date >= :fromDate AND entry_date <= :toDate")
                .setParameter("orgId", orgId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getSingleResult();
        return money(val);
    }

    // ----- helpers -----------------------------------------------------------------------------

    private static <Q extends Query> Q bind(Q q, Scope s) {
        q.setParameter("orgId", s.orgId());
        q.setParameter("branchId", s.branchId());
        q.setParameter("from", s.from());
        q.setParameter("to", s.to());
        bindInvoiceFilters(q, s.safeFilters());
        return q;
    }

    private static <Q extends Query> Q bindPayment(Q q, Scope s) {
        bind(q, s);
        Filters f = s.safeFilters();
        q.setParameter("payMethod", f.method());
        q.setParameter("cashier", f.cashier());
        return q;
    }

    private static void bindInvoiceFilters(Query q, Filters filters) {
        Filters f = filters != null ? filters : Filters.EMPTY;
        q.setParameter("sourceModule", f.sourceModule());
        q.setParameter("payerMode", f.payerMode());
        q.setParameter("partnerId", f.partnerId());
        q.setParameter("doctorId", f.doctorId());
    }

    private static Object[] single(TypedQuery<Object[]> q) {
        return q.getSingleResult();
    }

    /** Aggregates come back as whatever the dialect chose; every amount is normalised to a 2-dp BigDecimal. */
    public static BigDecimal money(Object value) {
        if (value == null) {
            return BigDecimal.ZERO.setScale(2);
        }
        BigDecimal bd = value instanceof BigDecimal b ? b : new BigDecimal(value.toString());
        return bd.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    public static long count(Object value) {
        return value == null ? 0L : ((Number) value).longValue();
    }

    public static LocalDate day(Object value) {
        if (value instanceof java.sql.Date d) {
            return d.toLocalDate();
        }
        if (value instanceof LocalDate d) {
            return d;
        }
        return LocalDate.parse(value.toString());
    }
}
