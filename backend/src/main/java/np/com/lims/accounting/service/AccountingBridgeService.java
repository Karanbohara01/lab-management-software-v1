package np.com.lims.accounting.service;

import np.com.lims.accounting.dto.AccountingDtos.JournalCreateRequest;
import np.com.lims.accounting.dto.AccountingDtos.JournalLineRequest;
import np.com.lims.accounting.entity.Account;
import np.com.lims.accounting.entity.JournalEntry;
import np.com.lims.accounting.entity.JournalStatus;
import np.com.lims.accounting.entity.VoucherType;
import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.accounting.repository.JournalEntryRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Automatically posts balanced double-entry journal vouchers when clinical/billing
 * transactions occur (invoices issued, payments collected, invoices cancelled).
 */
@Service
public class AccountingBridgeService {

    private static final Logger log = LoggerFactory.getLogger(AccountingBridgeService.class);

    private final AccountingService accountingService;
    private final AccountRepository accountRepository;
    private final JournalEntryRepository journalEntryRepository;

    public AccountingBridgeService(
            AccountingService accountingService,
            AccountRepository accountRepository,
            JournalEntryRepository journalEntryRepository) {
        this.accountingService = accountingService;
        this.accountRepository = accountRepository;
        this.journalEntryRepository = journalEntryRepository;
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

            BigDecimal total = invoice.getTotalAmount();
            BigDecimal tax = invoice.getTaxAmount() != null ? invoice.getTaxAmount() : BigDecimal.ZERO;
            BigDecimal netRev = total.subtract(tax);

            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(ar.get().getId(), total, BigDecimal.ZERO,
                    "Invoice " + invoice.getInvoiceNumber(), invoice.getSourceModule()));
            if (netRev.signum() > 0) {
                lines.add(new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, netRev,
                        invoice.getSourceModule() + " revenue", invoice.getSourceModule()));
            }
            if (tax.signum() > 0) {
                Optional<Account> vatAcc = accountRepository.findByCode("2100");
                if (vatAcc.isPresent()) {
                    lines.add(new JournalLineRequest(vatAcc.get().getId(), BigDecimal.ZERO, tax,
                            "VAT on " + invoice.getInvoiceNumber(), invoice.getSourceModule()));
                } else if (netRev.signum() > 0) {
                    // Fallback: keep balanced if VAT account was removed
                    lines.set(1, new JournalLineRequest(rev.get().getId(), BigDecimal.ZERO, total,
                            invoice.getSourceModule() + " revenue", invoice.getSourceModule()));
                }
            }
            accountingService.createJournal(new JournalCreateRequest(
                    VoucherType.SALES_AUTO,
                    LocalDate.now(),
                    "Invoice issued: " + invoice.getInvoiceNumber() + " (" + invoice.getSourceModule() + ")",
                    "INVOICE",
                    invoice.getId(),
                    true,
                    lines
            ));
        } catch (Exception ex) {
            log.warn("Auto-posting invoice {} to accounting failed: {}", invoice != null ? invoice.getId() : null, ex.getMessage());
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

            accountingService.createJournal(new JournalCreateRequest(
                    VoucherType.RECEIPT,
                    LocalDate.now(),
                    "Payment received for " + invoice.getInvoiceNumber() + " via " + (method != null ? method.name() : "CASH"),
                    "INVOICE_PAYMENT",
                    invoice.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(asset.get().getId(), amount, BigDecimal.ZERO,
                                    "Receipt " + invoice.getInvoiceNumber(), invoice.getSourceModule()),
                            new JournalLineRequest(ar.get().getId(), BigDecimal.ZERO, amount,
                                    "Clear AR " + invoice.getInvoiceNumber(), invoice.getSourceModule())
                    )
            ));
        } catch (Exception ex) {
            log.warn("Auto-posting payment for invoice {} failed: {}", invoice != null ? invoice.getId() : null, ex.getMessage());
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
            log.warn("Auto-reversing invoice {} in accounting failed: {}", invoice != null ? invoice.getId() : null, ex.getMessage());
        }
    }

    /**
     * Posts monthly payroll accrual to General Ledger:
     * DR 5030 Staff Salaries & Benefits (Gross + Employer SSF)
     * CR 2300 Staff Salary & SSF Payable (Net Pay + Employee SSF + Employer SSF)
     * CR 2110 TDS Payable (Income Tax / SST withheld)
     * CR 4090 Other Operating Income (Other deductions / recoveries, if any)
     */
    @Transactional
    public Long onPayrollApproved(
            Long payrollRunId,
            String runNumber,
            String periodLabel,
            BigDecimal totalGross,
            BigDecimal totalSsfEmployee,
            BigDecimal totalSsfEmployer,
            BigDecimal totalTds,
            BigDecimal otherDeductions,
            BigDecimal totalNetPay) {
        try {
            accountingService.ensureInitialized();
            BigDecimal grossPlusEmprSsf = totalGross.add(totalSsfEmployer);
            if (grossPlusEmprSsf.signum() <= 0) return null;

            Optional<Account> salaryExp = accountRepository.findByCode("5030");
            Optional<Account> salaryPayable = accountRepository.findByCode("2300");
            Optional<Account> tdsPayable = accountRepository.findByCode("2110");
            if (salaryExp.isEmpty() || salaryPayable.isEmpty()) return null;

            BigDecimal ssfAndNetPayable = totalNetPay.add(totalSsfEmployee).add(totalSsfEmployer);
            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(salaryExp.get().getId(), grossPlusEmprSsf, BigDecimal.ZERO,
                    "Payroll " + runNumber + " (" + periodLabel + ") gross + employer SSF", "HR"));
            if (ssfAndNetPayable.signum() > 0) {
                lines.add(new JournalLineRequest(salaryPayable.get().getId(), BigDecimal.ZERO, ssfAndNetPayable,
                        "Net salaries + SSF payable (" + periodLabel + ")", "HR"));
            }
            if (totalTds.signum() > 0 && tdsPayable.isPresent()) {
                lines.add(new JournalLineRequest(tdsPayable.get().getId(), BigDecimal.ZERO, totalTds,
                        "Payroll TDS / SST withheld (" + periodLabel + ")", "HR"));
            }
            if (otherDeductions != null && otherDeductions.signum() > 0) {
                Optional<Account> otherAcc = accountRepository.findByCode("4090");
                if (otherAcc.isPresent()) {
                    lines.add(new JournalLineRequest(otherAcc.get().getId(), BigDecimal.ZERO, otherDeductions,
                            "Other payroll deductions (" + periodLabel + ")", "HR"));
                }
            }

            var created = accountingService.createJournal(new JournalCreateRequest(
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
            log.warn("Auto-posting payroll {} to accounting failed: {}", runNumber, ex.getMessage());
            return null;
        }
    }

    @Transactional
    public void onPayrollPaid(Long payrollRunId, String runNumber, String periodLabel, BigDecimal totalNetPay, Long paymentAccountId) {
        try {
            if (totalNetPay == null || totalNetPay.signum() <= 0) return;
            accountingService.ensureInitialized();
            Optional<Account> salaryPayable = accountRepository.findByCode("2300");
            Optional<Account> bankOrCash = paymentAccountId != null
                    ? accountRepository.findById(paymentAccountId)
                    : accountRepository.findByCode("1020").or(() -> accountRepository.findByCode("1010"));
            if (salaryPayable.isEmpty() || bankOrCash.isEmpty()) return;

            accountingService.createJournal(new JournalCreateRequest(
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
        } catch (Exception ex) {
            log.warn("Auto-posting payroll disbursement {} failed: {}", runNumber, ex.getMessage());
        }
    }

    private static String revenueCodeForModule(String sourceModule) {
        if (sourceModule == null) return "4010";
        return switch (sourceModule.toUpperCase()) {
            case "OPD" -> "4020";
            case "IPD" -> "4030";
            case "PHARMACY" -> "4040";
            case "RADIOLOGY" -> "4050";
            case "DERMATOLOGY" -> "4060";
            case "DENTAL" -> "4070";
            default -> "4010";
        };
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
