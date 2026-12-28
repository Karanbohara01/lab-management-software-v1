package np.com.lims.billing;

import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    @EntityGraph(attributePaths = {"patient", "order", "items"})
    Optional<Invoice> findDetailedById(Long id);

    @EntityGraph(attributePaths = {"patient", "order", "items"})
    Optional<Invoice> findByOrderId(Long orderId);

    java.util.List<Invoice> findByOrderIdIn(java.util.Collection<Long> orderIds);

    java.util.List<Invoice> findByEncounterIdOrderByCreatedAtDesc(Long encounterId);

    boolean existsByOrderId(Long orderId);

    /** Patient portal: everything except drafts (a patient has no business seeing an unissued draft). */
    java.util.List<Invoice> findByPatientIdAndStatusNotOrderByCreatedAtDesc(Long patientId, InvoiceStatus status);

    @Query("SELECT COALESCE(SUM((i.totalAmount - i.b2bDiscountAmount) - i.amountPaid + i.amountRefunded), 0) FROM Invoice i WHERE i.status = 'ISSUED'")
    java.math.BigDecimal totalOutstanding();

    @Query("""
            SELECT COALESCE(SUM((i.totalAmount - i.b2bDiscountAmount) - i.amountPaid + i.amountRefunded), 0)
            FROM Invoice i LEFT JOIN i.order o
            WHERE i.status = 'ISSUED'
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            """)
    java.math.BigDecimal totalOutstandingByBranch(@Param("branchId") Long branchId);

    /**
     * A client's unpaid invoices, oldest first — the order a settlement is applied in, so the
     * longest-standing debt clears before a newer one.
     */
    @EntityGraph(attributePaths = {"payments"})
    @Query("""
            SELECT i FROM Invoice i
            WHERE i.billToPartnerId = :partnerId
              AND i.status = 'ISSUED'
              AND ((i.totalAmount - i.b2bDiscountAmount) - i.amountPaid + i.amountRefunded) > 0
            ORDER BY i.issuedAt ASC, i.id ASC
            """)
    java.util.List<Invoice> findOutstandingForClient(@Param("partnerId") Long partnerId);

    /** What a client currently owes across issued invoices, for the credit-limit check. */
    @Query("""
            SELECT COALESCE(SUM((i.totalAmount - i.b2bDiscountAmount) - i.amountPaid + i.amountRefunded), 0) FROM Invoice i
            WHERE i.billToPartnerId = :partnerId AND i.status = 'ISSUED'
            """)
    java.math.BigDecimal outstandingForClient(@Param("partnerId") Long partnerId);

    /*
     * Collections, counted the way RevenueQueries documents as the house rule: payments summed in
     * full, approved refunds subtracted on their own date, and no money taken from the `reversed`
     * flag. A partial refund marks its WHOLE payment reversed and a refund raised without naming a
     * payment marks nothing, so that flag can neither add nor subtract correctly — filtering on it
     * dropped an entire 900 cheque from the day's figure because 200 of it came back, and did so
     * retroactively, rewriting a figure that had already been read and closed.
     */

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM Invoice i JOIN i.payments p "
            + "WHERE p.receivedAt >= :from")
    java.math.BigDecimal paymentsSince(@Param("from") java.time.Instant from);

    @Query("""
            SELECT COALESCE(SUM(p.amount), 0) FROM Invoice i LEFT JOIN i.order o JOIN i.payments p
            WHERE p.receivedAt >= :from
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            """)
    java.math.BigDecimal paymentsSinceByBranch(@Param("from") java.time.Instant from,
                                               @Param("branchId") Long branchId);

    @Query("SELECT COALESCE(SUM(r.amount), 0) FROM Invoice i JOIN i.refunds r "
            + "WHERE r.status = 'APPROVED' AND r.decidedAt >= :from")
    java.math.BigDecimal refundsSince(@Param("from") java.time.Instant from);

    @Query("""
            SELECT COALESCE(SUM(r.amount), 0) FROM Invoice i LEFT JOIN i.order o JOIN i.refunds r
            WHERE r.status = 'APPROVED' AND r.decidedAt >= :from
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            """)
    java.math.BigDecimal refundsSinceByBranch(@Param("from") java.time.Instant from,
                                              @Param("branchId") Long branchId);

    default java.math.BigDecimal revenueSince(java.time.Instant from) {
        return paymentsSince(from).subtract(refundsSince(from));
    }

    default java.math.BigDecimal revenueSince(java.time.Instant from, Long branchId) {
        return paymentsSinceByBranch(from, branchId).subtract(refundsSinceByBranch(from, branchId));
    }

    @Query("SELECT CAST(p.receivedAt AS date), SUM(p.amount) FROM Invoice i JOIN i.payments p "
            + "WHERE p.receivedAt >= :from GROUP BY CAST(p.receivedAt AS date)")
    java.util.List<Object[]> dailyPaymentsSince(@Param("from") java.time.Instant from);

    @Query("""
            SELECT CAST(p.receivedAt AS date), SUM(p.amount) FROM Invoice i LEFT JOIN i.order o JOIN i.payments p
            WHERE p.receivedAt >= :from
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            GROUP BY CAST(p.receivedAt AS date)
            """)
    java.util.List<Object[]> dailyPaymentsSinceByBranch(@Param("from") java.time.Instant from,
                                                        @Param("branchId") Long branchId);

    @Query("SELECT CAST(r.decidedAt AS date), SUM(r.amount) FROM Invoice i JOIN i.refunds r "
            + "WHERE r.status = 'APPROVED' AND r.decidedAt >= :from GROUP BY CAST(r.decidedAt AS date)")
    java.util.List<Object[]> dailyRefundsSince(@Param("from") java.time.Instant from);

    @Query("""
            SELECT CAST(r.decidedAt AS date), SUM(r.amount) FROM Invoice i LEFT JOIN i.order o JOIN i.refunds r
            WHERE r.status = 'APPROVED' AND r.decidedAt >= :from
              AND (:branchId IS NULL OR o.branch.id = :branchId)
            GROUP BY CAST(r.decidedAt AS date)
            """)
    java.util.List<Object[]> dailyRefundsSinceByBranch(@Param("from") java.time.Instant from,
                                                       @Param("branchId") Long branchId);

    /**
     * Per-day collections, net of refunds decided that day. A day on which more was refunded than
     * taken is reported negative rather than clamped — that is what the till actually did.
     */
    default java.util.List<Object[]> dailyRevenue(java.time.Instant from) {
        return mergeDailyRevenue(dailyPaymentsSince(from), dailyRefundsSince(from));
    }

    default java.util.List<Object[]> dailyRevenue(java.time.Instant from, Long branchId) {
        return mergeDailyRevenue(dailyPaymentsSinceByBranch(from, branchId),
                dailyRefundsSinceByBranch(from, branchId));
    }

    /** Payments less refunds per day, keyed by the date each query already grouped by. */
    static java.util.List<Object[]> mergeDailyRevenue(java.util.List<Object[]> payments,
                                                      java.util.List<Object[]> refunds) {
        java.util.Map<String, java.math.BigDecimal> byDay = new java.util.LinkedHashMap<>();
        for (Object[] row : payments) {
            byDay.merge(String.valueOf(row[0]), toAmount(row[1]), java.math.BigDecimal::add);
        }
        for (Object[] row : refunds) {
            byDay.merge(String.valueOf(row[0]), toAmount(row[1]).negate(), java.math.BigDecimal::add);
        }
        java.util.List<Object[]> merged = new java.util.ArrayList<>(byDay.size());
        byDay.forEach((day, amount) -> merged.add(new Object[] { day, amount }));
        return merged;
    }

    static java.math.BigDecimal toAmount(Object value) {
        if (value == null) return java.math.BigDecimal.ZERO;
        return value instanceof java.math.BigDecimal bd ? bd : new java.math.BigDecimal(value.toString());
    }

    @Query("""
            SELECT i FROM Invoice i
            LEFT JOIN i.order o
            WHERE (:status IS NULL OR i.status = :status)
              AND (:patientId IS NULL OR i.patient.id = :patientId)
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
              AND (:unpaidOnly = FALSE OR (i.status = 'ISSUED' AND (i.totalAmount - i.b2bDiscountAmount) > (i.amountPaid - i.amountRefunded)))
              AND (:search IS NULL
                   OR LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(i.sourceReference, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(i.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(i.patient.mrn) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<Invoice> search(@Param("status") InvoiceStatus status,
                         @Param("patientId") Long patientId,
                         @Param("branchId") Long branchId,
                         @Param("unpaidOnly") boolean unpaidOnly,
                         @Param("search") String search,
                         Pageable pageable);

    /** Every issued invoice in a given range, for the Sales Book report (Anusuchi-7) and exports — oldest first, no paging. */
    @Query("""
            SELECT i FROM Invoice i
            LEFT JOIN i.order o
            WHERE i.status = 'ISSUED'
              AND i.issuedAt >= :from AND i.issuedAt < :to
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
            ORDER BY i.issuedAt ASC
            """)
    java.util.List<Invoice> findIssuedBetween(@Param("from") java.time.Instant from,
                                              @Param("to") java.time.Instant to,
                                              @Param("branchId") Long branchId);

    /**
     * Every bill ever issued in a range — INCLUDING later-cancelled ones (unlike
     * {@link #findIssuedBetween}, which is scoped to still-ISSUED for the Sales Book, where a
     * cancelled sale genuinely shouldn't count). Used for the Anusuchi-5 master-bill report,
     * which must show cancelled bills too (flagged via {@code isBillActive}), not omit them.
     */
    @Query("""
            SELECT i FROM Invoice i
            LEFT JOIN i.order o
            WHERE i.issuedAt >= :from AND i.issuedAt < :to
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
            ORDER BY i.issuedAt ASC
            """)
    java.util.List<Invoice> findAllIssuedBetween(@Param("from") java.time.Instant from,
                                                 @Param("to") java.time.Instant to,
                                                 @Param("branchId") Long branchId);

    /** Every invoice cancelled within a range — the standalone corrections report (दफा ६(ठ)). */
    @Query("""
            SELECT i FROM Invoice i
            LEFT JOIN i.order o
            WHERE i.status = 'CANCELLED'
              AND i.cancelledAt >= :from AND i.cancelledAt < :to
              AND (:branchId IS NULL OR o.branch.id = :branchId OR i.order IS NULL)
            ORDER BY i.cancelledAt ASC
            """)
    java.util.List<Invoice> findCancelledBetween(@Param("from") java.time.Instant from,
                                                 @Param("to") java.time.Instant to,
                                                 @Param("branchId") Long branchId);

    /** Breakdown of payments received by a specific cashier in a shift window. */
    @Query("""
            SELECT p.method, COALESCE(SUM(p.amount), 0), COUNT(p.id)
            FROM Invoice i JOIN i.payments p
            WHERE p.receivedBy = :receivedBy
              AND p.receivedAt >= :from
              AND (:to IS NULL OR p.receivedAt <= :to)
            GROUP BY p.method
            """)
    java.util.List<Object[]> paymentBreakdownByCashier(@Param("receivedBy") String receivedBy,
                                                       @Param("from") java.time.Instant from,
                                                       @Param("to") java.time.Instant to);

    /** Breakdown of all payments received since a given instant (for Billing Counter live KPIs). */
    @Query("""
            SELECT p.method, COALESCE(SUM(p.amount), 0), COUNT(p.id)
            FROM Invoice i JOIN i.payments p
            WHERE p.receivedAt >= :from
            GROUP BY p.method
            """)
    java.util.List<Object[]> paymentBreakdownSince(@Param("from") java.time.Instant from);

    /** Refunds approved/requested by a cashier in a shift window. */
    @Query("""
            SELECT COALESCE(SUM(r.amount), 0)
            FROM Invoice i JOIN i.refunds r
            WHERE r.status = 'APPROVED'
              AND r.decidedAt >= :from
              AND (:to IS NULL OR r.decidedAt <= :to)
              AND (r.decidedBy = :username OR r.requestedBy = :username)
            """)
    java.math.BigDecimal refundsByCashierBetween(@Param("username") String username,
                                                 @Param("from") java.time.Instant from,
                                                 @Param("to") java.time.Instant to);

    @Query("SELECT COUNT(i.id) FROM Invoice i WHERE i.status = 'ISSUED' AND i.issuedAt >= :from")
    long countIssuedSince(@Param("from") java.time.Instant from);

    /** Unpaid or partially paid issued invoices for the Billing Counter Pending Dues queue. */
    @EntityGraph(attributePaths = {"patient"})
    @Query("""
            SELECT i FROM Invoice i
            WHERE i.status = 'ISSUED'
              AND ((i.totalAmount - i.b2bDiscountAmount) - i.amountPaid + i.amountRefunded) > 0
              AND (:search IS NULL
                   OR LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(i.sourceReference, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(i.patient.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(i.patient.mrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(i.patient.phone, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY i.issuedAt DESC, i.id DESC
            """)
    java.util.List<Invoice> findPendingDueInvoices(@Param("search") String search, Pageable pageable);
}
