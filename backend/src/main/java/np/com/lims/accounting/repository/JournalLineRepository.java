package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.JournalLine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface JournalLineRepository extends JpaRepository<JournalLine, Long> {

    interface AccountMovement {
        Long getAccountId();
        BigDecimal getTotalDebit();
        BigDecimal getTotalCredit();
    }

    @Query("""
            SELECT l.account.id AS accountId,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status = np.com.lims.accounting.entity.JournalStatus.POSTED
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
            GROUP BY l.account.id
            """)
    List<AccountMovement> sumPostedByAccountBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);

    @Query("""
            SELECT l.account.id AS accountId,
                   COALESCE(SUM(l.debitAmount), 0) AS totalDebit,
                   COALESCE(SUM(l.creditAmount), 0) AS totalCredit
            FROM JournalLine l
            JOIN l.journalEntry j
            WHERE j.status = np.com.lims.accounting.entity.JournalStatus.POSTED
              AND j.entryDate < :beforeDate
            GROUP BY l.account.id
            """)
    List<AccountMovement> sumPostedByAccountBefore(@Param("beforeDate") LocalDate beforeDate);

    @Query("""
            SELECT l FROM JournalLine l
            JOIN FETCH l.journalEntry j
            JOIN FETCH l.account a
            WHERE a.id = :accountId
              AND j.status = np.com.lims.accounting.entity.JournalStatus.POSTED
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
            ORDER BY j.entryDate ASC, j.id ASC, l.lineNo ASC
            """)
    List<JournalLine> findPostedLedgerLines(
            @Param("accountId") Long accountId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate);
}
