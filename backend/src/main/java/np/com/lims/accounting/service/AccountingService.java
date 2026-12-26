package np.com.lims.accounting.service;

import np.com.lims.accounting.dto.AccountingDtos.*;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.repository.*;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.inventory.SupplierRepository;
import np.com.lims.inventory.entity.Supplier;
import np.com.lims.pathologyops.entity.LabB2bPartner;
import np.com.lims.pathologyops.repository.LabB2bPartnerRepository;
import np.com.lims.pharmacy.entity.PharmacyPurchase;
import np.com.lims.pharmacy.repository.PharmacyPurchaseRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AccountingService {

    private static final String MODULE = "ACCOUNTING";

    private final FiscalYearRepository fiscalYearRepository;
    private final AccountRepository accountRepository;
    private final JournalEntryRepository journalEntryRepository;
    private final JournalLineRepository journalLineRepository;
    private final ExpenseRepository expenseRepository;
    private final AccountingBridgeFailureRepository bridgeFailureRepository;
    private final InvoiceRepository invoiceRepository;
    private final LabB2bPartnerRepository b2bPartnerRepository;
    private final SupplierRepository supplierRepository;
    private final PharmacyPurchaseRepository pharmacyPurchaseRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    @Autowired
    public AccountingService(
            FiscalYearRepository fiscalYearRepository,
            AccountRepository accountRepository,
            JournalEntryRepository journalEntryRepository,
            JournalLineRepository journalLineRepository,
            ExpenseRepository expenseRepository,
            AccountingBridgeFailureRepository bridgeFailureRepository,
            InvoiceRepository invoiceRepository,
            LabB2bPartnerRepository b2bPartnerRepository,
            SupplierRepository supplierRepository,
            PharmacyPurchaseRepository pharmacyPurchaseRepository,
            SequenceService sequenceService,
            AuditService auditService) {
        this.fiscalYearRepository = fiscalYearRepository;
        this.accountRepository = accountRepository;
        this.journalEntryRepository = journalEntryRepository;
        this.journalLineRepository = journalLineRepository;
        this.expenseRepository = expenseRepository;
        this.bridgeFailureRepository = bridgeFailureRepository;
        this.invoiceRepository = invoiceRepository;
        this.b2bPartnerRepository = b2bPartnerRepository;
        this.supplierRepository = supplierRepository;
        this.pharmacyPurchaseRepository = pharmacyPurchaseRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    /** Backwards-compatible constructor for unit tests that omit supplier/pharmacy repositories. */
    public AccountingService(
            FiscalYearRepository fiscalYearRepository,
            AccountRepository accountRepository,
            JournalEntryRepository journalEntryRepository,
            JournalLineRepository journalLineRepository,
            ExpenseRepository expenseRepository,
            AccountingBridgeFailureRepository bridgeFailureRepository,
            InvoiceRepository invoiceRepository,
            LabB2bPartnerRepository b2bPartnerRepository,
            SequenceService sequenceService,
            AuditService auditService) {
        this(fiscalYearRepository, accountRepository, journalEntryRepository, journalLineRepository,
                expenseRepository, bridgeFailureRepository, invoiceRepository, b2bPartnerRepository,
                null, null, sequenceService, auditService);
    }

    /** Ensures any newly provisioned clinic has default fiscal years and Hospital Chart of Accounts. */
    @Transactional
    public void ensureInitialized() {
        TenantContext.require();
        if (fiscalYearRepository.count() == 0) {
            LocalDate today = LocalDate.now();
            boolean in2082 = !today.isBefore(LocalDate.of(2025, 7, 16)) && !today.isAfter(LocalDate.of(2026, 7, 15));

            FiscalYear fy82 = new FiscalYear();
            fy82.setCode("2082/83");
            fy82.setName("FY 2082/83 BS");
            fy82.setStartDate(LocalDate.of(2025, 7, 16));
            fy82.setEndDate(LocalDate.of(2026, 7, 15));
            fy82.setCurrent(in2082);
            fy82.setClosed(false);

            FiscalYear fy83 = new FiscalYear();
            fy83.setCode("2083/84");
            fy83.setName("FY 2083/84 BS");
            fy83.setStartDate(LocalDate.of(2026, 7, 16));
            fy83.setEndDate(LocalDate.of(2027, 7, 15));
            fy83.setCurrent(!in2082);
            fy83.setClosed(false);

            fiscalYearRepository.saveAll(List.of(fy82, fy83));
        }
        if (accountRepository.count() == 0) {
            seedDefaultAccounts();
        }
    }

    private void seedDefaultAccounts() {
        List<Account> defaults = List.of(
                makeAcc("1010", "Cash in Hand", AccountType.ASSET, "CASH", NormalBalance.DEBIT, true, "Main cash counter & petty cash"),
                makeAcc("1020", "Bank Account (Operating)", AccountType.ASSET, "BANK", NormalBalance.DEBIT, true, "Primary hospital operating bank account"),
                makeAcc("1030", "Digital Wallets / FonePay Clearing", AccountType.ASSET, "WALLET", NormalBalance.DEBIT, true, "FonePay, eSewa, Khalti & card settlement clearing"),
                makeAcc("1100", "Accounts Receivable (Patients & Corporate)", AccountType.ASSET, "RECEIVABLE", NormalBalance.DEBIT, true, "Outstanding patient & credit panel receivables"),
                makeAcc("1150", "VAT Input Credit / Receivable", AccountType.ASSET, "TAX_RECEIVABLE", NormalBalance.DEBIT, true, "Recoverable input VAT on vendor bills & pharmacy purchases"),
                makeAcc("1160", "Employee Salary Advances", AccountType.ASSET, "RECEIVABLE", NormalBalance.DEBIT, true, "Staff salary advances & loans recoverable via monthly payroll EMI"),
                makeAcc("1200", "Pharmacy & Lab Inventory", AccountType.ASSET, "INVENTORY", NormalBalance.DEBIT, true, "Medicines, reagents, and clinical consumables stock"),
                makeAcc("1500", "Medical Equipment & Fixed Assets", AccountType.ASSET, "FIXED_ASSET", NormalBalance.DEBIT, false, "Analyzers, imaging machines, dental chairs, furniture"),
                makeAcc("2010", "Accounts Payable (Suppliers)", AccountType.LIABILITY, "PAYABLE", NormalBalance.CREDIT, true, "Amounts owed to wholesalers & vendors"),
                makeAcc("2100", "VAT Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT, true, "Net VAT collected payable to IRD"),
                makeAcc("2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT, true, "Tax deducted at source on vendor & payroll payments"),
                makeAcc("2200", "Doctor Commission Payable", AccountType.LIABILITY, "PAYABLE", NormalBalance.CREDIT, true, "Accrued referring & consultant commissions"),
                makeAcc("2300", "Staff Salary & SSF Payable", AccountType.LIABILITY, "PAYROLL_PAYABLE", NormalBalance.CREDIT, true, "Net salaries payable to staff"),
                makeAcc("2310", "SSF / PF / CIT Payable", AccountType.LIABILITY, "PAYROLL_PAYABLE", NormalBalance.CREDIT, true, "Statutory Social Security Fund (31%), EPF (20%), and CIT payable"),
                makeAcc("2400", "Patient Advance Deposits", AccountType.LIABILITY, "ADVANCE_DEPOSIT", NormalBalance.CREDIT, true, "IPD admission advances and unapplied patient deposits"),
                makeAcc("3010", "Owner / Share Capital", AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT, true, "Paid-in capital"),
                makeAcc("3020", "Retained Earnings", AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT, true, "Accumulated surplus / deficit"),
                makeAcc("3090", "Opening Balance Equity", AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT, true, "Offset account for balancing opening Chart of Accounts balances"),
                makeAcc("4010", "Pathology & Lab Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "Diagnostic laboratory testing revenue"),
                makeAcc("4020", "OPD Consultation Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "Outpatient consultation & registration fees"),
                makeAcc("4030", "IPD & Bed Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "Inpatient bed tariffs, nursing & ward charges"),
                makeAcc("4040", "Pharmacy Sales Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "Counter POS & inpatient pharmacy revenue"),
                makeAcc("4050", "Radiology & Imaging Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "X-Ray, USG, CT, MRI & imaging revenue"),
                makeAcc("4060", "Dermatology & Aesthetics Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "Dermatology consultations & procedures"),
                makeAcc("4070", "Dental & Oral Surgery Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, true, "Dental treatments, crowns & implants"),
                makeAcc("4090", "Other Operating Income", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT, false, "Miscellaneous clinical & administrative income"),
                makeAcc("5010", "Cost of Medicines & Consumables", AccountType.EXPENSE, "COGS", NormalBalance.DEBIT, true, "Direct pharmacy & clinical consumable costs"),
                makeAcc("5020", "Lab Reagents & Kits Expense", AccountType.EXPENSE, "COGS", NormalBalance.DEBIT, false, "Pathology reagents, slides & calibrators"),
                makeAcc("5030", "Staff Salaries & Benefits", AccountType.EXPENSE, "PAYROLL_EXPENSE", NormalBalance.DEBIT, true, "Gross salaries, allowances & employer SSF"),
                makeAcc("5040", "Doctor Commission Expense", AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT, true, "Referral & consultant commission expenses"),
                makeAcc("5050", "Rent, Electricity & Utilities", AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT, false, "Facility rent, water, electricity & internet"),
                makeAcc("5060", "Equipment Maintenance & AMC", AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT, false, "Analyzer & imaging machine servicing"),
                makeAcc("5070", "General & Administrative Expenses", AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT, false, "Stationery, cleaning, marketing & misc")
        );
        accountRepository.saveAll(defaults);
    }

    Account ensureSystemAccount(String code, String name, AccountType type, String subType, NormalBalance nb, String desc) {
        Long org = TenantContext.get();
        Optional<Account> existing = org != null
                ? accountRepository.findByOrganizationIdAndCode(org, code)
                : Optional.empty();
        if (existing.isEmpty()) {
            existing = accountRepository.findByCode(code);
        }
        return existing.orElseGet(() -> accountRepository.save(makeAcc(code, name, type, subType, nb, true, desc)));
    }

    private static Account makeAcc(String code, String name, AccountType type, String subType, NormalBalance nb, boolean sys, String desc) {
        Account a = new Account();
        a.setCode(code);
        a.setName(name);
        a.setAccountType(type);
        a.setSubType(subType);
        a.setNormalBalance(nb);
        a.setSystem(sys);
        a.setActive(true);
        a.setOpeningBalance(BigDecimal.ZERO);
        a.setDescription(desc);
        return a;
    }

    // --- Overview ---

    @Transactional
    public AccountingOverview overview() {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fy.getStartDate();
        LocalDate to = LocalDate.now();
        if (to.isBefore(from)) to = from;

        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();
        Map<Long, BigDecimal[]> allMovements = movementMap(null, to, false);
        Map<Long, BigDecimal[]> periodMovements = movementMap(from, to, true);

        BigDecimal cashAndBank = BigDecimal.ZERO;
        BigDecimal receivables = BigDecimal.ZERO;
        BigDecimal payables = BigDecimal.ZERO;
        BigDecimal periodIncome = BigDecimal.ZERO;
        BigDecimal periodExpense = BigDecimal.ZERO;

        for (Account a : accounts) {
            BigDecimal bal = netBalance(a, allMovements.get(a.getId()), true);
            if ("CASH".equals(a.getSubType()) || "BANK".equals(a.getSubType()) || "WALLET".equals(a.getSubType())) {
                cashAndBank = cashAndBank.add(bal);
            } else if ("RECEIVABLE".equals(a.getSubType())) {
                receivables = receivables.add(bal);
            } else if ("PAYABLE".equals(a.getSubType()) || "TAX_PAYABLE".equals(a.getSubType()) || "PAYROLL_PAYABLE".equals(a.getSubType())) {
                payables = payables.add(bal);
            }
            BigDecimal pBal = netBalance(a, periodMovements.get(a.getId()), true);
            if (a.getAccountType() == AccountType.INCOME) {
                periodIncome = periodIncome.add(pBal);
            } else if (a.getAccountType() == AccountType.EXPENSE) {
                periodExpense = periodExpense.add(pBal);
            }
        }

        long draftVouchers = journalEntryRepository.countByStatus(JournalStatus.DRAFT);
        long pendingExpenses = expenseRepository.countByStatusIn(
                List.of(ExpenseStatus.DRAFT, ExpenseStatus.APPROVED, ExpenseStatus.PARTIALLY_PAID));
        BigDecimal openingDiff = computeOpeningBalanceDifference(accounts);
        long unresolvedFailures = bridgeFailureRepository.countByResolvedFalse();

        List<JournalSummaryResponse> recent = journalEntryRepository
                .search(null, null, null, null, null, PageRequest.of(0, 8))
                .map(JournalSummaryResponse::from)
                .getContent();

        return new AccountingOverview(
                fy.getCode(),
                cashAndBank,
                receivables,
                payables,
                periodIncome,
                periodExpense,
                periodIncome.subtract(periodExpense),
                draftVouchers,
                pendingExpenses,
                openingDiff,
                unresolvedFailures,
                recent
        );
    }

    // --- Fiscal Years & True Year-End Closing ---

    @Transactional
    public List<FiscalYearResponse> listFiscalYears() {
        ensureInitialized();
        return fiscalYearRepository.findAllByOrderByStartDateDesc().stream()
                .map(FiscalYearResponse::from).toList();
    }

    @Transactional
    public FiscalYearResponse createFiscalYear(FiscalYearRequest req) {
        ensureInitialized();
        if (req.endDate().isBefore(req.startDate())) {
            throw ApiException.badRequest("End date must be on or after start date");
        }
        String code = req.code().trim();
        if (fiscalYearRepository.findByCode(code).isPresent()) {
            throw ApiException.conflict("Fiscal year code already exists: " + code);
        }
        FiscalYear fy = new FiscalYear();
        fy.setCode(code);
        fy.setName(req.name().trim());
        fy.setStartDate(req.startDate());
        fy.setEndDate(req.endDate());
        fy.setCurrent(false);
        fy.setClosed(false);
        FiscalYear saved = fiscalYearRepository.save(fy);
        auditService.record(MODULE, "FY_CREATE", "FiscalYear", saved.getId(), "Created fiscal year " + code, null, saved);
        return FiscalYearResponse.from(saved);
    }

    @Transactional
    public FiscalYearResponse setCurrentFiscalYear(Long id) {
        FiscalYear target = TenantGuard.owned(fiscalYearRepository.findById(id), FiscalYear::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("FiscalYear", id));
        for (FiscalYear fy : fiscalYearRepository.findAll()) {
            fy.setCurrent(fy.getId().equals(id));
        }
        auditService.record(MODULE, "FY_SET_CURRENT", "FiscalYear", id, "Set current fiscal year to " + target.getCode(), null, null);
        return FiscalYearResponse.from(target);
    }

    /**
     * Closes or reopens a fiscal year. Closing automatically posts a balanced year-end CLOSING
     * journal voucher moving all Income and Expense balances in the FY into 3020 Retained Earnings
     * so next year's P&L starts at 0.00 and Retained Earnings reflects cumulative profit/loss.
     * Reopening automatically reverses the closing voucher so re-closing never double-counts.
     */
    @Transactional
    public FiscalYearResponse updateBooksLockThrough(Long id, LocalDate lockThroughDate) {
        FiscalYear fy = TenantGuard.owned(fiscalYearRepository.findById(id), FiscalYear::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("FiscalYear", id));
        if (lockThroughDate != null && (lockThroughDate.isBefore(fy.getStartDate()) || lockThroughDate.isAfter(fy.getEndDate()))) {
            throw ApiException.badRequest("Lock date must fall within fiscal year " + fy.getCode()
                    + " (" + fy.getStartDate() + " to " + fy.getEndDate() + ")");
        }
        fy.setBooksLockedThrough(lockThroughDate);
        fiscalYearRepository.save(fy);
        auditService.record(MODULE, "FY_SOFT_LOCK", "FiscalYear", id,
                lockThroughDate != null
                        ? "Soft-locked books for " + fy.getCode() + " through " + lockThroughDate
                        : "Cleared VAT period soft-lock on " + fy.getCode(),
                null, fy);
        return FiscalYearResponse.from(fy);
    }

    public FiscalYearResponse toggleCloseFiscalYear(Long id) {
        FiscalYear fy = TenantGuard.owned(fiscalYearRepository.findById(id), FiscalYear::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("FiscalYear", id));
        if (fy.isClosed()) {
            fy.setClosed(false);
            fy.setClosedAt(null);
            fy.setClosedBy(null);
            if (fy.getClosingJournalEntryId() != null) {
                Long closingId = fy.getClosingJournalEntryId();
                fy.setClosingJournalEntryId(null);
                journalEntryRepository.findDetailedById(closingId)
                        .filter(j -> j.getStatus() == JournalStatus.POSTED)
                        .ifPresent(j -> reverseJournalInternal(j, fy.getEndDate(), "Reopened fiscal year " + fy.getCode()));
            }
        } else {
            Long closingJeId = postYearEndClosingVoucher(fy);
            fy.setClosingJournalEntryId(closingJeId);
            fy.setClosed(true);
            fy.setClosedAt(Instant.now());
            fy.setClosedBy(CurrentUser.username());
        }
        auditService.record(MODULE, fy.isClosed() ? "FY_CLOSE" : "FY_REOPEN", "FiscalYear", id,
                (fy.isClosed() ? "Closed " : "Reopened ") + fy.getCode()
                        + (fy.getClosingJournalEntryId() != null ? " (Closing JV #" + fy.getClosingJournalEntryId() + ")" : ""),
                null, fy);
        return FiscalYearResponse.from(fy);
    }

    private Long postYearEndClosingVoucher(FiscalYear fy) {
        Map<Long, BigDecimal[]> periodMap = movementMap(fy.getStartDate(), fy.getEndDate(), false);
        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();
        List<JournalLineRequest> lines = new ArrayList<>();
        BigDecimal totalIncome = BigDecimal.ZERO;
        BigDecimal totalExpense = BigDecimal.ZERO;

        for (Account a : accounts) {
            if (a.getAccountType() != AccountType.INCOME && a.getAccountType() != AccountType.EXPENSE) continue;
            BigDecimal bal = netBalance(a, periodMap.get(a.getId()), false);
            if (bal.signum() == 0) continue;

            if (a.getAccountType() == AccountType.INCOME) {
                totalIncome = totalIncome.add(bal);
                if (bal.signum() > 0) {
                    lines.add(new JournalLineRequest(a.getId(), bal, BigDecimal.ZERO, "Close income to Retained Earnings (" + fy.getCode() + ")", null));
                } else {
                    lines.add(new JournalLineRequest(a.getId(), BigDecimal.ZERO, bal.abs(), "Close income to Retained Earnings (" + fy.getCode() + ")", null));
                }
            } else {
                totalExpense = totalExpense.add(bal);
                if (bal.signum() > 0) {
                    lines.add(new JournalLineRequest(a.getId(), BigDecimal.ZERO, bal, "Close expense to Retained Earnings (" + fy.getCode() + ")", null));
                } else {
                    lines.add(new JournalLineRequest(a.getId(), bal.abs(), BigDecimal.ZERO, "Close expense to Retained Earnings (" + fy.getCode() + ")", null));
                }
            }
        }

        if (lines.isEmpty()) {
            return null;
        }
        BigDecimal netProfit = totalIncome.subtract(totalExpense);
        Account retained = ensureSystemAccount("3020", "Retained Earnings", AccountType.EQUITY, "CAPITAL",
                NormalBalance.CREDIT, "Accumulated surplus / deficit");
        if (netProfit.signum() > 0) {
            lines.add(new JournalLineRequest(retained.getId(), BigDecimal.ZERO, netProfit, "Net profit transfer for FY " + fy.getCode(), null));
        } else if (netProfit.signum() < 0) {
            lines.add(new JournalLineRequest(retained.getId(), netProfit.abs(), BigDecimal.ZERO, "Net loss transfer for FY " + fy.getCode(), null));
        }

        if (lines.size() < 2) {
            return null;
        }
        JournalDetailResponse closingJe = createSystemJournal(new JournalCreateRequest(
                VoucherType.CLOSING,
                fy.getEndDate(),
                "Year-End Closing Entry for FY " + fy.getCode() + " (Net Profit/Loss: " + netProfit + ")",
                "FY_CLOSING",
                fy.getId(),
                true,
                lines
        ));
        return closingJe.id();
    }

    // --- Chart of Accounts ---

    @Transactional
    public List<AccountResponse> listAccounts(AccountType type, boolean activeOnly) {
        ensureInitialized();
        List<Account> list = type != null
                ? accountRepository.findByAccountTypeOrderByCodeAsc(type)
                : accountRepository.findAllByOrderByCodeAsc();
        return list.stream()
                .filter(a -> !activeOnly || a.isActive())
                .map(AccountResponse::from)
                .toList();
    }

    @Transactional
    public AccountResponse createAccount(AccountRequest req) {
        ensureInitialized();
        String code = req.code().trim();
        if (accountRepository.existsByCode(code)) {
            throw ApiException.conflict("Account code already exists: " + code);
        }
        Account a = new Account();
        applyAccountFields(a, req);
        a.setSystem(false);
        a.setActive(true);
        Account saved = accountRepository.save(a);
        auditService.record(MODULE, "ACCOUNT_CREATE", "Account", saved.getId(), "Created account " + code + " - " + saved.getName(), null, saved);
        return AccountResponse.from(saved);
    }

    @Transactional
    public AccountResponse updateAccount(Long id, AccountRequest req) {
        Account a = TenantGuard.owned(accountRepository.findById(id), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", id));
        String code = req.code().trim();
        if (!a.getCode().equals(code) && accountRepository.existsByCode(code)) {
            throw ApiException.conflict("Account code already exists: " + code);
        }
        applyAccountFields(a, req);
        auditService.record(MODULE, "ACCOUNT_UPDATE", "Account", id, "Updated account " + code, null, a);
        return AccountResponse.from(a);
    }

    @Transactional
    public AccountResponse toggleAccountActive(Long id) {
        Account a = TenantGuard.owned(accountRepository.findById(id), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", id));
        if (a.isSystem() && a.isActive()) {
            throw ApiException.conflict("System accounts used for auto-posting cannot be deactivated");
        }
        a.setActive(!a.isActive());
        return AccountResponse.from(a);
    }

    /**
     * Automatically sets 3090 Opening Balance Equity so that all Chart of Accounts opening debit
     * balances equal opening credit balances (preserving the fundamental Balance Sheet equation).
     */
    @Transactional
    public AccountResponse balanceOpeningBalances() {
        ensureInitialized();
        Account offset = ensureSystemAccount("3090", "Opening Balance Equity", AccountType.EQUITY, "CAPITAL",
                NormalBalance.CREDIT, "Offset account for balancing opening Chart of Accounts balances");
        List<Account> all = accountRepository.findAllByOrderByCodeAsc();
        BigDecimal netDrMinusCrExcludingOffset = BigDecimal.ZERO;
        for (Account a : all) {
            if (a.getId().equals(offset.getId())) continue;
            BigDecimal ob = a.getOpeningBalance() != null ? a.getOpeningBalance() : BigDecimal.ZERO;
            if (a.getNormalBalance() == NormalBalance.DEBIT) {
                netDrMinusCrExcludingOffset = netDrMinusCrExcludingOffset.add(ob);
            } else {
                netDrMinusCrExcludingOffset = netDrMinusCrExcludingOffset.subtract(ob);
            }
        }
        offset.setOpeningBalance(netDrMinusCrExcludingOffset);
        auditService.record(MODULE, "BALANCE_OPENING", "Account", offset.getId(),
                "Balanced Opening Balance Equity (3090) to " + netDrMinusCrExcludingOffset, null, null);
        return AccountResponse.from(offset);
    }

    private static BigDecimal computeOpeningBalanceDifference(List<Account> accounts) {
        BigDecimal dr = BigDecimal.ZERO;
        BigDecimal cr = BigDecimal.ZERO;
        for (Account a : accounts) {
            BigDecimal ob = a.getOpeningBalance() != null ? a.getOpeningBalance() : BigDecimal.ZERO;
            if (a.getNormalBalance() == NormalBalance.DEBIT) {
                if (ob.signum() >= 0) dr = dr.add(ob);
                else cr = cr.add(ob.abs());
            } else {
                if (ob.signum() >= 0) cr = cr.add(ob);
                else dr = dr.add(ob.abs());
            }
        }
        return dr.subtract(cr);
    }

    private void applyAccountFields(Account a, AccountRequest req) {
        a.setCode(req.code().trim());
        a.setName(req.name().trim());
        a.setAccountType(req.accountType());
        a.setSubType(req.subType().trim().toUpperCase(Locale.ROOT));
        NormalBalance defaultNb = (req.accountType() == AccountType.ASSET || req.accountType() == AccountType.EXPENSE)
                ? NormalBalance.DEBIT : NormalBalance.CREDIT;
        a.setNormalBalance(req.normalBalance() != null ? req.normalBalance() : defaultNb);
        a.setParentId(req.parentId());
        a.setOpeningBalance(req.openingBalance() != null ? req.openingBalance() : BigDecimal.ZERO);
        a.setDescription(trimToNull(req.description()));
    }

    // --- Journal Vouchers ---

    @Transactional(readOnly = true)
    public Page<JournalSummaryResponse> searchJournals(
            JournalStatus status, VoucherType voucherType, LocalDate fromDate, LocalDate toDate, String search, Pageable pageable) {
        String norm = StringUtils.hasText(search) ? search.trim() : null;
        return journalEntryRepository.search(status, voucherType, fromDate, toDate, norm, pageable)
                .map(JournalSummaryResponse::from);
    }

    @Transactional(readOnly = true)
    public JournalDetailResponse getJournal(Long id) {
        JournalEntry je = journalEntryRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("JournalEntry", id));
        return JournalDetailResponse.from(je);
    }

    /** User-initiated journal creation: strictly requires PERM_ACCOUNTING_POST when postImmediately=true. */
    @Transactional
    public JournalDetailResponse createJournal(JournalCreateRequest req) {
        if (req.postImmediately() && !CurrentUser.hasAuthority("PERM_ACCOUNTING_POST")) {
            throw new ApiException(ErrorCode.ACCESS_DENIED,
                    "Posting directly to the General Ledger requires ACCOUNTING_POST permission. Save as DRAFT instead.");
        }
        return createSystemJournal(req);
    }

    /** Internal/system journal creation used by verified GL bridges, expense approval, and FY closing. */
    @Transactional
    public JournalDetailResponse createSystemJournal(JournalCreateRequest req) {
        ensureInitialized();
        if (req.lines() == null || req.lines().size() < 2) {
            throw ApiException.badRequest("A double-entry voucher requires at least 2 lines");
        }
        FiscalYear fy = resolveOpenFiscalYear(req.entryDate());

        JournalEntry je = new JournalEntry();
        je.setFiscalYear(fy);
        je.setVoucherType(req.voucherType());
        je.setEntryDate(req.entryDate());
        je.setNarration(req.narration().trim());
        je.setReferenceType(trimToNull(req.referenceType()));
        je.setReferenceId(req.referenceId());
        je.setVoucherNumber(nextVoucherNumber(fy, req.voucherType()));

        populateAndValidateLines(je, req.lines());

        if (req.postImmediately()) {
            je.setStatus(JournalStatus.POSTED);
            je.setPostedAt(Instant.now());
            je.setPostedBy(CurrentUser.username());
        } else {
            je.setStatus(JournalStatus.DRAFT);
        }

        JournalEntry saved = journalEntryRepository.save(je);
        auditService.record(MODULE, "JOURNAL_CREATE", "JournalEntry", saved.getId(),
                "Created " + saved.getStatus() + " voucher " + saved.getVoucherNumber(), null, JournalDetailResponse.from(saved));
        return JournalDetailResponse.from(saved);
    }

    @Transactional
    public JournalDetailResponse updateDraftJournal(Long id, JournalCreateRequest req) {
        JournalEntry je = journalEntryRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("JournalEntry", id));
        if (je.getStatus() != JournalStatus.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT vouchers can be edited");
        }
        if (req.postImmediately() && !CurrentUser.hasAuthority("PERM_ACCOUNTING_POST")) {
            throw new ApiException(ErrorCode.ACCESS_DENIED,
                    "Posting requires ACCOUNTING_POST permission. Uncheck 'Post immediately' to update draft.");
        }
        if (req.lines() == null || req.lines().size() < 2) {
            throw ApiException.badRequest("A double-entry voucher requires at least 2 lines");
        }
        FiscalYear fy = resolveOpenFiscalYear(req.entryDate());
        je.setFiscalYear(fy);
        je.setVoucherType(req.voucherType());
        je.setEntryDate(req.entryDate());
        je.setNarration(req.narration().trim());
        je.getLines().clear();
        journalEntryRepository.flush();
        populateAndValidateLines(je, req.lines());

        if (req.postImmediately()) {
            je.setStatus(JournalStatus.POSTED);
            je.setPostedAt(Instant.now());
            je.setPostedBy(CurrentUser.username());
        }
        auditService.record(MODULE, "JOURNAL_UPDATE", "JournalEntry", id,
                "Updated draft voucher " + je.getVoucherNumber(), null, null);
        return JournalDetailResponse.from(je);
    }

    @Transactional
    public void deleteDraftJournal(Long id) {
        JournalEntry je = journalEntryRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("JournalEntry", id));
        if (je.getStatus() != JournalStatus.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT vouchers can be deleted — posted vouchers must be reversed");
        }
        String voucherNo = je.getVoucherNumber();
        journalEntryRepository.delete(je);
        auditService.record(MODULE, "JOURNAL_DELETE", "JournalEntry", id, "Deleted draft voucher " + voucherNo, null, null);
    }

    private void populateAndValidateLines(JournalEntry je, List<JournalLineRequest> lineRequests) {
        BigDecimal totalDebit = BigDecimal.ZERO;
        BigDecimal totalCredit = BigDecimal.ZERO;
        int lineNo = 1;
        for (JournalLineRequest lr : lineRequests) {
            BigDecimal dr = lr.debitAmount() != null ? lr.debitAmount() : BigDecimal.ZERO;
            BigDecimal cr = lr.creditAmount() != null ? lr.creditAmount() : BigDecimal.ZERO;
            if (dr.signum() < 0 || cr.signum() < 0) {
                throw ApiException.badRequest("Debit and credit amounts cannot be negative");
            }
            if ((dr.signum() > 0 && cr.signum() > 0) || (dr.signum() == 0 && cr.signum() == 0)) {
                throw ApiException.badRequest("Each journal line must have either a positive debit or a positive credit");
            }
            Account acc = TenantGuard.owned(accountRepository.findById(lr.accountId()), Account::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Account", lr.accountId()));
            if (!acc.isActive()) {
                throw ApiException.badRequest("Account is inactive: " + acc.getCode() + " - " + acc.getName());
            }

            JournalLine line = new JournalLine();
            line.setLineNo(lineNo++);
            line.setAccount(acc);
            line.setDebitAmount(dr);
            line.setCreditAmount(cr);
            line.setDescription(trimToNull(lr.description()));
            line.setDepartmentCode(trimToNull(lr.departmentCode()));
            je.addLine(line);

            totalDebit = totalDebit.add(dr);
            totalCredit = totalCredit.add(cr);
        }

        if (totalDebit.compareTo(totalCredit) != 0 || totalDebit.signum() <= 0) {
            throw ApiException.badRequest("Unbalanced voucher: Total Debit (" + totalDebit + ") must equal Total Credit (" + totalCredit + ")");
        }
        je.setTotalDebit(totalDebit);
        je.setTotalCredit(totalCredit);
    }

    @Transactional
    public JournalDetailResponse postJournal(Long id) {
        JournalEntry je = journalEntryRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("JournalEntry", id));
        if (je.getStatus() != JournalStatus.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT vouchers can be posted");
        }
        if (je.getFiscalYear().isClosed()) {
            throw ApiException.conflict("Cannot post into closed fiscal year " + je.getFiscalYear().getCode());
        }
        if (je.getTotalDebit().compareTo(je.getTotalCredit()) != 0 || je.getTotalDebit().signum() <= 0) {
            throw ApiException.badRequest("Cannot post unbalanced voucher");
        }
        je.setStatus(JournalStatus.POSTED);
        je.setPostedAt(Instant.now());
        je.setPostedBy(CurrentUser.username());
        auditService.record(MODULE, "JOURNAL_POST", "JournalEntry", id, "Posted voucher " + je.getVoucherNumber(), null, null);
        return JournalDetailResponse.from(je);
    }

    @Transactional
    public JournalDetailResponse reverseJournal(Long id, String reason) {
        JournalEntry orig = journalEntryRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("JournalEntry", id));
        if (orig.getStatus() != JournalStatus.POSTED) {
            throw ApiException.invalidTransition("Only POSTED vouchers can be reversed");
        }
        if (orig.getVoucherType() == VoucherType.CLOSING) {
            throw ApiException.invalidTransition("Year-end closing vouchers are reversed automatically by reopening the fiscal year");
        }
        return reverseJournalInternal(orig, LocalDate.now(), reason);
    }

    private JournalDetailResponse reverseJournalInternal(JournalEntry orig, LocalDate reversalDate, String reason) {
        FiscalYear fy = resolveOpenFiscalYear(reversalDate);

        JournalEntry rev = new JournalEntry();
        rev.setFiscalYear(fy);
        rev.setVoucherType(VoucherType.REVERSAL);
        rev.setEntryDate(reversalDate);
        rev.setNarration("Reversal of " + orig.getVoucherNumber() + (StringUtils.hasText(reason) ? " — " + reason.trim() : ""));
        rev.setReferenceType("REVERSAL_OF");
        rev.setReferenceId(orig.getId());
        rev.setVoucherNumber(nextVoucherNumber(fy, VoucherType.REVERSAL));
        rev.setTotalDebit(orig.getTotalCredit());
        rev.setTotalCredit(orig.getTotalDebit());
        rev.setStatus(JournalStatus.POSTED);
        rev.setPostedAt(Instant.now());
        rev.setPostedBy(CurrentUser.username());

        int lineNo = 1;
        for (JournalLine ol : orig.getLines()) {
            JournalLine rl = new JournalLine();
            rl.setLineNo(lineNo++);
            rl.setAccount(ol.getAccount());
            rl.setDebitAmount(ol.getCreditAmount());
            rl.setCreditAmount(ol.getDebitAmount());
            rl.setDescription("Reversal: " + (ol.getDescription() != null ? ol.getDescription() : orig.getVoucherNumber()));
            rl.setDepartmentCode(ol.getDepartmentCode());
            rev.addLine(rl);
        }

        JournalEntry savedRev = journalEntryRepository.save(rev);
        orig.setStatus(JournalStatus.REVERSED);
        orig.setReversedEntryId(savedRev.getId());
        auditService.record(MODULE, "JOURNAL_REVERSE", "JournalEntry", orig.getId(),
                "Reversed " + orig.getVoucherNumber() + " via " + savedRev.getVoucherNumber(), null, null);
        return JournalDetailResponse.from(savedRev);
    }

    // --- Expenses & Vendor Bills ---

    @Transactional(readOnly = true)
    public Page<ExpenseResponse> searchExpenses(ExpenseStatus status, LocalDate fromDate, LocalDate toDate, String search, Pageable pageable) {
        String norm = StringUtils.hasText(search) ? search.trim() : null;
        return expenseRepository.search(status, fromDate, toDate, norm, pageable).map(ExpenseResponse::from);
    }

    @Transactional
    public ExpenseResponse createExpense(ExpenseRequest req) {
        ensureInitialized();
        if (req.payImmediately() && !CurrentUser.hasAuthority("PERM_ACCOUNTING_POST")) {
            throw new ApiException(ErrorCode.ACCESS_DENIED,
                    "Approving & paying expenses immediately requires ACCOUNTING_POST permission. Save as DRAFT instead.");
        }
        Account cat = TenantGuard.owned(accountRepository.findById(req.categoryAccountId()), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", req.categoryAccountId()));
        Account payAcc = req.paymentAccountId() != null
                ? TenantGuard.owned(accountRepository.findById(req.paymentAccountId()), Account::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("Account", req.paymentAccountId()))
                : null;

        BigDecimal vat = req.vatAmount() != null ? req.vatAmount() : BigDecimal.ZERO;
        BigDecimal tds = req.tdsAmount() != null ? req.tdsAmount() : BigDecimal.ZERO;
        BigDecimal total = req.subtotal().add(vat);
        if (tds.compareTo(total) > 0) {
            throw ApiException.badRequest("TDS amount cannot exceed total bill amount");
        }

        FiscalYear fy = resolveOpenFiscalYear(req.expenseDate());
        long seq = sequenceService.nextOrCreate("ACC_EXP:" + fy.getCode());

        Expense exp = new Expense();
        exp.setExpenseNumber("EXP-%s-%05d".formatted(fy.getCode().replace("/", ""), seq));
        exp.setExpenseDate(req.expenseDate());
        exp.setDueDate(req.dueDate() != null ? req.dueDate() : req.expenseDate());
        exp.setVendorName(req.vendorName().trim());
        exp.setVendorPan(trimToNull(req.vendorPan()));
        exp.setCategoryAccount(cat);
        exp.setPaymentAccount(payAcc);
        exp.setSubtotal(req.subtotal());
        exp.setVatAmount(vat);
        exp.setVatRecoverable(req.vatRecoverable() == null || req.vatRecoverable());
        exp.setTdsAmount(tds);
        exp.setTotalAmount(total);
        exp.setPaidAmount(BigDecimal.ZERO);
        exp.setPaymentMethod(trimToNull(req.paymentMethod()));
        exp.setBillReference(trimToNull(req.billReference()));
        exp.setNotes(trimToNull(req.notes()));
        exp.setAttachmentFileName(trimToNull(req.attachmentFileName()));
        exp.setAttachmentDataUri(trimToNull(req.attachmentDataUri()));
        exp.setStatus(ExpenseStatus.DRAFT);

        Expense saved = expenseRepository.save(exp);
        if (req.payImmediately() && payAcc != null) {
            return payExpense(saved.getId(), new ExpensePayRequest(payAcc.getId(), req.paymentMethod(), null, req.expenseDate(), req.billReference()));
        }
        return ExpenseResponse.from(saved);
    }

    @Transactional
    public ExpenseResponse approveExpense(Long id) {
        Expense exp = expenseRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Expense", id));
        if (exp.getStatus() != ExpenseStatus.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT expenses can be approved");
        }
        exp.setStatus(ExpenseStatus.APPROVED);
        exp.setApprovedBy(CurrentUser.username());
        exp.setApprovedAt(Instant.now());

        // Post accrual journal:
        // If Input VAT is recoverable: DR Expense (subtotal) + DR 1150 VAT Input Credit (vat)
        // Else (exempt/non-recoverable): DR Expense (totalAmount)
        // CR 2010 Accounts Payable (total - tds) + CR 2110 TDS Payable (tds)
        if (exp.getJournalEntryId() == null) {
            Account apAcc = accountRepository.findByCode("2010")
                    .orElseThrow(() -> ApiException.badRequest("Accounts Payable (2010) account missing"));
            List<JournalLineRequest> lines = new ArrayList<>();
            String billLabel = exp.getVendorName() + (exp.getBillReference() != null ? " (" + exp.getBillReference() + ")" : "");

            if (exp.getVatAmount().signum() > 0 && exp.isVatRecoverable()) {
                Account vatInputAcc = ensureSystemAccount("1150", "VAT Input Credit / Receivable",
                        AccountType.ASSET, "TAX_RECEIVABLE", NormalBalance.DEBIT,
                        "Recoverable input VAT on vendor bills & pharmacy purchases");
                lines.add(new JournalLineRequest(exp.getCategoryAccount().getId(), exp.getSubtotal(), BigDecimal.ZERO, billLabel, "ADMIN"));
                lines.add(new JournalLineRequest(vatInputAcc.getId(), exp.getVatAmount(), BigDecimal.ZERO, "Input VAT credit: " + billLabel, "ADMIN"));
            } else {
                lines.add(new JournalLineRequest(exp.getCategoryAccount().getId(), exp.getTotalAmount(), BigDecimal.ZERO, billLabel, "ADMIN"));
            }

            BigDecimal netPayable = exp.getTotalAmount().subtract(exp.getTdsAmount());
            if (netPayable.signum() > 0) {
                lines.add(new JournalLineRequest(apAcc.getId(), BigDecimal.ZERO, netPayable, "Vendor payable: " + exp.getVendorName(), "ADMIN"));
            }
            if (exp.getTdsAmount().signum() > 0) {
                Account tdsAcc = accountRepository.findByCode("2110")
                        .orElseThrow(() -> ApiException.badRequest("TDS Payable (2110) account missing"));
                lines.add(new JournalLineRequest(tdsAcc.getId(), BigDecimal.ZERO, exp.getTdsAmount(), "TDS withheld: " + exp.getVendorName(), "ADMIN"));
            }
            JournalDetailResponse je = createSystemJournal(new JournalCreateRequest(
                    VoucherType.EXPENSE_AUTO,
                    exp.getExpenseDate(),
                    "Expense accrued: " + exp.getExpenseNumber() + " — " + exp.getVendorName(),
                    "EXPENSE",
                    exp.getId(),
                    true,
                    lines
            ));
            exp.setJournalEntryId(je.id());
        }
        return ExpenseResponse.from(exp);
    }

    /** Supports both full and partial vendor bill settlements with custom payment date & reference #. */
    @Transactional
    public ExpenseResponse payExpense(Long id, ExpensePayRequest req) {
        Expense exp = expenseRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Expense", id));
        if (exp.getStatus() == ExpenseStatus.CANCELLED || exp.getStatus() == ExpenseStatus.PAID) {
            throw ApiException.invalidTransition("Expense is already " + exp.getStatus());
        }
        Account payAcc = TenantGuard.owned(accountRepository.findById(req.paymentAccountId()), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", req.paymentAccountId()));
        if (exp.getStatus() == ExpenseStatus.DRAFT) {
            approveExpense(id);
        }
        BigDecimal netPayable = exp.getTotalAmount().subtract(exp.getTdsAmount());
        BigDecimal remaining = netPayable.subtract(exp.getPaidAmount());
        BigDecimal payAmt = (req.amount() != null && req.amount().signum() > 0) ? req.amount() : remaining;
        if (payAmt.signum() <= 0) {
            throw ApiException.badRequest("Payment amount must be positive");
        }
        if (payAmt.compareTo(remaining) > 0) {
            throw ApiException.badRequest("Payment amount (" + payAmt + ") exceeds remaining bill balance (" + remaining + ")");
        }

        LocalDate payDate = req.paymentDate() != null ? req.paymentDate() : LocalDate.now();
        String payRef = trimToNull(req.paymentReference());

        exp.setPaymentAccount(payAcc);
        exp.setPaymentMethod(trimToNull(req.paymentMethod()));
        if (payRef != null) exp.setPaymentReference(payRef);
        exp.setPaidAmount(exp.getPaidAmount().add(payAmt));
        exp.setStatus(exp.getPaidAmount().compareTo(netPayable) >= 0 ? ExpenseStatus.PAID : ExpenseStatus.PARTIALLY_PAID);

        Account apAcc = accountRepository.findByCode("2010")
                .orElseThrow(() -> ApiException.badRequest("Accounts Payable (2010) account missing"));
        String refTag = payRef != null ? " [Ref: " + payRef + "]" : "";
        createSystemJournal(new JournalCreateRequest(
                VoucherType.PAYMENT,
                payDate,
                "Payment for " + exp.getExpenseNumber() + " — " + exp.getVendorName() + refTag,
                "EXPENSE_PAY",
                exp.getId(),
                true,
                List.of(
                        new JournalLineRequest(apAcc.getId(), payAmt, BigDecimal.ZERO, "Clear AP: " + exp.getExpenseNumber() + refTag, "ADMIN"),
                        new JournalLineRequest(payAcc.getId(), BigDecimal.ZERO, payAmt, "Paid via " + payAcc.getName() + refTag, "ADMIN")
                )
        ));
        return ExpenseResponse.from(exp);
    }

    @Transactional
    public ExpenseResponse cancelExpense(Long id) {
        Expense exp = expenseRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Expense", id));
        if (exp.getStatus() == ExpenseStatus.PAID || exp.getStatus() == ExpenseStatus.PARTIALLY_PAID) {
            throw ApiException.invalidTransition("Expenses with recorded payments cannot be cancelled directly — reverse the payment voucher first");
        }
        if (exp.getJournalEntryId() != null) {
            reverseJournal(exp.getJournalEntryId(), "Expense cancelled: " + exp.getExpenseNumber());
        }
        exp.setStatus(ExpenseStatus.CANCELLED);
        return ExpenseResponse.from(exp);
    }

    // --- Core Financial Statements ---

    @Transactional
    public TrialBalanceReport trialBalance(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();
        Map<Long, BigDecimal[]> beforeMap = movementMapBefore(from);
        Map<Long, BigDecimal[]> periodMap = movementMap(from, to, false);

        List<TrialBalanceRow> rows = new ArrayList<>();
        BigDecimal totOpDr = BigDecimal.ZERO, totOpCr = BigDecimal.ZERO;
        BigDecimal totPerDr = BigDecimal.ZERO, totPerCr = BigDecimal.ZERO;
        BigDecimal totClDr = BigDecimal.ZERO, totClCr = BigDecimal.ZERO;

        for (Account a : accounts) {
            BigDecimal[] bef = beforeMap.getOrDefault(a.getId(), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            BigDecimal[] per = periodMap.getOrDefault(a.getId(), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});

            BigDecimal opNet = a.getNormalBalance() == NormalBalance.DEBIT
                    ? a.getOpeningBalance().add(bef[0]).subtract(bef[1])
                    : a.getOpeningBalance().negate().add(bef[0]).subtract(bef[1]);

            BigDecimal opDr = opNet.signum() > 0 ? opNet : BigDecimal.ZERO;
            BigDecimal opCr = opNet.signum() < 0 ? opNet.negate() : BigDecimal.ZERO;
            BigDecimal perDr = per[0];
            BigDecimal perCr = per[1];

            BigDecimal clNet = opDr.subtract(opCr).add(perDr).subtract(perCr);
            BigDecimal clDr = clNet.signum() > 0 ? clNet : BigDecimal.ZERO;
            BigDecimal clCr = clNet.signum() < 0 ? clNet.negate() : BigDecimal.ZERO;

            if (opDr.signum() == 0 && opCr.signum() == 0 && perDr.signum() == 0 && perCr.signum() == 0) {
                continue;
            }
            rows.add(new TrialBalanceRow(a.getId(), a.getCode(), a.getName(), a.getAccountType(), a.getNormalBalance(),
                    opDr, opCr, perDr, perCr, clDr, clCr));
            totOpDr = totOpDr.add(opDr);
            totOpCr = totOpCr.add(opCr);
            totPerDr = totPerDr.add(perDr);
            totPerCr = totPerCr.add(perCr);
            totClDr = totClDr.add(clDr);
            totClCr = totClCr.add(clCr);
        }

        boolean balanced = totClDr.compareTo(totClCr) == 0 && totPerDr.compareTo(totPerCr) == 0;
        return new TrialBalanceReport(from, to, rows, totOpDr, totOpCr, totPerDr, totPerCr, totClDr, totClCr, balanced);
    }

    @Transactional
    public ProfitLossReport profitAndLoss(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        // Exclude year-end CLOSING vouchers so historical closed-year P&L remains completely accurate.
        // Include account opening balances whenever the report starts on or before the current fiscal
        // year start, keeping P&L Net Profit aligned to the exact paisa with Balance Sheet Current
        // Earnings and Trial Balance.
        boolean includeOpening = !from.isAfter(fy.getStartDate());
        Map<Long, BigDecimal[]> periodMap = movementMap(from, to, true);
        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();

        List<StatementRow> incomeRows = new ArrayList<>();
        List<StatementRow> expenseRows = new ArrayList<>();
        BigDecimal totalIncome = BigDecimal.ZERO;
        BigDecimal totalExpense = BigDecimal.ZERO;

        for (Account a : accounts) {
            if (a.getAccountType() != AccountType.INCOME && a.getAccountType() != AccountType.EXPENSE) continue;
            BigDecimal amt = netBalance(a, periodMap.get(a.getId()), includeOpening);
            if (amt.signum() == 0) continue;
            StatementRow row = new StatementRow(a.getId(), a.getCode(), a.getName(), a.getSubType(), amt);
            if (a.getAccountType() == AccountType.INCOME) {
                incomeRows.add(row);
                totalIncome = totalIncome.add(amt);
            } else {
                expenseRows.add(row);
                totalExpense = totalExpense.add(amt);
            }
        }

        return new ProfitLossReport(from, to, incomeRows, expenseRows, totalIncome, totalExpense, totalIncome.subtract(totalExpense));
    }

    @Transactional
    public BalanceSheetReport balanceSheet(LocalDate asOfDate) {
        ensureInitialized();
        LocalDate asOf = asOfDate != null ? asOfDate : LocalDate.now();
        // Include CLOSING vouchers so closed FYs sit in 3020 Retained Earnings and unclosed earnings sit in currentEarnings
        Map<Long, BigDecimal[]> allMovements = movementMap(null, asOf, false);
        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();

        List<StatementRow> assetRows = new ArrayList<>();
        List<StatementRow> liabilityRows = new ArrayList<>();
        List<StatementRow> equityRows = new ArrayList<>();
        BigDecimal totalAssets = BigDecimal.ZERO;
        BigDecimal totalLiabilities = BigDecimal.ZERO;
        BigDecimal totalEquity = BigDecimal.ZERO;
        BigDecimal totalIncome = BigDecimal.ZERO;
        BigDecimal totalExpense = BigDecimal.ZERO;

        for (Account a : accounts) {
            BigDecimal bal = netBalance(a, allMovements.get(a.getId()), true);
            if (a.getAccountType() == AccountType.INCOME) {
                totalIncome = totalIncome.add(bal);
                continue;
            }
            if (a.getAccountType() == AccountType.EXPENSE) {
                totalExpense = totalExpense.add(bal);
                continue;
            }
            if (bal.signum() == 0) continue;
            StatementRow row = new StatementRow(a.getId(), a.getCode(), a.getName(), a.getSubType(), bal);
            switch (a.getAccountType()) {
                case ASSET -> {
                    assetRows.add(row);
                    totalAssets = totalAssets.add(bal);
                }
                case LIABILITY -> {
                    liabilityRows.add(row);
                    totalLiabilities = totalLiabilities.add(bal);
                }
                case EQUITY -> {
                    equityRows.add(row);
                    totalEquity = totalEquity.add(bal);
                }
                default -> {}
            }
        }

        BigDecimal currentEarnings = totalIncome.subtract(totalExpense);
        BigDecimal totalLiabAndEq = totalLiabilities.add(totalEquity).add(currentEarnings);
        BigDecimal diff = totalAssets.subtract(totalLiabAndEq);
        return new BalanceSheetReport(
                asOf, assetRows, liabilityRows, equityRows, currentEarnings,
                totalAssets, totalLiabilities, totalLiabAndEq,
                diff.compareTo(BigDecimal.ZERO) == 0, diff
        );
    }

    @Transactional
    public AccountLedgerReport accountLedger(Long accountId, LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        Account acc = TenantGuard.owned(accountRepository.findById(accountId), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", accountId));
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        Map<Long, BigDecimal[]> befMap = movementMapBefore(from);
        BigDecimal opening = netBalance(acc, befMap.get(accountId), true);
        BigDecimal running = opening;

        List<JournalLine> lines = journalLineRepository.findPostedLedgerLines(accountId, from, to);
        List<LedgerLineRow> rows = new ArrayList<>(lines.size());
        for (JournalLine l : lines) {
            BigDecimal delta = acc.getNormalBalance() == NormalBalance.DEBIT
                    ? l.getDebitAmount().subtract(l.getCreditAmount())
                    : l.getCreditAmount().subtract(l.getDebitAmount());
            running = running.add(delta);
            rows.add(new LedgerLineRow(
                    l.getId(),
                    l.getJournalEntry().getId(),
                    l.getJournalEntry().getVoucherNumber(),
                    l.getJournalEntry().getVoucherType(),
                    l.getJournalEntry().getEntryDate(),
                    l.getJournalEntry().getNarration(),
                    l.getDescription(),
                    l.getDebitAmount(),
                    l.getCreditAmount(),
                    running,
                    l.isReconciled(),
                    l.getReconciledDate(),
                    l.getBankStatementRef()
            ));
        }
        return new AccountLedgerReport(AccountResponse.from(acc), from, to, opening, running, rows);
    }

    // --- Enterprise CA & IRD Reports ---

    @Transactional
    public DepartmentPlReport departmentProfitAndLoss(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        List<JournalLineRepository.DepartmentMovement> raw = journalLineRepository.sumDepartmentPlBetween(from, to);
        Map<String, BigDecimal> revMap = new TreeMap<>();
        Map<String, BigDecimal> expMap = new TreeMap<>();

        for (var m : raw) {
            String dept = StringUtils.hasText(m.getDepartmentCode()) ? m.getDepartmentCode().trim().toUpperCase(Locale.ROOT) : "GENERAL";
            if (m.getAccountType() == AccountType.INCOME) {
                BigDecimal net = m.getTotalCredit().subtract(m.getTotalDebit());
                revMap.merge(dept, net, BigDecimal::add);
            } else if (m.getAccountType() == AccountType.EXPENSE) {
                BigDecimal net = m.getTotalDebit().subtract(m.getTotalCredit());
                expMap.merge(dept, net, BigDecimal::add);
            }
        }

        Set<String> allDepts = new TreeSet<>();
        allDepts.addAll(revMap.keySet());
        allDepts.addAll(expMap.keySet());

        List<DepartmentPlRow> rows = new ArrayList<>();
        BigDecimal totalRev = BigDecimal.ZERO;
        BigDecimal totalExp = BigDecimal.ZERO;
        for (String dept : allDepts) {
            BigDecimal r = revMap.getOrDefault(dept, BigDecimal.ZERO);
            BigDecimal e = expMap.getOrDefault(dept, BigDecimal.ZERO);
            BigDecimal net = r.subtract(e);
            BigDecimal margin = r.signum() > 0
                    ? net.multiply(BigDecimal.valueOf(100)).divide(r, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            rows.add(new DepartmentPlRow(dept, r, e, net, margin));
            totalRev = totalRev.add(r);
            totalExp = totalExp.add(e);
        }
        return new DepartmentPlReport(from, to, rows, totalRev, totalExp, totalRev.subtract(totalExp));
    }

    @Transactional
    public CashFlowReport cashFlowStatement(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();
        Map<Long, BigDecimal[]> befMap = movementMapBefore(from);
        Map<Long, BigDecimal[]> perMap = movementMap(from, to, true);

        BigDecimal openingCash = BigDecimal.ZERO;
        BigDecimal closingCashDelta = BigDecimal.ZERO;
        BigDecimal netProfit = BigDecimal.ZERO;

        BigDecimal arChange = BigDecimal.ZERO;
        BigDecimal inventoryChange = BigDecimal.ZERO;
        BigDecimal taxRecChange = BigDecimal.ZERO;
        BigDecimal apChange = BigDecimal.ZERO;
        BigDecimal taxPayChange = BigDecimal.ZERO;
        BigDecimal payrollPayChange = BigDecimal.ZERO;
        BigDecimal advanceChange = BigDecimal.ZERO;
        BigDecimal fixedAssetChange = BigDecimal.ZERO;
        BigDecimal equityChange = BigDecimal.ZERO;

        for (Account a : accounts) {
            String st = a.getSubType() != null ? a.getSubType().toUpperCase(Locale.ROOT) : "";
            BigDecimal periodDelta = netBalance(a, perMap.get(a.getId()), false);
            if ("CASH".equals(st) || "BANK".equals(st) || "WALLET".equals(st)) {
                openingCash = openingCash.add(netBalance(a, befMap.get(a.getId()), true));
                closingCashDelta = closingCashDelta.add(periodDelta);
            } else if (a.getAccountType() == AccountType.INCOME) {
                netProfit = netProfit.add(periodDelta);
            } else if (a.getAccountType() == AccountType.EXPENSE) {
                netProfit = netProfit.subtract(periodDelta);
            } else if ("RECEIVABLE".equals(st)) {
                arChange = arChange.add(periodDelta);
            } else if ("INVENTORY".equals(st)) {
                inventoryChange = inventoryChange.add(periodDelta);
            } else if ("TAX_RECEIVABLE".equals(st)) {
                taxRecChange = taxRecChange.add(periodDelta);
            } else if ("FIXED_ASSET".equals(st)) {
                fixedAssetChange = fixedAssetChange.add(periodDelta);
            } else if ("PAYABLE".equals(st)) {
                apChange = apChange.add(periodDelta);
            } else if ("TAX_PAYABLE".equals(st)) {
                taxPayChange = taxPayChange.add(periodDelta);
            } else if ("PAYROLL_PAYABLE".equals(st)) {
                payrollPayChange = payrollPayChange.add(periodDelta);
            } else if ("ADVANCE_DEPOSIT".equals(st)) {
                advanceChange = advanceChange.add(periodDelta);
            } else if (a.getAccountType() == AccountType.EQUITY) {
                equityChange = equityChange.add(periodDelta);
            }
        }

        List<CashFlowLine> operating = new ArrayList<>();
        operating.add(new CashFlowLine("OPERATING", "Net Profit / (Loss) for Period", netProfit));
        if (arChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in Accounts Receivable", arChange.negate()));
        if (inventoryChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in Inventory Stock", inventoryChange.negate()));
        if (taxRecChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in VAT Input Credit", taxRecChange.negate()));
        if (apChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in Accounts Payable", apChange));
        if (taxPayChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in VAT & TDS Payable", taxPayChange));
        if (payrollPayChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in Staff Salary & SSF Payable", payrollPayChange));
        if (advanceChange.signum() != 0) operating.add(new CashFlowLine("OPERATING", "Change in Patient Advance Deposits", advanceChange));
        BigDecimal netOperating = operating.stream().map(CashFlowLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);

        List<CashFlowLine> investing = new ArrayList<>();
        if (fixedAssetChange.signum() != 0) {
            investing.add(new CashFlowLine("INVESTING", "Purchase / Disposal of Medical Equipment & Fixed Assets", fixedAssetChange.negate()));
        }
        BigDecimal netInvesting = investing.stream().map(CashFlowLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);

        List<CashFlowLine> financing = new ArrayList<>();
        if (equityChange.signum() != 0) {
            financing.add(new CashFlowLine("FINANCING", "Capital Contributions / Owner Equity Movements", equityChange));
        }
        BigDecimal netFinancing = financing.stream().map(CashFlowLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal netChange = netOperating.add(netInvesting).add(netFinancing);
        // If there were uncategorized asset/liability accounts, surface residual cleanly so closing cash always reconciles!
        BigDecimal residual = closingCashDelta.subtract(netChange);
        if (residual.signum() != 0) {
            operating.add(new CashFlowLine("OPERATING", "Other Working Capital Movements", residual));
            netOperating = netOperating.add(residual);
            netChange = closingCashDelta;
        }
        return new CashFlowReport(
                from, to, openingCash,
                operating, netOperating,
                investing, netInvesting,
                financing, netFinancing,
                netChange, openingCash.add(netChange)
        );
    }

    @Transactional(readOnly = true)
    public AgingReport agingReport(LocalDate asOfDate) {
        LocalDate asOf = asOfDate != null ? asOfDate : LocalDate.now();

        // 1. AR Aging from unpaid patient invoices (excluding client-billed B2B invoices, which are
        //    already represented inside B2B partner balances below — prevents double-counting AR)
        //    plus B2B partners with open dues.
        List<AgingItemRow> arItems = new ArrayList<>();
        Page<Invoice> unpaidInvoices = invoiceRepository.search(
                InvoiceStatus.ISSUED, null, null, true, null, PageRequest.of(0, 500));
        for (Invoice inv : unpaidInvoices.getContent()) {
            if (inv.isClientBilled()) continue;
            BigDecimal bal = inv.balance();
            if (bal.signum() <= 0) continue;
            LocalDate billDate = inv.getIssuedAt() != null
                    ? inv.getIssuedAt().atZone(ZoneOffset.UTC).toLocalDate()
                    : asOf;
            long days = Math.max(0, ChronoUnit.DAYS.between(billDate, asOf));
            arItems.add(new AgingItemRow(
                    "PATIENT",
                    inv.getInvoiceNumber(),
                    inv.getPatient() != null ? inv.getPatient().getFullName() : "Patient",
                    billDate,
                    billDate,
                    days,
                    agingBucket(days),
                    inv.payableAmount(),
                    inv.getAmountPaid().subtract(inv.getAmountRefunded()),
                    bal
            ));
        }
        for (LabB2bPartner p : b2bPartnerRepository.findAllByOrderByNameAsc()) {
            if (p.getCurrentBalance() != null && p.getCurrentBalance().signum() > 0) {
                arItems.add(new AgingItemRow(
                        "B2B_PARTNER",
                        p.getCode(),
                        p.getName(),
                        asOf,
                        asOf,
                        0,
                        "0-30",
                        p.getCurrentBalance(),
                        BigDecimal.ZERO,
                        p.getCurrentBalance()
                ));
            }
        }

        // 2. AP Aging from unpaid / partially paid vendor expenses
        List<AgingItemRow> apItems = new ArrayList<>();
        List<Expense> unpaidBills = expenseRepository.findByStatusInOrderByExpenseDateAsc(
                List.of(ExpenseStatus.APPROVED, ExpenseStatus.PARTIALLY_PAID));
        for (Expense e : unpaidBills) {
            BigDecimal netPayable = e.getTotalAmount().subtract(e.getTdsAmount());
            BigDecimal bal = netPayable.subtract(e.getPaidAmount());
            if (bal.signum() <= 0) continue;
            LocalDate due = e.getDueDate() != null ? e.getDueDate() : e.getExpenseDate();
            long days = Math.max(0, ChronoUnit.DAYS.between(due, asOf));
            apItems.add(new AgingItemRow(
                    "VENDOR",
                    e.getExpenseNumber(),
                    e.getVendorName(),
                    e.getExpenseDate(),
                    due,
                    days,
                    agingBucket(days),
                    netPayable,
                    e.getPaidAmount(),
                    bal
            ));
        }

        // 2b. Lab Inventory Suppliers with open AP balances (reconciles AP sub-ledger with GL 2010)
        if (supplierRepository != null) {
            for (Supplier s : supplierRepository.findAllByActiveTrueOrderByNameAsc()) {
                BigDecimal bal = s.getCurrentBalance();
                if (bal != null && bal.signum() > 0) {
                    apItems.add(new AgingItemRow(
                            "LAB_SUPPLIER",
                            "SUP-" + s.getId(),
                            s.getName(),
                            asOf,
                            asOf,
                            0,
                            "0-30",
                            bal,
                            BigDecimal.ZERO,
                            bal
                    ));
                }
            }
        }

        // 2c. Unpaid Pharmacy Wholesaler Purchases
        if (pharmacyPurchaseRepository != null) {
            for (PharmacyPurchase p : pharmacyPurchaseRepository.findAll()) {
                if ("PAID".equalsIgnoreCase(p.getPaymentStatus())) continue;
                BigDecimal net = p.getNetTotal();
                if (net == null || net.signum() <= 0) continue;
                BigDecimal paid = p.getPaidAmount() != null ? p.getPaidAmount() : BigDecimal.ZERO;
                BigDecimal unpaid = net.subtract(paid);
                if (unpaid.signum() <= 0) continue;
                LocalDate billDate = p.getInvoiceDate() != null ? p.getInvoiceDate()
                        : (p.getReceivedDate() != null ? p.getReceivedDate() : asOf);
                long days = Math.max(0, ChronoUnit.DAYS.between(billDate, asOf));
                String ref = p.getWholesalerInvoiceNo() != null && !p.getWholesalerInvoiceNo().isBlank()
                        ? p.getWholesalerInvoiceNo() : ("PHARM-" + p.getId());
                String name = p.getWholesaler() != null ? p.getWholesaler().getName() : "Pharmacy Wholesaler";
                apItems.add(new AgingItemRow(
                        "PHARMACY_WHOLESALER",
                        ref,
                        name,
                        billDate,
                        billDate.plusDays(30),
                        days,
                        agingBucket(days),
                        net,
                        paid,
                        unpaid
                ));
            }
        }

        return new AgingReport(asOf, summarizeAging(arItems), summarizeAging(apItems));
    }

    private static String agingBucket(long days) {
        if (days <= 30) return "0-30";
        if (days <= 60) return "31-60";
        if (days <= 90) return "61-90";
        return "90+";
    }

    private static AgingSummary summarizeAging(List<AgingItemRow> items) {
        BigDecimal b0 = BigDecimal.ZERO, b31 = BigDecimal.ZERO, b61 = BigDecimal.ZERO, b90 = BigDecimal.ZERO;
        for (AgingItemRow r : items) {
            switch (r.bucket()) {
                case "0-30" -> b0 = b0.add(r.balanceDue());
                case "31-60" -> b31 = b31.add(r.balanceDue());
                case "61-90" -> b61 = b61.add(r.balanceDue());
                default -> b90 = b90.add(r.balanceDue());
            }
        }
        return new AgingSummary(b0, b31, b61, b90, b0.add(b31).add(b61).add(b90), items);
    }

    @Transactional
    public TaxSummaryReport taxSummary(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        Map<Long, BigDecimal[]> periodMap = movementMap(from, to, true);
        BigDecimal outputVat = accountRepository.findByCode("2100")
                .map(a -> netBalance(a, periodMap.get(a.getId()), false))
                .orElse(BigDecimal.ZERO);
        BigDecimal inputVat = accountRepository.findByCode("1150")
                .map(a -> netBalance(a, periodMap.get(a.getId()), false))
                .orElse(BigDecimal.ZERO);
        BigDecimal totalTdsAcc = accountRepository.findByCode("2110")
                .map(a -> netBalance(a, periodMap.get(a.getId()), false))
                .orElse(BigDecimal.ZERO);

        List<Expense> periodExpenses = expenseRepository.findByStatusInAndExpenseDateBetweenOrderByExpenseDateAsc(
                List.of(ExpenseStatus.APPROVED, ExpenseStatus.PARTIALLY_PAID, ExpenseStatus.PAID), from, to);
        List<TdsRegisterRow> tdsRows = new ArrayList<>();
        List<InputVatRegisterRow> vatRows = new ArrayList<>();
        BigDecimal vendorTds = BigDecimal.ZERO;
        for (Expense e : periodExpenses) {
            if (e.getVatAmount() != null && e.getVatAmount().signum() > 0) {
                vatRows.add(new InputVatRegisterRow(
                        "EXPENSE",
                        e.getExpenseNumber(),
                        e.getExpenseDate(),
                        e.getVendorName(),
                        e.getVendorPan(),
                        e.getBillReference(),
                        e.getSubtotal(),
                        e.getVatAmount(),
                        e.getTotalAmount(),
                        e.isVatRecoverable()
                ));
            }
            if (e.getTdsAmount() == null || e.getTdsAmount().signum() <= 0) continue;
            vendorTds = vendorTds.add(e.getTdsAmount());
            tdsRows.add(new TdsRegisterRow(
                    e.getId(), e.getExpenseNumber(), e.getExpenseDate(),
                    e.getVendorName(), e.getVendorPan(), e.getBillReference(),
                    e.getSubtotal(), e.getVatAmount(), e.getTdsAmount(),
                    e.getTotalAmount().subtract(e.getTdsAmount()),
                    e.getStatus().name()
            ));
        }
        if (pharmacyPurchaseRepository != null) {
            for (PharmacyPurchase p : pharmacyPurchaseRepository.findAll()) {
                LocalDate pDate = p.getInvoiceDate() != null ? p.getInvoiceDate() : p.getReceivedDate();
                if (pDate == null || pDate.isBefore(from) || pDate.isAfter(to)) continue;
                if (p.getVatAmount() != null && p.getVatAmount().signum() > 0) {
                    vatRows.add(new InputVatRegisterRow(
                            "PHARMACY_GRN",
                            p.getWholesalerInvoiceNo() != null ? p.getWholesalerInvoiceNo() : ("PHARM-" + p.getId()),
                            pDate,
                            p.getWholesaler() != null ? p.getWholesaler().getName() : "Pharmacy Wholesaler",
                            p.getWholesaler() != null ? p.getWholesaler().getPanVatNumber() : null,
                            p.getWholesalerInvoiceNo(),
                            p.getTaxableAmount() != null ? p.getTaxableAmount() : BigDecimal.ZERO,
                            p.getVatAmount(),
                            p.getNetTotal() != null ? p.getNetTotal() : BigDecimal.ZERO,
                            true
                    ));
                }
            }
        }
        vatRows.sort(Comparator.comparing(InputVatRegisterRow::billDate));
        BigDecimal payrollTds = totalTdsAcc.subtract(vendorTds).max(BigDecimal.ZERO);
        return new TaxSummaryReport(
                from, to,
                outputVat, inputVat, outputVat.subtract(inputVat),
                vendorTds, payrollTds, totalTdsAcc,
                tdsRows,
                vatRows
        );
    }

    // --- Executive Visual Analytics (Monthly Trend, Liquidity & Category Breakdowns) ---

    @Transactional
    public AccountingAnalyticsResponse getAnalytics(int months) {
        ensureInitialized();
        int safeMonths = Math.max(3, Math.min(12, months));
        FiscalYear fy = currentFiscalYear();
        LocalDate today = LocalDate.now();
        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();

        // 1. Live Cash / Bank / Digital Wallet liquidity balances
        Map<Long, BigDecimal[]> cumMap = movementMap(null, today, true);
        List<LiquidityAccountPoint> liquidity = new ArrayList<>();
        BigDecimal totalCash = BigDecimal.ZERO;
        for (Account a : accounts) {
            if (!a.isActive()) continue;
            if ("CASH".equals(a.getSubType()) || "BANK".equals(a.getSubType()) || "WALLET".equals(a.getSubType())) {
                BigDecimal bal = a.getOpeningBalance().add(netBalance(a, cumMap.get(a.getId()), true));
                totalCash = totalCash.add(bal);
                liquidity.add(new LiquidityAccountPoint(a.getId(), a.getCode(), a.getName(), a.getSubType(), bal));
            }
        }
        liquidity.sort(Comparator.comparing(LiquidityAccountPoint::balance).reversed());

        // 2. Monthly Income vs Expense vs Net Profit trend
        DateTimeFormatter lblFmt = DateTimeFormatter.ofPattern("MMM yy");
        YearMonth currentYm = YearMonth.from(today);
        List<MonthlyTrendPoint> trend = new ArrayList<>();
        for (int i = safeMonths - 1; i >= 0; i--) {
            YearMonth ym = currentYm.minusMonths(i);
            LocalDate mStart = ym.atDay(1);
            LocalDate mEnd = ym.atEndOfMonth();
            Map<Long, BigDecimal[]> mMap = movementMap(mStart, mEnd, false);
            BigDecimal mInc = BigDecimal.ZERO;
            BigDecimal mExp = BigDecimal.ZERO;
            for (Account a : accounts) {
                BigDecimal val = netBalance(a, mMap.get(a.getId()), false);
                if (a.getAccountType() == AccountType.INCOME) mInc = mInc.add(val);
                else if (a.getAccountType() == AccountType.EXPENSE) mExp = mExp.add(val);
            }
            trend.add(new MonthlyTrendPoint(ym.toString(), ym.format(lblFmt), mInc, mExp, mInc.subtract(mExp)));
        }

        // 3. Fiscal-Year-To-Date Income & Expense Category Breakdown
        Map<Long, BigDecimal[]> fyMap = movementMap(fy.getStartDate(), today, false);
        BigDecimal ytdInc = BigDecimal.ZERO;
        BigDecimal ytdExp = BigDecimal.ZERO;
        List<Map.Entry<Account, BigDecimal>> incList = new ArrayList<>();
        List<Map.Entry<Account, BigDecimal>> expList = new ArrayList<>();
        for (Account a : accounts) {
            BigDecimal val = netBalance(a, fyMap.get(a.getId()), false);
            if (a.getAccountType() == AccountType.INCOME && val.signum() > 0) {
                ytdInc = ytdInc.add(val);
                incList.add(Map.entry(a, val));
            } else if (a.getAccountType() == AccountType.EXPENSE && val.signum() > 0) {
                ytdExp = ytdExp.add(val);
                expList.add(Map.entry(a, val));
            }
        }
        incList.sort((x, y) -> y.getValue().compareTo(x.getValue()));
        expList.sort((x, y) -> y.getValue().compareTo(x.getValue()));

        final BigDecimal totalIncFinal = ytdInc;
        final BigDecimal totalExpFinal = ytdExp;
        List<CategoryBreakdownPoint> incBreakdown = incList.stream().limit(8).map(e -> new CategoryBreakdownPoint(
                e.getKey().getId(), e.getKey().getCode(), e.getKey().getName(), e.getValue(),
                totalIncFinal.signum() > 0
                        ? e.getValue().multiply(BigDecimal.valueOf(100)).divide(totalIncFinal, 1, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO
        )).toList();

        List<CategoryBreakdownPoint> expBreakdown = expList.stream().limit(8).map(e -> new CategoryBreakdownPoint(
                e.getKey().getId(), e.getKey().getCode(), e.getKey().getName(), e.getValue(),
                totalExpFinal.signum() > 0
                        ? e.getValue().multiply(BigDecimal.valueOf(100)).divide(totalExpFinal, 1, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO
        )).toList();

        return new AccountingAnalyticsResponse(
                safeMonths, fy.getCode(), totalCash, ytdInc, ytdExp, ytdInc.subtract(ytdExp),
                trend, liquidity, incBreakdown, expBreakdown
        );
    }

    // --- Bank Reconciliation ---

    @Transactional
    public BankReconciliationReport bankReconciliation(Long accountId, LocalDate fromDate, LocalDate asOfDate) {
        ensureInitialized();
        Account acc = TenantGuard.owned(accountRepository.findById(accountId), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", accountId));
        LocalDate asOf = asOfDate != null ? asOfDate : LocalDate.now();
        List<JournalLine> allLines = journalLineRepository.findPostedLedgerLines(accountId, null, asOf);

        BigDecimal bookBal = acc.getOpeningBalance();
        BigDecimal clearedBal = acc.getOpeningBalance();
        BigDecimal unclearedDeposits = BigDecimal.ZERO;
        BigDecimal unclearedPayments = BigDecimal.ZERO;
        long reconciledCount = 0;
        long unreconciledCount = 0;

        List<LedgerLineRow> visible = new ArrayList<>();
        for (JournalLine l : allLines) {
            BigDecimal delta = acc.getNormalBalance() == NormalBalance.DEBIT
                    ? l.getDebitAmount().subtract(l.getCreditAmount())
                    : l.getCreditAmount().subtract(l.getDebitAmount());
            bookBal = bookBal.add(delta);
            if (l.isReconciled()) {
                clearedBal = clearedBal.add(delta);
                reconciledCount++;
            } else {
                unreconciledCount++;
                if (delta.signum() > 0) unclearedDeposits = unclearedDeposits.add(delta);
                else unclearedPayments = unclearedPayments.add(delta.abs());
            }
            if (fromDate == null || !l.getJournalEntry().getEntryDate().isBefore(fromDate)) {
                visible.add(new LedgerLineRow(
                        l.getId(),
                        l.getJournalEntry().getId(),
                        l.getJournalEntry().getVoucherNumber(),
                        l.getJournalEntry().getVoucherType(),
                        l.getJournalEntry().getEntryDate(),
                        l.getJournalEntry().getNarration(),
                        l.getDescription(),
                        l.getDebitAmount(),
                        l.getCreditAmount(),
                        bookBal,
                        l.isReconciled(),
                        l.getReconciledDate(),
                        l.getBankStatementRef()
                ));
            }
        }
        return new BankReconciliationReport(
                AccountResponse.from(acc), asOf,
                bookBal, clearedBal, unclearedDeposits, unclearedPayments,
                reconciledCount, unreconciledCount, visible
        );
    }

    @Transactional
    public LedgerLineRow toggleReconcileLine(ReconcileToggleRequest req) {
        JournalLine l = TenantGuard.owned(journalLineRepository.findById(req.lineId()), JournalLine::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("JournalLine", req.lineId()));
        l.setReconciled(req.reconciled());
        if (req.reconciled()) {
            l.setReconciledDate(req.reconciledDate() != null ? req.reconciledDate() : LocalDate.now());
            l.setReconciledBy(CurrentUser.username());
            l.setBankStatementRef(trimToNull(req.bankStatementRef()));
        } else {
            l.setReconciledDate(null);
            l.setReconciledBy(null);
            l.setBankStatementRef(null);
        }
        auditService.record(MODULE, req.reconciled() ? "BANK_RECONCILE" : "BANK_UNRECONCILE",
                "JournalLine", l.getId(),
                (req.reconciled() ? "Reconciled" : "Unreconciled") + " line on " + l.getJournalEntry().getVoucherNumber(),
                null, null);
        return new LedgerLineRow(
                l.getId(),
                l.getJournalEntry().getId(),
                l.getJournalEntry().getVoucherNumber(),
                l.getJournalEntry().getVoucherType(),
                l.getJournalEntry().getEntryDate(),
                l.getJournalEntry().getNarration(),
                l.getDescription(),
                l.getDebitAmount(),
                l.getCreditAmount(),
                BigDecimal.ZERO,
                l.isReconciled(),
                l.getReconciledDate(),
                l.getBankStatementRef()
        );
    }

    // --- Bridge Failure Monitoring ---

    @Transactional(readOnly = true)
    public List<BridgeFailureResponse> listBridgeFailures() {
        return bridgeFailureRepository.findByResolvedFalseOrderByCreatedAtDesc()
                .stream().map(BridgeFailureResponse::from).toList();
    }

    @Transactional
    public BridgeFailureResponse resolveBridgeFailure(Long id) {
        AccountingBridgeFailure f = TenantGuard.owned(bridgeFailureRepository.findById(id), AccountingBridgeFailure::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("BridgeFailure", id));
        f.setResolved(true);
        f.setResolvedBy(CurrentUser.username());
        f.setResolvedAt(Instant.now());
        return BridgeFailureResponse.from(f);
    }

    // --- Helpers ---

    private FiscalYear currentFiscalYear() {
        return fiscalYearRepository.findByIsCurrentTrue()
                .orElseGet(() -> fiscalYearRepository.findAllByOrderByStartDateDesc().stream().findFirst()
                        .orElseThrow(() -> ApiException.badRequest("No fiscal year configured")));
    }

    private FiscalYear resolveOpenFiscalYear(LocalDate date) {
        FiscalYear fy = fiscalYearRepository.findAllByOrderByStartDateDesc().stream()
                .filter(f -> !date.isBefore(f.getStartDate()) && !date.isAfter(f.getEndDate()))
                .findFirst()
                .orElseGet(this::currentFiscalYear);
        if (fy.isClosed()) {
            throw ApiException.conflict("Fiscal year " + fy.getCode() + " is closed for posting");
        }
        if (fy.getBooksLockedThrough() != null && !date.isAfter(fy.getBooksLockedThrough())) {
            throw ApiException.conflict("Books are locked through " + fy.getBooksLockedThrough()
                    + " (VAT period soft-close). Unlock or use a later entry date.");
        }
        return fy;
    }

    private String nextVoucherNumber(FiscalYear fy, VoucherType type) {
        String prefix = switch (type) {
            case PAYMENT -> "PV";
            case RECEIPT -> "RV";
            case CONTRA -> "CV";
            case REVERSAL -> "REV";
            case CLOSING -> "CL";
            default -> "JV";
        };
        long seq = sequenceService.nextOrCreate("ACC_JV:" + fy.getCode());
        return "%s-%s-%06d".formatted(prefix, fy.getCode().replace("/", ""), seq);
    }

    private Map<Long, BigDecimal[]> movementMap(LocalDate from, LocalDate to, boolean excludeClosing) {
        return journalLineRepository.sumPostedByAccountBetween(from, to, excludeClosing).stream()
                .collect(Collectors.toMap(
                        JournalLineRepository.AccountMovement::getAccountId,
                        m -> new BigDecimal[]{m.getTotalDebit(), m.getTotalCredit()}
                ));
    }

    private Map<Long, BigDecimal[]> movementMapBefore(LocalDate before) {
        return journalLineRepository.sumPostedByAccountBefore(before).stream()
                .collect(Collectors.toMap(
                        JournalLineRepository.AccountMovement::getAccountId,
                        m -> new BigDecimal[]{m.getTotalDebit(), m.getTotalCredit()}
                ));
    }

    private static BigDecimal netBalance(Account a, BigDecimal[] drCr, boolean includeOpening) {
        BigDecimal dr = drCr != null ? drCr[0] : BigDecimal.ZERO;
        BigDecimal cr = drCr != null ? drCr[1] : BigDecimal.ZERO;
        BigDecimal base = includeOpening ? a.getOpeningBalance() : BigDecimal.ZERO;
        return a.getNormalBalance() == NormalBalance.DEBIT
                ? base.add(dr).subtract(cr)
                : base.add(cr).subtract(dr);
    }

    private static String trimToNull(String s) {
        return StringUtils.hasText(s) ? s.trim() : null;
    }
}
