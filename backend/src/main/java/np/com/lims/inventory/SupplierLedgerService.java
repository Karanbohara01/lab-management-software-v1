package np.com.lims.inventory;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.inventory.entity.Supplier;
import np.com.lims.inventory.entity.SupplierLedgerEntry;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;

/**
 * The running account for each supplier: what was billed, what was paid, what is still owed.
 *
 * <p>Receiving stock already raised a payable, but only against the org-wide control account 2010.
 * The books could say the lab owed money and not to whom — "what do I owe Sahil Surgical
 * Suppliers?" had no answer. This keeps the per-party detail; the general ledger is untouched, and
 * the sum of these balances should equal the control account.
 *
 * <p>Balances are kept on the supplier row as well as on each entry. That is denormalised on
 * purpose and mirrors {@code ClientLedgerService}: a list of fifty suppliers showing what each is
 * owed should not sum fifty ledgers.
 */
@Service
public class SupplierLedgerService {

    private static final String MODULE = "INVENTORY";

    private final SupplierLedgerEntryRepository entryRepository;
    private final SupplierRepository supplierRepository;
    private final AuditService auditService;
    private final np.com.lims.accounting.service.AccountingBridgeService accountingBridgeService;

    public SupplierLedgerService(SupplierLedgerEntryRepository entryRepository,
                                 SupplierRepository supplierRepository,
                                 AuditService auditService,
                                 np.com.lims.accounting.service.AccountingBridgeService accountingBridgeService) {
        this.entryRepository = entryRepository;
        this.supplierRepository = supplierRepository;
        this.auditService = auditService;
        this.accountingBridgeService = accountingBridgeService;
    }

    /**
     * Records goods received or a bill raised against a supplier.
     *
     * <p>Idempotent on the source document, because a retried stock receipt must not bill the
     * supplier twice. The unique key in V152 enforces the same rule at the database, so a race
     * between two requests fails loudly rather than double-counting.
     */
    @Transactional
    public void recordBill(Supplier supplier, BigDecimal amount, LocalDate on,
                           String referenceType, Long referenceId, String referenceNo,
                           String description) {
        if (supplier == null || amount == null || amount.signum() <= 0) {
            return;
        }
        if (referenceType != null && referenceId != null
                && entryRepository.existsByReferenceTypeAndReferenceId(referenceType, referenceId)) {
            return;
        }
        post(supplier, SupplierLedgerEntry.BILL, amount, on, referenceType, referenceId, referenceNo,
                description);
    }

    /**
     * Records money paid to a supplier. Stored negative, so the running balance falls and the
     * arithmetic on a statement is a plain sum of the amount column.
     */
    @Transactional
    public SupplierLedgerEntry recordPayment(Long supplierId, BigDecimal amount, LocalDate on,
                                             String referenceNo, String description) {
        Supplier supplier = require(supplierId);
        if (amount == null || amount.signum() <= 0) {
            throw ApiException.badRequest("A payment must be greater than zero");
        }
        SupplierLedgerEntry entry = post(supplier, SupplierLedgerEntry.PAYMENT,
                amount.negate(), on, null, null, referenceNo,
                StringUtils.hasText(description) ? description : "Payment to " + supplier.getName());
        if (accountingBridgeService != null) {
            Long journalId = accountingBridgeService.onSupplierPaymentRecorded(
                    entry.getId(), supplier.getName(), amount, entry.getEntryDate(), referenceNo, description);
            if (journalId != null) {
                entry.setJournalEntryId(journalId);
            }
        }
        auditService.record(MODULE, "SUPPLIER_PAYMENT", "Supplier", supplier.getId(),
                "Paid " + amount + " to " + supplier.getName()
                        + "; balance now " + supplier.getCurrentBalance(), null, null);
        return entry;
    }

    /**
     * Records what a supplier was already owed when the lab moved onto this system.
     *
     * <p>Refused once the account has history, so it can only ever be the first row: the running
     * balance is stamped per row, and inserting a balance later would leave every earlier row
     * wrong. Correct a mistake with an adjustment instead, which stays visible.
     */
    @Transactional
    public SupplierLedgerEntry recordOpeningBalance(Long supplierId, BigDecimal amount, LocalDate asOf,
                                                    String note) {
        Supplier supplier = require(supplierId);
        if (amount == null || amount.signum() <= 0) {
            throw ApiException.badRequest("An opening balance must be greater than zero");
        }
        if (entryRepository.countBySupplierId(supplier.getId()) > 0) {
            throw ApiException.conflict(
                    "An opening balance can only be set before the first transaction on "
                            + supplier.getName() + ". Record an adjustment instead, so the trail stays visible.");
        }
        supplier.setOpeningBalance(amount.setScale(2, RoundingMode.HALF_UP));
        SupplierLedgerEntry entry = post(supplier, SupplierLedgerEntry.OPENING, amount, asOf, null, null, null,
                StringUtils.hasText(note) ? note : "Balance brought forward from previous records");

        // Posted here rather than left to the caller, and allowed to throw: a ledger row whose
        // journal entry was rejected — a date in a closed fiscal year, most likely — would leave
        // this ledger and the general ledger disagreeing with nothing on screen to say so.
        Long journalId = accountingBridgeService.onSupplierOpeningBalance(
                supplier.getId(), supplier.getName(), entry.getAmount(), entry.getEntryDate());
        entry.setJournalEntryId(journalId);
        auditService.record(MODULE, "SUPPLIER_OPENING_BALANCE", "Supplier", supplier.getId(),
                "Opening balance of " + amount + " brought forward for " + supplier.getName(), null, null);
        return entry;
    }

