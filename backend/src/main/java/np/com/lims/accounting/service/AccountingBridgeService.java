package np.com.lims.accounting.service;

import np.com.lims.accounting.dto.AccountingDtos.JournalCreateRequest;
import np.com.lims.accounting.dto.AccountingDtos.JournalLineRequest;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.accounting.repository.AccountingBridgeFailureRepository;
import np.com.lims.accounting.repository.JournalEntryRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.Refund;
import np.com.lims.commission.entity.CommissionEntry;
import np.com.lims.commission.entity.CommissionPayout;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.pharmacy.entity.PharmacyPurchase;
import np.com.lims.pharmacy.entity.PharmacySale;
import np.com.lims.pharmacy.entity.PharmacySaleReturn;
import np.com.lims.pharmacy.entity.PharmacySupplierReturn;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Automatically posts balanced double-entry journal vouchers when clinical/billing/operational
 * transactions occur (invoices, payments, refunds, cancellations, commissions, pharmacy GRNs,
 * HR payroll, and B2B partner settlements). Any failure is recorded visibly in
 * {@code acc_bridge_failure} so accounting staff are alerted and entries are never silently lost.
 */
@Service
public class AccountingBridgeService {

    private static final Logger log = LoggerFactory.getLogger(AccountingBridgeService.class);

    private final AccountingService accountingService;
    private final AccountRepository accountRepository;
    private final JournalEntryRepository journalEntryRepository;
    private final AccountingBridgeFailureRepository failureRepository;
    /**
     * Runs the failure write on its own connection.
     *
     * <p>Without it the diagnostic row was saved into the very transaction the exception had
     * already marked rollback-only, so it was discarded along with everything else: the table that
     * exists to say why a posting failed could never record one. A fresh transaction also keeps the
     * record when the caller goes on to roll back, which is exactly when it is worth having.
     */
    private final TransactionTemplate failureTx;

