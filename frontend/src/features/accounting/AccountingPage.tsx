import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Power,
  Printer,
  Receipt,
  Scale,
  Unlock,
  Wallet,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { exportCsv } from '@/lib/exportData';
import { ApiError } from '@/types/api';
import { printThenClear } from '@/lib/print';
import { accountingApi } from './api';
import { JournalVoucherModal } from './JournalVoucherModal';
import { JournalDetailModal } from './JournalDetailModal';
import { ExpenseModal } from './ExpenseModal';
import { ExpensePayModal } from './ExpensePayModal';
import { FinancialStatementPrintDocument, type StatementPrintPayload } from './AccountingPrintDocuments';
import type {
  Account,
  AccountLedgerReport,
  AccountingOverview,
  AccountType,
  AgingReport,
  BalanceSheetReport,
  BankReconciliationReport,
  BridgeFailureItem,
  CashFlowReport,
  DepartmentPlReport,
  Expense,
  ExpenseStatus,
  FiscalYear,
  JournalDetail,
  JournalStatus,
  JournalSummary,
  ProfitLossReport,
  TaxSummaryReport,
  TrialBalanceReport,
  VoucherType,
} from './types';

type TabKey = 'overview' | 'journals' | 'expenses' | 'coa' | 'reports';
type ReportTabKey =
  | 'trial-balance'
  | 'profit-loss'
  | 'department-pl'
  | 'balance-sheet'
  | 'cash-flow'
  | 'ledger'
  | 'aging'
  | 'tax-summary'
  | 'reconciliation';

