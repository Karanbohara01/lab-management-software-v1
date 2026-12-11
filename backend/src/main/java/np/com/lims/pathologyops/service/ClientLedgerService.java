package np.com.lims.pathologyops.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.pathologyops.entity.LabB2bLedgerEntry;
import np.com.lims.pathologyops.entity.LabB2bPartner;
import np.com.lims.pathologyops.repository.LabB2bLedgerEntryRepository;
import np.com.lims.pathologyops.repository.LabB2bPartnerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * The receivable side of client billing: an invoice billed to a client becomes a charge on that
 * client's account, and a settlement from the client clears their oldest invoices first.
 *
 * <p><b>One posting per rupee.</b> {@code AccountingBridgeService.onInvoiceIssued} already books
 * Dr AR / Cr Revenue for every invoice, and {@code onB2bChargePosted} books the identical pair for
 * a transfer-derived charge. So the entries written here are a <i>subsidiary</i> ledger — they move
 * the client's statement balance and deliberately post no journal of their own. Settlement is the
 * mirror image: money allocated to invoices is booked by {@code onPaymentReceived} per invoice, and
 * only the remainder (settling legacy transfer charges, or sitting as an advance) goes through
 * {@code onB2bPaymentReceived}. Getting this wrong double-counts revenue or cash.
 */
@Service
public class ClientLedgerService {

    private static final String MODULE = "PATHOLOGY_OPS";
    private static final String CHARGE = "CHARGE";
    private static final String PAYMENT = "PAYMENT";
    private static final String CREDIT_NOTE = "CREDIT_NOTE";

    private final LabB2bPartnerRepository partnerRepository;
    private final LabB2bLedgerEntryRepository ledgerEntryRepository;
    private final InvoiceRepository invoiceRepository;
    private final AccountingBridgeService accountingBridgeService;
    private final AuditService auditService;

    public ClientLedgerService(LabB2bPartnerRepository partnerRepository,
                               LabB2bLedgerEntryRepository ledgerEntryRepository,
                               InvoiceRepository invoiceRepository,
                               AccountingBridgeService accountingBridgeService,
                               AuditService auditService) {
        this.partnerRepository = partnerRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.invoiceRepository = invoiceRepository;
        this.accountingBridgeService = accountingBridgeService;
        this.auditService = auditService;
    }

    /** What one settlement did, so the caller can report it back and audit it. */
    public record Settlement(
            Long ledgerEntryId,
            BigDecimal amount,
            BigDecimal allocatedToInvoices,
            BigDecimal unallocated,
            List<String> paidInvoiceNumbers,
            BigDecimal newBalance
    ) {
    }

    /**
     * Refuses an invoice that would put the client past their credit limit.
     *
     * <p>Only when the client has {@code enforceCreditLimit} set, so a lab that tracks balances
     * without policing them is unaffected. Checked against the ledger balance plus this charge.
     */
    @Transactional(readOnly = true)
    public void assertWithinCreditLimit(LabB2bPartner client, BigDecimal additionalCharge) {
        if (client == null || !client.isEnforceCreditLimit()) {
            return;
        }
        BigDecimal limit = zeroIfNull(client.getCreditLimit());
        if (limit.signum() <= 0) {
            return;
        }
        BigDecimal projected = zeroIfNull(client.getCurrentBalance()).add(zeroIfNull(additionalCharge));
        if (projected.compareTo(limit) > 0) {
            throw ApiException.conflict(
                    "This would put " + client.getName() + " at NPR " + projected.setScale(2, RoundingMode.HALF_UP)
                            + ", past their NPR " + limit.setScale(2, RoundingMode.HALF_UP)
                            + " credit limit. Take a settlement or raise the limit before billing more.");
        }
    }

