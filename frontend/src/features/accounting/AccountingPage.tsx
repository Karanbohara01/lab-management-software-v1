import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Receipt,
  Unlock,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { exportCsv } from '@/lib/exportData';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import { JournalVoucherModal } from './JournalVoucherModal';
import { JournalDetailModal } from './JournalDetailModal';
import { ExpenseModal } from './ExpenseModal';
import type {
  Account,
  AccountLedgerReport,
  AccountingOverview,
  AccountType,
  BalanceSheetReport,
  Expense,
  ExpenseStatus,
  FiscalYear,
  JournalStatus,
  JournalSummary,
  ProfitLossReport,
  TrialBalanceReport,
  VoucherType,
} from './types';

type TabKey = 'overview' | 'journals' | 'expenses' | 'coa' | 'reports';
type ReportTabKey = 'trial-balance' | 'profit-loss' | 'balance-sheet' | 'ledger';

export function AccountingPage({ initialTab }: { initialTab?: TabKey }) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Journals state
  const [journals, setJournals] = useState<JournalSummary[]>([]);
  const [jSearch, setJSearch] = useState('');
  const [jStatus, setJStatus] = useState<string>('ALL');
  const [jType, setJType] = useState<string>('ALL');
  const [showNewJournal, setShowNewJournal] = useState(false);
  const [selectedJournalId, setSelectedJournalId] = useState<number | null>(null);

  // Expenses state
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [eSearch, setESearch] = useState('');
  const [eStatus, setEStatus] = useState<string>('ALL');
  const [showNewExpense, setShowNewExpense] = useState(false);

  // CoA state
  const [coaFilter, setCoaFilter] = useState<string>('ALL');
  const [showNewAccount, setShowNewAccount] = useState(false);
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('EXPENSE');
  const [accSubType, setAccSubType] = useState('OPERATING_EXPENSE');
  const [accOpening, setAccOpening] = useState('0');
  const [accDesc, setAccDesc] = useState('');

  // Reports state
  const [reportTab, setReportTab] = useState<ReportTabKey>('trial-balance');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trialBalance, setTrialBalance] = useState<TrialBalanceReport | null>(null);
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetReport | null>(null);
  const [ledgerAccountId, setLedgerAccountId] = useState('');
  const [ledgerReport, setLedgerReport] = useState<AccountLedgerReport | null>(null);

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, accs, fys] = await Promise.all([
        accountingApi.overview(),
        accountingApi.listAccounts(),
        accountingApi.listFiscalYears(),
      ]);
      setOverview(ov);
      setAccounts(accs);
      setFiscalYears(fys);
      const firstAcc = accs[0];
      if (!ledgerAccountId && firstAcc) {
        setLedgerAccountId(String(firstAcc.id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load accounting module');
    } finally {
      setLoading(false);
    }
  }, [ledgerAccountId]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const loadJournals = useCallback(async () => {
    try {
      const res = await accountingApi.searchJournals({
        status: jStatus === 'ALL' ? undefined : (jStatus as JournalStatus),
        voucherType: jType === 'ALL' ? undefined : (jType as VoucherType),
        search: jSearch.trim() || undefined,
        size: 50,
      });
      setJournals(res.content);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load journals');
    }
  }, [jStatus, jType, jSearch, toast]);

  const loadExpenses = useCallback(async () => {
    try {
      const res = await accountingApi.searchExpenses({
        status: eStatus === 'ALL' ? undefined : (eStatus as ExpenseStatus),
        search: eSearch.trim() || undefined,
        size: 50,
      });
      setExpenses(res.content);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load expenses');
    }
  }, [eStatus, eSearch, toast]);

  const loadReports = useCallback(async () => {
    try {
      if (reportTab === 'trial-balance') {
        setTrialBalance(await accountingApi.trialBalance({ fromDate, toDate }));
      } else if (reportTab === 'profit-loss') {
        setProfitLoss(await accountingApi.profitAndLoss({ fromDate, toDate }));
      } else if (reportTab === 'balance-sheet') {
        setBalanceSheet(await accountingApi.balanceSheet({ asOfDate: toDate }));
      } else if (reportTab === 'ledger' && ledgerAccountId) {
        setLedgerReport(
          await accountingApi.accountLedger({ accountId: Number(ledgerAccountId), fromDate, toDate }),
        );
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load financial statement');
    }
  }, [reportTab, fromDate, toDate, ledgerAccountId, toast]);

  useEffect(() => {
    if (tab === 'journals') void loadJournals();
    if (tab === 'expenses') void loadExpenses();
    if (tab === 'reports') void loadReports();
  }, [tab, loadJournals, loadExpenses, loadReports]);

  const handleCreateAccount = async () => {
    if (!accCode.trim() || !accName.trim()) {
      toast.error('Account code and name are required');
      return;
    }
    try {
      await accountingApi.createAccount({
        code: accCode.trim(),
        name: accName.trim(),
        accountType: accType,
        subType: accSubType,
        openingBalance: Number(accOpening) || 0,
        description: accDesc.trim() || undefined,
      });
      toast.success('Account created');
      setShowNewAccount(false);
      setAccCode('');
      setAccName('');
      setAccDesc('');
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create account');
    }
  };

  const handleApproveExpense = async (id: number) => {
    try {
      await accountingApi.approveExpense(id);
      toast.success('Expense approved & posted to AP');
      void loadExpenses();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to approve expense');
    }
  };

  const handlePayExpense = async (exp: Expense) => {
    const bankOrCash = accounts.find((a) => a.active && (a.code === '1020' || a.subType === 'BANK' || a.subType === 'CASH'));
    if (!bankOrCash) {
      toast.error('No active Cash/Bank account found');
      return;
    }
    try {
      await accountingApi.payExpense(exp.id, bankOrCash.id, 'BANK_TRANSFER');
      toast.success(`Expense ${exp.expenseNumber} paid via ${bankOrCash.name}`);
      void loadExpenses();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to pay expense');
    }
  };

  const handleExportTrialBalance = () => {
    if (!trialBalance) return;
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
  };

  const filteredAccounts = useMemo(
    () => (coaFilter === 'ALL' ? accounts : accounts.filter((a) => a.accountType === coaFilter)),
    [accounts, coaFilter],
  );

  if (loading && !overview) return <LoadingState label="Loading General Ledger & Accounting…" />;
  if (error) return <ErrorState message={error} onRetry={loadCore} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Accounting & General Ledger"
        description={`Double-entry accounting, vendor payables, and financial statements · FY ${overview?.currentFiscalYear ?? ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setShowNewExpense(true)}>
                  <Receipt className="h-4 w-4" /> Record Expense
                </Button>
                <Button size="sm" onClick={() => setShowNewJournal(true)}>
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
            { key: 'reports', label: 'Financial Statements', icon: FileSpreadsheet },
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

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardBody className="p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-muted">
                  <span>Cash, Bank & Wallets</span>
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
                <div className="mt-1 text-xs text-muted">Patient & corporate dues</div>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-4">
                <div className="text-xs font-semibold text-muted">Accounts & Tax Payable</div>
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
              description="Auto-posted billing entries and manual accounting vouchers"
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
                        No vouchers posted yet. Issued invoices, payments, or manual vouchers will appear here.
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
                          <Badge
                            tone={
                              v.status === 'POSTED'
                                ? 'success'
                                : v.status === 'REVERSED'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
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

      {/* TAB 2: JOURNAL VOUCHERS */}
      {tab === 'journals' && (
        <Card>
          <CardHeader
            title="Journal Vouchers"
            description="Click any voucher to inspect lines, post drafts, or reverse entries"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Search voucher # or narration…"
                  value={jSearch}
                  onChange={(e) => setJSearch(e.target.value)}
                  className="h-8 w-52 text-xs"
                />
                <div className="w-36">
                  <Select
                    size="sm"
                    value={jStatus}
                    onChange={(e) => setJStatus(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'POSTED', label: 'Posted' },
                      { value: 'DRAFT', label: 'Draft' },
                      { value: 'REVERSED', label: 'Reversed' },
                    ]}
                  />
                </div>
                <div className="w-40">
                  <Select
                    size="sm"
                    value={jType}
                    onChange={(e) => setJType(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Types' },
                      { value: 'JOURNAL', label: 'Journal (JV)' },
                      { value: 'PAYMENT', label: 'Payment (PV)' },
                      { value: 'RECEIPT', label: 'Receipt (RV)' },
                      { value: 'CONTRA', label: 'Contra (CV)' },
                      { value: 'SALES_AUTO', label: 'Auto Sales' },
                      { value: 'EXPENSE_AUTO', label: 'Auto Expense' },
                      { value: 'REVERSAL', label: 'Reversal' },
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
                      <Badge
                        tone={
                          v.status === 'POSTED' ? 'success' : v.status === 'REVERSED' ? 'danger' : 'warning'
                        }
                      >
                        {v.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* TAB 3: EXPENSES & PAYABLES */}
      {tab === 'expenses' && (
        <Card>
          <CardHeader
            title="Expenses & Vendor Bills"
            description="Track vendor bills, VAT/TDS withholding, and settle payables"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Search vendor or bill #…"
                  value={eSearch}
                  onChange={(e) => setESearch(e.target.value)}
                  className="h-8 w-48 text-xs"
                />
                <div className="w-36">
                  <Select
                    size="sm"
                    value={eStatus}
                    onChange={(e) => setEStatus(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'DRAFT', label: 'Draft' },
                      { value: 'APPROVED', label: 'Approved (AP)' },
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
                  <th className="px-4 py-2.5 text-left">Expense #</th>
                  <th className="px-4 py-2.5 text-left">Date</th>
                  <th className="px-4 py-2.5 text-left">Vendor</th>
                  <th className="px-4 py-2.5 text-left">Account</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">TDS</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-surface-muted/30">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{exp.expenseNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-muted">{exp.expenseDate}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{exp.vendorName}</div>
                      {exp.vendorPan && <div className="text-[11px] text-muted">PAN: {exp.vendorPan}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {exp.categoryAccountCode} — {exp.categoryAccountName}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatMoney(exp.totalAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs tabular-nums">
                      {exp.tdsAmount > 0 ? formatMoney(exp.tdsAmount) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <Badge
                        tone={
                          exp.status === 'PAID'
                            ? 'success'
                            : exp.status === 'APPROVED'
                              ? 'info'
                              : exp.status === 'CANCELLED'
                                ? 'danger'
                                : 'warning'
                        }
                      >
                        {exp.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1">
                      {canPost && exp.status === 'DRAFT' && (
                        <Button size="sm" variant="secondary" onClick={() => handleApproveExpense(exp.id)}>
                          Approve
                        </Button>
                      )}
                      {canPost && (exp.status === 'DRAFT' || exp.status === 'APPROVED') && (
                        <Button size="sm" onClick={() => handlePayExpense(exp)}>
                          Pay
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* TAB 4: CHART OF ACCOUNTS & FISCAL YEARS */}
      {tab === 'coa' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Chart of Accounts"
              description="Hospital & laboratory general ledger accounts"
              action={
                <div className="flex items-center gap-2">
                  <div className="w-36">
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
                  {canWrite && (
                    <Button size="sm" onClick={() => setShowNewAccount(true)}>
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
                    <th className="px-4 py-2 text-left">Code</th>
                    <th className="px-4 py-2 text-left">Account Name</th>
                    <th className="px-4 py-2 text-left">Type</th>
                    <th className="px-4 py-2 text-left">Normal</th>
                    <th className="px-4 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredAccounts.map((a) => (
                    <tr key={a.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-2 font-mono text-xs font-semibold">{a.code}</td>
                      <td className="px-4 py-2">
                        <div className="font-medium text-foreground">{a.name}</div>
                        {a.description && <div className="text-[11px] text-muted">{a.description}</div>}
                      </td>
                      <td className="px-4 py-2 text-xs">{a.accountType}</td>
                      <td className="px-4 py-2 text-xs text-muted">{a.normalBalance}</td>
                      <td className="px-4 py-2 text-center">
                        <Badge tone={a.active ? 'success' : 'neutral'}>{a.active ? 'Active' : 'Inactive'}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Fiscal Years" description="Nepali BS accounting periods & lock controls" />
            <CardBody className="space-y-3">
              {fiscalYears.map((fy) => (
                <div
                  key={fy.id}
                  className="rounded-lg border border-border bg-surface-muted/30 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm">{fy.name}</div>
                      <div className="text-xs text-muted">
                        {fy.startDate} → {fy.endDate}
                      </div>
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
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await accountingApi.toggleCloseFiscalYear(fy.id);
                          void loadCore();
                        }}
                      >
                        {fy.isClosed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                        {fy.isClosed ? 'Reopen' : 'Close Period'}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 5: FINANCIAL STATEMENTS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'trial-balance', label: 'Trial Balance' },
                  { key: 'profit-loss', label: 'Profit & Loss' },
                  { key: 'balance-sheet', label: 'Balance Sheet' },
                  { key: 'ledger', label: 'General Ledger' },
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
                <div className="w-64">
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
              {reportTab !== 'balance-sheet' && (
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="h-8 text-xs w-36"
                />
              )}
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-8 text-xs w-36"
              />
              {reportTab === 'trial-balance' && trialBalance && (
                <Button size="sm" variant="secondary" onClick={handleExportTrialBalance}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              )}
            </div>
          </div>

          {reportTab === 'trial-balance' && trialBalance && (
            <Card>
              <CardHeader title="Trial Balance" description={`${trialBalance.fromDate} to ${trialBalance.toDate}`} />
              <CardBody className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                    <tr>
                      <th className="px-4 py-2 text-left">Code</th>
                      <th className="px-4 py-2 text-left">Account</th>
                      <th className="px-4 py-2 text-right">Period DR</th>
                      <th className="px-4 py-2 text-right">Period CR</th>
                      <th className="px-4 py-2 text-right">Closing DR</th>
                      <th className="px-4 py-2 text-right">Closing CR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trialBalance.rows.map((r) => (
                      <tr key={r.accountId}>
                        <td className="px-4 py-2 font-mono text-xs">{r.code}</td>
                        <td className="px-4 py-2 font-medium">{r.name}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{formatMoney(r.periodDebit)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{formatMoney(r.periodCredit)}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">{formatMoney(r.closingDebit)}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">{formatMoney(r.closingCredit)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-border bg-surface-muted/40 font-bold">
                    <tr>
                      <td colSpan={2} className="px-4 py-2 text-right text-xs uppercase text-muted">Totals</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalPeriodDebit)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalPeriodCredit)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalClosingDebit)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(trialBalance.totalClosingCredit)}</td>
                    </tr>
                  </tfoot>
                </table>
              </CardBody>
            </Card>
          )}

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

          {reportTab === 'balance-sheet' && balanceSheet && (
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
                    <span>Current Period Earnings</span>
                    <span className="tabular-nums">{formatMoney(balanceSheet.currentEarnings)}</span>
                  </div>
                  <div className="border-t-2 border-border pt-2 flex justify-between font-black">
                    <span>Total Liabilities & Equity</span>
                    <span className="tabular-nums">{formatMoney(balanceSheet.totalEquityAndEarnings)}</span>
                  </div>
                </CardBody>
              </Card>
            </div>
          )}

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
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ledgerReport.lines.map((l, idx) => (
                      <tr key={`${l.journalEntryId}-${idx}`}>
                        <td className="px-4 py-2 text-xs text-muted">{l.entryDate}</td>
                        <td className="px-4 py-2 font-mono text-xs font-semibold text-primary">{l.voucherNumber}</td>
                        <td className="px-4 py-2">{l.lineDescription || l.narration}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{l.debitAmount > 0 ? formatMoney(l.debitAmount) : '—'}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{l.creditAmount > 0 ? formatMoney(l.creditAmount) : '—'}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">{formatMoney(l.runningBalance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}
        </div>
      )}

      {/* Modals */}
      <JournalVoucherModal
        open={showNewJournal}
        onClose={() => setShowNewJournal(false)}
        accounts={accounts}
        onCreated={() => {
          void loadCore();
          if (tab === 'journals') void loadJournals();
        }}
      />

      <JournalDetailModal
        journalId={selectedJournalId}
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
        onCreated={() => {
          void loadCore();
          if (tab === 'expenses') void loadExpenses();
        }}
      />

      <Modal
        open={showNewAccount}
        onClose={() => setShowNewAccount(false)}
        title="Add Ledger Account"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowNewAccount(false)}>Cancel</Button>
            <Button onClick={handleCreateAccount}>Create Account</Button>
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
    </div>
  );
}
