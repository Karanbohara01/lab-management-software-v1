package np.com.lims.inventory;

import np.com.lims.inventory.entity.SupplierLedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface SupplierLedgerEntryRepository extends JpaRepository<SupplierLedgerEntry, Long> {

    List<SupplierLedgerEntry> findBySupplierIdOrderByEntryDateAscIdAsc(Long supplierId);

    List<SupplierLedgerEntry> findBySupplierIdAndEntryDateBetweenOrderByEntryDateAscIdAsc(
            Long supplierId, LocalDate from, LocalDate to);

    /** Whether this account has history yet — an opening balance may only be its first row. */
    long countBySupplierId(Long supplierId);

    /**
     * Guards against billing a supplier twice for one document. A stock receipt that is retried
     * must not raise a second payable; the unique key in V152 enforces the same rule at the
     * database, so a race fails loudly instead of double-counting.
     */
    boolean existsByReferenceTypeAndReferenceId(String referenceType, Long referenceId);
}
