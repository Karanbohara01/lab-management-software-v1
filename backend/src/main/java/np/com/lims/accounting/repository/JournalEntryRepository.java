package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.JournalEntry;
import np.com.lims.accounting.entity.JournalStatus;
import np.com.lims.accounting.entity.VoucherType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

public interface JournalEntryRepository extends JpaRepository<JournalEntry, Long> {

    @EntityGraph(attributePaths = {"lines", "lines.account", "fiscalYear"})
    Optional<JournalEntry> findDetailedById(Long id);

    Optional<JournalEntry> findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
            String referenceType, Long referenceId, JournalStatus status);

    long countByStatus(JournalStatus status);

    @EntityGraph(attributePaths = {"fiscalYear"})
    @Query("""
            SELECT j FROM JournalEntry j
            WHERE (:status IS NULL OR j.status = :status)
              AND (:voucherType IS NULL OR j.voucherType = :voucherType)
              AND (:fromDate IS NULL OR j.entryDate >= :fromDate)
              AND (:toDate IS NULL OR j.entryDate <= :toDate)
              AND (:search IS NULL OR LOWER(j.voucherNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(j.narration) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY j.entryDate DESC, j.id DESC
            """)
    Page<JournalEntry> search(
            @Param("status") JournalStatus status,
            @Param("voucherType") VoucherType voucherType,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("search") String search,
            Pageable pageable);
}
