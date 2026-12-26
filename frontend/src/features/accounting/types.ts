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
  | 'REVERSAL'
  | 'CLOSING';
export type JournalStatus = 'DRAFT' | 'POSTED' | 'REVERSED';
export type ExpenseStatus = 'DRAFT' | 'APPROVED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';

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
  closingJournalEntryId: number | null;
  booksLockedThrough?: string | null;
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
  reconciled: boolean;
  reconciledDate: string | null;
  bankStatementRef: string | null;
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
  dueDate: string;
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
  vatRecoverable: boolean;
  tdsAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  status: ExpenseStatus;
  paymentMethod: string | null;
  paymentReference: string | null;
  billReference: string | null;
  notes: string | null;
  attachmentFileName: string | null;
  attachmentDataUri: string | null;
  journalEntryId: number | null;
  approvedBy: string | null;
  approvedAt: string | null;
}

export interface ExpenseRequest {
  expenseDate: string;
  dueDate?: string;
  vendorName: string;
  vendorPan?: string;
  categoryAccountId: number;
  paymentAccountId?: number;
  subtotal: number;
  vatAmount?: number;
  vatRecoverable?: boolean;
  tdsAmount?: number;
  paymentMethod?: string;
  billReference?: string;
  notes?: string;
  attachmentFileName?: string;
  attachmentDataUri?: string;
  payImmediately: boolean;
}

export interface ExpensePayRequest {
  paymentAccountId: number;
  paymentMethod?: string;
  amount?: number;
  paymentDate?: string;
  paymentReference?: string;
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
  balanced: boolean;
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
  balanced: boolean;
  difference: number;
}

export interface LedgerLineRow {
  lineId: number;
  journalEntryId: number;
  voucherNumber: string;
  voucherType: VoucherType;
  entryDate: string;
  narration: string;
  lineDescription: string | null;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
  reconciled: boolean;
  reconciledDate: string | null;
  bankStatementRef: string | null;
}

export interface AccountLedgerReport {
  account: Account;
  fromDate: string;
  toDate: string;
  openingBalance: number;
  closingBalance: number;
  lines: LedgerLineRow[];
}

export interface DepartmentPlRow {
  departmentCode: string;
  revenue: number;
  expense: number;
  netProfit: number;
  marginPercent: number;
}

export interface DepartmentPlReport {
  fromDate: string;
  toDate: string;
  rows: DepartmentPlRow[];
  totalRevenue: number;
  totalExpense: number;
  totalNetProfit: number;
}

export interface CashFlowLine {
  section: string;
  label: string;
  amount: number;
}

export interface CashFlowReport {
  fromDate: string;
  toDate: string;
  openingCash: number;
  operatingLines: CashFlowLine[];
  netOperating: number;
  investingLines: CashFlowLine[];
  netInvesting: number;
  financingLines: CashFlowLine[];
  netFinancing: number;
  netChangeInCash: number;
  closingCash: number;
}

export interface AgingItemRow {
  partyType: string;
  referenceNumber: string;
  partyName: string;
  billDate: string;
  dueDate: string;
  daysOverdue: number;
  bucket: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
}

export interface AgingSummary {
  current0To30: number;
  days31To60: number;
  days61To90: number;
  over90Days: number;
  totalDue: number;
  items: AgingItemRow[];
}

export interface AgingReport {
  asOfDate: string;
  receivableAging: AgingSummary;
  payableAging: AgingSummary;
}

export interface TdsRegisterRow {
  expenseId: number;
  expenseNumber: string;
  expenseDate: string;
  vendorName: string;
  vendorPan: string | null;
  billReference: string | null;
  grossAmount: number;
  vatAmount: number;
  tdsAmount: number;
  netPayable: number;
  status: string;
}

export interface InputVatRegisterRow {
  sourceType: string;
  referenceNumber: string;
  billDate: string;
  vendorName: string;
  vendorPan: string | null;
  billReference: string | null;
  taxableAmount: number;
  vatAmount: number;
  totalAmount: number;
  recoverableItc: boolean;
}

