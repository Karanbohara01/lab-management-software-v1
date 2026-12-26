import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  Account,
  AccountLedgerReport,
  AccountingAnalytics,
  AccountingOverview,
  AccountRequest,
  AccountType,
  AgingReport,
  BalanceSheetReport,
  BankReconciliationReport,
  BridgeFailureItem,
  BudgetVsActualRow,
  CashFlowReport,
  CashierShift,
  DepartmentPlReport,
  DepreciationRunResult,
  Expense,
  ExpensePayRequest,
  ExpenseRequest,
  ExpenseStatus,
  FiscalYear,
  FiscalYearRequest,
  FixedAsset,
  FixedAssetSummary,
  JournalCreateRequest,
  JournalDetail,
  JournalStatus,
  JournalSummary,
  LedgerLineRow,
  ProfitLossReport,
  RecurringExpense,
  TaxSummaryReport,
  TrialBalanceReport,
  VoucherType,
} from './types';

export const accountingApi = {
  overview: () => httpClient.get<AccountingOverview>('/accounting/overview').then((r) => r.data),
  analytics: (months = 6) =>
    httpClient.get<AccountingAnalytics>('/accounting/analytics', { params: { months } }).then((r) => r.data),

  listFiscalYears: () => httpClient.get<FiscalYear[]>('/accounting/fiscal-years').then((r) => r.data),
  createFiscalYear: (req: FiscalYearRequest) =>
    httpClient.post<FiscalYear>('/accounting/fiscal-years', req).then((r) => r.data),
  setCurrentFiscalYear: (id: number) =>
    httpClient.post<FiscalYear>(`/accounting/fiscal-years/${id}/set-current`).then((r) => r.data),
  toggleCloseFiscalYear: (id: number) =>
    httpClient.post<FiscalYear>(`/accounting/fiscal-years/${id}/toggle-close`).then((r) => r.data),
  updateBooksLockThrough: (id: number, lockThroughDate: string | null) =>
    httpClient
      .post<FiscalYear>(`/accounting/fiscal-years/${id}/lock-through`, { lockThroughDate })
      .then((r) => r.data),

  listAccounts: (params?: { type?: AccountType; activeOnly?: boolean }) =>
    httpClient.get<Account[]>('/accounting/accounts', { params }).then((r) => r.data),
  createAccount: (req: AccountRequest) =>
    httpClient.post<Account>('/accounting/accounts', req).then((r) => r.data),
  updateAccount: (id: number, req: AccountRequest) =>
    httpClient.put<Account>(`/accounting/accounts/${id}`, req).then((r) => r.data),
  toggleAccountActive: (id: number) =>
    httpClient.patch<Account>(`/accounting/accounts/${id}/toggle-active`).then((r) => r.data),
  balanceOpeningBalances: () =>
    httpClient.post<Account>('/accounting/accounts/balance-opening').then((r) => r.data),

  searchJournals: (params?: {
    status?: JournalStatus;
    voucherType?: VoucherType;
    fromDate?: string;
    toDate?: string;
    search?: string;
    page?: number;
    size?: number;
  }) =>
    httpClient.get<PageResponse<JournalSummary>>('/accounting/journals', { params }).then((r) => r.data),
  getJournal: (id: number) =>
    httpClient.get<JournalDetail>(`/accounting/journals/${id}`).then((r) => r.data),
  createJournal: (req: JournalCreateRequest) =>
    httpClient.post<JournalDetail>('/accounting/journals', req).then((r) => r.data),
  updateDraftJournal: (id: number, req: JournalCreateRequest) =>
    httpClient.put<JournalDetail>(`/accounting/journals/${id}`, req).then((r) => r.data),
  deleteDraftJournal: (id: number) =>
    httpClient.delete(`/accounting/journals/${id}`).then((r) => r.data),
  postJournal: (id: number) =>
    httpClient.post<JournalDetail>(`/accounting/journals/${id}/post`).then((r) => r.data),
  reverseJournal: (id: number, reason?: string) =>
    httpClient
      .post<JournalDetail>(`/accounting/journals/${id}/reverse`, null, { params: { reason } })
      .then((r) => r.data),

  searchExpenses: (params?: {
    status?: ExpenseStatus;
    fromDate?: string;
    toDate?: string;
    search?: string;
    page?: number;
    size?: number;
  }) =>
    httpClient.get<PageResponse<Expense>>('/accounting/expenses', { params }).then((r) => r.data),
  createExpense: (req: ExpenseRequest) =>
    httpClient.post<Expense>('/accounting/expenses', req).then((r) => r.data),
  approveExpense: (id: number) =>
    httpClient.post<Expense>(`/accounting/expenses/${id}/approve`).then((r) => r.data),
  payExpense: (id: number, req: ExpensePayRequest) =>
    httpClient.post<Expense>(`/accounting/expenses/${id}/pay`, req).then((r) => r.data),
  cancelExpense: (id: number) =>
    httpClient.post<Expense>(`/accounting/expenses/${id}/cancel`).then((r) => r.data),

  trialBalance: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<TrialBalanceReport>('/accounting/reports/trial-balance', { params }).then((r) => r.data),
  profitAndLoss: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<ProfitLossReport>('/accounting/reports/profit-loss', { params }).then((r) => r.data),
  departmentProfitAndLoss: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<DepartmentPlReport>('/accounting/reports/department-pl', { params }).then((r) => r.data),
  balanceSheet: (params?: { asOfDate?: string }) =>
    httpClient.get<BalanceSheetReport>('/accounting/reports/balance-sheet', { params }).then((r) => r.data),
  cashFlowStatement: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<CashFlowReport>('/accounting/reports/cash-flow', { params }).then((r) => r.data),
  accountLedger: (params: { accountId: number; fromDate?: string; toDate?: string }) =>
    httpClient.get<AccountLedgerReport>('/accounting/reports/ledger', { params }).then((r) => r.data),
  agingReport: (params?: { asOfDate?: string }) =>
    httpClient.get<AgingReport>('/accounting/reports/aging', { params }).then((r) => r.data),
  taxSummary: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<TaxSummaryReport>('/accounting/reports/tax-summary', { params }).then((r) => r.data),

  bankReconciliation: (params: { accountId: number; fromDate?: string; asOfDate?: string }) =>
    httpClient.get<BankReconciliationReport>('/accounting/reconciliation', { params }).then((r) => r.data),
  toggleReconcileLine: (req: {
    lineId: number;
    reconciled: boolean;
    reconciledDate?: string;
    bankStatementRef?: string;
  }) => httpClient.post<LedgerLineRow>('/accounting/reconciliation/toggle', req).then((r) => r.data),

  listBridgeFailures: () =>
    httpClient.get<BridgeFailureItem[]>('/accounting/bridge-failures').then((r) => r.data),
  resolveBridgeFailure: (id: number) =>
    httpClient.post<BridgeFailureItem>(`/accounting/bridge-failures/${id}/resolve`).then((r) => r.data),

  // Cashier Shift Z-Reports
  listShifts: () => httpClient.get<CashierShift[]>('/accounting/shifts').then((r) => r.data),
  openShift: (req: { counterName: string; openingFloat: number; notes?: string }) =>
    httpClient.post<CashierShift>('/accounting/shifts/open', req).then((r) => r.data),
  closeShift: (
    id: number,
    req: { countedCash: number; denominationsJson?: string; postVarianceJournal?: boolean; notes?: string },
  ) => httpClient.post<CashierShift>(`/accounting/shifts/${id}/close`, req).then((r) => r.data),
  verifyShift: (id: number) =>
    httpClient.post<CashierShift>(`/accounting/shifts/${id}/verify`).then((r) => r.data),

  // Fixed Assets & Nepal Pool Depreciation
  listFixedAssets: () => httpClient.get<FixedAssetSummary>('/accounting/fixed-assets').then((r) => r.data),
  createFixedAsset: (req: {
    name: string;
    depreciationPool: string;
    depreciationRate?: number;
    purchaseDate: string;
    purchaseCost: number;
    salvageValue?: number;
    departmentCode?: string;
    vendorName?: string;
    serialNumber?: string;
    capitalizeToGl?: boolean;
    paymentMethod?: string;
    notes?: string;
  }) => httpClient.post<FixedAsset>('/accounting/fixed-assets', req).then((r) => r.data),
  runDepreciation: (req?: { asOfDate?: string; months?: number }) =>
    httpClient.post<DepreciationRunResult>('/accounting/fixed-assets/depreciate', req ?? {}).then((r) => r.data),
  disposeFixedAsset: (
    id: number,
    req: { disposedDate?: string; disposalValue: number; paymentMethod?: string; notes?: string },
  ) => httpClient.post<FixedAsset>(`/accounting/fixed-assets/${id}/dispose`, req).then((r) => r.data),

  // Budgets vs Actuals
  listBudgets: (fiscalYearId?: number) =>
    httpClient
      .get<BudgetVsActualRow[]>('/accounting/budgets', { params: fiscalYearId ? { fiscalYearId } : undefined })
      .then((r) => r.data),
  saveBudget: (req: {
    fiscalYearId?: number;
    accountId: number;
    departmentCode?: string;
    periodMonth?: number;
    budgetAmount: number;
    notes?: string;
  }) => httpClient.post<BudgetVsActualRow>('/accounting/budgets', req).then((r) => r.data),
  deleteBudget: (id: number) => httpClient.delete(`/accounting/budgets/${id}`).then(() => undefined),

  // Recurring Monthly Expenses
  listRecurringExpenses: () =>
    httpClient.get<RecurringExpense[]>('/accounting/recurring-expenses').then((r) => r.data),
  createRecurringExpense: (req: {
    templateName: string;
    vendorName: string;
    vendorPan?: string;
    expenseAccountId: number;
    departmentCode?: string;
    subtotal: number;
    vatApplicable: boolean;
    tdsRate?: number;
    frequency?: string;
    dayOfMonth?: number;
    nextRunDate?: string;
    notes?: string;
  }) => httpClient.post<RecurringExpense>('/accounting/recurring-expenses', req).then((r) => r.data),
  toggleRecurringExpense: (id: number) =>
    httpClient.patch<RecurringExpense>(`/accounting/recurring-expenses/${id}/toggle`).then((r) => r.data),
  generateRecurringExpenseBill: (id: number) =>
    httpClient.post<Expense>(`/accounting/recurring-expenses/${id}/generate`).then((r) => r.data),
  deleteRecurringExpense: (id: number) =>
    httpClient.delete(`/accounting/recurring-expenses/${id}`).then(() => undefined),
};