    /** A correction, with its reason recorded. Positive increases what is owed. */
    @Transactional
    public SupplierLedgerEntry recordAdjustment(Long supplierId, BigDecimal signedAmount, LocalDate on,
                                                String description) {
        Supplier supplier = require(supplierId);
        if (signedAmount == null || signedAmount.signum() == 0) {
            throw ApiException.badRequest("An adjustment must be non-zero");
        }
        if (!StringUtils.hasText(description)) {
            throw ApiException.badRequest("An adjustment needs a reason");
        }
        return post(supplier, SupplierLedgerEntry.ADJUSTMENT, signedAmount, on, null, null, null, description);
    }

    /**
     * A statement for a window, with the balance brought forward into it.
     *
     * <p>The opening figure is taken from the running balance on the row before the window rather
     * than re-summed, so a dated statement adds up on its own and the reader never has to fetch an
     * earlier page to check it.
     */
    @Transactional(readOnly = true)
    public np.com.lims.inventory.dto.InventoryDtos.SupplierStatementResponse statement(
            Long supplierId, LocalDate from, LocalDate to) {
        Supplier supplier = require(supplierId);
        List<SupplierLedgerEntry> all =
                entryRepository.findBySupplierIdOrderByEntryDateAscIdAsc(supplier.getId());

        LocalDate start = from != null ? from : LocalDate.of(1970, 1, 1);
        LocalDate end = to != null ? to : LocalDate.of(2999, 12, 31);

        BigDecimal running = BigDecimal.ZERO;
        BigDecimal opening = BigDecimal.ZERO;
        BigDecimal billed = BigDecimal.ZERO;
        BigDecimal paid = BigDecimal.ZERO;
        List<np.com.lims.inventory.dto.InventoryDtos.SupplierLedgerRow> rows = new java.util.ArrayList<>();

        for (SupplierLedgerEntry e : all) {
            running = running.add(e.getAmount());
            if (e.getEntryDate().isBefore(start)) {
                opening = running;
            } else if (!e.getEntryDate().isAfter(end)) {
                if (SupplierLedgerEntry.OPENING.equals(e.getEntryType())) {
                    opening = opening.add(e.getAmount());
                } else if (e.getAmount().signum() > 0) {
                    billed = billed.add(e.getAmount());
                } else if (e.getAmount().signum() < 0) {
                    paid = paid.add(e.getAmount().abs());
                }
                rows.add(new np.com.lims.inventory.dto.InventoryDtos.SupplierLedgerRow(
                        e.getId(), e.getEntryType(), e.getEntryDate(), e.getAmount(),
                        running, e.getReferenceNo(), e.getDescription(), e.getPostedBy()));
            }
        }

        BigDecimal closing = rows.isEmpty() ? opening : rows.get(rows.size() - 1).runningBalance();

        return new np.com.lims.inventory.dto.InventoryDtos.SupplierStatementResponse(
                supplier.getId(), supplier.getName(), from, to, opening, billed, paid, closing, rows);
    }

    // ---- internals ---------------------------------------------------------------------------

    private SupplierLedgerEntry post(Supplier supplier, String type, BigDecimal amount, LocalDate on,
                                     String referenceType, Long referenceId, String referenceNo,
                                     String description) {
        BigDecimal signed = amount.setScale(2, RoundingMode.HALF_UP);
        LocalDate entryDate = on != null ? on : LocalDate.now();

        SupplierLedgerEntry entry = new SupplierLedgerEntry();
        entry.setSupplier(supplier);
        entry.setEntryType(type);
        entry.setEntryDate(entryDate);
        entry.setAmount(signed);
        entry.setRunningBalance(supplier.getCurrentBalance().add(signed));
        entry.setReferenceType(referenceType);
        entry.setReferenceId(referenceId);
        entry.setReferenceNo(truncate(referenceNo, 120));
        entry.setDescription(truncate(description, 500));
        entry.setPostedBy(CurrentUser.username());
        SupplierLedgerEntry saved = entryRepository.saveAndFlush(entry);

        // Recompute chronological running balances whenever entries are posted so backdated
        // bills or backdated payments never corrupt the running balance column or closing due.
        BigDecimal running = BigDecimal.ZERO;
        List<SupplierLedgerEntry> ordered =
                entryRepository.findBySupplierIdOrderByEntryDateAscIdAsc(supplier.getId());
        for (SupplierLedgerEntry row : ordered) {
            running = running.add(row.getAmount());
            if (row.getRunningBalance() == null || row.getRunningBalance().compareTo(running) != 0) {
                row.setRunningBalance(running);
            }
        }
        supplier.setCurrentBalance(running);
        return saved;
    }

    private Supplier require(Long supplierId) {
        return TenantGuard.owned(supplierRepository.findById(supplierId), Supplier::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Supplier", supplierId));
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }
}