    public AccountingBridgeService(
            AccountingService accountingService,
            AccountRepository accountRepository,
            JournalEntryRepository journalEntryRepository,
            AccountingBridgeFailureRepository failureRepository,
            PlatformTransactionManager transactionManager) {
        this.accountingService = accountingService;
        this.accountRepository = accountRepository;
        this.journalEntryRepository = journalEntryRepository;
        this.failureRepository = failureRepository;
        this.failureTx = new TransactionTemplate(transactionManager);
        this.failureTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Transactional
    public void onInvoiceIssued(Invoice invoice) {
        try {
            if (invoice == null || invoice.getId() == null || invoice.getTotalAmount() == null
                    || invoice.getTotalAmount().signum() <= 0) {
                return;
            }
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "INVOICE", invoice.getId(), JournalStatus.POSTED).isPresent()) {
                return;
            }
            Optional<Account> ar = accountRepository.findByCode("1100");
            Optional<Account> rev = accountRepository.findByCode(revenueCodeForModule(invoice.getSourceModule()));
            if (ar.isEmpty() || rev.isEmpty()) return;

            BigDecimal total = invoice.payableAmount();
            if (total == null || total.signum() <= 0) return;
            BigDecimal tax = invoice.getTaxAmount() != null ? invoice.getTaxAmount() : BigDecimal.ZERO;
            BigDecimal netRev = total.subtract(tax).max(BigDecimal.ZERO);
            String dept = invoice.getSourceModule() != null ? invoice.getSourceModule() : "LAB";

            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(ar.get().getId(), total, BigDecimal.ZERO,
                    "Invoice " + invoice.getInvoiceNumber(), dept));
            if (netRev.signum() > 0) {
                lines.add(new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, netRev,
                        dept + " revenue", dept));
            }
            if (tax.signum() > 0) {
                Optional<Account> vatAcc = accountRepository.findByCode("2100");
                if (vatAcc.isPresent()) {
                    lines.add(new JournalLineRequest(vatAcc.get().getId(), BigDecimal.ZERO, tax,
                            "VAT on " + invoice.getInvoiceNumber(), dept));
                } else if (netRev.signum() > 0) {
                    lines.set(1, new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, total,
                            dept + " revenue", dept));
                }
            }
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.SALES_AUTO,
                    LocalDate.now(),
                    "Invoice issued: " + invoice.getInvoiceNumber() + " (" + dept + ")",
                    "INVOICE",
                    invoice.getId(),
                    true,
                    lines
            ));
        } catch (Exception ex) {
            recordFailure("BILLING", "INVOICE", invoice != null ? invoice.getId() : null,
                    invoice != null ? invoice.getInvoiceNumber() : null,
                    invoice != null ? invoice.getTotalAmount() : null, ex);
        }
    }

    @Transactional
    public void onPaymentReceived(Invoice invoice, BigDecimal amount, PaymentMethod method) {
        try {
            if (invoice == null || amount == null || amount.signum() <= 0) return;
            accountingService.ensureInitialized();
            Optional<Account> ar = accountRepository.findByCode("1100");
            Optional<Account> asset = accountRepository.findByCode(assetCodeForPaymentMethod(method));
            if (ar.isEmpty() || asset.isEmpty()) return;

            String dept = invoice.getSourceModule() != null ? invoice.getSourceModule() : "LAB";
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Payment received for " + invoice.getInvoiceNumber() + " via " + (method != null ? method.name() : "CASH"),
                    "INVOICE_PAYMENT",
                    invoice.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Receipt " + invoice.getInvoiceNumber(), dept),
                            new JournalLineRequest(ar.get().getId(), BigDecimal.ZERO, amount,
                                    "Clear AR " + invoice.getInvoiceNumber(), dept)
                    )
            ));
        } catch (Exception ex) {
            recordFailure("BILLING", "INVOICE_PAYMENT", invoice != null ? invoice.getId() : null,
                    invoice != null ? invoice.getInvoiceNumber() : null, amount, ex);
        }
    }

    /**
     * Posts an approved patient refund to the General Ledger:
     * DR 1100 Accounts Receivable (mirrors Invoice.applyApprovedRefund increasing receivable / clearing overpay)
     * CR 1010/1020/1030 Cash/Bank/Wallet (cash outflow back to patient)
     */
    @Transactional
    public void onRefundApproved(Refund refund) {
        try {
            if (refund == null || refund.getId() == null || refund.getAmount() == null
                    || refund.getAmount().signum() <= 0) {
                return;
            }
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "REFUND", refund.getId(), JournalStatus.POSTED).isPresent()) {
                return;
            }
            Optional<Account> ar = accountRepository.findByCode("1100");
            PaymentMethod method = refundedVia(refund);
            Optional<Account> asset = accountRepository.findByCode(assetCodeForPaymentMethod(method));
            if (ar.isEmpty() || asset.isEmpty()) return;

            Invoice inv = refund.getInvoice();
            String invNo = inv != null ? inv.getInvoiceNumber() : ("REF-" + refund.getId());
            String dept = inv != null && inv.getSourceModule() != null ? inv.getSourceModule() : "LAB";

            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Patient refund approved on " + invNo + " (" + refund.getReason() + ")",
                    "REFUND",
                    refund.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(ar.get().getId(), refund.getAmount(), BigDecimal.ZERO,
                                    "Refund reversal AR " + invNo, dept),
                            new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, refund.getAmount(),
                                    "Refund disbursed via " + method.name(), dept)
                    )
            ));
        } catch (Exception ex) {
            recordFailure("BILLING", "REFUND", refund != null ? refund.getId() : null,
                    refund != null && refund.getInvoice() != null ? refund.getInvoice().getInvoiceNumber() : null,
                    refund != null ? refund.getAmount() : null, ex);
        }
    }

    @Transactional
    public void onInvoiceCancelled(Invoice invoice) {
        try {
            if (invoice == null || invoice.getId() == null) return;
            Optional<JournalEntry> posted = journalEntryRepository
                    .findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                            "INVOICE", invoice.getId(), JournalStatus.POSTED);
            if (posted.isPresent()) {
                accountingService.reverseJournal(posted.get().getId(), "Invoice cancelled: " + invoice.getInvoiceNumber());
            }
        } catch (Exception ex) {
            recordFailure("BILLING", "INVOICE_CANCEL", invoice != null ? invoice.getId() : null,
                    invoice != null ? invoice.getInvoiceNumber() : null,
                    invoice != null ? invoice.getTotalAmount() : null, ex);
        }
    }

    /**
     * Posts referring doctor commission accrual OR reversal/clawback:
     * - Positive (EARNED / MANUAL_BONUS):
     *     DR 5040 Doctor Commission Expense
     *     CR 2200 Doctor Commission Payable
     * - Negative (CLAWBACK / REFUND_ADJUSTMENT / MANUAL_DEDUCTION):
     *     DR 2200 Doctor Commission Payable
     *     CR 5040 Doctor Commission Expense
     */
    /**
     * A supplier's balance brought forward from before the lab moved onto this system.
     *
     * <p>Dr 3090 Opening Balance Equity / Cr 2010 Accounts Payable. The mirror of the client side:
     * money owed under the previous books is not an expense of this year, so it must not touch a
     * purchase or COGS account.
     *
     * <p>Throws rather than swallowing. Every other bridge method records its failure and lets the
     * caller continue, which is right for an automatic posting — a clinical result should not fail
     * because accounting is misconfigured. An opening balance is the opposite: a deliberate
     * accounting act, where a ledger row whose journal entry was rejected leaves the subsidiary
     * ledger and the general ledger disagreeing with nothing on screen to say so.
     */
    @Transactional
    public Long onSupplierOpeningBalance(Long supplierId, String supplierName, BigDecimal amount, LocalDate asOf) {
        if (supplierId == null || amount == null || amount.signum() <= 0) return null;
        accountingService.ensureInitialized();
        var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                "SUPPLIER_OPENING", supplierId, JournalStatus.POSTED);
        if (existing.isPresent()) {
            return existing.get().getId();
        }
        // Resolved by organization rather than through the ambient tenant filter: this is an
        // explicit accounting act that must not depend on open-session-in-view being enabled.
        Long org = np.com.lims.common.tenant.TenantContext.require();
        Account payable = accountRepository.findByOrganizationIdAndCode(org, "2010")
                .orElseThrow(() -> new np.com.lims.common.exception.ApiException(
                        np.com.lims.common.exception.ErrorCode.VALIDATION_FAILED,
                        "Accounts Payable (2010) is not set up, so this balance cannot be posted"));
        Account equity = accountRepository.findByOrganizationIdAndCode(org, "3090")
                .orElseThrow(() -> new np.com.lims.common.exception.ApiException(
                        np.com.lims.common.exception.ErrorCode.VALIDATION_FAILED,
                        "Opening Balance Equity (3090) is not set up, so this balance cannot be posted"));

        var created = accountingService.createSystemJournal(new JournalCreateRequest(
                VoucherType.JOURNAL,
                asOf != null ? asOf : LocalDate.now(),
                "Supplier balance brought forward: " + supplierName,
                "SUPPLIER_OPENING",
                supplierId,
                true,
                List.of(
                        new JournalLineRequest(equity.getId(), amount, BigDecimal.ZERO,
                                "Opening balance equity: " + supplierName, "LAB"),
                        new JournalLineRequest(payable.getId(), BigDecimal.ZERO, amount,
                                "Payable brought forward: " + supplierName, "LAB")
                )
        ));
        return created.id();
    }

    /**
     * A B2B client's balance brought forward from before the lab moved onto this system.
     *
     * <p>Dr 1100 Accounts Receivable / Cr 3090 Opening Balance Equity. Deliberately NOT revenue:
     * the money was earned under the previous books, and booking it as this year's income would
     * overstate both the P&amp;L and — because lab revenue is VAT-rated — the VAT return. Dated to
     * the balance's own as-of date so it lands in the period it belongs to.
     *
     * <p>Throws rather than swallowing, unlike the automatic postings around it. A date landing in
     * a closed fiscal year is rejected by {@code createSystemJournal}, and recording that quietly
     * left a client showing money owed with nothing behind it in the accounts — visible only in a
     * failure table nobody reads. Failing the whole operation keeps the two ledgers honest.
     */
    @Transactional
    public Long onB2bOpeningBalance(Long partnerId, String partnerName, BigDecimal amount, LocalDate asOf) {
            if (partnerId == null || amount == null || amount.signum() <= 0) return null;
            accountingService.ensureInitialized();
            var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "B2B_OPENING", partnerId, JournalStatus.POSTED);
            if (existing.isPresent()) {
                return existing.get().getId();
            }
            Optional<Account> ar = accountRepository.findByCode("1100");
            if (ar.isEmpty()) {
                throw new np.com.lims.common.exception.ApiException(
                        np.com.lims.common.exception.ErrorCode.VALIDATION_FAILED,
                        "Accounts Receivable (1100) is not set up, so this balance cannot be posted");
            }
            Account equity = accountingService.ensureSystemAccount("3090", "Opening Balance Equity",
                    AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT,
                    "Counterparty for balances carried in when the lab moved onto this system");

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    asOf != null ? asOf : LocalDate.now(),
                    "Client balance brought forward: " + partnerName,
                    "B2B_OPENING",
                    partnerId,
                    true,
                    List.of(
                            new JournalLineRequest(ar.get().getId(), amount, BigDecimal.ZERO,
                                    "Receivable brought forward: " + partnerName, "LAB"),
                            new JournalLineRequest(equity.getId(), BigDecimal.ZERO, amount,
                                    "Opening balance equity: " + partnerName, "LAB")
                    )
            ));
            return created.id();
    }

    @Transactional
    public Long onCommissionEarned(CommissionEntry entry, String doctorName) {
        try {
            if (entry == null || entry.getId() == null || entry.getCommissionAmount() == null
                    || entry.getCommissionAmount().signum() == 0) {
                return null;
            }
            accountingService.ensureInitialized();
            boolean isReversal = entry.getCommissionAmount().signum() < 0;
            String refType = isReversal ? "COMMISSION_REV" : "COMMISSION_EARN";
            var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    refType, entry.getId(), JournalStatus.POSTED);
            if (existing.isPresent()) {
                return existing.get().getId();
            }
            // A balance carried in from before go-live is not this year's expense. Charging it to
            // 5040 would overstate the year's commission cost for a liability incurred under the
            // lab's previous books; opening-balance equity is the counterparty for that.
            boolean carriedIn = entry.getEntryType() == np.com.lims.commission.entity.CommissionEntryType.OPENING_BALANCE;
            Optional<Account> exp = carriedIn
                    ? Optional.of(accountingService.ensureSystemAccount("3090", "Opening Balance Equity",
                            AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT,
                            "Counterparty for balances carried in when the lab moved onto this system"))
                    : accountRepository.findByCode("5040");
            Optional<Account> payable = accountRepository.findByCode("2200");
            if (exp.isEmpty() || payable.isEmpty()) return null;

            BigDecimal absAmount = entry.getCommissionAmount().abs();
            String docRef = entry.getInvoiceNumber() != null ? entry.getInvoiceNumber()
                    : (entry.getReference() != null ? entry.getReference() : entry.getEntryType().name());
            String narration = isReversal
                    ? "Doctor commission reversal (" + entry.getEntryType() + "): " + doctorName + " — " + docRef
                    : carriedIn
                            ? "Doctor commission brought forward: " + doctorName + " — " + docRef
                            : "Doctor commission accrued (" + entry.getEntryType() + "): " + doctorName + " — " + docRef;

            List<JournalLineRequest> lines = isReversal
                    ? List.of(
                            new JournalLineRequest(payable.get().getId(), absAmount, BigDecimal.ZERO,
                                    "Commission clawback/reversal: " + doctorName + " (" + docRef + ")", "LAB"),
                            new JournalLineRequest(exp.get().getId(), BigDecimal.ZERO, absAmount,
                                    "Reverse referral commission expense (" + doctorName + ")", "LAB")
                    )
                    : List.of(
                            new JournalLineRequest(exp.get().getId(), absAmount, BigDecimal.ZERO,
                                    carriedIn
                                            ? "Commission owed before go-live (" + doctorName + ")"
                                            : "Referral commission (" + doctorName + ") " + docRef, "LAB"),
                            new JournalLineRequest(payable.get().getId(), BigDecimal.ZERO, absAmount,
                                    "Payable to " + doctorName, "LAB")
                    );

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    isReversal || carriedIn ? VoucherType.JOURNAL : VoucherType.EXPENSE_AUTO,
                    carriedIn && entry.getEarnedAt() != null
                            ? LocalDate.ofInstant(entry.getEarnedAt(), java.time.ZoneOffset.UTC)
                            : LocalDate.now(),
                    narration,
                    refType,
                    entry.getId(),
                    true,
                    lines
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("COMMISSION", "COMMISSION_EARN", entry != null ? entry.getId() : null,
                    entry != null ? entry.getInvoiceNumber() : null,
                    entry != null ? entry.getCommissionAmount() : null, ex);
            return null;
        }
    }

    /**
     * Posts doctor commission settlement payout with Nepal IRD Section 88 TDS withholding:
     * DR 2200 Doctor Commission Payable (gross amount)
     * CR 2110 TDS Payable (tdsAmount, if > 0)
     * CR Selected Bank / Cash / Wallet Account (netPaidAmount, if > 0)
     */
    @Transactional
    public Long onCommissionPaid(CommissionPayout payout, String doctorName) {
        try {
            if (payout == null || payout.getId() == null || payout.getAmount() == null
                    || payout.getAmount().signum() <= 0) {
                return null;
            }
            accountingService.ensureInitialized();
            var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "COMMISSION_PAY", payout.getId(), JournalStatus.POSTED);
            if (existing.isPresent()) {
                return existing.get().getId();
            }
            Optional<Account> payable = accountRepository.findByCode("2200");
            Optional<Account> asset = payout.getPaymentAccountId() != null
                    ? TenantGuard.owned(accountRepository.findById(payout.getPaymentAccountId()), Account::getOrganizationId)
                    : accountRepository.findByCode(assetCodeForPaymentMethod(payout.getMethod()));
            if (asset.isEmpty()) {
                asset = accountRepository.findByCode(assetCodeForPaymentMethod(payout.getMethod()));
            }
            if (payable.isEmpty() || asset.isEmpty()) return null;

            BigDecimal gross = payout.getAmount();
            BigDecimal tds = payout.getTdsAmount() != null ? payout.getTdsAmount() : BigDecimal.ZERO;
            BigDecimal netPaid = (payout.getNetPaidAmount() != null && payout.getNetPaidAmount().signum() > 0)
                    ? payout.getNetPaidAmount()
                    : gross.subtract(tds);

            String voucherLabel = payout.getVoucherNumber() != null ? " [" + payout.getVoucherNumber() + "]" : "";
            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(payable.get().getId(), gross, BigDecimal.ZERO,
                    "Clear commission payable: " + doctorName + voucherLabel, "LAB"));

            if (tds.signum() > 0) {
                Account tdsPayable = accountingService.ensureSystemAccount(
                        "2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT,
                        "Tax Deducted at Source (IRD Section 88 / Payroll / Commission TDS) payable");
                lines.add(new JournalLineRequest(tdsPayable.getId(), BigDecimal.ZERO, tds,
                        "Commission TDS withheld (" + payout.getTdsRate() + "%): " + doctorName + voucherLabel, "LAB"));
            }

            if (netPaid.signum() > 0) {
                lines.add(new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, netPaid,
                        "Net commission payout via " + asset.get().getName() + " (" + payout.getMethod() + ")" + voucherLabel, "LAB"));
            }

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Doctor commission paid to " + doctorName + voucherLabel + " via " + payout.getMethod()
                            + (tds.signum() > 0 ? " (TDS " + payout.getTdsRate() + "%)" : ""),
                    "COMMISSION_PAY",
                    payout.getId(),
                    true,
                    lines
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("COMMISSION", "COMMISSION_PAY", payout != null ? payout.getId() : null,
                    doctorName, payout != null ? payout.getAmount() : null, ex);
            return null;
        }
    }

    /**
     * Posts a received Pharmacy Goods Receipt Note (GRN):
     * DR 1200 Pharmacy & Lab Inventory (netTotal - vatAmount)
     * DR 1150 VAT Input Credit / Receivable (vatAmount, if > 0)
     * CR 2010 Accounts Payable (Suppliers) (netTotal)
     */
    @Transactional
    public void onPharmacyPurchaseReceived(PharmacyPurchase purchase) {
        try {
            if (purchase == null || purchase.getId() == null || purchase.getNetTotal() == null
                    || purchase.getNetTotal().signum() <= 0) {
                return;
            }
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "PHARMACY_GRN", purchase.getId(), JournalStatus.POSTED).isPresent()) {
                return;
            }
            Optional<Account> inv = accountRepository.findByCode("1200");
            Optional<Account> ap = accountRepository.findByCode("2010");
            if (inv.isEmpty() || ap.isEmpty()) return;

            BigDecimal netTotal = purchase.getNetTotal();
            BigDecimal vat = purchase.getVatAmount() != null ? purchase.getVatAmount() : BigDecimal.ZERO;
            BigDecimal stockCost = netTotal.subtract(vat);
            String supplier = purchase.getWholesaler() != null ? purchase.getWholesaler().getName() : "Supplier";

            List<JournalLineRequest> lines = new ArrayList<>();
            if (stockCost.signum() > 0) {
                lines.add(new JournalLineRequest(inv.get().getId(), stockCost, BigDecimal.ZERO,
                        "Stock GRN " + purchase.getPurchaseNumber() + " (" + supplier + ")", "PHARMACY"));
            }
            if (vat.signum() > 0) {
                Account vatInput = accountingService.ensureSystemAccount("1150", "VAT Input Credit / Receivable",
                        AccountType.ASSET, "TAX_RECEIVABLE", NormalBalance.DEBIT,
                        "Recoverable input VAT on vendor bills & pharmacy purchases");
                lines.add(new JournalLineRequest(vatInput.getId(), vat, BigDecimal.ZERO,
                        "Input VAT on GRN " + purchase.getPurchaseNumber(), "PHARMACY"));
            }
            lines.add(new JournalLineRequest(ap.get().getId(), BigDecimal.ZERO, netTotal,
                    "Supplier payable: " + supplier + " (" + purchase.getWholesalerInvoiceNo() + ")", "PHARMACY"));

            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PURCHASE_AUTO,
                    purchase.getReceivedDate() != null ? purchase.getReceivedDate() : LocalDate.now(),
                    "Pharmacy GRN received: " + purchase.getPurchaseNumber() + " — " + supplier,
                    "PHARMACY_GRN",
                    purchase.getId(),
                    true,
                    lines
            ));
        } catch (Exception ex) {
            recordFailure("PHARMACY", "PHARMACY_GRN", purchase != null ? purchase.getId() : null,
                    purchase != null ? purchase.getPurchaseNumber() : null,
                    purchase != null ? purchase.getNetTotal() : null, ex);
        }
    }

    /**
     * Auto-posts settlement of a Pharmacy Wholesaler GRN bill (full or partial, with optional TDS):
     *   DR 2010 Accounts Payable (Suppliers) = grossSettlement
     *   CR 2110 TDS Payable = tdsAmount (if > 0)
     *   CR 1010/1020/1030 Cash/Bank/Wallet = grossSettlement - tdsAmount
     */
    @Transactional
    public Long onPharmacyPurchasePaid(
            PharmacyPurchase purchase, BigDecimal grossSettlement, BigDecimal tdsAmount,
            String paymentMethod, String paymentReference) {
        if (purchase == null || purchase.getId() == null
                || grossSettlement == null || grossSettlement.signum() <= 0) {
            return null;
        }
        try {
            accountingService.ensureInitialized();
            Optional<Account> ap = findAccount("2010");
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            if (ap.isEmpty() || asset.isEmpty()) return null;

            BigDecimal tds = tdsAmount != null && tdsAmount.signum() > 0 ? tdsAmount.min(grossSettlement) : BigDecimal.ZERO;
            BigDecimal netOutflow = grossSettlement.subtract(tds);
            String supplier = purchase.getWholesaler() != null ? purchase.getWholesaler().getName() : "Wholesaler";
            String refNote = (paymentReference != null && !paymentReference.isBlank()) ? " [Ref: " + paymentReference + "]" : "";

            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(ap.get().getId(), grossSettlement, BigDecimal.ZERO,
                    "Clear wholesaler payable: " + supplier + " (" + purchase.getWholesalerInvoiceNo() + ")", "PHARMACY"));
            if (tds.signum() > 0) {
                Account tdsAcc = accountingService.ensureSystemAccount(
                        "2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT,
                        "Tax Deducted at Source payable to IRD");
                lines.add(new JournalLineRequest(tdsAcc.getId(), BigDecimal.ZERO, tds,
                        "TDS withheld on pharmacy bill " + purchase.getWholesalerInvoiceNo(), "PHARMACY"));
            }
            if (netOutflow.signum() > 0) {
                lines.add(new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, netOutflow,
                        "Paid " + supplier + " via " + asset.get().getName() + refNote, "PHARMACY"));
            }

            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Pharmacy wholesaler payment: " + purchase.getPurchaseNumber() + " — " + supplier + refNote,
                    "PHARMACY_PURCHASE_PAY",
                    purchase.getId(),
                    true,
                    lines
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("PHARMACY", "PHARMACY_PURCHASE_PAY", purchase.getId(),
                    purchase.getPurchaseNumber(), grossSettlement, ex);
            return null;
        }
    }

    @Transactional
    public Long onPayrollApproved(
            Long payrollRunId,
            String runNumber,
            String periodLabel,
            java.util.Map<String, BigDecimal> expenseByDepartment,
            BigDecimal totalGross,
            BigDecimal totalSsfEmployee,
            BigDecimal totalSsfEmployer,
            BigDecimal totalPfEmployee,
            BigDecimal totalPfEmployer,
            BigDecimal totalCit,
            BigDecimal totalTds,
            BigDecimal totalAdvanceRecovery,
            BigDecimal otherDeductions,
            BigDecimal totalNetPay) {
        try {
            accountingService.ensureInitialized();
            BigDecimal pfEmp = totalPfEmployee != null ? totalPfEmployee : BigDecimal.ZERO;
            BigDecimal pfEmpr = totalPfEmployer != null ? totalPfEmployer : BigDecimal.ZERO;
            BigDecimal cit = totalCit != null ? totalCit : BigDecimal.ZERO;
            BigDecimal advRec = totalAdvanceRecovery != null ? totalAdvanceRecovery : BigDecimal.ZERO;
            BigDecimal othDed = otherDeductions != null ? otherDeductions : BigDecimal.ZERO;

            BigDecimal totalPayrollCost = totalGross.add(totalSsfEmployer).add(pfEmpr);
            if (totalPayrollCost.signum() <= 0) return null;

            Optional<Account> salaryExp = accountRepository.findByCode("5030");
            Optional<Account> salaryPayable = accountRepository.findByCode("2300");
            Optional<Account> tdsPayable = accountRepository.findByCode("2110");
            if (salaryExp.isEmpty() || salaryPayable.isEmpty()) return null;

            List<JournalLineRequest> lines = new ArrayList<>();

            // Department-wise payroll expense allocation (feeds accurate Department P&L!)
            if (expenseByDepartment != null && !expenseByDepartment.isEmpty()) {
                for (var entry : expenseByDepartment.entrySet()) {
                    if (entry.getValue() != null && entry.getValue().signum() > 0) {
                        String dept = (entry.getKey() != null && !entry.getKey().isBlank()) ? entry.getKey() : "HR";
                        lines.add(new JournalLineRequest(salaryExp.get().getId(), entry.getValue(), BigDecimal.ZERO,
                                "Payroll " + runNumber + " (" + periodLabel + ") — " + dept, dept));
                    }
                }
            } else {
                lines.add(new JournalLineRequest(salaryExp.get().getId(), totalPayrollCost, BigDecimal.ZERO,
                        "Payroll " + runNumber + " (" + periodLabel + ") gross + employer SSF/PF", "HR"));
            }

            // Net salaries payable -> 2300
            if (totalNetPay.signum() > 0) {
                lines.add(new JournalLineRequest(salaryPayable.get().getId(), BigDecimal.ZERO, totalNetPay,
                        "Net salaries payable (" + periodLabel + ")", "HR"));
            }

            // Statutory SSF (31%) + PF (20%) + CIT -> 2310 (separate from Net Salaries!)
            BigDecimal totalStatutoryRetirement = totalSsfEmployee.add(totalSsfEmployer)
                    .add(pfEmp).add(pfEmpr).add(cit);
            if (totalStatutoryRetirement.signum() > 0) {
                Account ssfPayable = accountingService.ensureSystemAccount(
                        "2310", "SSF / PF / CIT Payable", AccountType.LIABILITY, "PAYROLL_PAYABLE", NormalBalance.CREDIT,
                        "Statutory Social Security Fund (31%), EPF (20%), and CIT payable");
                lines.add(new JournalLineRequest(ssfPayable.getId(), BigDecimal.ZERO, totalStatutoryRetirement,
                        "SSF/PF/CIT payable (" + periodLabel + ")", "HR"));
            }

            // Payroll TDS + 1% SST -> 2110
            if (totalTds.signum() > 0 && tdsPayable.isPresent()) {
                lines.add(new JournalLineRequest(tdsPayable.get().getId(), BigDecimal.ZERO, totalTds,
                        "Payroll TDS / SST withheld (" + periodLabel + ")", "HR"));
            }

            // Staff Salary Advance EMI Recovery -> CR 1160 Asset (NOT Revenue 4090!)
            if (advRec.signum() > 0) {
                Account advAsset = accountingService.ensureSystemAccount(
                        "1160", "Employee Salary Advances", AccountType.ASSET, "RECEIVABLE", NormalBalance.DEBIT,
                        "Staff salary advances & loans recoverable via monthly payroll EMI");
                lines.add(new JournalLineRequest(advAsset.getId(), BigDecimal.ZERO, advRec,
                        "Staff advance EMI recovery (" + periodLabel + ")", "HR"));
            }

            // True miscellaneous deductions (canteen, penalties, etc.) -> 4090
            if (othDed.signum() > 0) {
                Optional<Account> otherAcc = accountRepository.findByCode("4090");
                if (otherAcc.isPresent()) {
                    lines.add(new JournalLineRequest(otherAcc.get().getId(), BigDecimal.ZERO, othDed,
                            "Other payroll deductions (" + periodLabel + ")", "HR"));
                }
            }

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYROLL_AUTO,
                    LocalDate.now(),
                    "Payroll accrued: " + runNumber + " — " + periodLabel,
                    "PAYROLL_RUN",
                    payrollRunId,
                    true,
                    lines
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("HR", "PAYROLL_RUN", payrollRunId, runNumber, totalGross, ex);
            return null;
        }
    }

    @Transactional
    public Long onPayrollPaid(Long payrollRunId, String runNumber, String periodLabel, BigDecimal totalNetPay, Long paymentAccountId) {
        try {
            if (totalNetPay == null || totalNetPay.signum() <= 0) return null;
            accountingService.ensureInitialized();
            Optional<Account> salaryPayable = accountRepository.findByCode("2300");
            Optional<Account> bankOrCash = paymentAccountId != null
                    ? TenantGuard.owned(accountRepository.findById(paymentAccountId), Account::getOrganizationId)
                    : accountRepository.findByCode("1020").or(() -> accountRepository.findByCode("1010"));
            if (salaryPayable.isEmpty() || bankOrCash.isEmpty()) return null;

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Payroll disbursed: " + runNumber + " — " + periodLabel,
                    "PAYROLL_PAY",
                    payrollRunId,
                    true,
                    List.of(
                            new JournalLineRequest(salaryPayable.get().getId(), totalNetPay, BigDecimal.ZERO,
                                    "Clear net salaries payable (" + periodLabel + ")", "HR"),
                            new JournalLineRequest(bankOrCash.get().getId(), BigDecimal.ZERO, totalNetPay,
                                    "Disbursed via " + bankOrCash.get().getName(), "HR")
                    )
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("HR", "PAYROLL_PAY", payrollRunId, runNumber, totalNetPay, ex);
            return null;
        }
    }

    @Transactional
    public Long onPayrollSsfRemitted(Long payrollRunId, String runNumber, String periodLabel, BigDecimal amount,
                                     Long paymentAccountId, String voucherRef) {
        try {
            if (amount == null || amount.signum() <= 0) return null;
            accountingService.ensureInitialized();
            Account ssfPayable = accountingService.ensureSystemAccount(
                    "2310", "SSF / PF / CIT Payable", AccountType.LIABILITY, "PAYROLL_PAYABLE", NormalBalance.CREDIT,
                    "Statutory Social Security Fund (31%), EPF (20%), and CIT payable");
            Optional<Account> bankOrCash = paymentAccountId != null
                    ? TenantGuard.owned(accountRepository.findById(paymentAccountId), Account::getOrganizationId)
                    : accountRepository.findByCode("1020").or(() -> accountRepository.findByCode("1010"));
            if (bankOrCash.isEmpty()) return null;

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "SSF / PF / CIT remitted: " + runNumber + " — " + periodLabel + " [Ref: " + voucherRef + "]",
                    "PAYROLL_SSF_REMIT",
                    payrollRunId,
                    true,
                    List.of(
                            new JournalLineRequest(ssfPayable.getId(), amount, BigDecimal.ZERO,
                                    "SSF/PF/CIT remittance (" + periodLabel + ") Ref: " + voucherRef, "HR"),
                            new JournalLineRequest(bankOrCash.get().getId(), BigDecimal.ZERO, amount,
                                    "Remitted via " + bankOrCash.get().getName(), "HR")
                    )
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("HR", "PAYROLL_SSF_REMIT", payrollRunId, runNumber, amount, ex);
            return null;
        }
    }

    @Transactional
    public Long onPayrollTdsRemitted(Long payrollRunId, String runNumber, String periodLabel, BigDecimal amount,
                                     Long paymentAccountId, String voucherRef) {
        try {
            if (amount == null || amount.signum() <= 0) return null;
            accountingService.ensureInitialized();
            Optional<Account> tdsPayable = accountRepository.findByCode("2110");
            Optional<Account> bankOrCash = paymentAccountId != null
                    ? TenantGuard.owned(accountRepository.findById(paymentAccountId), Account::getOrganizationId)
                    : accountRepository.findByCode("1020").or(() -> accountRepository.findByCode("1010"));
            if (tdsPayable.isEmpty() || bankOrCash.isEmpty()) return null;

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "IRD Payroll e-TDS deposited: " + runNumber + " — " + periodLabel + " [Voucher: " + voucherRef + "]",
                    "PAYROLL_TDS_REMIT",
                    payrollRunId,
                    true,
                    List.of(
                            new JournalLineRequest(tdsPayable.get().getId(), amount, BigDecimal.ZERO,
                                    "IRD e-TDS deposit (" + periodLabel + ") Ref: " + voucherRef, "HR"),
                            new JournalLineRequest(bankOrCash.get().getId(), BigDecimal.ZERO, amount,
                                    "Deposited via " + bankOrCash.get().getName(), "HR")
                    )
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("HR", "PAYROLL_TDS_REMIT", payrollRunId, runNumber, amount, ex);
            return null;
        }
    }

    @Transactional
    public Long onSalaryAdvanceDisbursed(Long advanceId, String advanceNumber, String employeeName,
                                         BigDecimal amount, Long paymentAccountId) {
        try {
            if (amount == null || amount.signum() <= 0) return null;
            accountingService.ensureInitialized();
            Account advAsset = accountingService.ensureSystemAccount(
                    "1160", "Employee Salary Advances", AccountType.ASSET, "RECEIVABLE", NormalBalance.DEBIT,
                    "Staff salary advances & loans recoverable via monthly payroll EMI");
            Optional<Account> bankOrCash = paymentAccountId != null
                    ? TenantGuard.owned(accountRepository.findById(paymentAccountId), Account::getOrganizationId)
                    : accountRepository.findByCode("1020").or(() -> accountRepository.findByCode("1010"));
            if (bankOrCash.isEmpty()) return null;

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Staff salary advance disbursed: " + advanceNumber + " — " + employeeName,
                    "SALARY_ADVANCE",
                    advanceId,
                    true,
                    List.of(
                            new JournalLineRequest(advAsset.getId(), amount, BigDecimal.ZERO,
                                    "Salary advance to " + employeeName + " (" + advanceNumber + ")", "HR"),
                            new JournalLineRequest(bankOrCash.get().getId(), BigDecimal.ZERO, amount,
                                    "Disbursed via " + bankOrCash.get().getName(), "HR")
                    )
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("HR", "SALARY_ADVANCE", advanceId, advanceNumber, amount, ex);
            return null;
        }
    }

    /**
     * Auto-posts a Full & Final (F&F) staff exit settlement (final salary + leave encashment + gratuity):
     *   DR 5030 Staff Salaries & Benefits (grossExpense = netPayable + advanceDeduction + tdsDeduction)
     *   CR 1160 Employee Salary Advances (advanceDeduction, if > 0)
     *   CR 2110 TDS Payable (tdsDeduction, if > 0)
     *   CR 1020 Bank / 1010 Cash / 1030 Wallet (netPayable, if > 0)
     */
    @Transactional
    public Long onExitSettlementPaid(
            Long settlementId, String settlementNumber, String employeeName, String departmentCode,
            BigDecimal grossExpense, BigDecimal advanceDeduction, BigDecimal tdsDeduction,
            BigDecimal netPayable, String paymentMethod, LocalDate entryDate) {
        if (settlementId == null || grossExpense == null || grossExpense.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "HR_EXIT_FNF", settlementId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Optional<Account> salaryExp = findAccount("5030");
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            if (salaryExp.isEmpty() || asset.isEmpty()) return null;

            BigDecimal adv = advanceDeduction != null && advanceDeduction.signum() > 0 ? advanceDeduction : BigDecimal.ZERO;
            BigDecimal tds = tdsDeduction != null && tdsDeduction.signum() > 0 ? tdsDeduction : BigDecimal.ZERO;
            BigDecimal net = netPayable != null && netPayable.signum() > 0 ? netPayable : BigDecimal.ZERO;
            BigDecimal totalCredits = adv.add(tds).add(net);
            if (totalCredits.signum() <= 0) return null;

            String dept = (departmentCode != null && !departmentCode.isBlank()) ? departmentCode : "HR";
            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(salaryExp.get().getId(), totalCredits, BigDecimal.ZERO,
                    "Full & Final exit settlement: " + employeeName + " (" + settlementNumber + ")", dept));
            if (adv.signum() > 0) {
                Account advAsset = accountingService.ensureSystemAccount(
                        "1160", "Employee Salary Advances", AccountType.ASSET, "RECEIVABLE", NormalBalance.DEBIT,
                        "Staff salary advances & loans recoverable via monthly payroll EMI");
                lines.add(new JournalLineRequest(advAsset.getId(), BigDecimal.ZERO, adv,
                        "Recover outstanding advance on exit: " + employeeName, dept));
            }
            if (tds.signum() > 0) {
                Account tdsPay = accountingService.ensureSystemAccount(
                        "2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT,
                        "Tax Deducted at Source payable to IRD");
                lines.add(new JournalLineRequest(tdsPay.getId(), BigDecimal.ZERO, tds,
                        "F&F exit TDS withheld: " + employeeName, dept));
            }
            if (net.signum() > 0) {
                lines.add(new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, net,
                        "Net F&F paid to " + employeeName + " via " + asset.get().getName(), dept));
            }

            var created = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    entryDate != null ? entryDate : LocalDate.now(),
                    "Full & Final exit settlement " + settlementNumber + " — " + employeeName,
                    "HR_EXIT_FNF",
                    settlementId,
                    true,
                    lines
            ));
            return created.id();
        } catch (Exception ex) {
            recordFailure("HR", "HR_EXIT_FNF", settlementId, settlementNumber, grossExpense, ex);
            return null;
        }
    }

    @Transactional
    public void onB2bChargePosted(Long partnerId, String partnerCode, String partnerName,
                                  Long transferId, String transferNumber, BigDecimal amount) {
        try {
            if (transferId == null || amount == null || amount.signum() <= 0) return;
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "B2B_CHARGE", transferId, JournalStatus.POSTED).isPresent()) {
                return;
            }
            Optional<Account> ar = accountRepository.findByCode("1100");
            Optional<Account> rev = accountRepository.findByCode("4010");
            if (ar.isEmpty() || rev.isEmpty()) return;

            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.SALES_AUTO,
                    LocalDate.now(),
                    "B2B referral billed: " + transferNumber + " — " + partnerName + " (" + partnerCode + ")",
                    "B2B_CHARGE",
                    transferId,
                    true,
                    List.of(
                            new JournalLineRequest(ar.get().getId(), amount, BigDecimal.ZERO,
                                    "B2B Receivable " + partnerCode + " (" + transferNumber + ")", "B2B"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "B2B Lab Revenue " + transferNumber, "B2B")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("B2B", "B2B_CHARGE", transferId, transferNumber, amount, ex);
        }
    }

    /**
     * A credit note or write-off against a client's account, posted as Dr Discount/Write-off /
     * Cr AR.
     *
     * <p>Before this, only {@code PAYMENT} ledger entries ever reached the books, so forgiving a
     * client's balance moved their statement while AR kept carrying the debt — the receivable on
     * the balance sheet quietly disagreed with the ledger that was supposed to explain it.
     *
     * <p>Not used for an invoice-linked reversal (cancellation, refund): those are already booked
     * by {@code onInvoiceCancelled} / {@code onRefundApproved}, and posting here as well would
     * credit AR twice for one event.
     */
    @Transactional
    public void onB2bCreditNotePosted(Long partnerId, String partnerCode, String partnerName,
                                      Long ledgerEntryId, BigDecimal amount, String entryType,
                                      String description) {
        try {
            if (ledgerEntryId == null || amount == null || amount.signum() == 0) return;
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "B2B_CREDIT_NOTE", ledgerEntryId, JournalStatus.POSTED).isPresent()) {
                return;
            }
            Optional<Account> ar = accountRepository.findByCode("1100");
            // 4200 is the discounts/write-offs contra-revenue account; falling back to lab revenue
            // keeps the books balanced on a chart that predates it rather than skipping the entry.
            Optional<Account> writeOff = accountRepository.findByCode("4200")
                    .or(() -> accountRepository.findByCode("4010"));
            if (ar.isEmpty() || writeOff.isEmpty()) return;

            // An ADJUSTMENT may be signed either way: a negative one increases what is owed.
            BigDecimal magnitude = amount.abs();
            boolean reducesReceivable = amount.signum() > 0;
            String label = (entryType == null ? "Adjustment" : entryType.replace('_', ' '))
                    + " " + partnerCode;
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    LocalDate.now(),
                    (reducesReceivable ? "B2B credit note for " : "B2B charge adjustment for ")
                            + partnerName + " (" + partnerCode + ")"
                            + (description != null && !description.isBlank() ? " — " + description : ""),
                    "B2B_CREDIT_NOTE",
                    ledgerEntryId,
                    true,
                    reducesReceivable
                            ? List.of(
                                    new JournalLineRequest(writeOff.get().getId(), magnitude, BigDecimal.ZERO, label, "B2B"),
                                    new JournalLineRequest(ar.get().getId(), BigDecimal.ZERO, magnitude,
                                            "Reduce B2B AR " + partnerCode, "B2B"))
                            : List.of(
                                    new JournalLineRequest(ar.get().getId(), magnitude, BigDecimal.ZERO,
                                            "Increase B2B AR " + partnerCode, "B2B"),
                                    new JournalLineRequest(writeOff.get().getId(), BigDecimal.ZERO, magnitude, label, "B2B"))
            ));
        } catch (Exception ex) {
            recordFailure("B2B", "B2B_CREDIT_NOTE", ledgerEntryId, partnerCode, amount, ex);
        }
    }

    @Transactional
    public void onB2bPaymentReceived(Long partnerId, String partnerCode, String partnerName,
                                     Long ledgerEntryId, BigDecimal amount, String paymentMethod, String referenceNo) {
        try {
            if (ledgerEntryId == null || amount == null || amount.signum() <= 0) return;
            accountingService.ensureInitialized();
            Optional<Account> ar = accountRepository.findByCode("1100");
            Optional<Account> asset = accountRepository.findByCode(assetCodeForB2bMethod(paymentMethod));
            if (ar.isEmpty() || asset.isEmpty()) return;

            String methodLabel = paymentMethod != null && !paymentMethod.isBlank() ? paymentMethod : "CASH";
            String refSuffix = referenceNo != null && !referenceNo.isBlank() ? " [Ref: " + referenceNo + "]" : "";
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "B2B settlement from " + partnerName + " (" + partnerCode + ") via " + methodLabel + refSuffix,
                    "B2B_PAYMENT",
                    ledgerEntryId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "B2B Receipt " + partnerCode + refSuffix, "B2B"),
                            new JournalLineRequest(ar.get().getId(), BigDecimal.ZERO, amount,
                                    "Clear B2B AR " + partnerCode, "B2B")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("B2B", "B2B_PAYMENT", ledgerEntryId, partnerCode, amount, ex);
        }
    }

    /**
     * Outbound Reference Lab outsourcing cost accrual (Accounts Payable).
     * Dr Outsource Lab Expense (5030 / 5010 / 5100) / Cr 2010 Accounts Payable.
     */
    @Transactional
    public void onOutsourceCostPosted(Long partnerId, String partnerCode, String partnerName,
                                      Long transferId, String transferNumber, BigDecimal amount) {
        try {
            if (transferId == null || amount == null || amount.signum() <= 0) return;
            accountingService.ensureInitialized();
            Optional<Account> ap = accountRepository.findByCode("2010");
            Optional<Account> expense = accountRepository.findByCode("5030")
                    .or(() -> accountRepository.findByCode("5010"))
                    .or(() -> accountRepository.findByCode("5100"));
            if (ap.isEmpty() || expense.isEmpty()) return;

            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    LocalDate.now(),
                    "Outsource lab cost " + transferNumber + " — " + partnerName + " (" + partnerCode + ")",
                    "OUTSOURCE_COST",
                    transferId,
                    true,
                    List.of(
                            new JournalLineRequest(expense.get().getId(), amount, BigDecimal.ZERO,
                                    "Outsource test cost " + transferNumber, "OUTSOURCING"),
                            new JournalLineRequest(ap.get().getId(), BigDecimal.ZERO, amount,
                                    "Outsource payable to " + partnerCode, "OUTSOURCING")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("OUTSOURCING", "OUTSOURCE_COST", transferId, transferNumber, amount, ex);
        }
    }

    /**
     * Outbound Reference Lab payable settlement (money paid TO the reference lab).
     * Dr 2010 Accounts Payable / Cr Cash or Bank.
     */
    @Transactional
    public void onOutsourcePaymentPaid(Long partnerId, String partnerCode, String partnerName,
                                       Long ledgerEntryId, BigDecimal amount, String paymentMethod, String referenceNo) {
        try {
            if (ledgerEntryId == null || amount == null || amount.signum() <= 0) return;
            accountingService.ensureInitialized();
            Optional<Account> ap = accountRepository.findByCode("2010");
            Optional<Account> asset = accountRepository.findByCode(assetCodeForB2bMethod(paymentMethod));
            if (ap.isEmpty() || asset.isEmpty()) return;

            String methodLabel = paymentMethod != null && !paymentMethod.isBlank() ? paymentMethod : "BANK_TRANSFER";
            String refSuffix = referenceNo != null && !referenceNo.isBlank() ? " [Ref: " + referenceNo + "]" : "";
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Outsource lab payment to " + partnerName + " (" + partnerCode + ") via " + methodLabel + refSuffix,
                    "OUTSOURCE_PAYMENT",
                    ledgerEntryId,
                    true,
                    List.of(
                            new JournalLineRequest(ap.get().getId(), amount, BigDecimal.ZERO,
                                    "Clear outsource AP " + partnerCode + refSuffix, "OUTSOURCING"),
                            new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, amount,
                                    "Outsource payout " + partnerCode + refSuffix, "OUTSOURCING")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("OUTSOURCING", "OUTSOURCE_PAYMENT", ledgerEntryId, partnerCode, amount, ex);
        }
    }

    /**
     * Outbound Reference Lab credit note or payable adjustment.
     * Positive {@code amount} reduces Accounts Payable (Dr 2010 AP / Cr Expense); negative increases it.
     */
    @Transactional
    public void onOutsourceCreditNotePosted(Long partnerId, String partnerCode, String partnerName,
                                            Long ledgerEntryId, BigDecimal amount, String entryType, String description) {
        try {
            if (ledgerEntryId == null || amount == null || amount.signum() == 0) return;
            accountingService.ensureInitialized();
            Optional<Account> ap = accountRepository.findByCode("2010");
            Optional<Account> expense = accountRepository.findByCode("5030")
                    .or(() -> accountRepository.findByCode("5010"))
                    .or(() -> accountRepository.findByCode("5100"));
            if (ap.isEmpty() || expense.isEmpty()) return;

            BigDecimal magnitude = amount.abs();
            boolean reducesPayable = amount.signum() > 0;
            String label = (entryType == null ? "Adjustment" : entryType.replace('_', ' ')) + " " + partnerCode;
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    LocalDate.now(),
                    (reducesPayable ? "Outsource credit note from " : "Outsource payable adjustment for ")
                            + partnerName + " (" + partnerCode + ")"
                            + (description != null && !description.isBlank() ? " — " + description : ""),
                    "OUTSOURCE_CREDIT_NOTE",
                    ledgerEntryId,
                    true,
                    reducesPayable
                            ? List.of(
                                    new JournalLineRequest(ap.get().getId(), magnitude, BigDecimal.ZERO,
                                            "Reduce outsource AP " + partnerCode, "OUTSOURCING"),
                                    new JournalLineRequest(expense.get().getId(), BigDecimal.ZERO, magnitude, label, "OUTSOURCING"))
                            : List.of(
                                    new JournalLineRequest(expense.get().getId(), magnitude, BigDecimal.ZERO, label, "OUTSOURCING"),
                                    new JournalLineRequest(ap.get().getId(), BigDecimal.ZERO, magnitude,
                                            "Increase outsource AP " + partnerCode, "OUTSOURCING"))
            ));
        } catch (Exception ex) {
            recordFailure("OUTSOURCING", "OUTSOURCE_CREDIT_NOTE", ledgerEntryId, partnerCode, amount, ex);
        }
    }

    @Transactional
    public Long onLabPoReceived(Long poId, String grnNumber, String poNumber, String supplierName,
                                BigDecimal subtotal, BigDecimal vatAmount, BigDecimal grandTotal) {
        try {
            return postLabInventoryReceipt("LAB_PO_GRN", poId,
                    "Lab Inventory GRN " + grnNumber + " (" + poNumber + ") — " + supplierName,
                    "Lab GRN " + grnNumber + " (" + poNumber + " — " + supplierName + ")",
                    "Input VAT on Lab GRN " + grnNumber,
                    "Lab reagent supplier payable: " + supplierName + " (" + poNumber + ")",
                    subtotal, vatAmount, grandTotal);
        } catch (Exception ex) {
            recordFailure("INVENTORY", "LAB_PO_GRN", poId, grnNumber != null ? grnNumber : poNumber, grandTotal, ex);
            return null;
        }
    }

    /**
     * A supplier bill received as several items in one go, the bulk-receive counterpart to
     * {@link #onLabPoReceived} — same accounts, same shape, keyed on the receipt rather than a
     * purchase order because this path has none.
     */
    @Transactional
    public Long onLabGoodsReceipt(Long receiptId, String grnNumber, String supplierInvoiceNo,
                                  String supplierName, BigDecimal subtotal, BigDecimal vatAmount,
                                  BigDecimal grandTotal) {
        try {
            return postLabInventoryReceipt("LAB_GOODS_RECEIPT", receiptId,
                    "Lab goods receipt " + grnNumber + " (invoice " + supplierInvoiceNo + ") — " + supplierName,
                    "Goods receipt " + grnNumber + " (" + supplierName + ")",
                    "Input VAT on goods receipt " + grnNumber,
                    "Supplier payable: " + supplierName + " (invoice " + supplierInvoiceNo + ")",
                    subtotal, vatAmount, grandTotal);
        } catch (Exception ex) {
            recordFailure("INVENTORY", "LAB_GOODS_RECEIPT", receiptId, grnNumber, grandTotal, ex);
            return null;
        }
    }

    /**
     * Dr 1200 Pharmacy &amp; Lab Inventory (+ Dr 1150 VAT Input Credit, if any) / Cr 2010 Accounts
     * Payable. Shared by the two lab receiving paths — a formal purchase order and an ad-hoc bulk
     * receipt — which differ only in what they are keyed on and how the narration reads.
     */
    private Long postLabInventoryReceipt(String referenceType, Long referenceId, String narration,
                                         String stockLineDescription, String vatLineDescription,
                                         String payableLineDescription,
                                         BigDecimal subtotal, BigDecimal vatAmount, BigDecimal grandTotal) {
        if (referenceId == null || grandTotal == null || grandTotal.signum() <= 0) return null;
        accountingService.ensureInitialized();
        // Scoped explicitly rather than through the ambient tenant filter: a direct service call
        // with no HTTP request behind it — exactly what an integration test does, and what a
        // future non-request caller would do too — sees every tenant's copy of these codes through
        // findByCode and fails outright. See onLabStockReceived for the same fix applied earlier.
        Long org = np.com.lims.common.tenant.TenantContext.require();
        Optional<Account> inv = accountRepository.findByOrganizationIdAndCode(org, "1200");
        Optional<Account> ap = accountRepository.findByOrganizationIdAndCode(org, "2010");
        if (inv.isEmpty() || ap.isEmpty()) return null;

        BigDecimal vat = vatAmount != null ? vatAmount : BigDecimal.ZERO;
        BigDecimal stockCost = subtotal != null && subtotal.signum() > 0 ? subtotal : grandTotal.subtract(vat);

        List<JournalLineRequest> lines = new ArrayList<>();
        if (stockCost.signum() > 0) {
            lines.add(new JournalLineRequest(inv.get().getId(), stockCost, BigDecimal.ZERO,
                    stockLineDescription, "LAB"));
        }
        if (vat.signum() > 0) {
            Account vatInput = accountingService.ensureSystemAccount("1150", "VAT Input Credit / Receivable",
                    AccountType.ASSET, "TAX_RECEIVABLE", NormalBalance.DEBIT,
                    "Recoverable input VAT on vendor bills & pharmacy purchases");
            lines.add(new JournalLineRequest(vatInput.getId(), vat, BigDecimal.ZERO,
                    vatLineDescription, "LAB"));
        }
        lines.add(new JournalLineRequest(ap.get().getId(), BigDecimal.ZERO, grandTotal,
                payableLineDescription, "LAB"));

        var created = accountingService.createSystemJournal(new JournalCreateRequest(
                VoucherType.PURCHASE_AUTO,
                LocalDate.now(),
                narration,
                referenceType,
                referenceId,
                true,
                lines
        ));
        return created.id();
    }

    /**
     * Stock received straight onto the shelf, without a purchase order.
     *
     * <p>Its absence put the books in an impossible state: {@code onLabStockConsumed} and the
     * wastage write-off both CREDIT 1200 Pharmacy &amp; Lab Inventory, and nothing ever debited it,
     * so the asset account only moved downwards. One lab reached minus 33,845 against 2,380 of
     * stock genuinely on the shelf, and Accounts Payable had never been touched at all. The
     * purchase-order route (see {@link #onLabPoReceived}) always posted correctly; the quick
     * receive button that everyone actually uses did not.
     *
     * <p>Credited to payables rather than cash because receiving goods creates an obligation,
     * whether or not it has been settled yet; a payment against the supplier clears it later.
     * Crediting cash here would instead assert a payment that may never have happened.
     *
     * <p>A receipt with no cost carries no value to post, so it is skipped rather than booked at
     * zero — unitCost is optional on the receive form, and a zero-value journal would be noise.
     */
    @Transactional
    public void onLabStockReceived(Long txnId, String itemCode, String itemName, String supplierName,
                                   BigDecimal totalCost, String reference) {
        try {
            if (totalCost == null || totalCost.signum() <= 0) return;
            accountingService.ensureInitialized();
            // Scoped explicitly rather than through the ambient filter: see
            // AccountRepository.findByOrganizationIdAndCode. A receipt can be posted from paths
            // that are not request-scoped, and this must not depend on open-session-in-view.
            Long org = np.com.lims.common.tenant.TenantContext.require();
            Optional<Account> inv = accountRepository.findByOrganizationIdAndCode(org, "1200");
            Optional<Account> ap = accountRepository.findByOrganizationIdAndCode(org, "2010");
            if (inv.isEmpty() || ap.isEmpty()) return;

            // Named so the gap is visible on the voucher rather than silently attributed.
            String party = (supplierName != null && !supplierName.isBlank())
                    ? supplierName : "supplier not recorded";
            String refNote = (reference != null && !reference.isBlank()) ? " [" + reference + "]" : "";

            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PURCHASE_AUTO,
                    LocalDate.now(),
                    "Stock received: " + itemCode + " — " + itemName + " (" + party + ")" + refNote,
                    "LAB_STOCK_RECEIPT",
                    txnId,
                    true,
                    List.of(
                            new JournalLineRequest(inv.get().getId(), totalCost, BigDecimal.ZERO,
                                    "Inventory receipt: " + itemCode + refNote, "LAB"),
                            new JournalLineRequest(ap.get().getId(), BigDecimal.ZERO, totalCost,
                                    "Supplier payable: " + party + " (" + itemCode + ")", "LAB")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("INVENTORY", "LAB_STOCK_RECEIPT", txnId, itemCode, totalCost, ex);
        }
    }

    @Transactional
    public void onLabStockConsumed(Long txnId, String itemCode, String itemName, String departmentCode,
                                   BigDecimal totalCost, String reason, String reference) {
        try {
            if (totalCost == null || totalCost.signum() <= 0) return;
            accountingService.ensureInitialized();
            // Scoped explicitly, matching onLabStockReceived. These fire from paths that are not
            // request-scoped — automatic consumption runs on an AFTER_COMMIT listener — where the
            // ambient tenant filter cannot be relied on to narrow findByCode to one row.
            Long org = np.com.lims.common.tenant.TenantContext.require();
            Optional<Account> exp = accountRepository.findByOrganizationIdAndCode(org, "5020");
            Optional<Account> inv = accountRepository.findByOrganizationIdAndCode(org, "1200");
            if (exp.isEmpty() || inv.isEmpty()) return;

            String dept = (departmentCode != null && !departmentCode.isBlank()) ? departmentCode : "LAB";
            String refNote = (reference != null && !reference.isBlank()) ? " [" + reference + "]" : "";
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    LocalDate.now(),
                    "Reagent consumed: " + itemCode + " — " + itemName + refNote,
                    "LAB_STOCK_ISSUE",
                    txnId,
                    true,
                    List.of(
                            new JournalLineRequest(exp.get().getId(), totalCost, BigDecimal.ZERO,
                                    "Reagent COGS: " + itemCode + " (" + reason + ")", dept),
                            new JournalLineRequest(inv.get().getId(), BigDecimal.ZERO, totalCost,
                                    "Inventory issue: " + itemCode + refNote, "LAB")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("INVENTORY", "LAB_STOCK_ISSUE", txnId, itemCode, totalCost, ex);
        }
    }

    @Transactional
    public void onLabStockWastage(Long txnId, String itemCode, String itemName, String batchNumber,
                                  BigDecimal totalCost, String reason) {
        try {
            if (totalCost == null || totalCost.signum() <= 0) return;
            accountingService.ensureInitialized();
            // Scoped explicitly, matching onLabStockReceived. These fire from paths that are not
            // request-scoped — automatic consumption runs on an AFTER_COMMIT listener — where the
            // ambient tenant filter cannot be relied on to narrow findByCode to one row.
            Long org = np.com.lims.common.tenant.TenantContext.require();
            Optional<Account> exp = accountRepository.findByOrganizationIdAndCode(org, "5020");
            Optional<Account> inv = accountRepository.findByOrganizationIdAndCode(org, "1200");
            if (exp.isEmpty() || inv.isEmpty()) return;

            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    LocalDate.now(),
                    "Reagent wastage/expiry write-off: " + itemCode + " (Lot " + batchNumber + ")",
                    "LAB_STOCK_WASTAGE",
                    txnId,
                    true,
                    List.of(
                            new JournalLineRequest(exp.get().getId(), totalCost, BigDecimal.ZERO,
                                    "Expired/damaged reagent write-off: " + itemCode + " — " + reason, "LAB"),
                            new JournalLineRequest(inv.get().getId(), BigDecimal.ZERO, totalCost,
                                    "Remove written-off stock: " + itemCode + " (Lot " + batchNumber + ")", "LAB")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("INVENTORY", "LAB_STOCK_WASTAGE", txnId, itemCode + ":" + batchNumber, totalCost, ex);
        }
    }

    /**
     * Which asset account the money actually went back out through.
     *
     * <p>A refund naming a payment says so directly. One raised against the invoice as a whole —
     * which is every refund the UI raises today, because the modal sends no paymentId — used to
     * default to cash whatever the patient had paid with, so refunding a card, cheque or wallet
     * payment credited Cash in Hand and no bank reconciliation could ever tie.
     *
     * <p>Where the invoice was settled by a single method, that is the method the money leaves by.
     * A bill settled several ways cannot be attributed without the operator saying which, so it
     * keeps the long-standing cash default rather than guessing.
     */
    private static PaymentMethod refundedVia(Refund refund) {
        if (refund.getPayment() != null && refund.getPayment().getMethod() != null) {
            return refund.getPayment().getMethod();
        }
        Invoice invoice = refund.getInvoice();
        if (invoice == null) return PaymentMethod.CASH;
        java.util.Set<PaymentMethod> used = invoice.getPayments().stream()
                .filter(p -> !p.isReversed())
                .map(np.com.lims.billing.entity.Payment::getMethod)
                .filter(java.util.Objects::nonNull)
                .collect(java.util.stream.Collectors.toSet());
        return used.size() == 1 ? used.iterator().next() : PaymentMethod.CASH;
    }

    private void recordFailure(String module, String refType, Long refId, String refLabel, BigDecimal amount, Exception ex) {
        String msg = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
        log.warn("Auto-posting {} {} ({}) to accounting failed: {}", module, refType, refLabel, msg);
        try {
            failureTx.executeWithoutResult(status -> {
                AccountingBridgeFailure f = new AccountingBridgeFailure();
                f.setSourceModule(module);
                f.setReferenceType(refType);
                f.setReferenceId(refId);
                f.setReferenceLabel(refLabel != null && refLabel.length() > 120
                        ? refLabel.substring(0, 120) : refLabel);
                f.setAmount(amount);
                f.setErrorMessage(msg.length() > 495 ? msg.substring(0, 495) : msg);
                f.setResolved(false);
                failureRepository.save(f);
            });
        } catch (Exception inner) {
            log.warn("Could not persist AccountingBridgeFailure record: {}", inner.getMessage());
        }
    }

    private static String assetCodeForB2bMethod(String method) {
        if (method == null) return "1010";
        return switch (method.trim().toUpperCase()) {
            case "BANK_TRANSFER", "BANK", "CHEQUE", "RTGS", "IPS", "CONNECTIPS" -> "1020";
            case "DIGITAL_WALLET", "CARD", "ESEWA", "KHALTI", "FONEPAY", "QR" -> "1030";
            default -> "1010";
        };
    }

    private static String revenueCodeForModule(String sourceModule) {
        if (sourceModule == null) return "4010";
        return switch (sourceModule.toUpperCase()) {
            case "OPD", "COUNTER" -> "4020";
            case "IPD" -> "4030";
            case "PHARMACY" -> "4040";
            case "RADIOLOGY" -> "4050";
            case "DERMATOLOGY" -> "4060";
            case "DENTAL" -> "4070";
            case "PHYSIOTHERAPY" -> "4080";
            default -> "4010";
        };
    }

    /**
     * Auto-posts direct Physiotherapy consultation or therapy session payment:
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4080 Physiotherapy & Rehabilitation Revenue
     */
    @Transactional
    public Long onPhysioFeeCollected(
            String refType, Long refId, String refNumber, String patientName, String summary,
            BigDecimal amount, String paymentMethod) {
        if (refId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Account rev = accountingService.ensureSystemAccount(
                    "4080", "Physiotherapy & Rehabilitation Revenue",
                    AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT,
                    "Physiotherapy consultations, electrotherapy, manual therapy & rehabilitation revenue");
            if (asset.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Physio Patient";
            String desc = (summary != null && !summary.isBlank()) ? summary : "Physiotherapy";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    desc + ": " + refNumber + " — " + patient + " via " + method,
                    refType,
                    refId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Physio receipt " + refNumber + " (" + method + ")", "PHYSIOTHERAPY"),
                            new JournalLineRequest(rev.getId(), BigDecimal.ZERO, amount,
                                    desc + " revenue: " + refNumber, "PHYSIOTHERAPY")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("PHYSIOTHERAPY", refType, refId, refNumber, amount, ex);
            return null;
        }
    }

    /**
     * Posts balanced double-entry receipt journal for IVF cycle package payments and annual
     * cryopreservation renewals into GL account 4090 (IVF & Fertility Services Revenue).
     */
    @Transactional
    public Long onIvfPaymentReceived(
            String refType, Long refId, String refNumber, String coupleLabel, String summary,
            BigDecimal amount, String paymentMethod) {
        if (refId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Account rev = accountingService.ensureSystemAccount(
                    "4090", "IVF & Fertility Services Revenue",
                    AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT,
                    "IVF/ICSI cycles, FET, IUI, embryology, andrology & cryopreservation storage revenue");
            if (asset.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String couple = (coupleLabel != null && !coupleLabel.isBlank()) ? coupleLabel : "IVF Couple";
            String desc = (summary != null && !summary.isBlank()) ? summary : "IVF Service";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    desc + ": " + refNumber + " — " + couple + " via " + method,
                    refType,
                    refId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "IVF receipt " + refNumber + " (" + method + ")", "IVF"),
                            new JournalLineRequest(rev.getId(), BigDecimal.ZERO, amount,
                                    desc + " revenue: " + refNumber, "IVF")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("IVF", refType, refId, refNumber, amount, ex);
            return null;
        }
    }

    /** Reverses standalone PHYSIO_* receipt journals before an official IRD invoice is issued. */
    @Transactional
    public void reversePhysioFeeJournals(String refType, Long refId, String invoiceNumber) {
        if (refId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        refType, refId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD Physio invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("PHYSIOTHERAPY", refType + "_SUPERSEDE", refId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts Physiotherapy Therapist Commission Payout to the General Ledger:
     *   DR 5230 Physiotherapy Therapist Commission Expense = grossCommission
     *   CR 1010/1020/1030 Cash / Bank / Digital Wallet     = netPayable
     *   CR 2110 TDS Payable (15% statutory withholding)    = tdsAmount (if > 0)
     */
    @Transactional
    public Long onPhysioTherapistPayoutSettled(
            Long payoutId, String payoutNumber, String therapistName,
            BigDecimal grossCommission, BigDecimal tdsAmount, BigDecimal netPayable,
            String paymentMethod) {
        if (payoutId == null || grossCommission == null || grossCommission.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            if (asset.isEmpty()) return null;

            Account commExp = accountingService.ensureSystemAccount(
                    "5230", "Physiotherapy Therapist Commission Expense",
                    AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT,
                    "Commission payouts to physiotherapists for clinic and home-visit therapy sessions");

            BigDecimal tds = tdsAmount != null && tdsAmount.signum() > 0 ? tdsAmount : BigDecimal.ZERO;
            BigDecimal net = netPayable != null && netPayable.signum() > 0
                    ? netPayable : grossCommission.subtract(tds).max(BigDecimal.ZERO);

            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(commExp.getId(), grossCommission, BigDecimal.ZERO,
                    "Physio therapist commission: " + therapistName + " (" + payoutNumber + ")", "PHYSIOTHERAPY"));
            if (net.signum() > 0) {
                lines.add(new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, net,
                        "Net payout to " + therapistName + " via " + (paymentMethod != null ? paymentMethod : "BANK_TRANSFER"),
                        "PHYSIOTHERAPY"));
            }
            if (tds.signum() > 0) {
                Account tdsPayable = accountingService.ensureSystemAccount(
                        "2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT,
                        "Withholding tax (TDS) payable to IRD");
                lines.add(new JournalLineRequest(tdsPayable.getId(), BigDecimal.ZERO, tds,
                        "15% TDS withheld on physio payout " + payoutNumber + " (" + therapistName + ")",
                        "PHYSIOTHERAPY"));
            }

            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Physiotherapy therapist payout " + payoutNumber + " — " + therapistName,
                    "PHYSIO_THERAPIST_PAYOUT",
                    payoutId,
                    true,
                    lines
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("PHYSIOTHERAPY", "PHYSIO_THERAPIST_PAYOUT", payoutId, payoutNumber, grossCommission, ex);
            return null;
        }
    }

    /**
     * Auto-posts direct Dental consultation fee collection (walk-in or pre-invoice desk payment):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4070 Dental & Oral Surgery Revenue
     */
    @Transactional
    public Long onDentalVisitFeeCollected(
            Long visitId, String visitNumber, String patientName, BigDecimal amount, String paymentMethod) {
        if (visitId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Account rev = accountingService.ensureSystemAccount(
                    "4070", "Dental & Oral Surgery Revenue",
                    AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT,
                    "Dental consultations, RCT, orthodontics, implants & oral surgery revenue");
            if (asset.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Dental Patient";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Dental consultation fee: " + visitNumber + " — " + patient + " via " + method,
                    "DENTAL_VISIT_FEE",
                    visitId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Dental receipt " + visitNumber + " (" + method + ")", "DENTAL"),
                            new JournalLineRequest(rev.getId(), BigDecimal.ZERO, amount,
                                    "Dental consultation revenue: " + visitNumber, "DENTAL")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DENTAL", "DENTAL_VISIT_FEE", visitId, visitNumber, amount, ex);
            return null;
        }
    }

    /** Reverses standalone DENTAL_VISIT_FEE receipt journals before an official IRD invoice is issued. */
    @Transactional
    public void reverseDentalVisitFeeJournals(Long visitId, String invoiceNumber) {
        if (visitId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "DENTAL_VISIT_FEE", visitId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD Dental invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("DENTAL", "DENTAL_VISIT_FEE_SUPERSEDE", visitId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts direct Dental treatment/procedure payment (walk-in or pre-invoice desk payment):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4070 Dental & Oral Surgery Revenue
     */
    @Transactional
    public Long onDentalTreatmentPaymentCollected(
            Long sessionId, String sessionNumber, String patientName, String procedureName,
            BigDecimal amount, String paymentMethod) {
        if (sessionId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Account rev = accountingService.ensureSystemAccount(
                    "4070", "Dental & Oral Surgery Revenue",
                    AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT,
                    "Dental consultations, RCT, orthodontics, implants & oral surgery revenue");
            if (asset.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Dental Patient";
            String proc = (procedureName != null && !procedureName.isBlank()) ? procedureName : "Dental Treatment";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Dental treatment payment: " + sessionNumber + " (" + proc + ") — " + patient + " via " + method,
                    "DENTAL_TREATMENT_FEE",
                    sessionId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Dental treatment receipt " + sessionNumber + " (" + method + ")", "DENTAL"),
                            new JournalLineRequest(rev.getId(), BigDecimal.ZERO, amount,
                                    "Dental treatment revenue: " + proc + " (" + sessionNumber + ")", "DENTAL")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DENTAL", "DENTAL_TREATMENT_FEE", sessionId, sessionNumber, amount, ex);
            return null;
        }
    }

    /** Reverses standalone DENTAL_TREATMENT_FEE receipt journals before an official IRD invoice is issued. */
    @Transactional
    public void reverseDentalTreatmentFeeJournals(Long sessionId, String invoiceNumber) {
        if (sessionId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "DENTAL_TREATMENT_FEE", sessionId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD Dental invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("DENTAL", "DENTAL_TREATMENT_FEE_SUPERSEDE", sessionId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts a settled Dental Visiting Specialist payout to the General Ledger:
     *   DR 5045 Visiting Specialist & Doctor Payouts
     *   CR 1020 Bank / 1010 Cash / 1030 Digital Wallet
     */
    @Transactional
    public Long onDentalSpecialistPayoutSettled(
            Long settlementId, String settlementNumber, String doctorName,
            BigDecimal amount, String paymentMethod, LocalDate entryDate) {
        if (amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (settlementId != null && journalEntryRepository
                    .findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                            "DENTAL_PAYOUT", settlementId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Account expenseAcc = accountingService.ensureSystemAccount(
                    "5045", "Visiting Specialist & Doctor Payouts",
                    AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT,
                    "Commission payouts to visiting dental, surgical, and consulting specialists");
            Optional<Account> assetAcc = findAccount(assetCodeForB2bMethod(paymentMethod));
            if (assetAcc.isEmpty()) return null;

            String narration = "Dental specialist payout " + settlementNumber + " to " + doctorName
                    + (paymentMethod != null ? " via " + paymentMethod : "");
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    entryDate != null ? entryDate : LocalDate.now(),
                    narration,
                    "DENTAL_PAYOUT",
                    settlementId,
                    true,
                    List.of(
                            new JournalLineRequest(expenseAcc.getId(), amount, BigDecimal.ZERO,
                                    "Specialist payout — " + doctorName + " (" + settlementNumber + ")", "DENTAL"),
                            new JournalLineRequest(assetAcc.get().getId(), BigDecimal.ZERO, amount,
                                    "Paid " + doctorName + " (" + settlementNumber + ")", "DENTAL")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DENTAL", "DENTAL_PAYOUT", settlementId, settlementNumber, amount, ex);
            return null;
        }
    }

    /**
     * Auto-posts an external dental prosthetics lab bill when a lab case is received/seated:
     *   DR 5025 External Prosthetics & Dental Lab Cost
     *   CR 2010 Accounts Payable (Suppliers)
     */
    @Transactional
    public Long onDentalLabCaseReceived(
            Long labCaseId, String caseNumber, String labName, BigDecimal labCost, LocalDate entryDate) {
        if (labCaseId == null || labCost == null || labCost.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "DENTAL_LAB_CASE", labCaseId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Account labExp = accountingService.ensureSystemAccount(
                    "5025", "External Prosthetics & Dental Lab Cost",
                    AccountType.EXPENSE, "COGS", NormalBalance.DEBIT,
                    "External dental lab fabrication charges (crowns, bridges, dentures, aligners)");
            Optional<Account> ap = findAccount("2010");
            if (ap.isEmpty()) return null;

            String lab = (labName != null && !labName.isBlank()) ? labName : "External Dental Lab";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PURCHASE_AUTO,
                    entryDate != null ? entryDate : LocalDate.now(),
                    "Dental prosthetics lab case received: " + caseNumber + " — " + lab,
                    "DENTAL_LAB_CASE",
                    labCaseId,
                    true,
                    List.of(
                            new JournalLineRequest(labExp.getId(), labCost, BigDecimal.ZERO,
                                    "Dental lab cost: " + caseNumber + " (" + lab + ")", "DENTAL"),
                            new JournalLineRequest(ap.get().getId(), BigDecimal.ZERO, labCost,
                                    "Dental lab payable: " + lab + " (" + caseNumber + ")", "DENTAL")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DENTAL", "DENTAL_LAB_CASE", labCaseId, caseNumber, labCost, ex);
            return null;
        }
    }

    /**
     * Auto-posts OPD consultation fee collection (registration payment or subsequent fee collection):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4020 OPD Consultation Revenue
     */
    @Transactional
    public Long onOpdFeeCollected(
            Long visitId, String visitNumber, String patientName, BigDecimal amount, String paymentMethod) {
        if (visitId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> rev = findAccount("4020");
            if (asset.isEmpty() || rev.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "OPD Patient";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "OPD consultation fee: " + visitNumber + " — " + patient + " via " + method,
                    "OPD_FEE",
                    visitId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "OPD receipt " + visitNumber + " (" + method + ")", "OPD"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "OPD consultation revenue: " + visitNumber, "OPD")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("OPD", "OPD_FEE", visitId, visitNumber, amount, ex);
            return null;
        }
    }

    /**
     * Reverses any prior standalone OPD_FEE receipt journals for a visit before an official IRD
     * department invoice is issued via {@code InvoiceService}, guaranteeing zero double-counting.
     */
    @Transactional
    public void reverseOpdFeeJournals(Long visitId, String invoiceNumber) {
        if (visitId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "OPD_FEE", visitId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD OPD invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("OPD", "OPD_FEE_SUPERSEDE", visitId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts standalone Radiology & Imaging payment (IPD-billed orders are excluded by caller):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4050 Radiology & Imaging Revenue
     */
    @Transactional
    public Long onRadiologyPaymentReceived(
            Long orderId, String orderNumber, String patientName, BigDecimal amount, String paymentMethod) {
        if (orderId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> rev = findAccount("4050");
            if (asset.isEmpty() || rev.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Radiology Patient";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Radiology payment: " + orderNumber + " — " + patient + " via " + method,
                    "RADIOLOGY_PAYMENT",
                    orderId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Radiology receipt " + orderNumber + " (" + method + ")", "RADIOLOGY"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "Radiology & imaging revenue: " + orderNumber, "RADIOLOGY")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("RADIOLOGY", "RADIOLOGY_PAYMENT", orderId, orderNumber, amount, ex);
            return null;
        }
    }

    /**
     * Auto-posts an IPD patient advance or settlement deposit as unearned liability:
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 2400 Patient Advance Deposits
     *
     * Revenue is recognized cleanly at discharge/final bill settlement via {@link #onIpdBillSettled},
     * avoiding double-counting deposits against final billing.
     */
    @Transactional
    public Long onIpdDepositReceived(
            Long depositId, String receiptNumber, String admissionNumber, String patientName,
            BigDecimal amount, String paymentMethod) {
        if (depositId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "IPD_DEPOSIT", depositId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Account depositLiability = accountingService.ensureSystemAccount(
                    "2400", "Patient Advance Deposits", AccountType.LIABILITY, "ADVANCE_DEPOSIT",
                    NormalBalance.CREDIT, "IPD admission advances and unapplied patient deposits");
            if (asset.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "IPD Patient";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "IPD deposit " + receiptNumber + " (" + admissionNumber + ") — " + patient + " via " + method,
                    "IPD_DEPOSIT",
                    depositId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "IPD deposit " + receiptNumber + " (" + method + ")", "IPD"),
                            new JournalLineRequest(depositLiability.getId(), BigDecimal.ZERO, amount,
                                    "Patient advance deposit: " + admissionNumber, "IPD")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("IPD", "IPD_DEPOSIT", depositId, receiptNumber, amount, ex);
            return null;
        }
    }

    /**
     * Auto-posts IPD revenue recognition when the final inpatient bill is settled:
     *   DR 2400 Patient Advance Deposits (deposits applied up to netBillable)
     *   DR 1100 Accounts Receivable (if any unpaid balance remains)
     *   CR 4030 IPD & Bed Revenue (netBillable)
     *
     * Any excess deposit over netBillable stays in 2400 as a refundable liability until disbursed.
     */
    @Transactional
    public Long onIpdBillSettled(
            Long admissionId, String finalBillNumber, String admissionNumber, String patientName,
            BigDecimal netBillable, BigDecimal totalDepositsPaid) {
        if (admissionId == null || netBillable == null || netBillable.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "IPD_SETTLEMENT", admissionId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Account depositLiability = accountingService.ensureSystemAccount(
                    "2400", "Patient Advance Deposits", AccountType.LIABILITY, "ADVANCE_DEPOSIT",
                    NormalBalance.CREDIT, "IPD admission advances and unapplied patient deposits");
            Optional<Account> ipdRev = findAccount("4030");
            Optional<Account> ar = findAccount("1100");
            if (ipdRev.isEmpty()) return null;

            BigDecimal deposits = totalDepositsPaid != null ? totalDepositsPaid.max(BigDecimal.ZERO) : BigDecimal.ZERO;
            BigDecimal appliedDeposit = deposits.min(netBillable);
            BigDecimal remainingAr = netBillable.subtract(appliedDeposit);

            List<JournalLineRequest> lines = new ArrayList<>();
            if (appliedDeposit.signum() > 0) {
                lines.add(new JournalLineRequest(depositLiability.getId(), appliedDeposit, BigDecimal.ZERO,
                        "Apply patient advance deposits (" + admissionNumber + ")", "IPD"));
            }
            if (remainingAr.signum() > 0) {
                if (ar.isEmpty()) return null;
                lines.add(new JournalLineRequest(ar.get().getId(), remainingAr, BigDecimal.ZERO,
                        "IPD balance receivable (" + finalBillNumber + ")", "IPD"));
            }
            lines.add(new JournalLineRequest(ipdRev.get().getId(), BigDecimal.ZERO, netBillable,
                    "IPD final bill revenue: " + finalBillNumber + " (" + admissionNumber + ")", "IPD"));

            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "IPD Patient";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.SALES_AUTO,
                    LocalDate.now(),
                    "IPD final bill settled: " + finalBillNumber + " (" + admissionNumber + ") — " + patient,
                    "IPD_SETTLEMENT",
                    admissionId,
                    true,
                    lines
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("IPD", "IPD_SETTLEMENT", admissionId, finalBillNumber != null ? finalBillNumber : admissionNumber, netBillable, ex);
            return null;
        }
    }

    /**
     * Auto-posts a Pharmacy POS dispense:
     * 1) Revenue + Output VAT + Cash/AR (skipped if BILLED_TO_IPD so IPD final settlement books revenue once):
     *    DR 1010/1020/1030 Cash/Bank/Wallet (applied cash, excluding change given back)
     *    DR 1100 Accounts Receivable (unpaid credit balance, if any)
     *    CR 4040 Pharmacy Sales Revenue (netTotal - vatAmount)
     *    CR 2100 VAT Payable (vatAmount, if > 0)
     * 2) Cost of Goods Sold (always posted when totalCogs > 0, including IPD dispenses, because physical stock left inventory):
     *    DR 5010 Cost of Medicines & Consumables
     *    CR 1200 Pharmacy & Lab Inventory
     */
    @Transactional
    public void onPharmacySaleDispensed(PharmacySale sale, BigDecimal totalCogs) {
        if (sale == null || sale.getId() == null) return;
        try {
            accountingService.ensureInitialized();

            // 1. Revenue + Cash/AR + Output VAT (non-IPD sales only)
            boolean billedToIpd = "BILLED_TO_IPD".equalsIgnoreCase(sale.getStatus());
            BigDecimal netTotal = sale.getNetTotal() != null ? sale.getNetTotal() : BigDecimal.ZERO;
            if (!billedToIpd && netTotal.signum() > 0 && journalEntryRepository
                    .findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                            "PHARMACY_SALE", sale.getId(), JournalStatus.POSTED).isEmpty()) {
                Optional<Account> rev = findAccount("4040");
                Optional<Account> ar = findAccount("1100");
                Optional<Account> asset = findAccount(assetCodeForB2bMethod(sale.getPaymentMethod()));
                if (rev.isPresent() && ar.isPresent() && asset.isPresent()) {
                    BigDecimal paid = sale.getPaidAmount() != null ? sale.getPaidAmount().max(BigDecimal.ZERO) : BigDecimal.ZERO;
                    BigDecimal appliedCash = "CREDIT".equalsIgnoreCase(sale.getPaymentMethod()) && paid.signum() == 0
                            ? BigDecimal.ZERO : paid.min(netTotal);
                    BigDecimal creditDue = netTotal.subtract(appliedCash);
                    BigDecimal vat = sale.getVatAmount() != null ? sale.getVatAmount().max(BigDecimal.ZERO) : BigDecimal.ZERO;
                    BigDecimal netRev = netTotal.subtract(vat).max(BigDecimal.ZERO);

                    List<JournalLineRequest> lines = new ArrayList<>();
                    if (appliedCash.signum() > 0) {
                        lines.add(new JournalLineRequest(asset.get().getId(), appliedCash, BigDecimal.ZERO,
                                "Pharmacy receipt " + sale.getInvoiceNumber() + " (" + sale.getPaymentMethod() + ")", "PHARMACY"));
                    }
                    if (creditDue.signum() > 0) {
                        lines.add(new JournalLineRequest(ar.get().getId(), creditDue, BigDecimal.ZERO,
                                "Pharmacy credit due: " + sale.getInvoiceNumber(), "PHARMACY"));
                    }
                    if (netRev.signum() > 0) {
                        lines.add(new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, netRev,
                                "Pharmacy sales revenue: " + sale.getInvoiceNumber(), "PHARMACY"));
                    }
                    if (vat.signum() > 0) {
                        Optional<Account> vatAcc = findAccount("2100");
                        if (vatAcc.isPresent()) {
                            lines.add(new JournalLineRequest(vatAcc.get().getId(), BigDecimal.ZERO, vat,
                                    "Output VAT on " + sale.getInvoiceNumber(), "PHARMACY"));
                        } else {
                            lines.add(new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, vat,
                                    "Pharmacy sales (incl. VAT): " + sale.getInvoiceNumber(), "PHARMACY"));
                        }
                    }

                    accountingService.createSystemJournal(new JournalCreateRequest(
                            VoucherType.SALES_AUTO,
                            LocalDate.now(),
                            "Pharmacy sale: " + sale.getInvoiceNumber() + " — " + sale.getCustomerName(),
                            "PHARMACY_SALE",
                            sale.getId(),
                            true,
                            lines
                    ));
                }
            }

            // 2. Medicine COGS (DR 5010 / CR 1200)
            if (totalCogs != null && totalCogs.signum() > 0 && journalEntryRepository
                    .findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                            "PHARMACY_COGS", sale.getId(), JournalStatus.POSTED).isEmpty()) {
                Optional<Account> cogs = findAccount("5010");
                Optional<Account> inv = findAccount("1200");
                if (cogs.isPresent() && inv.isPresent()) {
                    accountingService.createSystemJournal(new JournalCreateRequest(
                            VoucherType.JOURNAL,
                            LocalDate.now(),
                            "Pharmacy COGS: " + sale.getInvoiceNumber() + " (" + sale.getItems().size() + " item(s))",
                            "PHARMACY_COGS",
                            sale.getId(),
                            true,
                            List.of(
                                    new JournalLineRequest(cogs.get().getId(), totalCogs, BigDecimal.ZERO,
                                            "Cost of medicines dispensed: " + sale.getInvoiceNumber(), "PHARMACY"),
                                    new JournalLineRequest(inv.get().getId(), BigDecimal.ZERO, totalCogs,
                                            "Reduce pharmacy inventory: " + sale.getInvoiceNumber(), "PHARMACY")
                            )
                    ));
                }
            }
        } catch (Exception ex) {
            recordFailure("PHARMACY", "PHARMACY_SALE", sale.getId(), sale.getInvoiceNumber(), sale.getNetTotal(), ex);
        }
    }

    /**
     * Auto-posts subsequent collection against a credit/partial Pharmacy sale:
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 1100 Accounts Receivable
     */
    @Transactional
    public void onPharmacySalePaymentCollected(PharmacySale sale, BigDecimal appliedAmount, String paymentMethod) {
        if (sale == null || sale.getId() == null || appliedAmount == null || appliedAmount.signum() <= 0) return;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> ar = findAccount("1100");
            if (asset.isEmpty() || ar.isEmpty()) return;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Pharmacy credit payment: " + sale.getInvoiceNumber() + " — " + sale.getCustomerName() + " via " + method,
                    "PHARMACY_RECEIPT",
                    sale.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), appliedAmount, BigDecimal.ZERO,
                                    "Pharmacy credit receipt " + sale.getInvoiceNumber() + " (" + method + ")", "PHARMACY"),
                            new JournalLineRequest(ar.get().getId(), BigDecimal.ZERO, appliedAmount,
                                    "Clear Pharmacy AR " + sale.getInvoiceNumber(), "PHARMACY")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("PHARMACY", "PHARMACY_RECEIPT", sale.getId(), sale.getInvoiceNumber(), appliedAmount, ex);
        }
    }

    /**
     * Auto-posts a Pharmacy Patient Sale Return (IRD Credit Note):
     * 1) Revenue + VAT Reversal (skipped if refunded via IPD_FOLIO):
     *    DR 4040 Pharmacy Sales Revenue (netRefund - vatAmount)
     *    DR 2100 VAT Payable (vatAmount, if > 0)
     *    CR 1010/1020/1030 Cash/Bank/Wallet (or 1100 AR if CREDIT/CREDIT_NOTE)
     * 2) Inventory Restock / COGS Reversal (always posted when restoredCogs > 0):
     *    DR 1200 Pharmacy & Lab Inventory
     *    CR 5010 Cost of Medicines & Consumables
     */
    @Transactional
    public void onPharmacySaleReturned(PharmacySaleReturn saleReturn, BigDecimal restoredCogs) {
        if (saleReturn == null || saleReturn.getId() == null) return;
        try {
            accountingService.ensureInitialized();

            boolean ipdFolio = "IPD_FOLIO".equalsIgnoreCase(saleReturn.getRefundMethod());
            BigDecimal netRefund = saleReturn.getNetRefundAmount() != null ? saleReturn.getNetRefundAmount() : BigDecimal.ZERO;
            if (!ipdFolio && netRefund.signum() > 0 && journalEntryRepository
                    .findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                            "PHARMACY_SALE_RETURN", saleReturn.getId(), JournalStatus.POSTED).isEmpty()) {
                Optional<Account> rev = findAccount("4040");
                String creditCode = ("CREDIT".equalsIgnoreCase(saleReturn.getRefundMethod())
                        || "CREDIT_NOTE".equalsIgnoreCase(saleReturn.getRefundMethod()))
                        ? "1100" : assetCodeForB2bMethod(saleReturn.getRefundMethod());
                Optional<Account> refundAcc = findAccount(creditCode);
                if (rev.isPresent() && refundAcc.isPresent()) {
                    BigDecimal vat = saleReturn.getVatAmount() != null ? saleReturn.getVatAmount().max(BigDecimal.ZERO) : BigDecimal.ZERO;
                    BigDecimal base = netRefund.subtract(vat).max(BigDecimal.ZERO);

                    List<JournalLineRequest> lines = new ArrayList<>();
                    if (base.signum() > 0) {
                        lines.add(new JournalLineRequest(rev.get().getId(), base, BigDecimal.ZERO,
                                "Pharmacy sales return: " + saleReturn.getCreditNoteNumber(), "PHARMACY"));
                    }
                    if (vat.signum() > 0) {
                        Optional<Account> vatAcc = findAccount("2100");
                        if (vatAcc.isPresent()) {
                            lines.add(new JournalLineRequest(vatAcc.get().getId(), vat, BigDecimal.ZERO,
                                    "Output VAT reversed: " + saleReturn.getCreditNoteNumber(), "PHARMACY"));
                        } else {
                            lines.add(new JournalLineRequest(rev.get().getId(), vat, BigDecimal.ZERO,
                                    "Pharmacy sales return (incl. VAT): " + saleReturn.getCreditNoteNumber(), "PHARMACY"));
                        }
                    }
                    lines.add(new JournalLineRequest(refundAcc.get().getId(), BigDecimal.ZERO, netRefund,
                            "Refund " + saleReturn.getCreditNoteNumber() + " via " + saleReturn.getRefundMethod(), "PHARMACY"));

                    accountingService.createSystemJournal(new JournalCreateRequest(
                            VoucherType.PAYMENT,
                            LocalDate.now(),
                            "Pharmacy credit note " + saleReturn.getCreditNoteNumber()
                                    + " against " + saleReturn.getOriginalInvoiceNumber(),
                            "PHARMACY_SALE_RETURN",
                            saleReturn.getId(),
                            true,
                            lines
                    ));
                }
            }

            if (restoredCogs != null && restoredCogs.signum() > 0 && journalEntryRepository
                    .findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                            "PHARMACY_RETURN_COGS", saleReturn.getId(), JournalStatus.POSTED).isEmpty()) {
                Optional<Account> inv = findAccount("1200");
                Optional<Account> cogs = findAccount("5010");
                if (inv.isPresent() && cogs.isPresent()) {
                    accountingService.createSystemJournal(new JournalCreateRequest(
                            VoucherType.JOURNAL,
                            LocalDate.now(),
                            "Pharmacy return inventory restock: " + saleReturn.getCreditNoteNumber(),
                            "PHARMACY_RETURN_COGS",
                            saleReturn.getId(),
                            true,
                            List.of(
                                    new JournalLineRequest(inv.get().getId(), restoredCogs, BigDecimal.ZERO,
                                            "Restock returned medicines: " + saleReturn.getCreditNoteNumber(), "PHARMACY"),
                                    new JournalLineRequest(cogs.get().getId(), BigDecimal.ZERO, restoredCogs,
                                            "Reverse COGS on return: " + saleReturn.getCreditNoteNumber(), "PHARMACY")
                            )
                    ));
                }
            }
        } catch (Exception ex) {
            recordFailure("PHARMACY", "PHARMACY_SALE_RETURN", saleReturn.getId(),
                    saleReturn.getCreditNoteNumber(), saleReturn.getNetRefundAmount(), ex);
        }
    }

    /**
     * Auto-posts a Pharmacy Wholesaler Debit Note (returning expired/damaged stock to supplier):
     *   DR 2010 Accounts Payable (Suppliers)
     *   CR 1200 Pharmacy & Lab Inventory
     */
    @Transactional
    public void onPharmacySupplierReturned(PharmacySupplierReturn supReturn) {
        if (supReturn == null || supReturn.getId() == null
                || supReturn.getTotalAmount() == null || supReturn.getTotalAmount().signum() <= 0) {
            return;
        }
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "PHARMACY_SUPPLIER_RETURN", supReturn.getId(), JournalStatus.POSTED).isPresent()) {
                return;
            }
            Optional<Account> ap = findAccount("2010");
            Optional<Account> inv = findAccount("1200");
            if (ap.isEmpty() || inv.isEmpty()) return;

            BigDecimal amount = supReturn.getTotalAmount();
            String wholesaler = supReturn.getWholesalerName() != null ? supReturn.getWholesalerName() : "Wholesaler";
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    supReturn.getReturnDate() != null ? supReturn.getReturnDate() : LocalDate.now(),
                    "Pharmacy supplier return " + supReturn.getDebitNoteNumber() + " — " + wholesaler,
                    "PHARMACY_SUPPLIER_RETURN",
                    supReturn.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(ap.get().getId(), amount, BigDecimal.ZERO,
                                    "Reduce wholesaler AP: " + wholesaler + " (" + supReturn.getDebitNoteNumber() + ")", "PHARMACY"),
                            new JournalLineRequest(inv.get().getId(), BigDecimal.ZERO, amount,
                                    "Stock returned to wholesaler: " + supReturn.getDebitNoteNumber(), "PHARMACY")
                    )
            ));
        } catch (Exception ex) {
            recordFailure("PHARMACY", "PHARMACY_SUPPLIER_RETURN", supReturn.getId(),
                    supReturn.getDebitNoteNumber(), supReturn.getTotalAmount(), ex);
        }
    }

    /**
     * Auto-posts a Lab Inventory Supplier payment recorded in {@code SupplierLedgerService}:
     *   DR 2010 Accounts Payable (Suppliers)
     *   CR 1020 Bank / 1010 Cash / 1030 Digital Wallet
     */
    @Transactional
    public Long onSupplierPaymentRecorded(
            Long ledgerEntryId, String supplierName, BigDecimal amount,
            LocalDate entryDate, String referenceNo, String description) {
        if (ledgerEntryId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "SUPPLIER_PAYMENT", ledgerEntryId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Optional<Account> ap = findAccount("2010");
            String assetCode = inferSupplierPaymentAssetCode(referenceNo, description);
            Optional<Account> asset = findAccount(assetCode);
            if (ap.isEmpty() || asset.isEmpty()) return null;

            String refNote = (referenceNo != null && !referenceNo.isBlank()) ? " [Ref: " + referenceNo + "]" : "";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    entryDate != null ? entryDate : LocalDate.now(),
                    "Supplier payment to " + supplierName + refNote,
                    "SUPPLIER_PAYMENT",
                    ledgerEntryId,
                    true,
                    List.of(
                            new JournalLineRequest(ap.get().getId(), amount, BigDecimal.ZERO,
                                    "Clear supplier payable: " + supplierName + refNote, "LAB"),
                            new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, amount,
                                    "Paid " + supplierName + " via " + asset.get().getName(), "LAB")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("INVENTORY", "SUPPLIER_PAYMENT", ledgerEntryId, supplierName, amount, ex);
            return null;
        }
    }

    /**
     * Auto-posts direct Dermatology consultation fee collection (registration payment or desk fee collection
     * before an official IRD invoice is issued):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4060 Dermatology & Aesthetics Revenue
     */
    @Transactional
    public Long onDermVisitFeeCollected(
            Long visitId, String visitNumber, String patientName, BigDecimal amount, String paymentMethod) {
        if (visitId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> rev = findAccount("4060");
            if (asset.isEmpty() || rev.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Dermatology Patient";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Dermatology consultation fee: " + visitNumber + " — " + patient + " via " + method,
                    "DERM_VISIT_FEE",
                    visitId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Dermatology receipt " + visitNumber + " (" + method + ")", "DERMATOLOGY"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "Dermatology consultation revenue: " + visitNumber, "DERMATOLOGY")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_VISIT_FEE", visitId, visitNumber, amount, ex);
            return null;
        }
    }

    /**
     * Reverses prior standalone DERM_VISIT_FEE receipt journals before an official IRD department
     * invoice is issued via {@code InvoiceService}, guaranteeing zero double-counting.
     */
    @Transactional
    public void reverseDermVisitFeeJournals(Long visitId, String invoiceNumber) {
        if (visitId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "DERM_VISIT_FEE", visitId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD Dermatology invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_VISIT_FEE_SUPERSEDE", visitId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts direct Dermatology laser / aesthetic procedure session payment (when no IRD invoice is linked yet):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4060 Dermatology & Aesthetics Revenue
     */
    @Transactional
    public Long onDermSessionPaymentCollected(
            Long sessionId, String sessionNumber, String patientName, String procedureName,
            BigDecimal amount, String paymentMethod) {
        if (sessionId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> rev = findAccount("4060");
            if (asset.isEmpty() || rev.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Dermatology Patient";
            String proc = (procedureName != null && !procedureName.isBlank()) ? procedureName : "Procedure";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Dermatology procedure payment: " + sessionNumber + " (" + proc + ") — " + patient + " via " + method,
                    "DERM_SESSION_FEE",
                    sessionId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Dermatology procedure receipt " + sessionNumber + " (" + method + ")", "DERMATOLOGY"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "Dermatology & laser revenue: " + proc + " (" + sessionNumber + ")", "DERMATOLOGY")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_SESSION_FEE", sessionId, sessionNumber, amount, ex);
            return null;
        }
    }

    /**
     * Reverses prior standalone DERM_SESSION_FEE receipt journals before an official IRD department
     * invoice is issued for that procedure session, guaranteeing zero double-counting.
     */
    @Transactional
    public void reverseDermSessionFeeJournals(Long sessionId, String invoiceNumber) {
        if (sessionId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "DERM_SESSION_FEE", sessionId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD Dermatology invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_SESSION_FEE_SUPERSEDE", sessionId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts direct Hair Transplant (FUE / DHI) payment collection (when no IRD invoice is linked yet):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4060 Dermatology & Aesthetics Revenue
     * Uses its own {@code DERM_HAIR_TRANSPLANT_FEE} reference type so IDs never collide with {@code DERM_SESSION_FEE}.
     */
    @Transactional
    public Long onDermHairTransplantPaymentCollected(
            Long htId, String caseNumber, String patientName, String summary,
            BigDecimal amount, String paymentMethod) {
        if (htId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> rev = findAccount("4060");
            if (asset.isEmpty() || rev.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "Dermatology Patient";
            String desc = (summary != null && !summary.isBlank()) ? summary : "Hair Transplant";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Hair transplant payment: " + caseNumber + " (" + desc + ") — " + patient + " via " + method,
                    "DERM_HAIR_TRANSPLANT_FEE",
                    htId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Hair transplant receipt " + caseNumber + " (" + method + ")", "DERMATOLOGY"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "Hair transplant revenue: " + desc + " (" + caseNumber + ")", "DERMATOLOGY")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_HAIR_TRANSPLANT_FEE", htId, caseNumber, amount, ex);
            return null;
        }
    }

    /**
     * Reverses prior standalone DERM_HAIR_TRANSPLANT_FEE receipt journals before an official IRD invoice
     * is issued or when a paid hair transplant case is cancelled.
     */
    @Transactional
    public void reverseDermHairTransplantFeeJournals(Long htId, String reason) {
        if (htId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "DERM_HAIR_TRANSPLANT_FEE", htId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        (reason != null && !reason.isBlank()) ? reason : "Reversed hair transplant receipt");
            }
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_HAIR_TRANSPLANT_FEE_REVERSE", htId, reason, BigDecimal.ZERO, ex);
        }
    }

    /**
     * Auto-posts a Dermatology / Hair Transplant / Laser Specialist commission payout settlement:
     *   DR 5046 Dermatology & Aesthetic Specialist Payouts (gross payout)
     *   CR 2150 TDS Payable (if withholding tax applies)
     *   CR 1010/1020/1030 Cash / Bank / Digital Wallet (net payable)
     */
    @Transactional
    public Long onDermProviderPayoutPaid(
            Long payoutId, String payoutNumber, String providerName,
            BigDecimal amount, String paymentMethod, LocalDate entryDate) {
        return onDermProviderPayoutPaid(payoutId, payoutNumber, providerName, amount, BigDecimal.ZERO, paymentMethod, entryDate);
    }

    @Transactional
    public Long onDermProviderPayoutPaid(
            Long payoutId, String payoutNumber, String providerName,
            BigDecimal grossPayout, BigDecimal tdsAmount, String paymentMethod, LocalDate entryDate) {
        if (payoutId == null || grossPayout == null || grossPayout.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            if (journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                    "DERM_PROVIDER_PAYOUT", payoutId, JournalStatus.POSTED).isPresent()) {
                return null;
            }
            Account exp = accountingService.ensureSystemAccount(
                    "5046", "Dermatology & Aesthetic Specialist Payouts",
                    AccountType.EXPENSE, "PAYOUT", NormalBalance.DEBIT,
                    "Commission payouts to visiting dermatologists, hair transplant surgeons & laser therapists");
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            if (asset.isEmpty()) return null;

            BigDecimal tds = tdsAmount != null && tdsAmount.signum() > 0 ? tdsAmount.min(grossPayout) : BigDecimal.ZERO;
            BigDecimal netCash = grossPayout.subtract(tds).max(BigDecimal.ZERO);
            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "BANK_TRANSFER";

            java.util.ArrayList<JournalLineRequest> lines = new java.util.ArrayList<>();
            lines.add(new JournalLineRequest(exp.getId(), grossPayout, BigDecimal.ZERO,
                    "Dermatology payout: " + providerName + " (" + payoutNumber + ")", "DERMATOLOGY"));
            if (tds.signum() > 0) {
                Account tdsPayable = accountingService.ensureSystemAccount(
                        "2150", "TDS Payable (Withholding Tax)",
                        AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT,
                        "Nepal withholding tax (TDS) deducted on specialist/consultant payouts");
                lines.add(new JournalLineRequest(tdsPayable.getId(), BigDecimal.ZERO, tds,
                        "TDS withheld on payout " + payoutNumber + " — " + providerName, "DERMATOLOGY"));
            }
            if (netCash.signum() > 0) {
                lines.add(new JournalLineRequest(asset.get().getId(), BigDecimal.ZERO, netCash,
                        "Net paid to " + providerName + " via " + method, "DERMATOLOGY"));
            }

            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    entryDate != null ? entryDate : LocalDate.now(),
                    "Dermatology specialist payout " + payoutNumber + " — " + providerName + " via " + method
                            + (tds.signum() > 0 ? " (TDS " + tds + ")" : ""),
                    "DERM_PROVIDER_PAYOUT",
                    payoutId,
                    true,
                    lines
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("DERMATOLOGY", "DERM_PROVIDER_PAYOUT", payoutId, payoutNumber, grossPayout, ex);
            return null;
        }
    }

    /**
     * Auto-posts direct OPD Minor Procedure payment collection (before an official IRD invoice is issued):
     *   DR 1010/1020/1030 Cash / Bank / Digital Wallet
     *   CR 4020 OPD Consultation & Procedure Revenue
     */
    @Transactional
    public Long onOpdProcedureCollected(
            Long orderId, String orderNumber, String patientName, String procedureName,
            BigDecimal amount, String paymentMethod) {
        if (orderId == null || amount == null || amount.signum() <= 0) return null;
        try {
            accountingService.ensureInitialized();
            Optional<Account> asset = findAccount(assetCodeForB2bMethod(paymentMethod));
            Optional<Account> rev = findAccount("4020");
            if (asset.isEmpty() || rev.isEmpty()) return null;

            String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.toUpperCase() : "CASH";
            String patient = (patientName != null && !patientName.isBlank()) ? patientName : "OPD Patient";
            String proc = (procedureName != null && !procedureName.isBlank()) ? procedureName : "Procedure";
            var posted = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "OPD procedure fee: " + orderNumber + " (" + proc + ") — " + patient + " via " + method,
                    "OPD_PROCEDURE",
                    orderId,
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "OPD procedure receipt " + orderNumber + " (" + method + ")", "OPD"),
                            new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, amount,
                                    "OPD procedure revenue: " + proc + " (" + orderNumber + ")", "OPD")
                    )
            ));
            return posted.id();
        } catch (Exception ex) {
            recordFailure("OPD", "OPD_PROCEDURE", orderId, orderNumber, amount, ex);
            return null;
        }
    }

    /**
     * Reverses prior standalone OPD_PROCEDURE receipt journals when superseded by an official IRD invoice.
     */
    @Transactional
    public void reverseOpdProcedureJournals(Long orderId, String invoiceNumber) {
        if (orderId == null) return;
        try {
            int guard = 0;
            while (guard++ < 10) {
                var existing = journalEntryRepository.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(
                        "OPD_PROCEDURE", orderId, JournalStatus.POSTED);
                if (existing.isEmpty()) break;
                accountingService.reverseJournal(existing.get().getId(),
                        "Superseded by official IRD OPD Procedure invoice " + (invoiceNumber != null ? invoiceNumber : ""));
            }
        } catch (Exception ex) {
            recordFailure("OPD", "OPD_PROCEDURE_SUPERSEDE", orderId, invoiceNumber, BigDecimal.ZERO, ex);
        }
    }

    private Optional<Account> findAccount(String code) {
        Long org = TenantContext.get();
        if (org != null) {
            Optional<Account> scoped = accountRepository.findByOrganizationIdAndCode(org, code);
            if (scoped.isPresent()) return scoped;
        }
        return accountRepository.findByCode(code);
    }

    private static String inferSupplierPaymentAssetCode(String referenceNo, String description) {
        String combined = ((referenceNo != null ? referenceNo : "") + " " + (description != null ? description : ""))
                .toUpperCase();
        if (combined.contains("ESEWA") || combined.contains("KHALTI") || combined.contains("FONEPAY")
                || combined.contains("WALLET") || combined.contains("QR") || combined.contains("CARD")) {
            return "1030";
        }
        if (combined.contains("CASH")) {
            return "1010";
        }
        if (combined.contains("BANK") || combined.contains("CHQ") || combined.contains("CHEQUE")
                || combined.contains("IPS") || combined.contains("RTGS") || combined.contains("NEFT")
                || (referenceNo != null && !referenceNo.isBlank())) {
            return "1020";
        }
        return "1010";
    }

    private static String assetCodeForPaymentMethod(PaymentMethod method) {
        if (method == null) return "1010";
        return switch (method) {
            case BANK_TRANSFER, CHEQUE -> "1020";
            case DIGITAL_WALLET, CARD -> "1030";
            default -> "1010";
        };
    }
}
