package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.Expense;
import np.com.lims.accounting.entity.ExpenseStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    @EntityGraph(attributePaths = {"categoryAccount", "paymentAccount"})
    Optional<Expense> findDetailedById(Long id);

    long countByStatusIn(java.util.Collection<ExpenseStatus> statuses);

    @EntityGraph(attributePaths = {"categoryAccount", "paymentAccount"})
    java.util.List<Expense> findByStatusInOrderByExpenseDateAsc(java.util.Collection<ExpenseStatus> statuses);

    @EntityGraph(attributePaths = {"categoryAccount", "paymentAccount"})
    java.util.List<Expense> findByStatusInAndExpenseDateBetweenOrderByExpenseDateAsc(
            java.util.Collection<ExpenseStatus> statuses, LocalDate fromDate, LocalDate toDate);

    @EntityGraph(attributePaths = {"categoryAccount", "paymentAccount"})
    @Query("""
            SELECT e FROM Expense e
            WHERE (:status IS NULL OR e.status = :status)
              AND (:fromDate IS NULL OR e.expenseDate >= :fromDate)
              AND (:toDate IS NULL OR e.expenseDate <= :toDate)
              AND (:search IS NULL OR LOWER(e.expenseNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(e.vendorName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(e.billReference, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY e.expenseDate DESC, e.id DESC
            """)
    Page<Expense> search(
            @Param("status") ExpenseStatus status,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("search") String search,
            Pageable pageable);
}
