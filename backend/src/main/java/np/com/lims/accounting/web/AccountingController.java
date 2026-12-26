package np.com.lims.accounting.web;

import jakarta.validation.Valid;
import np.com.lims.accounting.dto.AccountingDtos.*;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.service.AccountingEnterpriseService;
import np.com.lims.accounting.service.AccountingService;
import np.com.lims.common.api.PageResponse;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/accounting")
public class AccountingController {

    private final AccountingService service;
    private final AccountingEnterpriseService enterpriseService;

    public AccountingController(AccountingService service, AccountingEnterpriseService enterpriseService) {
        this.service = service;
        this.enterpriseService = enterpriseService;
    }

    @GetMapping("/overview")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public AccountingOverview overview() {
        return service.overview();
    }

    @GetMapping("/analytics")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public AccountingAnalyticsResponse analytics(@RequestParam(defaultValue = "6") int months) {
        return service.getAnalytics(months);
    }

    // --- Fiscal Years ---

    @GetMapping("/fiscal-years")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public List<FiscalYearResponse> listFiscalYears() {
        return service.listFiscalYears();
    }

    @PostMapping("/fiscal-years")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public FiscalYearResponse createFiscalYear(@Valid @RequestBody FiscalYearRequest req) {
        return service.createFiscalYear(req);
    }

    @PostMapping("/fiscal-years/{id}/set-current")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public FiscalYearResponse setCurrentFiscalYear(@PathVariable Long id) {
        return service.setCurrentFiscalYear(id);
    }

    @PostMapping("/fiscal-years/{id}/toggle-close")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public FiscalYearResponse toggleCloseFiscalYear(@PathVariable Long id) {
        return service.toggleCloseFiscalYear(id);
    }

    @PostMapping("/fiscal-years/{id}/lock-through")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public FiscalYearResponse updateBooksLockThrough(
            @PathVariable Long id,
            @RequestBody FiscalYearLockRequest req) {
        return service.updateBooksLockThrough(id, req != null ? req.lockThroughDate() : null);
    }

    // --- Chart of Accounts ---

    @GetMapping("/accounts")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public List<AccountResponse> listAccounts(
            @RequestParam(required = false) AccountType type,
            @RequestParam(defaultValue = "false") boolean activeOnly) {
        return service.listAccounts(type, activeOnly);
    }

    @PostMapping("/accounts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public AccountResponse createAccount(@Valid @RequestBody AccountRequest req) {
        return service.createAccount(req);
    }

    @PutMapping("/accounts/{id}")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public AccountResponse updateAccount(@PathVariable Long id, @Valid @RequestBody AccountRequest req) {
        return service.updateAccount(id, req);
    }

    @PatchMapping("/accounts/{id}/toggle-active")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public AccountResponse toggleAccountActive(@PathVariable Long id) {
        return service.toggleAccountActive(id);
    }

    @PostMapping("/accounts/balance-opening")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public AccountResponse balanceOpeningBalances() {
        return service.balanceOpeningBalances();
    }

    // --- Journal Vouchers ---

