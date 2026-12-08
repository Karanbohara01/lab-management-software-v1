import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  Account,
  AccountLedgerReport,
  AccountingOverview,
  AccountRequest,
  AccountType,
  BalanceSheetReport,
  Expense,
  ExpenseRequest,
  ExpenseStatus,
  FiscalYear,
  FiscalYearRequest,
  JournalCreateRequest,
  JournalDetail,
  JournalStatus,
  JournalSummary,
  ProfitLossReport,
  TrialBalanceReport,
  VoucherType,
} from './types';

export const accountingApi = {
  overview: () => httpClient.get<AccountingOverview>('/accounting/overview').then((r) => r.data),

  listFiscalYears: () => httpClient.get<FiscalYear[]>('/accounting/fiscal-years').then((r) => r.data),
  createFiscalYear: (req: FiscalYearRequest) =>
    httpClient.post<FiscalYear>('/accounting/fiscal-years', req).then((r) => r.data),
  setCurrentFiscalYear: (id: number) =>
    httpClient.post<FiscalYear>(`/accounting/fiscal-years/${id}/set-current`).then((r) => r.data),
  toggleCloseFiscalYear: (id: number) =>
    httpClient.post<FiscalYear>(`/accounting/fiscal-years/${id}/toggle-close`).then((r) => r.data),

  listAccounts: (params?: { type?: AccountType; activeOnly?: boolean }) =>
    httpClient.get<Account[]>('/accounting/accounts', { params }).then((r) => r.data),
  createAccount: (req: AccountRequest) =>
    httpClient.post<Account>('/accounting/accounts', req).then((r) => r.data),
  updateAccount: (id: number, req: AccountRequest) =>
    httpClient.put<Account>(`/accounting/accounts/${id}`, req).then((r) => r.data),
  toggleAccountActive: (id: number) =>
    httpClient.patch<Account>(`/accounting/accounts/${id}/toggle-active`).then((r) => r.data),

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
  payExpense: (id: number, paymentAccountId: number, paymentMethod?: string) =>
    httpClient
      .post<Expense>(`/accounting/expenses/${id}/pay`, { paymentAccountId, paymentMethod })
      .then((r) => r.data),
  cancelExpense: (id: number) =>
    httpClient.post<Expense>(`/accounting/expenses/${id}/cancel`).then((r) => r.data),

  trialBalance: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<TrialBalanceReport>('/accounting/reports/trial-balance', { params }).then((r) => r.data),
  profitAndLoss: (params?: { fromDate?: string; toDate?: string }) =>
    httpClient.get<ProfitLossReport>('/accounting/reports/profit-loss', { params }).then((r) => r.data),
  balanceSheet: (params?: { asOfDate?: string }) =>
    httpClient.get<BalanceSheetReport>('/accounting/reports/balance-sheet', { params }).then((r) => r.data),
  accountLedger: (params: { accountId: number; fromDate?: string; toDate?: string }) =>
    httpClient.get<AccountLedgerReport>('/accounting/reports/ledger', { params }).then((r) => r.data),
};
