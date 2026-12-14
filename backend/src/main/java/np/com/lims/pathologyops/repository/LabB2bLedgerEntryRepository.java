package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabB2bLedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface LabB2bLedgerEntryRepository extends JpaRepository<LabB2bLedgerEntry, Long> {
    List<LabB2bLedgerEntry> findByPartnerIdOrderByEntryDateDescIdDesc(Long partnerId);

    List<LabB2bLedgerEntry> findByPartnerIdAndEntryDateBetweenOrderByEntryDateAscIdAsc(
            Long partnerId, LocalDate from, LocalDate to);

    List<LabB2bLedgerEntry> findByPartnerIdOrderByEntryDateAscIdAsc(Long partnerId);

    /** Guards against charging a client twice for one invoice when issue is retried. */
    boolean existsByInvoiceIdAndEntryType(Long invoiceId, String entryType);

    /** Whether this account has any history yet — an opening balance may only be its first row. */
    long countByPartnerId(Long partnerId);
}
