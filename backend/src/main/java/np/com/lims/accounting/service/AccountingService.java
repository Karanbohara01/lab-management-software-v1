package np.com.lims.accounting.service;

import np.com.lims.accounting.dto.AccountingDtos.*;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.repository.*;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.web.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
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
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public AccountingService(
            FiscalYearRepository fiscalYearRepository,
            AccountRepository accountRepository,
            JournalEntryRepository journalEntryRepository,
            JournalLineRepository journalLineRepository,
            ExpenseRepository expenseRepository,
            SequenceService sequenceService,
            AuditService auditService) {
        this.fiscalYearRepository = fiscalYearRepository;
        this.accountRepository = accountRepository;
        this.journalEntryRepository = journalEntryRepository;
        this.journalLineRepository = journalLineRepository;
        this.expenseRepository = expenseRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    /** Ensures any newly provisioned clinic has a default fiscal year and Chart of Accounts. */
    @Transactional
    public void ensureInitialized() {
        TenantContext.require();
        if (fiscalYearRepository.count() == 0) {
            FiscalYear fy = new FiscalYear();
            fy.setCode("2083/84");
            fy.setName("FY 2083/84 BS");
            fy.setStartDate(LocalDate.of(2026, 7, 16));
            fy.setEndDate(LocalDate.of(2027, 7, 15));
            fy.setCurrent(true);
            fy.setClosed(false);
            fiscalYearRepository.save(fy);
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
                makeAcc("1200", "Pharmacy & Lab Inventory", AccountType.ASSET, "INVENTORY", NormalBalance.DEBIT, true, "Medicines, reagents, and clinical consumables stock"),
                makeAcc("1500", "Medical Equipment & Fixed Assets", AccountType.ASSET, "FIXED_ASSET", NormalBalance.DEBIT, false, "Analyzers, imaging machines, dental chairs, furniture"),
                makeAcc("2010", "Accounts Payable (Suppliers)", AccountType.LIABILITY, "PAYABLE", NormalBalance.CREDIT, true, "Amounts owed to wholesalers & vendors"),
                makeAcc("2100", "VAT Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT, true, "Net VAT collected payable to IRD"),
                makeAcc("2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT, true, "Tax deducted at source on vendor & payroll payments"),
                makeAcc("2200", "Doctor Commission Payable", AccountType.LIABILITY, "PAYABLE", NormalBalance.CREDIT, true, "Accrued referring & consultant commissions"),
                makeAcc("2300", "Staff Salary & SSF Payable", AccountType.LIABILITY, "PAYROLL_PAYABLE", NormalBalance.CREDIT, true, "Net salaries, SSF, and PF payable"),
                makeAcc("3010", "Owner / Share Capital", AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT, true, "Paid-in capital"),
                makeAcc("3020", "Retained Earnings", AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT, true, "Accumulated surplus / deficit"),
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
        Map<Long, BigDecimal[]> allMovements = movementMap(null, to);
        Map<Long, BigDecimal[]> periodMovements = movementMap(from, to);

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
            BigDecimal pBal = netBalance(a, periodMovements.get(a.getId()), false);
            if (a.getAccountType() == AccountType.INCOME) {
                periodIncome = periodIncome.add(pBal);
            } else if (a.getAccountType() == AccountType.EXPENSE) {
                periodExpense = periodExpense.add(pBal);
            }
        }

        long draftVouchers = journalEntryRepository.countByStatus(JournalStatus.DRAFT);
        long pendingExpenses = expenseRepository.countByStatusIn(List.of(ExpenseStatus.DRAFT, ExpenseStatus.APPROVED));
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
                recent
        );
    }

    // --- Fiscal Years ---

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
        FiscalYear target = fiscalYearRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("FiscalYear", id));
        for (FiscalYear fy : fiscalYearRepository.findAll()) {
            fy.setCurrent(fy.getId().equals(id));
        }
        return FiscalYearResponse.from(target);
    }

    @Transactional
    public FiscalYearResponse toggleCloseFiscalYear(Long id) {
        FiscalYear fy = fiscalYearRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("FiscalYear", id));
        if (fy.isClosed()) {
            fy.setClosed(false);
            fy.setClosedAt(null);
            fy.setClosedBy(null);
        } else {
            fy.setClosed(true);
            fy.setClosedAt(Instant.now());
            fy.setClosedBy(CurrentUser.username());
        }
        auditService.record(MODULE, fy.isClosed() ? "FY_CLOSE" : "FY_REOPEN", "FiscalYear", id,
                (fy.isClosed() ? "Closed " : "Reopened ") + fy.getCode(), null, fy);
        return FiscalYearResponse.from(fy);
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
        Account a = accountRepository.findById(id)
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
        Account a = accountRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Account", id));
        if (a.isSystem() && a.isActive()) {
            throw ApiException.conflict("System accounts used for auto-posting cannot be deactivated");
        }
        a.setActive(!a.isActive());
        return AccountResponse.from(a);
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

    @Transactional
    public JournalDetailResponse createJournal(JournalCreateRequest req) {
        ensureInitialized();
        if (req.lines() == null || req.lines().size() < 2) {
            throw ApiException.badRequest("A double-entry voucher requires at least 2 lines");
        }
        FiscalYear fy = resolveOpenFiscalYear(req.entryDate());

        BigDecimal totalDebit = BigDecimal.ZERO;
        BigDecimal totalCredit = BigDecimal.ZERO;

        JournalEntry je = new JournalEntry();
        je.setFiscalYear(fy);
        je.setVoucherType(req.voucherType());
        je.setEntryDate(req.entryDate());
        je.setNarration(req.narration().trim());
        je.setReferenceType(trimToNull(req.referenceType()));
        je.setReferenceId(req.referenceId());
        je.setVoucherNumber(nextVoucherNumber(fy, req.voucherType()));

        int lineNo = 1;
        for (JournalLineRequest lr : req.lines()) {
            BigDecimal dr = lr.debitAmount() != null ? lr.debitAmount() : BigDecimal.ZERO;
            BigDecimal cr = lr.creditAmount() != null ? lr.creditAmount() : BigDecimal.ZERO;
            if (dr.signum() < 0 || cr.signum() < 0) {
                throw ApiException.badRequest("Debit and credit amounts cannot be negative");
            }
            if ((dr.signum() > 0 && cr.signum() > 0) || (dr.signum() == 0 && cr.signum() == 0)) {
                throw ApiException.badRequest("Each journal line must have either a positive debit or a positive credit");
            }
            Account acc = accountRepository.findById(lr.accountId())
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
        FiscalYear fy = resolveOpenFiscalYear(LocalDate.now());

        JournalEntry rev = new JournalEntry();
        rev.setFiscalYear(fy);
        rev.setVoucherType(VoucherType.REVERSAL);
        rev.setEntryDate(LocalDate.now());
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
        Account cat = accountRepository.findById(req.categoryAccountId())
                .orElseThrow(() -> ApiException.notFound("Account", req.categoryAccountId()));
        Account payAcc = req.paymentAccountId() != null
                ? accountRepository.findById(req.paymentAccountId()).orElseThrow(() -> ApiException.notFound("Account", req.paymentAccountId()))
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
        exp.setVendorName(req.vendorName().trim());
        exp.setVendorPan(trimToNull(req.vendorPan()));
        exp.setCategoryAccount(cat);
        exp.setPaymentAccount(payAcc);
        exp.setSubtotal(req.subtotal());
        exp.setVatAmount(vat);
        exp.setTdsAmount(tds);
        exp.setTotalAmount(total);
        exp.setPaidAmount(BigDecimal.ZERO);
        exp.setPaymentMethod(trimToNull(req.paymentMethod()));
        exp.setBillReference(trimToNull(req.billReference()));
        exp.setNotes(trimToNull(req.notes()));
        exp.setStatus(ExpenseStatus.DRAFT);

        Expense saved = expenseRepository.save(exp);
        if (req.payImmediately() && payAcc != null) {
            return payExpense(saved.getId(), new ExpensePayRequest(payAcc.getId(), req.paymentMethod()));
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

        // Post accrual journal: DR Expense Category / CR Accounts Payable (+ TDS Payable if any)
        if (exp.getJournalEntryId() == null) {
            Account apAcc = accountRepository.findByCode("2010")
                    .orElseThrow(() -> ApiException.badRequest("Accounts Payable (2010) account missing"));
            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(exp.getCategoryAccount().getId(), exp.getTotalAmount(), BigDecimal.ZERO,
                    exp.getVendorName() + (exp.getBillReference() != null ? " (" + exp.getBillReference() + ")" : ""), null));
            BigDecimal netPayable = exp.getTotalAmount().subtract(exp.getTdsAmount());
            if (netPayable.signum() > 0) {
                lines.add(new JournalLineRequest(apAcc.getId(), BigDecimal.ZERO, netPayable, "Vendor payable: " + exp.getVendorName(), null));
            }
            if (exp.getTdsAmount().signum() > 0) {
                Account tdsAcc = accountRepository.findByCode("2110")
                        .orElseThrow(() -> ApiException.badRequest("TDS Payable (2110) account missing"));
                lines.add(new JournalLineRequest(tdsAcc.getId(), BigDecimal.ZERO, exp.getTdsAmount(), "TDS withheld: " + exp.getVendorName(), null));
            }
            JournalDetailResponse je = createJournal(new JournalCreateRequest(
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

    @Transactional
    public ExpenseResponse payExpense(Long id, ExpensePayRequest req) {
        Expense exp = expenseRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Expense", id));
        if (exp.getStatus() == ExpenseStatus.CANCELLED || exp.getStatus() == ExpenseStatus.PAID) {
            throw ApiException.invalidTransition("Expense is already " + exp.getStatus());
        }
        Account payAcc = accountRepository.findById(req.paymentAccountId())
                .orElseThrow(() -> ApiException.notFound("Account", req.paymentAccountId()));
        if (exp.getStatus() == ExpenseStatus.DRAFT) {
            approveExpense(id);
        }
        BigDecimal netPayable = exp.getTotalAmount().subtract(exp.getTdsAmount());
        exp.setPaymentAccount(payAcc);
        exp.setPaymentMethod(trimToNull(req.paymentMethod()));
        exp.setPaidAmount(netPayable);
        exp.setStatus(ExpenseStatus.PAID);

        Account apAcc = accountRepository.findByCode("2010")
                .orElseThrow(() -> ApiException.badRequest("Accounts Payable (2010) account missing"));
        if (netPayable.signum() > 0) {
            createJournal(new JournalCreateRequest(
                    VoucherType.PAYMENT,
                    LocalDate.now(),
                    "Payment for " + exp.getExpenseNumber() + " — " + exp.getVendorName(),
                    "EXPENSE_PAY",
                    exp.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(apAcc.getId(), netPayable, BigDecimal.ZERO, "Clear AP: " + exp.getExpenseNumber(), null),
                            new JournalLineRequest(payAcc.getId(), BigDecimal.ZERO, netPayable, "Paid via " + payAcc.getName(), null)
                    )
            ));
        }
        return ExpenseResponse.from(exp);
    }

    @Transactional
    public ExpenseResponse cancelExpense(Long id) {
        Expense exp = expenseRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Expense", id));
        if (exp.getStatus() == ExpenseStatus.PAID) {
            throw ApiException.invalidTransition("Paid expenses cannot be cancelled");
        }
        if (exp.getJournalEntryId() != null) {
            reverseJournal(exp.getJournalEntryId(), "Expense cancelled: " + exp.getExpenseNumber());
        }
        exp.setStatus(ExpenseStatus.CANCELLED);
        return ExpenseResponse.from(exp);
    }

    // --- Financial Statements ---

    @Transactional
    public TrialBalanceReport trialBalance(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();
        Map<Long, BigDecimal[]> beforeMap = movementMapBefore(from);
        Map<Long, BigDecimal[]> periodMap = movementMap(from, to);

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

        return new TrialBalanceReport(from, to, rows, totOpDr, totOpCr, totPerDr, totPerCr, totClDr, totClCr);
    }

    @Transactional
    public ProfitLossReport profitAndLoss(LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        FiscalYear fy = currentFiscalYear();
        LocalDate from = fromDate != null ? fromDate : fy.getStartDate();
        LocalDate to = toDate != null ? toDate : LocalDate.now();

        Map<Long, BigDecimal[]> periodMap = movementMap(from, to);
        List<Account> accounts = accountRepository.findAllByOrderByCodeAsc();

        List<StatementRow> incomeRows = new ArrayList<>();
        List<StatementRow> expenseRows = new ArrayList<>();
        BigDecimal totalIncome = BigDecimal.ZERO;
        BigDecimal totalExpense = BigDecimal.ZERO;

        for (Account a : accounts) {
            if (a.getAccountType() != AccountType.INCOME && a.getAccountType() != AccountType.EXPENSE) continue;
            BigDecimal amt = netBalance(a, periodMap.get(a.getId()), false);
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
        Map<Long, BigDecimal[]> allMovements = movementMap(null, asOf);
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
        return new BalanceSheetReport(
                asOf, assetRows, liabilityRows, equityRows, currentEarnings,
                totalAssets, totalLiabilities, totalLiabilities.add(totalEquity).add(currentEarnings)
        );
    }

    @Transactional
    public AccountLedgerReport accountLedger(Long accountId, LocalDate fromDate, LocalDate toDate) {
        ensureInitialized();
        Account acc = accountRepository.findById(accountId)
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
                    l.getJournalEntry().getId(),
                    l.getJournalEntry().getVoucherNumber(),
                    l.getJournalEntry().getVoucherType(),
                    l.getJournalEntry().getEntryDate(),
                    l.getJournalEntry().getNarration(),
                    l.getDescription(),
                    l.getDebitAmount(),
                    l.getCreditAmount(),
                    running
            ));
        }
        return new AccountLedgerReport(AccountResponse.from(acc), from, to, opening, running, rows);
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
        return fy;
    }

    private String nextVoucherNumber(FiscalYear fy, VoucherType type) {
        String prefix = switch (type) {
            case PAYMENT -> "PV";
            case RECEIPT -> "RV";
            case CONTRA -> "CV";
            case REVERSAL -> "REV";
            default -> "JV";
        };
        long seq = sequenceService.nextOrCreate("ACC_JV:" + fy.getCode());
        return "%s-%s-%06d".formatted(prefix, fy.getCode().replace("/", ""), seq);
    }

    private Map<Long, BigDecimal[]> movementMap(LocalDate from, LocalDate to) {
        return journalLineRepository.sumPostedByAccountBetween(from, to).stream()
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