    /**
     * Charges an issued, client-billed invoice to its client's account. Idempotent per invoice, so
     * a retried issue cannot bill the same client twice.
     */
    @Transactional
    public void chargeInvoice(Invoice invoice) {
        if (invoice == null || !invoice.isClientBilled() || invoice.getId() == null) {
            return;
        }
        BigDecimal amount = zeroIfNull(invoice.getTotalAmount());
        if (amount.signum() <= 0) {
            return;
        }
        if (ledgerEntryRepository.existsByInvoiceIdAndEntryType(invoice.getId(), CHARGE)) {
            return;
        }
        LabB2bPartner client = requireClient(invoice.getBillToPartnerId());

        BigDecimal newBalance = zeroIfNull(client.getCurrentBalance()).add(amount)
                .setScale(2, RoundingMode.HALF_UP);
        client.setCurrentBalance(newBalance);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(client);
        entry.setEntryType(CHARGE);
        entry.setEntryDate(LocalDate.now());
        entry.setAmount(amount);
        entry.setRunningBalance(newBalance);
        entry.setInvoiceId(invoice.getId());
        entry.setReferenceNo(invoice.getInvoiceNumber());
        entry.setDescription(truncate("Invoice " + invoice.getInvoiceNumber()
                + (invoice.getPatient() != null ? " — " + invoice.getPatient().getFullName() : "")));
        entry.setPostedBy(actor());
        ledgerEntryRepository.save(entry);

        // Deliberately no accountingBridgeService call: onInvoiceIssued already booked
        // Dr AR / Cr Revenue for this very invoice.
        auditService.record(MODULE, "B2B_INVOICE_CHARGED", "LabB2bPartner", client.getId(),
                "Invoice " + invoice.getInvoiceNumber() + " billed to " + client.getCode()
                        + " for NPR " + amount + " (Balance: NPR " + newBalance + ")", null, null);
    }

    /**
     * Takes a client-billed amount back off their account — a cancelled invoice, or an approved
     * refund on one.
     *
     * <p>Without this a cancelled invoice would stay on the client's statement and they would keep
     * being asked for money the lab no longer claims. Posts no journal of its own for the same
     * reason {@link #chargeInvoice} does not: {@code onInvoiceCancelled} / {@code onRefundApproved}
     * have already reversed the books.
     *
     * @param amount how much to take off; null or non-positive is ignored
     */
    @Transactional
    public void reverseInvoiceCharge(Invoice invoice, BigDecimal amount, String reason) {
        if (invoice == null || !invoice.isClientBilled() || invoice.getId() == null) {
            return;
        }
        BigDecimal reversal = zeroIfNull(amount);
        if (reversal.signum() <= 0) {
            return;
        }
        // Nothing was ever charged for an invoice that never reached issue, so there is nothing
        // to give back.
        if (!ledgerEntryRepository.existsByInvoiceIdAndEntryType(invoice.getId(), CHARGE)) {
            return;
        }
        LabB2bPartner client = requireClient(invoice.getBillToPartnerId());

        BigDecimal newBalance = zeroIfNull(client.getCurrentBalance()).subtract(reversal)
                .setScale(2, RoundingMode.HALF_UP);
        client.setCurrentBalance(newBalance);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(client);
        entry.setEntryType(CREDIT_NOTE);
        entry.setEntryDate(LocalDate.now());
        entry.setAmount(reversal);
        entry.setRunningBalance(newBalance);
        entry.setInvoiceId(invoice.getId());
        entry.setReferenceNo(invoice.getInvoiceNumber());
        entry.setDescription(truncate("Reversal of invoice " + invoice.getInvoiceNumber()
                + (StringUtils.hasText(reason) ? " — " + reason.trim() : "")));
        entry.setPostedBy(actor());
        ledgerEntryRepository.save(entry);

        auditService.record(MODULE, "B2B_INVOICE_REVERSED", "LabB2bPartner", client.getId(),
                "Reversed NPR " + reversal + " of invoice " + invoice.getInvoiceNumber()
                        + " for " + client.getCode() + " (Balance: NPR " + newBalance + ")", null, null);
    }

