package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.AccountType;
import np.com.lims.accounting.entity.JournalLine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public interface JournalLineRepository extends JpaRepository<JournalLine, Long> {

    interface AccountMovement {
        Long getAccountId();
        BigDecimal getTotalDebit();
        BigDecimal getTotalCredit();
    }

    interface DepartmentMovement {
        String getDepartmentCode();
        AccountType getAccountType();
        BigDecimal getTotalDebit();
        BigDecimal getTotalCredit();
    }

    /**
     * Includes BOTH POSTED and REVERSED vouchers because reversing a posted voucher creates an
     * offsetting POSTED REVERSAL voucher with swapped DR/CR lines. Counting both keeps the full
     * audit trail intact and guarantees original + reversal net cleanly to exact 0.00.
     */
    @Query("""
            SELECT l.account.id AS accountId,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status IN (np.com.lims.accounting.entity.JournalStatus.POSTED,
                               np.com.lims.accounting.entity.JournalStatus.REVERSED)
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
              AND (:excludeClosing = FALSE OR j.voucherType <> np.com.lims.accounting.entity.VoucherType.CLOSING)
            GROUP BY l.account.id
            """)
    List<AccountMovement> sumPostedByAccountBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("excludeClosing") boolean excludeClosing);

    default List<AccountMovement> sumPostedByAccountBetween(LocalDate fromDate, LocalDate toDate) {
        return sumPostedByAccountBetween(fromDate, toDate, false);
    }

    @Query("""
            SELECT l.account.id AS accountId,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status IN (np.com.lims.accounting.entity.JournalStatus.POSTED,
                               np.com.lims.accounting.entity.JournalStatus.REVERSED)
              AND j.entryDate < :beforeDate
            GROUP BY l.account.id
            """)
    List<AccountMovement> sumPostedByAccountBefore(@Param("beforeDate") LocalDate beforeDate);

    @Query("""
            SELECT l FROM JournalLine l
            JOIN FETCH l.journalEntry j
            JOIN FETCH l.account a
            WHERE a.id = :accountId
              AND j.status IN (np.com.lims.accounting.entity.JournalStatus.POSTED,
                               np.com.lims.accounting.entity.JournalStatus.REVERSED)
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
            ORDER BY j.entryDate ASC, j.id ASC, l.lineNo ASC
            """)
    List<JournalLine> findPostedLedgerLines(
            @Param("accountId") Long accountId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);

    @Query("""
            SELECT COALESCE(NULLIF(TRIM(l.departmentCode), ''), 'GENERAL') AS departmentCode,
                   l.account.accountType AS accountType,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status IN (np.com.lims.accounting.entity.JournalStatus.POSTED,
                               np.com.lims.accounting.entity.JournalStatus.REVERSED)
              AND j.voucherType <> np.com.lims.accounting.entity.VoucherType.CLOSING
              AND l.account.accountType IN (np.com.lims.accounting.entity.AccountType.INCOME,
                                            np.com.lims.accounting.entity.AccountType.EXPENSE)
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
            GROUP BY COALESCE(NULLIF(TRIM(l.departmentCode), ''), 'GENERAL'), l.account.accountType
            """)
    List<DepartmentMovement> sumDepartmentPlBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);

    interface ShiftAccountFlow {
        String getAccountCode();
        BigDecimal getTotalDebit();
        BigDecimal getTotalCredit();
    }

    interface AccountDepartmentMovement {
        Long getAccountId();
        String getDepartmentCode();
        BigDecimal getTotalDebit();
        BigDecimal getTotalCredit();
    }

    @Query("""
            SELECT l.account.code AS accountCode,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status IN (np.com.lims.accounting.entity.JournalStatus.POSTED,
                               np.com.lims.accounting.entity.JournalStatus.REVERSED)
              AND l.account.code IN ('1010', '1020', '1030')
              AND j.createdAt >= :fromInstant
              AND j.createdAt <= :toInstant
            GROUP BY l.account.code
            """)
    List<ShiftAccountFlow> sumCashFlowsBetweenInstants(
            @Param("fromInstant") Instant fromInstant,
            @Param("toInstant") Instant toInstant);

    @Query("""
            SELECT l.account.id AS accountId,
                   COALESCE(NULLIF(TRIM(l.departmentCode), ''), 'GENERAL') AS departmentCode,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status IN (np.com.lims.accounting.entity.JournalStatus.POSTED,
                               np.com.lims.accounting.entity.JournalStatus.REVERSED)
              AND j.voucherType <> np.com.lims.accounting.entity.VoucherType.CLOSING
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
            GROUP BY l.account.id, COALESCE(NULLIF(TRIM(l.departmentCode), ''), 'GENERAL')
            """)
    List<AccountDepartmentMovement> sumPostedByAccountAndDepartmentBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);
}
