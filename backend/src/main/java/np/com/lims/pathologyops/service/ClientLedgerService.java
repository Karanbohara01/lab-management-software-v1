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
    private static final int MONEY_SCALE = 2;
    private static final String CHARGE = "CHARGE";
    private static final String PAYMENT = "PAYMENT";
    private static final String CREDIT_NOTE = "CREDIT_NOTE";
    private static final String REFUND = "REFUND";
    private static final String OPENING = "OPENING";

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

    /** One outstanding invoice, with how late it is. */
    public record OutstandingInvoice(
            Long invoiceId,
            String invoiceNumber,
            LocalDate issuedOn,
            LocalDate dueDate,
            BigDecimal total,
            BigDecimal balance,
            int daysOverdue
    ) {
    }

    /**
     * What a client owes, split by how overdue it is.
     *
     * <p>{@code notYetDue} plus the four buckets account for every outstanding <i>invoice</i>.
     * {@code unInvoiced} is the rest of their ledger balance — legacy transfer charges that never
     * produced an invoice, and any advance they are holding (negative). The two together always
     * reconcile to the account balance, which is the point: an ageing report whose total disagrees
     * with the balance it claims to explain is worse than none.
     */
    public record Ageing(
            Long clientId,
            String clientCode,
            String clientName,
            int creditDays,
            BigDecimal balance,
            BigDecimal notYetDue,
            BigDecimal overdue1to30,
            BigDecimal overdue31to60,
            BigDecimal overdue61to90,
            BigDecimal overdue90plus,
            BigDecimal unInvoiced,
            BigDecimal creditLimit,
            boolean overLimit,
            List<OutstandingInvoice> invoices
    ) {
        public BigDecimal totalOverdue() {
            return overdue1to30.add(overdue31to60).add(overdue61to90).add(overdue90plus);
        }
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
        BigDecimal amount = zeroIfNull(invoice.payableAmount());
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
        BigDecimal b2bDiscount = zeroIfNull(invoice.getB2bDiscountAmount()).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        BigDecimal billedContract = zeroIfNull(invoice.getTotalAmount()).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        String discountNote = b2bDiscount.signum() > 0
                ? " (Billed NPR " + billedContract + " − B2B Disc NPR " + b2bDiscount + ")"
                : "";

        entry.setReferenceNo(invoice.getInvoiceNumber());
        entry.setDescription(truncate("Invoice " + invoice.getInvoiceNumber()
                + (invoice.getPatient() != null ? " — " + invoice.getPatient().getFullName() : "")
                + discountNote));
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
     * Records a direct counter payment collected against a client-billed invoice (via
     * {@code InvoiceService.recordPayment}) so the client's subsidiary ledger and balance stay in
     * exact lockstep with General Ledger 1100 Accounts Receivable. Deliberately posts no journal of
     * its own because {@code InvoiceService.recordPayment} already booked Dr Cash/Bank / Cr 1100 AR.
     */
    @Transactional
    public void recordInvoicePayment(Invoice invoice, BigDecimal amount, PaymentMethod method,
                                     String reference, String note) {
        if (invoice == null || !invoice.isClientBilled() || invoice.getId() == null) {
            return;
        }
        BigDecimal paid = zeroIfNull(amount).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        if (paid.signum() <= 0) {
            return;
        }
        LabB2bPartner client = requireClient(invoice.getBillToPartnerId());
        BigDecimal newBalance = zeroIfNull(client.getCurrentBalance()).subtract(paid)
                .setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        client.setCurrentBalance(newBalance);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(client);
        entry.setEntryType(PAYMENT);
        entry.setEntryDate(LocalDate.now());
        entry.setAmount(paid);
        entry.setRunningBalance(newBalance);
        entry.setInvoiceId(invoice.getId());
        entry.setPaymentMethod(method != null ? method.name() : "CASH");
        entry.setReferenceNo(StringUtils.hasText(reference) ? reference.trim() : invoice.getInvoiceNumber());
        entry.setDescription(truncate("Payment on invoice " + invoice.getInvoiceNumber()
                + (StringUtils.hasText(note) ? " — " + note.trim() : "")));
        entry.setPostedBy(actor());
        ledgerEntryRepository.save(entry);

        auditService.record(MODULE, "B2B_INVOICE_PAYMENT", "LabB2bPartner", client.getId(),
                "Direct payment of NPR " + paid + " on invoice " + invoice.getInvoiceNumber()
                        + " for " + client.getCode() + " (Balance: NPR " + newBalance + ")", null, null);
    }

    /**
     * Records an approved cash/bank refund disbursed back to a client on a client-billed invoice.
     * Because the cash left the lab while the invoice itself remains ISSUED (until cancelled), this
     * restores the receivable on the client's account (+amount), mirroring both
     * {@code Invoice.applyApprovedRefund} (+balance) and {@code AccountingBridgeService.onRefundApproved}
     * (Dr 1100 AR / Cr Cash). If the invoice is subsequently cancelled, {@link #reverseInvoiceCharge}
     * posts the CREDIT_NOTE (-payable) so both GL and sub-ledger net cleanly to 0.00.
     */
    @Transactional
    public void recordInvoiceRefund(Invoice invoice, BigDecimal amount, String reason) {
        if (invoice == null || !invoice.isClientBilled() || invoice.getId() == null) {
            return;
        }
        BigDecimal refunded = zeroIfNull(amount).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        if (refunded.signum() <= 0) {
            return;
        }
        LabB2bPartner client = requireClient(invoice.getBillToPartnerId());
        BigDecimal newBalance = zeroIfNull(client.getCurrentBalance()).add(refunded)
                .setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        client.setCurrentBalance(newBalance);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(client);
        entry.setEntryType(REFUND);
        entry.setEntryDate(LocalDate.now());
        entry.setAmount(refunded);
        entry.setRunningBalance(newBalance);
        entry.setInvoiceId(invoice.getId());
        entry.setReferenceNo(invoice.getInvoiceNumber());
        entry.setDescription(truncate("Cash refund disbursed on invoice " + invoice.getInvoiceNumber()
                + (StringUtils.hasText(reason) ? " — " + reason.trim() : "")));
        entry.setPostedBy(actor());
        ledgerEntryRepository.save(entry);

        auditService.record(MODULE, "B2B_INVOICE_REFUND", "LabB2bPartner", client.getId(),
                "Refund of NPR " + refunded + " disbursed on invoice " + invoice.getInvoiceNumber()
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

    /** One client's receivables, aged. */
    @Transactional(readOnly = true)
    public Ageing ageingFor(Long clientId) {
        return ageingFor(requireClient(clientId), LocalDate.now());
    }

    /**
     * Every client with something outstanding, worst overdue first — the "who owes us money" list.
     * Clients who are square are left out, so the report is a worklist rather than a directory.
     */
    @Transactional(readOnly = true)
    public List<Ageing> ageingForAllClients() {
        LocalDate today = LocalDate.now();
        List<Ageing> rows = new ArrayList<>();
        for (LabB2bPartner client : partnerRepository.findAllByOrderByNameAsc()) {
            Ageing ageing = ageingFor(client, today);
            if (ageing.balance().signum() != 0 || !ageing.invoices().isEmpty()) {
                rows.add(ageing);
            }
        }
        rows.sort(java.util.Comparator
                .comparing((Ageing a) -> a.overdue90plus().add(a.overdue61to90()))
                .thenComparing(Ageing::totalOverdue)
                .thenComparing(Ageing::balance)
                .reversed());
        return rows;
    }

    private Ageing ageingFor(LabB2bPartner client, LocalDate today) {
        BigDecimal notYetDue = BigDecimal.ZERO;
        BigDecimal b1 = BigDecimal.ZERO;
        BigDecimal b2 = BigDecimal.ZERO;
        BigDecimal b3 = BigDecimal.ZERO;
        BigDecimal b4 = BigDecimal.ZERO;
        BigDecimal invoiced = BigDecimal.ZERO;
        List<OutstandingInvoice> invoices = new ArrayList<>();

        for (Invoice invoice : invoiceRepository.findOutstandingForClient(client.getId())) {
            BigDecimal due = invoice.balance();
            if (due.signum() <= 0) {
                continue;
            }
            invoiced = invoiced.add(due);
            LocalDate dueDate = invoice.getDueDate();
            // An invoice issued before credit terms existed has no due date; treat it as due on
            // issue rather than never due, so historic debt still ages instead of hiding.
            LocalDate effectiveDue = dueDate != null ? dueDate : issuedOn(invoice);
            long overdueDays = overdueDaysFor(effectiveDue, today);
            switch (bucketFor(overdueDays)) {
                case 0 -> notYetDue = notYetDue.add(due);
                case 1 -> b1 = b1.add(due);
                case 2 -> b2 = b2.add(due);
                case 3 -> b3 = b3.add(due);
                default -> b4 = b4.add(due);
            }
            invoices.add(new OutstandingInvoice(invoice.getId(), invoice.getInvoiceNumber(),
                    issuedOn(invoice), dueDate, invoice.payableAmount(), due,
                    (int) Math.max(0, overdueDays)));
        }

        BigDecimal balance = zeroIfNull(client.getCurrentBalance());
        BigDecimal limit = zeroIfNull(client.getCreditLimit());
        invoices.sort(java.util.Comparator.comparingInt(OutstandingInvoice::daysOverdue).reversed());
        return new Ageing(
                client.getId(), client.getCode(), client.getName(), client.getCreditDays(),
                scale(balance), scale(notYetDue), scale(b1), scale(b2), scale(b3), scale(b4),
                // Whatever the balance is not explained by open invoices.
                balance.subtract(invoiced).setScale(MONEY_SCALE, RoundingMode.HALF_UP),
                scale(limit),
                client.isEnforceCreditLimit() && limit.signum() > 0 && balance.compareTo(limit) > 0,
                invoices);
    }

    /**
     * How many days past due, floored at zero. A null due date (an invoice issued before credit
     * terms existed, and never backfilled) is treated as not overdue by the caller, which supplies
     * the issue date as a fallback.
     */
    static long overdueDaysFor(LocalDate effectiveDue, LocalDate today) {
        if (effectiveDue == null || today == null) {
            return 0;
        }
        return Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(effectiveDue, today));
    }

    /**
     * Which ageing bucket a number of overdue days falls in: 0 not yet due, then 1-30, 31-60,
     * 61-90, 90+. Due today is not yet overdue — it becomes so tomorrow.
     */
    static int bucketFor(long overdueDays) {
        if (overdueDays <= 0) return 0;
        if (overdueDays <= 30) return 1;
        if (overdueDays <= 60) return 2;
        if (overdueDays <= 90) return 3;
        return 4;
    }

    private static LocalDate issuedOn(Invoice invoice) {
        return invoice.getIssuedAt() == null ? null
                : LocalDate.ofInstant(invoice.getIssuedAt(), java.time.ZoneId.of("Asia/Kathmandu"));
    }

    private static BigDecimal scale(BigDecimal value) {
        return zeroIfNull(value).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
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

    /**
     * Records what a client already owed when the lab moved onto this system.
     *
     * <p>Labs do not start trading on the day they buy software. One client put it plainly: "yo ta
     * new software ho hamro tar hami ta pahila dekhi nai chalai raheko sanstha ho" — the software is
     * new, the business is not, so a partner account opens with money already outstanding.
     *
     * <p>Posted Dr 1100 Accounts Receivable / Cr 3090 Opening Balance Equity, NOT as revenue. The
     * money was earned under the lab's previous books; booking it as this year's income would
     * overstate the P&amp;L and, because lab revenue is VAT-rated, overstate the VAT return too. The
     * only route the UI offered before this was a positive adjustment, which did exactly that.
     *
     * <p>Refused once the account has any history, so it can only ever be the first row. A balance
     * brought forward is a statement about a single moment; letting it be added later would leave
     * the running balance on every earlier row wrong.
     */
    @Transactional
    public void recordOpeningBalance(LabB2bPartner client, BigDecimal amount, LocalDate asOf, String note) {
        if (amount == null || amount.signum() <= 0) {
            return;
        }
        if (ledgerEntryRepository.countByPartnerId(client.getId()) > 0) {
            throw ApiException.conflict(
                    "An opening balance can only be set before the first transaction on "
                            + client.getName() + ". Record an adjustment instead, so the trail stays visible.");
        }
        BigDecimal opening = amount.setScale(2, java.math.RoundingMode.HALF_UP);
        client.setCurrentBalance(opening);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(client);
        entry.setEntryType(OPENING);
        entry.setEntryDate(asOf != null ? asOf : LocalDate.now());
        entry.setAmount(opening);
        entry.setRunningBalance(opening);
        entry.setDescription(truncate(StringUtils.hasText(note)
                ? note.trim() : "Balance brought forward from previous records"));
        entry.setPostedBy(actor());
        ledgerEntryRepository.save(entry);

        if (accountingBridgeService != null) {
            accountingBridgeService.onB2bOpeningBalance(client.getId(), client.getName(), opening,
                    entry.getEntryDate());
        }
    }
}