export function AccountingPage({ initialTab }: { initialTab?: TabKey }) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { hasAnyHospitalModule, hasPharmacy } = useModuleAccess();

  const canWrite = hasPermission(PERMISSIONS.ACCOUNTING_WRITE);
  const canPost = hasPermission(PERMISSIONS.ACCOUNTING_POST);
  const canAdmin = hasPermission(PERMISSIONS.ACCOUNTING_ADMIN);

  const derivedTab: TabKey = useMemo(() => {
    if (initialTab) return initialTab;
    const p = location.pathname;
    if (p.endsWith('/journals')) return 'journals';
    if (p.endsWith('/expenses')) return 'expenses';
    if (p.endsWith('/coa')) return 'coa';
    if (p.endsWith('/reports')) return 'reports';
    return 'overview';
  }, [initialTab, location.pathname]);

  const [tab, setTab] = useState<TabKey>(derivedTab);
  useEffect(() => {
    setTab(derivedTab);
  }, [derivedTab]);

  const switchTab = (next: TabKey) => {
    setTab(next);
    const target = next === 'overview' ? '/app/accounting' : `/app/accounting/${next}`;
    if (location.pathname !== target) navigate(target);
  };

  // Shared master data
  const [overview, setOverview] = useState<AccountingOverview | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [bridgeFailures, setBridgeFailures] = useState<BridgeFailureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Journals state (with date filter & pagination)
  const [journals, setJournals] = useState<JournalSummary[]>([]);
  const [jPage, setJPage] = useState(0);
  const [jTotalPages, setJTotalPages] = useState(1);
  const [jTotalItems, setJTotalItems] = useState(0);
  const [jSearch, setJSearch] = useState('');
  const [jStatus, setJStatus] = useState<string>('ALL');
  const [jType, setJType] = useState<string>('ALL');
  const [jFrom, setJFrom] = useState('');
  const [jTo, setJTo] = useState('');
  const [showNewJournal, setShowNewJournal] = useState(false);
  const [editDraftTarget, setEditDraftTarget] = useState<JournalDetail | null>(null);
  const [selectedJournalId, setSelectedJournalId] = useState<number | null>(null);

  // Expenses state (with date filter, pagination, Pay Modal & Bill preview)
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [ePage, setEPage] = useState(0);
  const [eTotalPages, setETotalPages] = useState(1);
  const [eTotalItems, setETotalItems] = useState(0);
  const [eSearch, setESearch] = useState('');
  const [eStatus, setEStatus] = useState<string>('ALL');
  const [eFrom, setEFrom] = useState('');
  const [eTo, setETo] = useState('');
  const [showNewExpense, setShowNewExpense] = useState(false);
  const [payExpenseTarget, setPayExpenseTarget] = useState<Expense | null>(null);
  // Approving posts Input VAT, TDS and Accounts Payable to the General Ledger and cannot be taken
  // back from this screen. It was the only unguarded click in the expense row — Pay opens a modal
  // and Cancel Bill asks first — so it asks too.
  const [approveExpenseTarget, setApproveExpenseTarget] = useState<Expense | null>(null);
  const [previewBill, setPreviewBill] = useState<Expense | null>(null);

  // CoA & Fiscal Year CRUD state
  const [coaFilter, setCoaFilter] = useState<string>('ALL');
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('EXPENSE');
  const [accSubType, setAccSubType] = useState('OPERATING_EXPENSE');
  const [accOpening, setAccOpening] = useState('0');
  const [accDesc, setAccDesc] = useState('');

  const [showFyModal, setShowFyModal] = useState(false);
  const [fyCode, setFyCode] = useState('');
  const [fyName, setFyName] = useState('');
  const [fyStart, setFyStart] = useState('');
  const [fyEnd, setFyEnd] = useState('');

  // Reports & Bank Reconciliation state
  const [reportTab, setReportTab] = useState<ReportTabKey>('trial-balance');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trialBalance, setTrialBalance] = useState<TrialBalanceReport | null>(null);
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [deptPl, setDeptPl] = useState<DepartmentPlReport | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetReport | null>(null);
  const [cashFlow, setCashFlow] = useState<CashFlowReport | null>(null);
  const [ledgerAccountId, setLedgerAccountId] = useState('');
  const [ledgerReport, setLedgerReport] = useState<AccountLedgerReport | null>(null);
  const [aging, setAging] = useState<AgingReport | null>(null);
  const [taxSummary, setTaxSummary] = useState<TaxSummaryReport | null>(null);
  const [reconAccountId, setReconAccountId] = useState('');
  const [bankRecon, setBankRecon] = useState<BankReconciliationReport | null>(null);
  const [bankStmtBalance, setBankStmtBalance] = useState('');
  const [bankStmtRef, setBankStmtRef] = useState('');
  const [printPayload, setPrintPayload] = useState<StatementPrintPayload | null>(null);

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, accs, fys, failures] = await Promise.all([
        accountingApi.overview(),
        accountingApi.listAccounts(),
        accountingApi.listFiscalYears(),
        accountingApi.listBridgeFailures().catch(() => [] as BridgeFailureItem[]),
      ]);
      setOverview(ov);
      setAccounts(accs);
      setFiscalYears(fys);
      setBridgeFailures(failures);
      if (!ledgerAccountId && accs[0]) {
        setLedgerAccountId(String(accs[0].id));
      }
      if (!reconAccountId) {
        const bank = accs.find((a) => a.subType === 'BANK') ?? accs.find((a) => a.subType === 'CASH');
        if (bank) setReconAccountId(String(bank.id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load accounting module');
    } finally {
      setLoading(false);
    }
  }, [ledgerAccountId, reconAccountId]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const loadJournals = useCallback(async () => {
    try {
      const res = await accountingApi.searchJournals({
        status: jStatus === 'ALL' ? undefined : (jStatus as JournalStatus),
        voucherType: jType === 'ALL' ? undefined : (jType as VoucherType),
        fromDate: jFrom || undefined,
        toDate: jTo || undefined,
        search: jSearch.trim() || undefined,
        page: jPage,
        size: 25,
      });
      setJournals(res.content);
      setJTotalPages(Math.max(1, res.totalPages));
      setJTotalItems(res.totalElements);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load journals');
    }
  }, [jStatus, jType, jFrom, jTo, jSearch, jPage, toast]);

  const loadExpenses = useCallback(async () => {
    try {
      const res = await accountingApi.searchExpenses({
        status: eStatus === 'ALL' ? undefined : (eStatus as ExpenseStatus),
        fromDate: eFrom || undefined,
        toDate: eTo || undefined,
        search: eSearch.trim() || undefined,
        page: ePage,
        size: 25,
      });
      setExpenses(res.content);
      setETotalPages(Math.max(1, res.totalPages));
      setETotalItems(res.totalElements);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load expenses');
    }
  }, [eStatus, eFrom, eTo, eSearch, ePage, toast]);

  const loadReports = useCallback(async () => {
    try {
      if (reportTab === 'trial-balance') {
        setTrialBalance(await accountingApi.trialBalance({ fromDate, toDate }));
      } else if (reportTab === 'profit-loss') {
        setProfitLoss(await accountingApi.profitAndLoss({ fromDate, toDate }));
      } else if (reportTab === 'department-pl') {
        setDeptPl(await accountingApi.departmentProfitAndLoss({ fromDate, toDate }));
      } else if (reportTab === 'balance-sheet') {
        setBalanceSheet(await accountingApi.balanceSheet({ asOfDate: toDate }));
      } else if (reportTab === 'cash-flow') {
        setCashFlow(await accountingApi.cashFlowStatement({ fromDate, toDate }));
      } else if (reportTab === 'ledger' && ledgerAccountId) {
        setLedgerReport(
          await accountingApi.accountLedger({ accountId: Number(ledgerAccountId), fromDate, toDate }),
        );
      } else if (reportTab === 'aging') {
        setAging(await accountingApi.agingReport({ asOfDate: toDate }));
      } else if (reportTab === 'tax-summary') {
        setTaxSummary(await accountingApi.taxSummary({ fromDate, toDate }));
      } else if (reportTab === 'reconciliation' && reconAccountId) {
        setBankRecon(
          await accountingApi.bankReconciliation({
            accountId: Number(reconAccountId),
            fromDate,
            asOfDate: toDate,
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load financial report');
    }
  }, [reportTab, fromDate, toDate, ledgerAccountId, reconAccountId, toast]);

  useEffect(() => {
    if (tab === 'journals') void loadJournals();
    if (tab === 'expenses') void loadExpenses();
    if (tab === 'reports') void loadReports();
  }, [tab, loadJournals, loadExpenses, loadReports]);

  const openAccountEditor = (acc?: Account) => {
    if (acc) {
      setEditingAccount(acc);
      setAccCode(acc.code);
      setAccName(acc.name);
      setAccType(acc.accountType);
      setAccSubType(acc.subType);
      setAccOpening(String(acc.openingBalance ?? 0));
      setAccDesc(acc.description ?? '');
    } else {
      setEditingAccount(null);
      setAccCode('');
      setAccName('');
      setAccType('EXPENSE');
      setAccSubType('OPERATING_EXPENSE');
      setAccOpening('0');
      setAccDesc('');
    }
    setShowAccountModal(true);
  };

  const handleSaveAccount = async () => {
    if (!accCode.trim() || !accName.trim()) {
      toast.error('Account code and name are required');
      return;
    }
    try {
      const payload = {
        code: accCode.trim(),
        name: accName.trim(),
        accountType: accType,
        subType: accSubType.trim() || 'OPERATING_EXPENSE',
        openingBalance: Number(accOpening) || 0,
        description: accDesc.trim() || undefined,
      };
      if (editingAccount) {
        await accountingApi.updateAccount(editingAccount.id, payload);
        toast.success('Account updated');
      } else {
        await accountingApi.createAccount(payload);
        toast.success('Account created');
      }
      setShowAccountModal(false);
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save account');
    }
  };

  const handleBalanceOpening = async () => {
    try {
      const res = await accountingApi.balanceOpeningBalances();
      toast.success(`Balanced opening books via 3090 Opening Balance Equity (${formatMoney(res.openingBalance)})`);
      void loadCore();
      if (tab === 'reports') void loadReports();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to balance opening balances');
    }
  };

  const handleCreateFiscalYear = async () => {
    if (!fyCode.trim() || !fyName.trim() || !fyStart || !fyEnd) {
      toast.error('Code, name, start date, and end date are required');
      return;
    }
    try {
      await accountingApi.createFiscalYear({
        code: fyCode.trim(),
        name: fyName.trim(),
        startDate: fyStart,
        endDate: fyEnd,
      });
      toast.success(`Fiscal year ${fyCode} created`);
      setShowFyModal(false);
      setFyCode('');
      setFyName('');
      setFyStart('');
      setFyEnd('');
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create fiscal year');
    }
  };

  const handleToggleCloseFy = async (fy: FiscalYear) => {
    const msg = fy.isClosed
      ? `Reopen ${fy.name}? This will automatically reverse its year-end closing voucher so adjustments can be posted.`
      : `Close ${fy.name}? This will automatically post a balanced Year-End Closing Voucher moving Net Profit/Loss to 3020 Retained Earnings and lock the period.`;
    if (!window.confirm(msg)) return;
    try {
      const updated = await accountingApi.toggleCloseFiscalYear(fy.id);
      toast.success(
        updated.isClosed
          ? `${updated.name} closed & Retained Earnings updated`
          : `${updated.name} reopened`,
      );
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update fiscal year');
    }
  };

  const handleApproveExpense = async (id: number) => {
    try {
      await accountingApi.approveExpense(id);
      toast.success('Expense approved — Input VAT, TDS & AP posted to General Ledger');
      void loadExpenses();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to approve expense');
      // Rethrown so ConfirmDialog stays open with the message instead of closing as though the
      // posting had gone through.
      throw err;
    }
  };

  const handleCancelExpense = async (exp: Expense) => {
    if (!window.confirm(`Cancel expense ${exp.expenseNumber}? Any accrual journal will be reversed.`)) return;
    try {
      await accountingApi.cancelExpense(exp.id);
      toast.success(`Cancelled ${exp.expenseNumber}`);
      void loadExpenses();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to cancel expense');
    }
  };

  const triggerStatementPrint = (payload: StatementPrintPayload) => {
    setPrintPayload(payload);
    printThenClear(() => setPrintPayload(null));
  };

  const handleExportCurrentCsv = () => {
    if (reportTab === 'trial-balance' && trialBalance) {
      exportCsv(
        trialBalance.rows.map((r) => ({ ...r })),
        [
          { key: 'code', header: 'Code' },
          { key: 'name', header: 'Account' },
          { key: 'accountType', header: 'Type' },
          { key: 'openingDebit', header: 'Opening DR' },
          { key: 'openingCredit', header: 'Opening CR' },
          { key: 'periodDebit', header: 'Period DR' },
          { key: 'periodCredit', header: 'Period CR' },
          { key: 'closingDebit', header: 'Closing DR' },
          { key: 'closingCredit', header: 'Closing CR' },
        ],
        `trial-balance-${trialBalance.fromDate}-to-${trialBalance.toDate}.csv`,
      );
    } else if (reportTab === 'profit-loss' && profitLoss) {
      const rows = [
        ...profitLoss.incomeRows.map((r) => ({ section: 'INCOME', code: r.code, name: r.name, amount: r.amount })),
        ...profitLoss.expenseRows.map((r) => ({ section: 'EXPENSE', code: r.code, name: r.name, amount: r.amount })),
      ];
      exportCsv(
        rows,
        [
          { key: 'section', header: 'Section' },
          { key: 'code', header: 'Code' },
          { key: 'name', header: 'Account' },
          { key: 'amount', header: 'Amount (NPR)' },
        ],
        `profit-loss-${profitLoss.fromDate}-to-${profitLoss.toDate}.csv`,
      );
    } else if (reportTab === 'department-pl' && deptPl) {
      exportCsv(
        deptPl.rows.map((r) => ({ ...r })),
        [
          { key: 'departmentCode', header: 'Department' },
          { key: 'revenue', header: 'Revenue' },
          { key: 'expense', header: 'Expense' },
          { key: 'netProfit', header: 'Net Profit' },
          { key: 'marginPercent', header: 'Margin %' },
        ],
        `department-pl-${deptPl.fromDate}-to-${deptPl.toDate}.csv`,
      );
    } else if (reportTab === 'balance-sheet' && balanceSheet) {
      const rows = [
        ...balanceSheet.assetRows.map((r) => ({ section: 'ASSET', code: r.code, name: r.name, amount: r.amount })),
        ...balanceSheet.liabilityRows.map((r) => ({ section: 'LIABILITY', code: r.code, name: r.name, amount: r.amount })),
        ...balanceSheet.equityRows.map((r) => ({ section: 'EQUITY', code: r.code, name: r.name, amount: r.amount })),
      ];
      exportCsv(
        rows,
        [
          { key: 'section', header: 'Section' },
          { key: 'code', header: 'Code' },
          { key: 'name', header: 'Account' },
          { key: 'amount', header: 'Amount (NPR)' },
        ],
        `balance-sheet-${balanceSheet.asOfDate}.csv`,
      );
    } else if (reportTab === 'ledger' && ledgerReport) {
      exportCsv(
        ledgerReport.lines.map((l) => ({ ...l })),
        [
          { key: 'entryDate', header: 'Date' },
          { key: 'voucherNumber', header: 'Voucher #' },
          { key: 'narration', header: 'Narration' },
          { key: 'debitAmount', header: 'Debit' },
          { key: 'creditAmount', header: 'Credit' },
          { key: 'runningBalance', header: 'Balance' },
        ],
        `ledger-${ledgerReport.account.code}-${ledgerReport.fromDate}.csv`,
      );
    } else if (reportTab === 'tax-summary' && taxSummary) {
      exportCsv(
        taxSummary.tdsRegister.map((t) => ({ ...t })),
        [
          { key: 'expenseDate', header: 'Date' },
          { key: 'expenseNumber', header: 'Expense #' },
          { key: 'vendorName', header: 'Vendor Name' },
          { key: 'vendorPan', header: 'Vendor PAN' },
          { key: 'billReference', header: 'Bill Ref' },
          { key: 'grossAmount', header: 'Gross Subtotal' },
          { key: 'vatAmount', header: 'VAT' },
          { key: 'tdsAmount', header: 'TDS Withheld' },
          { key: 'netPayable', header: 'Net Payable' },
        ],
        `ird-tds-register-${taxSummary.fromDate}-to-${taxSummary.toDate}.csv`,
      );
    } else if (reportTab === 'aging' && aging) {
      const rows = [
        ...aging.receivableAging.items.map((r) => ({ side: 'RECEIVABLE', ...r })),
        ...aging.payableAging.items.map((r) => ({ side: 'PAYABLE', ...r })),
      ];
      exportCsv(
        rows,
        [
          { key: 'side', header: 'Type' },
          { key: 'partyType', header: 'Party Type' },
          { key: 'referenceNumber', header: 'Ref #' },
          { key: 'partyName', header: 'Party Name' },
          { key: 'billDate', header: 'Bill Date' },
          { key: 'dueDate', header: 'Due Date' },
          { key: 'daysOverdue', header: 'Days Overdue' },
          { key: 'bucket', header: 'Bucket' },
          { key: 'balanceDue', header: 'Balance Due' },
        ],
        `ar-ap-aging-${aging.asOfDate}.csv`,
      );
    }
  };

  const handleToggleReconcile = async (lineId: number, reconciled: boolean) => {
    try {
      await accountingApi.toggleReconcileLine({
        lineId,
        reconciled,
        reconciledDate: toDate,
        bankStatementRef: bankStmtRef.trim() || undefined,
      });
      await loadReports();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update reconciliation status');
    }
  };

  const filteredAccounts = useMemo(
    () => (coaFilter === 'ALL' ? accounts : accounts.filter((a) => a.accountType === coaFilter)),
    [accounts, coaFilter],
  );

  const bankAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.active && (a.subType === 'BANK' || a.subType === 'WALLET' || a.subType === 'CASH'))
        .map((a) => ({ value: String(a.id), label: `${a.code} — ${a.name}`, badge: a.subType })),
    [accounts],
  );

  if (loading && !overview) return <LoadingState label="Loading General Ledger & Accounting…" />;
  if (error) return <ErrorState message={error} onRetry={loadCore} />;

  const openingUnbalanced = overview && Math.abs(overview.openingBalanceDifference) >= 0.01;
  const bankVariance =
    bankRecon && bankStmtBalance !== '' ? Number(bankStmtBalance) - bankRecon.clearedBalance : null;

  return (
    <div className="space-y-5 print:hidden">
      <PageHeader
        title="Accounting & General Ledger"
        description={`CA & IRD-Ready Double-Entry Accounting, Tax Registers & Bank Reconciliation · FY ${overview?.currentFiscalYear ?? ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setShowNewExpense(true)}>
                  <Receipt className="h-4 w-4" /> Record Expense
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditDraftTarget(null);
                    setShowNewJournal(true);
                  }}
                >
                  <Plus className="h-4 w-4" /> New Voucher
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Top Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { key: 'overview', label: 'Overview & Day Book', icon: Calculator },
            { key: 'journals', label: 'Journal Vouchers', icon: BookOpen },
            { key: 'expenses', label: 'Expenses & Payables', icon: Receipt },
            { key: 'coa', label: 'Chart of Accounts & FY', icon: Building2 },
            { key: 'reports', label: 'Financial Statements & Recon', icon: FileSpreadsheet },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => switchTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Integrity & Bridge Failure Alerts */}
      {openingUnbalanced && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Opening Balances Out of Balance by {formatMoney(Math.abs(overview.openingBalanceDifference))}:</strong>{' '}
              Balance your opening Chart of Accounts via <code>3090 Opening Balance Equity</code> so your Balance Sheet equation holds.
            </span>
          </div>
          {canAdmin && (
            <Button size="sm" variant="secondary" onClick={handleBalanceOpening}>
              Auto-Balance Opening Equity
            </Button>
          )}
        </div>
      )}

      {bridgeFailures.length > 0 && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-3.5 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold text-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {bridgeFailures.length} Auto-Posting Bridge Failure(s) Require Accountant Review
          </div>
          <div className="space-y-1.5">
            {bridgeFailures.slice(0, 5).map((bf) => (
              <div key={bf.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface px-3 py-1.5 border border-border">
                <div>
                  <span className="font-mono font-semibold">{bf.sourceModule}/{bf.referenceType}</span>
                  {bf.referenceLabel && <span className="ml-1.5 font-medium">{bf.referenceLabel}</span>}
                  {bf.amount != null && <span className="ml-1.5 font-mono text-muted">({formatMoney(bf.amount)})</span>}
                  <div className="text-danger">{bf.errorMessage}</div>
                </div>
                {canPost && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await accountingApi.resolveBridgeFailure(bf.id);
                      toast.success('Marked bridge alert as resolved');
                      void loadCore();
                    }}
                  >
                    Dismiss
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardBody className="p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-muted">
                  <span>Cash, Bank &amp; Wallets</span>
                  <Wallet className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-1.5 text-2xl font-bold text-foreground tabular-nums">
                  {formatMoney(overview.cashAndBankBalance)}
                </div>
                <div className="mt-1 text-xs text-muted">Live liquid balance</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-xs font-semibold text-muted">Accounts Receivable (AR)</div>
                <div className="mt-1.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {formatMoney(overview.accountsReceivable)}
                </div>
                <div className="mt-1 text-xs text-muted">Patient &amp; B2B partner dues</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-xs font-semibold text-muted">Accounts &amp; Tax Payable</div>
                <div className="mt-1.5 text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatMoney(overview.accountsPayable)}
                </div>
                <div className="mt-1 text-xs text-muted">{overview.pendingExpensesCount} pending bills</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-xs font-semibold text-muted">FY Net Profit / (Loss)</div>
                <div
                  className={`mt-1.5 text-2xl font-bold tabular-nums ${
                    overview.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'
                  }`}
                >
                  {formatMoney(overview.netProfit)}
                </div>
                <div className="mt-1 text-xs text-muted">
                  Rev {formatMoney(overview.periodIncome)} · Exp {formatMoney(overview.periodExpense)}
                </div>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Recent Journal Vouchers (Day Book)"
              description={
                hasPharmacy
                  ? 'Auto-posted billing, refund, commission, pharmacy GRN, B2B & payroll entries plus manual vouchers'
                  : 'Auto-posted billing, refund, commission, B2B & payroll entries plus manual vouchers'
              }
              action={
                <Button size="sm" variant="ghost" onClick={() => switchTab('journals')}>
                  View All Vouchers
                </Button>
              }
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Voucher #</th>
                    <th className="px-4 py-2.5 text-left">Date</th>
                    <th className="px-4 py-2.5 text-left">Type</th>
                    <th className="px-4 py-2.5 text-left">Narration</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.recentVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted">
                        No vouchers posted yet.
                      </td>
                    </tr>
                  ) : (
                    overview.recentVouchers.map((v) => (
                      <tr
                        key={v.id}
                        onClick={() => setSelectedJournalId(v.id)}
                        className="cursor-pointer hover:bg-surface-muted/40"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-primary">
                          {v.voucherNumber}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted">{v.entryDate}</td>
                        <td className="px-4 py-2.5 text-xs">{v.voucherType}</td>
                        <td className="px-4 py-2.5 max-w-md truncate">{v.narration}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          {formatMoney(v.totalDebit)}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <Badge tone={v.status === 'POSTED' ? 'success' : v.status === 'REVERSED' ? 'danger' : 'warning'}>
                            {v.status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 2: JOURNAL VOUCHERS (WITH DATE FILTER & PAGINATION) */}
      {tab === 'journals' && (
        <Card>
          <CardHeader
            title={`Journal Vouchers (${jTotalItems})`}
            description="Click any voucher to print, edit/delete drafts, post to ledger, or reverse"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Search voucher # or narration…"
                  value={jSearch}
                  onChange={(e) => {
                    setJSearch(e.target.value);
                    setJPage(0);
                  }}
                  className="h-8 w-44 text-xs"
                />
                <input
                  type="date"
                  value={jFrom}
                  onChange={(e) => {
                    setJFrom(e.target.value);
                    setJPage(0);
                  }}
                  className="h-8 rounded border border-input bg-surface px-2 text-xs"
                />
                <input
                  type="date"
                  value={jTo}
                  onChange={(e) => {
                    setJTo(e.target.value);
                    setJPage(0);
                  }}
                  className="h-8 rounded border border-input bg-surface px-2 text-xs"
                />
                <div className="w-32">
                  <Select
                    size="sm"
                    value={jStatus}
                    onChange={(e) => {
                      setJStatus(e.target.value);
                      setJPage(0);
                    }}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'POSTED', label: 'Posted' },
                      { value: 'DRAFT', label: 'Draft' },
                      { value: 'REVERSED', label: 'Reversed' },
                    ]}
                  />
                </div>
                <div className="w-36">
                  <Select
                    size="sm"
                    value={jType}
                    onChange={(e) => {
                      setJType(e.target.value);
                      setJPage(0);
                    }}
                    options={[
                      { value: 'ALL', label: 'All Types' },
                      { value: 'JOURNAL', label: 'Journal (JV)' },
                      { value: 'PAYMENT', label: 'Payment (PV)' },
                      { value: 'RECEIPT', label: 'Receipt (RV)' },
                      { value: 'CONTRA', label: 'Contra (CV)' },
                      { value: 'SALES_AUTO', label: 'Auto Sales' },
                      { value: 'PURCHASE_AUTO', label: 'Auto Purchase' },
                      { value: 'EXPENSE_AUTO', label: 'Auto Expense' },
                      { value: 'PAYROLL_AUTO', label: 'Auto Payroll' },
                      { value: 'REVERSAL', label: 'Reversal' },
                      { value: 'CLOSING', label: 'FY Closing' },
                    ]}
                  />
                </div>
              </div>
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5 text-left">Voucher #</th>
                  <th className="px-4 py-2.5 text-left">Date</th>
                  <th className="px-4 py-2.5 text-left">Type</th>
                  <th className="px-4 py-2.5 text-left">Narration</th>
                  <th className="px-4 py-2.5 text-right">Debit</th>
                  <th className="px-4 py-2.5 text-right">Credit</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {journals.map((v) => (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedJournalId(v.id)}
                    className="cursor-pointer hover:bg-surface-muted/40"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-primary">
                      {v.voucherNumber}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted">{v.entryDate}</td>
                    <td className="px-4 py-2.5 text-xs">{v.voucherType}</td>
                    <td className="px-4 py-2.5 max-w-md truncate">{v.narration}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(v.totalDebit)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(v.totalCredit)}</td>
                    <td className="px-4 py-2.5 text-center">
                      <Badge tone={v.status === 'POSTED' ? 'success' : v.status === 'REVERSED' ? 'danger' : 'warning'}>
                        {v.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar page={jPage} totalPages={jTotalPages} totalItems={jTotalItems} onPageChange={setJPage} />
          </CardBody>
        </Card>
      )}

      {/* TAB 3: EXPENSES & PAYABLES */}
      {tab === 'expenses' && (
        <Card>
          <CardHeader
            title={`Expenses & Vendor Bills (${eTotalItems})`}
            description="Track vendor bills, Input VAT credit, TDS withholding, partial settlements, and scanned invoices"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Search vendor or bill #…"
                  value={eSearch}
                  onChange={(e) => {
                    setESearch(e.target.value);
                    setEPage(0);
                  }}
                  className="h-8 w-44 text-xs"
                />
                <input
                  type="date"
                  value={eFrom}
                  onChange={(e) => {
                    setEFrom(e.target.value);
                    setEPage(0);
                  }}
                  className="h-8 rounded border border-input bg-surface px-2 text-xs"
                />
                <input
                  type="date"
                  value={eTo}
                  onChange={(e) => {
                    setETo(e.target.value);
                    setEPage(0);
                  }}
                  className="h-8 rounded border border-input bg-surface px-2 text-xs"
                />
                <div className="w-40">
                  <Select
                    size="sm"
                    value={eStatus}
                    onChange={(e) => {
                      setEStatus(e.target.value);
                      setEPage(0);
                    }}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'DRAFT', label: 'Draft' },
                      { value: 'APPROVED', label: 'Approved (AP)' },
                      { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
                      { value: 'PAID', label: 'Paid' },
                      { value: 'CANCELLED', label: 'Cancelled' },
                    ]}
                  />
                </div>
              </div>
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2.5 text-left">Expense #</th>
                  <th className="px-3 py-2.5 text-left">Bill / Due Date</th>
                  <th className="px-3 py-2.5 text-left">Vendor</th>
                  <th className="px-3 py-2.5 text-left">Account</th>
                  <th className="px-3 py-2.5 text-right">Total / VAT</th>
                  <th className="px-3 py-2.5 text-right">TDS</th>
                  <th className="px-3 py-2.5 text-right">Due Balance</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-surface-muted/30">
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold">
                      {exp.expenseNumber}
                      {exp.attachmentDataUri && (
                        <button
                          type="button"
                          title="View Attached Vendor Bill"
                          onClick={() => setPreviewBill(exp)}
                          className="ml-1.5 inline-flex text-primary hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted">
                      <div>{exp.expenseDate}</div>
                      {exp.dueDate !== exp.expenseDate && (
                        <div className="text-[10.5px]">Due: {exp.dueDate}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-xs">{exp.vendorName}</div>
                      {exp.vendorPan && <div className="text-[10.5px] text-muted">PAN: {exp.vendorPan}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {exp.categoryAccountCode} — {exp.categoryAccountName}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs tabular-nums">
                      <div className="font-semibold">{formatMoney(exp.totalAmount)}</div>
                      {exp.vatAmount > 0 && (
                        <div className="text-[10px] text-muted">
                          VAT {formatMoney(exp.vatAmount)} {exp.vatRecoverable ? '(ITC)' : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs tabular-nums">
                      {exp.tdsAmount > 0 ? formatMoney(exp.tdsAmount) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs font-mono font-bold tabular-nums">
                      {exp.remainingBalance > 0 ? formatMoney(exp.remainingBalance) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge
                        tone={
                          exp.status === 'PAID'
                            ? 'success'
                            : exp.status === 'APPROVED' || exp.status === 'PARTIALLY_PAID'
                              ? 'info'
                              : exp.status === 'CANCELLED'
                                ? 'danger'
                                : 'warning'
                        }
                      >
                        {exp.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                      {canPost && exp.status === 'DRAFT' && (
                        <Button size="sm" variant="secondary" onClick={() => setApproveExpenseTarget(exp)}>
                          Approve
                        </Button>
                      )}
                      {canPost && (exp.status === 'DRAFT' || exp.status === 'APPROVED' || exp.status === 'PARTIALLY_PAID') && (
                        <Button size="sm" onClick={() => setPayExpenseTarget(exp)}>
                          Pay
                        </Button>
                      )}
                      {canWrite && (exp.status === 'DRAFT' || exp.status === 'APPROVED') && (
                        <Button size="sm" variant="ghost" title="Cancel Bill" onClick={() => void handleCancelExpense(exp)}>
                          <XCircle className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar page={ePage} totalPages={eTotalPages} totalItems={eTotalItems} onPageChange={setEPage} />
          </CardBody>
        </Card>
      )}

      {/* TAB 4: CHART OF ACCOUNTS & FISCAL YEARS */}
      {tab === 'coa' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Chart of Accounts"
              description="Manage accounts, edit opening balances, or deactivate unused accounts"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-32">
                    <Select
                      size="sm"
                      value={coaFilter}
                      onChange={(e) => setCoaFilter(e.target.value)}
                      options={[
                        { value: 'ALL', label: 'All Types' },
                        { value: 'ASSET', label: 'Assets' },
                        { value: 'LIABILITY', label: 'Liabilities' },
                        { value: 'EQUITY', label: 'Equity' },
                        { value: 'INCOME', label: 'Income' },
                        { value: 'EXPENSE', label: 'Expenses' },
                      ]}
                    />
                  </div>
                  {canAdmin && openingUnbalanced && (
                    <Button size="sm" variant="secondary" onClick={handleBalanceOpening}>
                      <Scale className="h-3.5 w-3.5" /> Balance Opening
                    </Button>
                  )}
                  {canWrite && (
                    <Button size="sm" onClick={() => openAccountEditor()}>
                      <Plus className="h-3.5 w-3.5" /> Add Account
                    </Button>
                  )}
                </div>
              }
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Code</th>
                    <th className="px-3 py-2 text-left">Account Name</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-right">Opening Bal</th>
                    <th className="px-3 py-2 text-center">Status</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredAccounts.map((a) => (
                    <tr key={a.id} className="hover:bg-surface-muted/30">
                      <td className="px-3 py-2 font-mono text-xs font-semibold">{a.code}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-xs text-foreground">
                          {a.name}{' '}
                          {a.isSystem && <span className="text-[10px] text-muted font-normal">(System)</span>}
                        </div>
                        {a.description && <div className="text-[11px] text-muted">{a.description}</div>}
                      </td>
                      <td className="px-3 py-2 text-xs">{a.accountType}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                        {a.openingBalance !== 0 ? formatMoney(a.openingBalance) : '—'}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge tone={a.active ? 'success' : 'neutral'}>{a.active ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                        {canWrite && (
                          <Button size="sm" variant="ghost" title="Edit Account" onClick={() => openAccountEditor(a)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canWrite && !a.isSystem && (
                          <Button
                            size="sm"
                            variant="ghost"
                            title={a.active ? 'Deactivate Account' : 'Reactivate Account'}
                            onClick={async () => {
                              await accountingApi.toggleAccountActive(a.id);
                              toast.success(`${a.active ? 'Deactivated' : 'Activated'} ${a.code}`);
                              void loadCore();
                            }}
                          >
                            <Power className={`h-3.5 w-3.5 ${a.active ? 'text-muted' : 'text-emerald-600'}`} />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Fiscal Years (BS)"
              description="Period locks & automated year-end Retained Earnings closing"
              action={
                canAdmin && (
                  <Button size="sm" variant="secondary" onClick={() => setShowFyModal(true)}>
                    <Plus className="h-3.5 w-3.5" /> New FY
                  </Button>
                )
              }
            />
            <CardBody className="space-y-3">
              {fiscalYears.map((fy) => (
                <div key={fy.id} className="rounded-lg border border-border bg-surface-muted/30 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm">{fy.name}</div>
                      <div className="text-xs text-muted">
                        {fy.startDate} → {fy.endDate}
                      </div>
                      {fy.closingJournalEntryId && (
                        <button
                          type="button"
                          onClick={() => setSelectedJournalId(fy.closingJournalEntryId)}
                          className="text-[11px] font-medium text-primary hover:underline mt-0.5"
                        >
                          View Closing Entry #{fy.closingJournalEntryId}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {fy.isCurrent && <Badge tone="success">Current</Badge>}
                      {fy.isClosed && <Badge tone="danger">Closed</Badge>}
                    </div>
                  </div>
                  {canAdmin && (
                    <div className="flex items-center gap-2 pt-1">
                      {!fy.isCurrent && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            await accountingApi.setCurrentFiscalYear(fy.id);
                            void loadCore();
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Set Current
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => void handleToggleCloseFy(fy)}>
                        {fy.isClosed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                        {fy.isClosed ? 'Reopen FY' : 'Close & Carry Forward'}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 5: ALL 9 FINANCIAL STATEMENTS, TAX REGISTERS & BANK RECONCILIATION */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'trial-balance', label: 'Trial Balance' },
                  { key: 'profit-loss', label: 'Profit & Loss' },
                  { key: 'department-pl', label: 'Dept P&L' },
                  { key: 'balance-sheet', label: 'Balance Sheet' },
                  { key: 'cash-flow', label: 'Cash Flow' },
                  { key: 'ledger', label: 'Ledger / Cash Book' },
                  { key: 'aging', label: 'AR / AP Aging' },
                  { key: 'tax-summary', label: 'IRD VAT & TDS' },
                  { key: 'reconciliation', label: 'Bank Recon' },
                ] as const
              ).map((rt) => (
                <Button
                  key={rt.key}
                  size="sm"
                  variant={reportTab === rt.key ? 'primary' : 'secondary'}
                  onClick={() => setReportTab(rt.key)}
                >
                  {rt.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-2">
              {reportTab === 'ledger' && (
                <div className="w-full sm:w-60">
                  <Combobox
                    size="sm"
                    value={ledgerAccountId}
                    onChange={setLedgerAccountId}
                    placeholder="Select account…"
                    options={accounts.map((a) => ({
                      value: String(a.id),
                      label: `${a.code} — ${a.name}`,
                      badge: a.accountType,
                    }))}
                  />
                </div>
              )}
              {reportTab === 'reconciliation' && (
                <div className="w-full sm:w-60">
                  <Combobox
                    size="sm"
                    value={reconAccountId}
                    onChange={setReconAccountId}
                    placeholder="Select Bank / Cash…"
                    options={bankAccounts}
                  />
                </div>
              )}
              {reportTab !== 'balance-sheet' && reportTab !== 'aging' && (
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 w-full text-xs sm:w-36" />
              )}
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 w-full text-xs sm:w-36" />

              {reportTab !== 'reconciliation' && reportTab !== 'aging' && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (reportTab === 'trial-balance' && trialBalance) triggerStatementPrint({ kind: 'trial-balance', data: trialBalance });
                    else if (reportTab === 'profit-loss' && profitLoss) triggerStatementPrint({ kind: 'profit-loss', data: profitLoss });
                    else if (reportTab === 'department-pl' && deptPl) triggerStatementPrint({ kind: 'department-pl', data: deptPl });
                    else if (reportTab === 'balance-sheet' && balanceSheet) triggerStatementPrint({ kind: 'balance-sheet', data: balanceSheet });
                    else if (reportTab === 'cash-flow' && cashFlow) triggerStatementPrint({ kind: 'cash-flow', data: cashFlow });
                    else if (reportTab === 'ledger' && ledgerReport) triggerStatementPrint({ kind: 'ledger', data: ledgerReport });
                    else if (reportTab === 'tax-summary' && taxSummary) triggerStatementPrint({ kind: 'tax-summary', data: taxSummary });
                  }}
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </Button>
              )}
              {reportTab !== 'cash-flow' && reportTab !== 'reconciliation' && (
                <Button size="sm" variant="secondary" onClick={handleExportCurrentCsv}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              )}
            </div>
          </div>

          {/* 1. TRIAL BALANCE */}
          {reportTab === 'trial-balance' && trialBalance && (
            <Card>
              <CardHeader
                title="Trial Balance"
                description={`${trialBalance.fromDate} to ${trialBalance.toDate}`}
                action={
                  <Badge tone={trialBalance.balanced ? 'success' : 'danger'}>
                    {trialBalance.balanced ? 'Balanced (DR = CR)' : 'Out of Balance'}
                  </Badge>
                }
              />
              <CardBody className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Code</th>
                      <th className="px-3 py-2 text-left">Account</th>
                      <th className="px-3 py-2 text-right">Opening DR</th>
                      <th className="px-3 py-2 text-right">Opening CR</th>
                      <th className="px-3 py-2 text-right">Period DR</th>
                      <th className="px-3 py-2 text-right">Period CR</th>
                      <th className="px-3 py-2 text-right">Closing DR</th>
                      <th className="px-3 py-2 text-right">Closing CR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trialBalance.rows.map((r) => (
                      <tr key={r.accountId}>
                        <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                        <td className="px-3 py-2 font-medium text-xs">{r.name}</td>
                        <td className="px-3 py-2 text-right text-xs tabular-nums">{formatMoney(r.openingDebit)}</td>
                        <td className="px-3 py-2 text-right text-xs tabular-nums">{formatMoney(r.openingCredit)}</td>
                        <td className="px-3 py-2 text-right text-xs tabular-nums">{formatMoney(r.periodDebit)}</td>
                        <td className="px-3 py-2 text-right text-xs tabular-nums">{formatMoney(r.periodCredit)}</td>
                        <td className="px-3 py-2 text-right text-xs font-semibold tabular-nums">{formatMoney(r.closingDebit)}</td>
                        <td className="px-3 py-2 text-right text-xs font-semibold tabular-nums">{formatMoney(r.closingCredit)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-border bg-surface-muted/40 font-bold text-xs">
                    <tr>
                      <td colSpan={2} className="px-3 py-2 text-right uppercase text-muted">Totals</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalOpeningDebit)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalOpeningCredit)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalPeriodDebit)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalPeriodCredit)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalClosingDebit)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalClosingCredit)}</td>
                    </tr>
                  </tfoot>
                </table>
              </CardBody>
            </Card>
          )}

          {/* 2. PROFIT & LOSS */}
          {reportTab === 'profit-loss' && profitLoss && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card>
                <CardHeader title="Operating Income" />
                <CardBody className="space-y-2">
                  {profitLoss.incomeRows.map((r) => (
                    <div key={r.accountId} className="flex justify-between text-sm">
                      <span>{r.code} — {r.name}</span>
                      <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                    </div>
                  ))}
                  <div className="border-t border-border pt-2 flex justify-between font-bold">
                    <span>Total Income</span>
                    <span className="text-emerald-600 tabular-nums">{formatMoney(profitLoss.totalIncome)}</span>
                  </div>
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Expenses & Net Profit" />
                <CardBody className="space-y-2">
                  {profitLoss.expenseRows.map((r) => (
                    <div key={r.accountId} className="flex justify-between text-sm">
                      <span>{r.code} — {r.name}</span>
                      <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                    </div>
                  ))}
                  <div className="border-t border-border pt-2 flex justify-between font-bold">
                    <span>Total Expenses</span>
                    <span className="text-rose-600 tabular-nums">{formatMoney(profitLoss.totalExpense)}</span>
                  </div>
                  <div className="border-t-2 border-border pt-2 flex justify-between text-base font-black">
                    <span>Net Profit / (Loss)</span>
                    <span className={profitLoss.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {formatMoney(profitLoss.netProfit)}
                    </span>
                  </div>
                </CardBody>
              </Card>
            </div>
          )}

          {/* 3. DEPARTMENT / COST-CENTER P&L */}
          {reportTab === 'department-pl' && deptPl && (
            <Card>
              <CardHeader
                title="Department / Cost-Center Profit & Loss"
                description={`Revenue, direct expenses, and profit margin per ${hasAnyHospitalModule ? 'hospital division' : 'cost center'} (${deptPl.fromDate} to ${deptPl.toDate})`}
              />
              <CardBody className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                    <tr>
                      <th className="px-4 py-2 text-left">Department</th>
                      <th className="px-4 py-2 text-right">Revenue</th>
                      <th className="px-4 py-2 text-right">Direct Expense</th>
                      <th className="px-4 py-2 text-right">Net Profit / (Loss)</th>
                      <th className="px-4 py-2 text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {deptPl.rows.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No income or expense lines in this period.</td></tr>
                    ) : (
                      deptPl.rows.map((r) => (
                        <tr key={r.departmentCode}>
                          <td className="px-4 py-2 font-semibold">{r.departmentCode}</td>
                          <td className="px-4 py-2 text-right tabular-nums text-emerald-700">{formatMoney(r.revenue)}</td>
                          <td className="px-4 py-2 text-right tabular-nums text-rose-700">{formatMoney(r.expense)}</td>
                          <td className={`px-4 py-2 text-right font-bold tabular-nums ${r.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {formatMoney(r.netProfit)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-xs">{r.marginPercent.toFixed(1)}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot className="border-t-2 border-border bg-surface-muted/40 font-bold">
                    <tr>
                      <td className="px-4 py-2">{hasAnyHospitalModule ? 'Total Hospital' : 'Total'}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(deptPl.totalRevenue)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(deptPl.totalExpense)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(deptPl.totalNetProfit)}</td>
                      <td className="px-4 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </CardBody>
            </Card>
          )}

          {/* 4. BALANCE SHEET */}
          {reportTab === 'balance-sheet' && balanceSheet && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-2.5 text-xs">
                <span className="font-semibold">Balance Sheet Equation Check (Assets = Liabilities + Equity)</span>
                <Badge tone={balanceSheet.balanced ? 'success' : 'danger'}>
                  {balanceSheet.balanced
                    ? 'Balanced (Difference: NPR 0.00)'
                    : `Out of Balance by ${formatMoney(Math.abs(balanceSheet.difference))}`}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader title={`Assets (as of ${balanceSheet.asOfDate})`} />
                  <CardBody className="space-y-2">
                    {balanceSheet.assetRows.map((r) => (
                      <div key={r.accountId} className="flex justify-between text-sm">
                        <span>{r.code} — {r.name}</span>
                        <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                      </div>
                    ))}
                    <div className="border-t-2 border-border pt-2 flex justify-between font-black">
                      <span>Total Assets</span>
                      <span className="tabular-nums">{formatMoney(balanceSheet.totalAssets)}</span>
                    </div>
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Liabilities & Equity" />
                  <CardBody className="space-y-2">
                    {balanceSheet.liabilityRows.map((r) => (
                      <div key={r.accountId} className="flex justify-between text-sm">
                        <span>{r.code} — {r.name}</span>
                        <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                      </div>
                    ))}
                    {balanceSheet.equityRows.map((r) => (
                      <div key={r.accountId} className="flex justify-between text-sm">
                        <span>{r.code} — {r.name}</span>
                        <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm font-medium text-primary">
                      <span>Current Unclosed Earnings</span>
                      <span className="tabular-nums">{formatMoney(balanceSheet.currentEarnings)}</span>
                    </div>
                    <div className="border-t-2 border-border pt-2 flex justify-between font-black">
                      <span>Total Liabilities &amp; Equity</span>
                      <span className="tabular-nums">{formatMoney(balanceSheet.totalEquityAndEarnings)}</span>
                    </div>
                  </CardBody>
                </Card>
              </div>
            </div>
          )}

          {/* 5. CASH FLOW STATEMENT */}
          {reportTab === 'cash-flow' && cashFlow && (
            <Card>
              <CardHeader
                title="Cash Flow Statement (Indirect Method)"
                description={`Cash, Bank & Wallet movement from ${cashFlow.fromDate} to ${cashFlow.toDate}`}
              />
              <CardBody className="space-y-4 text-sm">
                <div className="flex justify-between rounded bg-surface-muted/40 px-3 py-2 font-bold">
                  <span>Opening Cash, Bank &amp; Wallets</span>
                  <span className="font-mono">{formatMoney(cashFlow.openingCash)}</span>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-bold uppercase text-muted">Operating Activities</div>
                  {cashFlow.operatingLines.map((l, i) => (
                    <div key={i} className="flex justify-between pl-3">
                      <span>{l.label}</span>
                      <span className="font-mono tabular-nums">{formatMoney(l.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
                    <span>Net Cash from Operating Activities</span>
                    <span className="font-mono">{formatMoney(cashFlow.netOperating)}</span>
                  </div>
                </div>
                {cashFlow.investingLines.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold uppercase text-muted">Investing Activities</div>
                    {cashFlow.investingLines.map((l, i) => (
                      <div key={i} className="flex justify-between pl-3">
                        <span>{l.label}</span>
                        <span className="font-mono tabular-nums">{formatMoney(l.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {cashFlow.financingLines.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold uppercase text-muted">Financing Activities</div>
                    {cashFlow.financingLines.map((l, i) => (
                      <div key={i} className="flex justify-between pl-3">
                        <span>{l.label}</span>
                        <span className="font-mono tabular-nums">{formatMoney(l.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-between border-t-2 border-border pt-2 text-base font-black">
                  <span>Closing Cash, Bank &amp; Wallets (Net Change: {formatMoney(cashFlow.netChangeInCash)})</span>
                  <span className="font-mono text-emerald-600">{formatMoney(cashFlow.closingCash)}</span>
                </div>
              </CardBody>
            </Card>
          )}

          {/* 6. GENERAL LEDGER / CASH & BANK BOOK */}
          {reportTab === 'ledger' && ledgerReport && (
            <Card>
              <CardHeader
                title={`${ledgerReport.account.code} — ${ledgerReport.account.name}`}
                description={`Opening: ${formatMoney(ledgerReport.openingBalance)} · Closing: ${formatMoney(ledgerReport.closingBalance)}`}
              />
              <CardBody className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                    <tr>
                      <th className="px-4 py-2 text-left">Date</th>
                      <th className="px-4 py-2 text-left">Voucher #</th>
                      <th className="px-4 py-2 text-left">Narration</th>
                      <th className="px-4 py-2 text-right">Debit</th>
                      <th className="px-4 py-2 text-right">Credit</th>
                      <th className="px-4 py-2 text-right">Balance</th>
                      <th className="px-4 py-2 text-center">Recon</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ledgerReport.lines.map((l) => (
                      <tr
                        key={l.lineId}
                        onClick={() => setSelectedJournalId(l.journalEntryId)}
                        className="cursor-pointer hover:bg-surface-muted/30"
                      >
                        <td className="px-4 py-2 text-xs text-muted">{l.entryDate}</td>
                        <td className="px-4 py-2 font-mono text-xs font-semibold text-primary">{l.voucherNumber}</td>
                        <td className="px-4 py-2 text-xs">{l.lineDescription || l.narration}</td>
                        <td className="px-4 py-2 text-right text-xs tabular-nums">{l.debitAmount > 0 ? formatMoney(l.debitAmount) : '—'}</td>
                        <td className="px-4 py-2 text-right text-xs tabular-nums">{l.creditAmount > 0 ? formatMoney(l.creditAmount) : '—'}</td>
                        <td className="px-4 py-2 text-right text-xs font-semibold tabular-nums">{formatMoney(l.runningBalance)}</td>
                        <td className="px-4 py-2 text-center text-xs">{l.reconciled ? '✓' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}

          {/* 7. AR & AP AGING REPORT */}
          {reportTab === 'aging' && aging && (
            <div className="space-y-4">
              {(
                [
                  { title: 'Accounts Receivable (AR) Aging — Patients & B2B Partners', data: aging.receivableAging },
                  { title: 'Accounts Payable (AP) Aging — Unpaid Vendor Bills', data: aging.payableAging },
                ] as const
              ).map((sec) => (
                <Card key={sec.title}>
                  <CardHeader title={sec.title} description={`As of ${aging.asOfDate}`} />
                  <CardBody className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 text-xs">
                      <AgingBox label="0–30 Days" value={sec.data.current0To30} />
                      <AgingBox label="31–60 Days" value={sec.data.days31To60} />
                      <AgingBox label="61–90 Days" value={sec.data.days61To90} />
                      <AgingBox label="90+ Days" value={sec.data.over90Days} danger={sec.data.over90Days > 0} />
                      <AgingBox label="Total Due" value={sec.data.totalDue} accent />
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-surface-muted/50 uppercase text-muted">
                          <tr>
                            <th className="px-3 py-2 text-left">Type</th>
                            <th className="px-3 py-2 text-left">Ref #</th>
                            <th className="px-3 py-2 text-left">Party Name</th>
                            <th className="px-3 py-2 text-left">Due Date</th>
                            <th className="px-3 py-2 text-center">Bucket</th>
                            <th className="px-3 py-2 text-right">Balance Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {sec.data.items.length === 0 ? (
                            <tr><td colSpan={6} className="px-3 py-4 text-center text-muted">No open dues.</td></tr>
                          ) : (
                            sec.data.items.map((item, i) => (
                              <tr key={`${item.referenceNumber}-${i}`}>
                                <td className="px-3 py-1.5"><Badge tone="neutral">{item.partyType}</Badge></td>
                                <td className="px-3 py-1.5 font-mono font-semibold">{item.referenceNumber}</td>
                                <td className="px-3 py-1.5 font-medium">{item.partyName}</td>
                                <td className="px-3 py-1.5 text-muted">{item.dueDate} ({item.daysOverdue}d)</td>
                                <td className="px-3 py-1.5 text-center">
                                  <Badge tone={item.bucket === '90+' ? 'danger' : item.bucket === '0-30' ? 'success' : 'warning'}>
                                    {item.bucket}d
                                  </Badge>
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono font-bold">{formatMoney(item.balanceDue)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          )}

          {/* 8. IRD VAT SUMMARY & e-TDS REGISTER */}
          {reportTab === 'tax-summary' && taxSummary && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Card><CardBody className="p-4">
                  <div className="text-xs text-muted">Output VAT Collected (2100)</div>
                  <div className="mt-1 text-xl font-bold font-mono">{formatMoney(taxSummary.outputVatCollected)}</div>
                </CardBody></Card>
                <Card><CardBody className="p-4">
                  <div className="text-xs text-muted">Input VAT Credit (1150)</div>
                  <div className="mt-1 text-xl font-bold font-mono text-emerald-600">{formatMoney(taxSummary.inputVatCredit)}</div>
                </CardBody></Card>
                <Card><CardBody className="p-4">
                  <div className="text-xs text-muted">Net IRD VAT Payable / (Credit)</div>
                  <div className="mt-1 text-xl font-bold font-mono text-primary">{formatMoney(taxSummary.netVatPayable)}</div>
                </CardBody></Card>
              </div>

              <Card>
                <CardHeader
                  title="Vendor e-TDS Withholding Register (IRD)"
                  description={`Vendor TDS: ${formatMoney(taxSummary.vendorTdsWithheld)} · Payroll TDS: ${formatMoney(taxSummary.payrollTdsWithheld)} · Total TDS Payable (2110): ${formatMoney(taxSummary.totalTdsPayable)}`}
                />
                <CardBody className="p-0 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-muted/50 uppercase text-muted">
                      <tr>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Expense # / Bill Ref</th>
                        <th className="px-3 py-2 text-left">Vendor Name</th>
                        <th className="px-3 py-2 text-left">Vendor PAN</th>
                        <th className="px-3 py-2 text-right">Subtotal</th>
                        <th className="px-3 py-2 text-right">TDS Withheld</th>
                        <th className="px-3 py-2 text-right">Net Payable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {taxSummary.tdsRegister.length === 0 ? (
                        <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">No TDS withheld on vendor bills in this period.</td></tr>
                      ) : (
                        taxSummary.tdsRegister.map((t) => (
                          <tr key={t.expenseId}>
                            <td className="px-3 py-2 font-mono">{t.expenseDate}</td>
                            <td className="px-3 py-2 font-mono font-semibold">
                              {t.expenseNumber}{t.billReference ? ` (${t.billReference})` : ''}
                            </td>
                            <td className="px-3 py-2 font-medium">{t.vendorName}</td>
                            <td className="px-3 py-2 font-mono">{t.vendorPan || '—'}</td>
                            <td className="px-3 py-2 text-right font-mono">{formatMoney(t.grossAmount)}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-rose-600">{formatMoney(t.tdsAmount)}</td>
                            <td className="px-3 py-2 text-right font-mono">{formatMoney(t.netPayable)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </CardBody>
              </Card>
            </div>
          )}

          {/* 9. BANK RECONCILIATION */}
          {reportTab === 'reconciliation' && bankRecon && (
            <Card>
              <CardHeader
                title={`Bank Reconciliation — ${bankRecon.account.code} ${bankRecon.account.name}`}
                description="Tick transactions cleared on your bank statement to identify uncleared cheques/deposits and confirm zero variance"
              />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 items-end rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
                  <div>
                    <div className="text-muted">Book Balance</div>
                    <div className="font-mono font-bold text-sm">{formatMoney(bankRecon.bookBalance)}</div>
                  </div>
                  <div>
                    <div className="text-muted">Cleared Balance ({bankRecon.reconciledCount})</div>
                    <div className="font-mono font-bold text-sm text-emerald-600">{formatMoney(bankRecon.clearedBalance)}</div>
                  </div>
                  <div>
                    <div className="text-muted">Uncleared Deposits</div>
                    <div className="font-mono font-semibold">{formatMoney(bankRecon.unclearedDeposits)}</div>
                  </div>
                  <div>
                    <div className="text-muted">Uncleared Payments</div>
                    <div className="font-mono font-semibold">{formatMoney(bankRecon.unclearedPayments)}</div>
                  </div>
                  <Input
                    label="Bank Stmt Balance"
                    type="number"
                    placeholder="Enter stmt bal"
                    value={bankStmtBalance}
                    onChange={(e) => setBankStmtBalance(e.target.value)}
                  />
                  <Input
                    label="Statement Ref #"
                    placeholder="e.g. NABIL-APR"
                    value={bankStmtRef}
                    onChange={(e) => setBankStmtRef(e.target.value)}
                  />
                </div>

                {bankVariance !== null && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-semibold flex justify-between ${
                      Math.abs(bankVariance) < 0.01
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border border-amber-200'
                    }`}
                  >
                    <span>Bank Statement Balance vs Cleared Book Balance Variance</span>
                    <span className="font-mono">
                      {Math.abs(bankVariance) < 0.01 ? 'RECONCILED (NPR 0.00)' : formatMoney(bankVariance)}
                    </span>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-muted/50 uppercase text-muted">
                      <tr>
                        <th className="px-3 py-2 text-center w-12">Cleared</th>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Voucher #</th>
                        <th className="px-3 py-2 text-left">Particulars</th>
                        <th className="px-3 py-2 text-right">Deposit (DR)</th>
                        <th className="px-3 py-2 text-right">Withdrawal (CR)</th>
                        <th className="px-3 py-2 text-left">Stmt Ref / Cleared Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {bankRecon.lines.map((l) => (
                        <tr key={l.lineId} className={l.reconciled ? 'bg-emerald-50/30' : ''}>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              disabled={!canPost}
                              checked={l.reconciled}
                              onChange={(e) => void handleToggleReconcile(l.lineId, e.target.checked)}
                              className="h-4 w-4 accent-emerald-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono">{l.entryDate}</td>
                          <td className="px-3 py-2 font-mono font-semibold text-primary">{l.voucherNumber}</td>
                          <td className="px-3 py-2">{l.lineDescription || l.narration}</td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700">
                            {l.debitAmount > 0 ? formatMoney(l.debitAmount) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-rose-700">
                            {l.creditAmount > 0 ? formatMoney(l.creditAmount) : '—'}
                          </td>
                          <td className="px-3 py-2 text-muted">
                            {l.reconciled
                              ? `${l.reconciledDate || ''}${l.bankStatementRef ? ` · ${l.bankStatementRef}` : ''}`
                              : 'Uncleared'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      )}

      {/* Modals */}
      <JournalVoucherModal
        open={showNewJournal}
        onClose={() => {
          setShowNewJournal(false);
          setEditDraftTarget(null);
        }}
        accounts={accounts}
        canPost={canPost}
        editTarget={editDraftTarget}
        onCreated={() => {
          void loadCore();
          if (tab === 'journals') void loadJournals();
        }}
      />

      <JournalDetailModal
        journalId={selectedJournalId}
        canWrite={canWrite}
        canPost={canPost}
        onEditDraft={(draft) => {
          setEditDraftTarget(draft);
          setShowNewJournal(true);
        }}
        onClose={() => setSelectedJournalId(null)}
        onUpdated={() => {
          void loadCore();
          if (tab === 'journals') void loadJournals();
        }}
      />

      <ExpenseModal
        open={showNewExpense}
        onClose={() => setShowNewExpense(false)}
        accounts={accounts}
        canPost={canPost}
        onCreated={() => {
          void loadCore();
          if (tab === 'expenses') void loadExpenses();
        }}
      />

      <ConfirmDialog
        open={!!approveExpenseTarget}
        onClose={() => setApproveExpenseTarget(null)}
        onConfirm={async () => {
          if (approveExpenseTarget) await handleApproveExpense(approveExpenseTarget.id);
        }}
        title="Approve this vendor bill?"
        message={
          approveExpenseTarget
            ? `${approveExpenseTarget.expenseNumber} — ${formatMoney(approveExpenseTarget.totalAmount)} to ${approveExpenseTarget.vendorName}. Approving posts Input VAT ${formatMoney(approveExpenseTarget.vatAmount)}, TDS ${formatMoney(approveExpenseTarget.tdsAmount)} and Accounts Payable to the General Ledger. Reversing it afterwards means cancelling the bill, which posts a reversing journal.`
            : ''
        }
        confirmLabel="Approve & post"
        tone="danger"
      />

      <ExpensePayModal
        expense={payExpenseTarget}
        accounts={accounts}
        onClose={() => setPayExpenseTarget(null)}
        onPaid={() => {
          void loadCore();
          void loadExpenses();
        }}
      />

      {/* Vendor Bill Attachment Preview Modal */}
      <Modal
        open={Boolean(previewBill)}
        onClose={() => setPreviewBill(null)}
        title={previewBill ? `Vendor Bill Scan — ${previewBill.expenseNumber}` : 'Bill Scan'}
        size="lg"
        footer={<Button variant="ghost" onClick={() => setPreviewBill(null)}>Close</Button>}
      >
        {previewBill?.attachmentDataUri && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>{previewBill.vendorName} · {previewBill.attachmentFileName}</span>
              <a
                href={previewBill.attachmentDataUri}
                download={previewBill.attachmentFileName || `${previewBill.expenseNumber}-bill`}
                className="font-semibold text-primary hover:underline"
              >
                Download Original
              </a>
            </div>
            {previewBill.attachmentDataUri.startsWith('data:image/') ? (
              <img src={previewBill.attachmentDataUri} alt="Vendor bill" className="max-h-[480px] w-full rounded border object-contain bg-white" />
            ) : (
              <iframe src={previewBill.attachmentDataUri} title="Bill PDF" className="h-[480px] w-full rounded border" />
            )}
          </div>
        )}
      </Modal>

      {/* Add / Edit Chart of Accounts Modal */}
      <Modal
        open={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        title={editingAccount ? `Edit Ledger Account — ${editingAccount.code}` : 'Add Ledger Account'}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowAccountModal(false)}>Cancel</Button>
            <Button onClick={handleSaveAccount}>{editingAccount ? 'Save Changes' : 'Create Account'}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Account Code *" placeholder="e.g. 5080" value={accCode} onChange={(e) => setAccCode(e.target.value)} />
            <Select
              label="Account Type *"
              value={accType}
              onChange={(e) => setAccType(e.target.value as AccountType)}
              options={[
                { value: 'ASSET', label: 'ASSET' },
                { value: 'LIABILITY', label: 'LIABILITY' },
                { value: 'EQUITY', label: 'EQUITY' },
                { value: 'INCOME', label: 'INCOME' },
                { value: 'EXPENSE', label: 'EXPENSE' },
              ]}
            />
          </div>
          <Input label="Account Name *" placeholder="e.g. Ambulance Fuel & Running" value={accName} onChange={(e) => setAccName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Sub-Type" value={accSubType} onChange={(e) => setAccSubType(e.target.value)} />
            <Input label="Opening Balance" type="number" value={accOpening} onChange={(e) => setAccOpening(e.target.value)} />
          </div>
          <Input label="Description" value={accDesc} onChange={(e) => setAccDesc(e.target.value)} />
        </div>
      </Modal>

      {/* Add Fiscal Year Modal */}
      <Modal
        open={showFyModal}
        onClose={() => setShowFyModal(false)}
        title="Create Fiscal Year (Nepali BS)"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowFyModal(false)}>Cancel</Button>
            <Button onClick={handleCreateFiscalYear}>Create Fiscal Year</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="FY Code *" placeholder="e.g. 2084/85" value={fyCode} onChange={(e) => setFyCode(e.target.value)} />
            <Input label="Display Name *" placeholder="e.g. FY 2084/85 BS" value={fyName} onChange={(e) => setFyName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date (AD) *" type="date" value={fyStart} onChange={(e) => setFyStart(e.target.value)} />
            <Input label="End Date (AD) *" type="date" value={fyEnd} onChange={(e) => setFyEnd(e.target.value)} />
          </div>
        </div>
      </Modal>

      {/* Print Portal for Financial Statements */}
      {printPayload && (
        <PrintPortal>
          <FinancialStatementPrintDocument payload={printPayload} />
        </PrintPortal>
      )}
    </div>
  );
}

function PaginationBar({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (p: number) => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted">
      <span>
        Page <strong>{page + 1}</strong> of <strong>{totalPages}</strong> ({totalItems} total)
      </span>
      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="secondary" disabled={page <= 0} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function AgingBox({ label, value, accent, danger }: { label: string; value: number; accent?: boolean; danger?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-surface-muted/30 p-2.5">
      <div className="text-[11px] text-muted">{label}</div>
      <div
        className={`mt-0.5 font-mono text-sm font-bold ${
          danger ? 'text-danger' : accent ? 'text-primary' : 'text-foreground'
        }`}
      >
        {formatMoney(value)}
      </div>
    </div>
  );
}