export interface TaxSummaryReport {
  fromDate: string;
  toDate: string;
  outputVatCollected: number;
  inputVatCredit: number;
  netVatPayable: number;
  vendorTdsWithheld: number;
  payrollTdsWithheld: number;
  totalTdsPayable: number;
  tdsRegister: TdsRegisterRow[];
  vatPurchaseRegister?: InputVatRegisterRow[];
}

export interface BankReconciliationReport {
  account: Account;
  asOfDate: string;
  bookBalance: number;
  clearedBalance: number;
  unclearedDeposits: number;
  unclearedPayments: number;
  reconciledCount: number;
  unreconciledCount: number;
  lines: LedgerLineRow[];
}

export interface BridgeFailureItem {
  id: number;
  sourceModule: string;
  referenceType: string;
  referenceId: number | null;
  referenceLabel: string | null;
  amount: number | null;
  errorMessage: string;
  resolved: boolean;
  createdAt: string;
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
  openingBalanceDifference: number;
  unresolvedBridgeFailures: number;
  recentVouchers: JournalSummary[];
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  netProfit: number;
}

export interface LiquidityAccountPoint {
  accountId: number;
  code: string;
  name: string;
  subType: string;
  balance: number;
}

export interface CategoryBreakdownPoint {
  accountId: number;
  code: string;
  name: string;
  amount: number;
  percent: number;
}

export interface AccountingAnalytics {
  months: number;
  fiscalYearCode: string;
  totalCashAndBank: number;
  ytdIncome: number;
  ytdExpense: number;
  ytdNetProfit: number;
  monthlyTrend: MonthlyTrendPoint[];
  liquidityAccounts: LiquidityAccountPoint[];
  incomeBreakdown: CategoryBreakdownPoint[];
  expenseBreakdown: CategoryBreakdownPoint[];
}

export interface CashierShift {
  id: number;
  shiftNumber: string;
  counterName: string;
  cashierUsername: string;
  cashierName: string;
  openedAt: string;
  closedAt: string | null;
  status: 'OPEN' | 'CLOSED' | 'VERIFIED' | string;
  openingFloat: number;
  expectedCash: number;
  expectedBank: number;
  expectedWallet: number;
  countedCash: number | null;
  varianceAmount: number;
  denominationsJson: string | null;
  varianceJournalId: number | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  notes: string | null;
}

export interface FixedAsset {
  id: number;
  assetCode: string;
  name: string;
  depreciationPool: 'POOL_A' | 'POOL_B' | 'POOL_C' | 'POOL_D' | string;
  depreciationRate: number;
  purchaseDate: string;
  purchaseCost: number;
  salvageValue: number;
  accumulatedDepreciation: number;
  netBookValue: number;
  lastDepreciationDate: string | null;
  departmentCode: string;
  vendorName: string | null;
  serialNumber: string | null;
  status: 'ACTIVE' | 'FULLY_DEPRECIATED' | 'DISPOSED' | string;
  disposedDate: string | null;
  disposalValue: number | null;
  notes: string | null;
}

export interface FixedAssetSummary {
  totalPurchaseCost: number;
  totalAccumulatedDepreciation: number;
  totalNetBookValue: number;
  activeCount: number;
  assets: FixedAsset[];
}

export interface DepreciationRunResult {
  runDate: string;
  months: number;
  assetsDepreciated: number;
  totalDepreciationPosted: number;
  journalEntryId: number;
}

export interface BudgetVsActualRow {
  id: number;
  fiscalYearId: number;
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  departmentCode: string;
  periodMonth: number;
  budgetAmount: number;
  actualAmount: number;
  varianceAmount: number;
  utilizationPct: number;
  status: 'ON_TRACK' | 'WARNING' | 'OVER_BUDGET' | string;
  notes: string | null;
}

export interface RecurringExpense {
  id: number;
  templateName: string;
  vendorName: string;
  vendorPan: string | null;
  expenseAccountId: number;
  expenseAccountLabel: string;
  departmentCode: string;
  subtotal: number;
  vatApplicable: boolean;
  vatAmount: number;
  tdsRate: number;
  tdsAmount: number;
  totalAmount: number;
  frequency: 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | string;
  dayOfMonth: number;
  nextRunDate: string;
  lastRunDate: string | null;
  active: boolean;
  dueNow: boolean;
  notes: string | null;
}
