export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type NormalBalance = 'DEBIT' | 'CREDIT';
export type VoucherType =
  | 'JOURNAL'
  | 'PAYMENT'
  | 'RECEIPT'
  | 'CONTRA'
  | 'SALES_AUTO'
  | 'PURCHASE_AUTO'
  | 'EXPENSE_AUTO'
  | 'PAYROLL_AUTO'
  | 'REVERSAL';
export type JournalStatus = 'DRAFT' | 'POSTED' | 'REVERSED';
export type ExpenseStatus = 'DRAFT' | 'APPROVED' | 'PAID' | 'CANCELLED';

export interface FiscalYear {
  id: number;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isClosed: boolean;
  closedAt: string | null;
  closedBy: string | null;
}

export interface FiscalYearRequest {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface Account {
  id: number;
  code: string;
  name: string;
  accountType: AccountType;
  subType: string;
  normalBalance: NormalBalance;
  parentId: number | null;
  isSystem: boolean;
  active: boolean;
  openingBalance: number;
  description: string | null;
}

export interface AccountRequest {
  code: string;
  name: string;
  accountType: AccountType;
  subType: string;
  normalBalance?: NormalBalance;
  parentId?: number | null;
  openingBalance?: number;
  description?: string;
}

export interface JournalLineRequest {
  accountId: number;
  debitAmount: number;
  creditAmount: number;
  description?: string;
  departmentCode?: string;
}

export interface JournalCreateRequest {
  voucherType: VoucherType;
  entryDate: string;
  narration: string;
  referenceType?: string;
  referenceId?: number;
  postImmediately: boolean;
  lines: JournalLineRequest[];
}

export interface JournalLine {
  id: number;
  lineNo: number;
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  debitAmount: number;
  creditAmount: number;
  description: string | null;
  departmentCode: string | null;
}

export interface JournalSummary {
  id: number;
  fiscalYearCode: string | null;
  voucherNumber: string;
  voucherType: VoucherType;
  entryDate: string;
  referenceType: string | null;
  referenceId: number | null;
  narration: string;
  status: JournalStatus;
  totalDebit: number;
  totalCredit: number;
  postedAt: string | null;
  postedBy: string | null;
  createdBy: string | null;
}

export interface JournalDetail extends JournalSummary {
  reversedEntryId: number | null;
  lines: JournalLine[];
}

export interface Expense {
  id: number;
  expenseNumber: string;
  expenseDate: string;
  vendorName: string;
  vendorPan: string | null;
  categoryAccountId: number;
  categoryAccountCode: string;
  categoryAccountName: string;
  paymentAccountId: number | null;
  paymentAccountCode: string | null;
  paymentAccountName: string | null;
  subtotal: number;
  vatAmount: number;
  tdsAmount: number;
  totalAmount: number;
  paidAmount: number;
  status: ExpenseStatus;
  paymentMethod: string | null;
  billReference: string | null;
  notes: string | null;
  journalEntryId: number | null;
  approvedBy: string | null;
  approvedAt: string | null;
}

export interface ExpenseRequest {
  expenseDate: string;
  vendorName: string;
  vendorPan?: string;
  categoryAccountId: number;
  paymentAccountId?: number;
  subtotal: number;
  vatAmount?: number;
  tdsAmount?: number;
  paymentMethod?: string;
  billReference?: string;
  notes?: string;
  payImmediately: boolean;
}

export interface TrialBalanceRow {
  accountId: number;
  code: string;
  name: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
}

export interface TrialBalanceReport {
  fromDate: string;
  toDate: string;
  rows: TrialBalanceRow[];
  totalOpeningDebit: number;
  totalOpeningCredit: number;
  totalPeriodDebit: number;
  totalPeriodCredit: number;
  totalClosingDebit: number;
  totalClosingCredit: number;
}

export interface StatementRow {
  accountId: number;
  code: string;
  name: string;
  subType: string;
  amount: number;
}

export interface ProfitLossReport {
  fromDate: string;
  toDate: string;
  incomeRows: StatementRow[];
  expenseRows: StatementRow[];
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}

export interface BalanceSheetReport {
  asOfDate: string;
  assetRows: StatementRow[];
  liabilityRows: StatementRow[];
  equityRows: StatementRow[];
  currentEarnings: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquityAndEarnings: number;
}

export interface LedgerLineRow {
  journalEntryId: number;
  voucherNumber: string;
  voucherType: VoucherType;
  entryDate: string;
  narration: string;
  lineDescription: string | null;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
}

export interface AccountLedgerReport {
  account: Account;
  fromDate: string;
  toDate: string;
  openingBalance: number;
  closingBalance: number;
  lines: LedgerLineRow[];
}

export interface AccountingOverview {
  currentFiscalYear: string;
  cashAndBankBalance: number;
  accountsReceivable: number;
  accountsPayable: number;
  periodIncome: number;
  periodExpense: number;
  netProfit: number;
  draftVouchersCount: number;
  pendingExpensesCount: number;
  recentVouchers: JournalSummary[];
}