    /**
     * Applies a settlement from a client: oldest invoices first, then any remainder against the
     * rest of their balance (legacy transfer charges, or held as an advance if they overpay).
     */
    @Transactional
    public Settlement settle(Long clientId, BigDecimal amount, String paymentMethod, String referenceNo,
                             LocalDate entryDate, String description) {
        LabB2bPartner client = requireClient(clientId);
        if (amount == null || amount.signum() <= 0) {
            throw ApiException.conflict("Settlement amount must be greater than zero");
        }
        BigDecimal total = amount.setScale(2, RoundingMode.HALF_UP);
        String method = StringUtils.hasText(paymentMethod) ? paymentMethod.trim().toUpperCase() : "BANK_TRANSFER";
        String reference = StringUtils.hasText(referenceNo) ? referenceNo.trim() : null;

        BigDecimal remaining = total;
        BigDecimal allocated = BigDecimal.ZERO;
        List<String> paid = new ArrayList<>();
        PaymentMethod invoiceMethod = toInvoicePaymentMethod(method);

        for (Invoice invoice : invoiceRepository.findOutstandingForClient(client.getId())) {
            if (remaining.signum() <= 0) {
                break;
            }
            BigDecimal due = invoice.balance();
            if (due.signum() <= 0) {
                continue;
            }
            BigDecimal applied = due.min(remaining);
            invoice.recordPayment(applied, invoiceMethod, reference,
                    "B2B settlement from " + client.getName(), actor());
            // Books Dr Cash/Bank / Cr AR for exactly this slice.
            accountingBridgeService.onPaymentReceived(invoice, applied, invoiceMethod);
            remaining = remaining.subtract(applied);
            allocated = allocated.add(applied);
            paid.add(invoice.getInvoiceNumber());
        }

        BigDecimal newBalance = zeroIfNull(client.getCurrentBalance()).subtract(total)
                .setScale(2, RoundingMode.HALF_UP);
        client.setCurrentBalance(newBalance);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(client);
        entry.setEntryType(PAYMENT);
        entry.setEntryDate(entryDate != null ? entryDate : LocalDate.now());
        entry.setAmount(total);
        entry.setRunningBalance(newBalance);
        entry.setPaymentMethod(method);
        entry.setReferenceNo(reference);
        entry.setDescription(truncate(StringUtils.hasText(description)
                ? description.trim()
                : settlementDescription(method, paid, remaining)));
        entry.setPostedBy(actor());
        LabB2bLedgerEntry savedEntry = ledgerEntryRepository.save(entry);

        // Only the part that did NOT land on an invoice still needs booking — the invoice
        // allocations above already posted their own cash/AR journals.
        if (remaining.signum() > 0) {
            accountingBridgeService.onB2bPaymentReceived(client.getId(), client.getCode(), client.getName(),
                    savedEntry.getId(), remaining, method, reference);
        }

        auditService.record(MODULE, "B2B_SETTLEMENT", "LabB2bPartner", client.getId(),
                "Settlement of NPR " + total + " from " + client.getCode() + " — NPR " + allocated
                        + " applied to " + paid.size() + " invoice(s), NPR " + remaining
                        + " to account (Balance: NPR " + newBalance + ")", null, null);

        return new Settlement(savedEntry.getId(), total, allocated, remaining, paid, newBalance);
    }

    private LabB2bPartner requireClient(Long clientId) {
        return TenantGuard.owned(partnerRepository.findById(clientId), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Client", clientId));
    }

    private static String settlementDescription(String method, List<String> paid, BigDecimal unallocated) {
        if (paid.isEmpty()) {
            return "B2B settlement received via " + method;
        }
        String base = "B2B settlement via " + method + " — cleared " + String.join(", ", paid);
        return unallocated.signum() > 0 ? base + " (NPR " + unallocated + " on account)" : base;
    }

    /**
     * The ledger records a free-text method (it accepts things the patient-facing enum does not);
     * anything it cannot map is booked as a bank transfer, which is how a client almost always
     * settles.
     */
    private static PaymentMethod toInvoicePaymentMethod(String method) {
        try {
            return PaymentMethod.valueOf(method);
        } catch (IllegalArgumentException ignored) {
            return PaymentMethod.BANK_TRANSFER;
        }
    }

    private static String actor() {
        String username = CurrentUser.username();
        return StringUtils.hasText(username) ? username : "system";
    }

    private static BigDecimal zeroIfNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private static String truncate(String value) {
        return value.length() > 300 ? value.substring(0, 297) + "..." : value;
    }
}