    @GetMapping("/journals")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public PageResponse<JournalSummaryResponse> searchJournals(
            @RequestParam(required = false) JournalStatus status,
            @RequestParam(required = false) VoucherType voucherType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 25) Pageable pageable) {
        return PageResponse.from(service.searchJournals(status, voucherType, fromDate, toDate, search, pageable));
    }

    @GetMapping("/journals/{id}")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public JournalDetailResponse getJournal(@PathVariable Long id) {
        return service.getJournal(id);
    }

    @PostMapping("/journals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public JournalDetailResponse createJournal(@Valid @RequestBody JournalCreateRequest req) {
        return service.createJournal(req);
    }

    @PutMapping("/journals/{id}")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public JournalDetailResponse updateDraftJournal(@PathVariable Long id, @Valid @RequestBody JournalCreateRequest req) {
        return service.updateDraftJournal(id, req);
    }

    @DeleteMapping("/journals/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public void deleteDraftJournal(@PathVariable Long id) {
        service.deleteDraftJournal(id);
    }

    @PostMapping("/journals/{id}/post")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public JournalDetailResponse postJournal(@PathVariable Long id) {
        return service.postJournal(id);
    }

    @PostMapping("/journals/{id}/reverse")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public JournalDetailResponse reverseJournal(
            @PathVariable Long id,
            @RequestParam(required = false) String reason) {
        return service.reverseJournal(id, reason);
    }

    // --- Expenses & Vendor Bills ---

    @GetMapping("/expenses")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public PageResponse<ExpenseResponse> searchExpenses(
            @RequestParam(required = false) ExpenseStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 25) Pageable pageable) {
        return PageResponse.from(service.searchExpenses(status, fromDate, toDate, search, pageable));
    }

    @PostMapping("/expenses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public ExpenseResponse createExpense(@Valid @RequestBody ExpenseRequest req) {
        return service.createExpense(req);
    }

    @PostMapping("/expenses/{id}/approve")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public ExpenseResponse approveExpense(@PathVariable Long id) {
        return service.approveExpense(id);
    }

    @PostMapping("/expenses/{id}/pay")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public ExpenseResponse payExpense(@PathVariable Long id, @Valid @RequestBody ExpensePayRequest req) {
        return service.payExpense(id, req);
    }

    @PostMapping("/expenses/{id}/cancel")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public ExpenseResponse cancelExpense(@PathVariable Long id) {
        return service.cancelExpense(id);
    }

    // --- Financial Statements & Enterprise CA/IRD Reports ---

    @GetMapping("/reports/trial-balance")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public TrialBalanceReport trialBalance(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.trialBalance(fromDate, toDate);
    }

    @GetMapping("/reports/profit-loss")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public ProfitLossReport profitAndLoss(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.profitAndLoss(fromDate, toDate);
    }

    @GetMapping("/reports/department-pl")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public DepartmentPlReport departmentProfitAndLoss(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.departmentProfitAndLoss(fromDate, toDate);
    }

    @GetMapping("/reports/balance-sheet")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public BalanceSheetReport balanceSheet(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOfDate) {
        return service.balanceSheet(asOfDate);
    }

    @GetMapping("/reports/cash-flow")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public CashFlowReport cashFlowStatement(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.cashFlowStatement(fromDate, toDate);
    }

    @GetMapping("/reports/ledger")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public AccountLedgerReport accountLedger(
            @RequestParam Long accountId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.accountLedger(accountId, fromDate, toDate);
    }

    @GetMapping("/reports/aging")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public AgingReport agingReport(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOfDate) {
        return service.agingReport(asOfDate);
    }

    @GetMapping("/reports/tax-summary")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public TaxSummaryReport taxSummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.taxSummary(fromDate, toDate);
    }

    // --- Bank Reconciliation ---

    @GetMapping("/reconciliation")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public BankReconciliationReport bankReconciliation(
            @RequestParam Long accountId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate asOfDate) {
        return service.bankReconciliation(accountId, fromDate, asOfDate);
    }

    @PostMapping("/reconciliation/toggle")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public LedgerLineRow toggleReconcileLine(@Valid @RequestBody ReconcileToggleRequest req) {
        return service.toggleReconcileLine(req);
    }

    // --- Bridge Failure Alerts ---

    @GetMapping("/bridge-failures")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public List<BridgeFailureResponse> listBridgeFailures() {
        return service.listBridgeFailures();
    }

    @PostMapping("/bridge-failures/{id}/resolve")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public BridgeFailureResponse resolveBridgeFailure(@PathVariable Long id) {
        return service.resolveBridgeFailure(id);
    }

    // --- Cashier Shift Handover & Daily Z-Report ---

    @GetMapping("/shifts")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public List<CashierShiftResponse> listShifts() {
        return enterpriseService.listShifts();
    }

    @PostMapping("/shifts/open")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public CashierShiftResponse openShift(@Valid @RequestBody OpenShiftRequest req) {
        return enterpriseService.openShift(req);
    }

    @PostMapping("/shifts/{id}/close")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public CashierShiftResponse closeShift(@PathVariable Long id, @Valid @RequestBody CloseShiftRequest req) {
        return enterpriseService.closeShift(id, req);
    }

    @PostMapping("/shifts/{id}/verify")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public CashierShiftResponse verifyShift(@PathVariable Long id) {
        return enterpriseService.verifyShift(id);
    }

    // --- Fixed Asset Register & Nepal Pool Depreciation ---

    @GetMapping("/fixed-assets")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public FixedAssetSummaryResponse listFixedAssets() {
        return enterpriseService.listFixedAssets();
    }

    @PostMapping("/fixed-assets")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public FixedAssetResponse createFixedAsset(@Valid @RequestBody FixedAssetRequest req) {
        return enterpriseService.createFixedAsset(req);
    }

    @PostMapping("/fixed-assets/depreciate")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public DepreciationRunResult runDepreciation(@RequestBody(required = false) RunDepreciationRequest req) {
        return enterpriseService.runDepreciation(req);
    }

    @PostMapping("/fixed-assets/{id}/dispose")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_POST')")
    public FixedAssetResponse disposeFixedAsset(@PathVariable Long id, @Valid @RequestBody DisposeAssetRequest req) {
        return enterpriseService.disposeFixedAsset(id, req);
    }

    // --- Budgets vs Actuals ---

    @GetMapping("/budgets")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public List<BudgetVsActualRow> listBudgets(@RequestParam(required = false) Long fiscalYearId) {
        return enterpriseService.listBudgets(fiscalYearId);
    }

    @PostMapping("/budgets")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public BudgetVsActualRow saveBudget(@Valid @RequestBody BudgetRequest req) {
        return enterpriseService.saveBudget(req);
    }

    @DeleteMapping("/budgets/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public void deleteBudget(@PathVariable Long id) {
        enterpriseService.deleteBudget(id);
    }

    // --- Recurring Monthly Expenses ---

    @GetMapping("/recurring-expenses")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_READ')")
    public List<RecurringExpenseResponse> listRecurringExpenses() {
        return enterpriseService.listRecurringExpenses();
    }

    @PostMapping("/recurring-expenses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public RecurringExpenseResponse createRecurringExpense(@Valid @RequestBody RecurringExpenseRequest req) {
        return enterpriseService.createRecurringExpense(req);
    }

    @PatchMapping("/recurring-expenses/{id}/toggle")
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public RecurringExpenseResponse toggleRecurringExpense(@PathVariable Long id) {
        return enterpriseService.toggleRecurringExpense(id);
    }

    @PostMapping("/recurring-expenses/{id}/generate")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_WRITE')")
    public ExpenseResponse generateRecurringExpenseBill(@PathVariable Long id) {
        return enterpriseService.generateRecurringExpenseBill(id);
    }

    @DeleteMapping("/recurring-expenses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_ACCOUNTING_ADMIN')")
    public void deleteRecurringExpense(@PathVariable Long id) {
        enterpriseService.deleteRecurringExpense(id);
    }
}
