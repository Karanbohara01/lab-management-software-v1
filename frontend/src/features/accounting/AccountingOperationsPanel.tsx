import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Coins,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Target,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import type {
  Account,
  BudgetVsActualRow,
  CashierShift,
  FiscalYear,
  FixedAsset,
  FixedAssetSummary,
  RecurringExpense,
} from './types';

type SubTab = 'shifts' | 'assets' | 'budgets' | 'recurring';

const NEPAL_DENOMS = [1000, 500, 100, 50, 20, 10, 5, 1] as const;

const POOL_OPTIONS = [
  { value: 'POOL_D', label: 'Pool D — Medical Equipment / Analyzers / Dental Chairs (15%)', rate: '15' },
  { value: 'POOL_B', label: 'Pool B — Computers / IT / Office Furniture (25%)', rate: '25' },
  { value: 'POOL_C', label: 'Pool C — Ambulances & Vehicles (20%)', rate: '20' },
  { value: 'POOL_A', label: 'Pool A — Hospital Buildings & Structures (5%)', rate: '5' },
];

const DEPT_OPTIONS = ['ADMIN', 'LAB', 'OPD', 'IPD', 'PHARMACY', 'RADIOLOGY', 'DERMATOLOGY', 'DENTAL', 'HR'];

interface Props {
  accounts: Account[];
  fiscalYears: FiscalYear[];
  canWrite: boolean;
  canPost: boolean;
  canAdmin: boolean;
  onAccountingChanged: () => void;
}

export function AccountingOperationsPanel({
  accounts,
  fiscalYears,
  canWrite,
  canPost,
  canAdmin,
  onAccountingChanged,
}: Props) {
  const toast = useToast();
  const [subTab, setSubTab] = useState<SubTab>('shifts');
  const [loading, setLoading] = useState(false);

  // Shifts state
  const [shifts, setShifts] = useState<CashierShift[]>([]);
  const [showOpenShift, setShowOpenShift] = useState(false);
  const [openCounter, setOpenCounter] = useState('Main Reception');
  const [openFloat, setOpenFloat] = useState('5000');
  const [openNotes, setOpenNotes] = useState('');
  const [closingShift, setClosingShift] = useState<CashierShift | null>(null);
  const [denomCounts, setDenomCounts] = useState<Record<number, string>>({
    1000: '', 500: '', 100: '', 50: '', 20: '', 10: '', 5: '', 1: '',
  });
  const [manualCounted, setManualCounted] = useState('');
  const [postVarianceJv, setPostVarianceJv] = useState(true);
  const [closeNotes, setCloseNotes] = useState('');

  // Fixed Assets state
  const [assetSummary, setAssetSummary] = useState<FixedAssetSummary | null>(null);
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [assetForm, setAssetForm] = useState({
    name: '',
    depreciationPool: 'POOL_D',
    depreciationRate: '15',
    purchaseDate: new Date().toISOString().slice(0, 10),
    purchaseCost: '',
    salvageValue: '0',
    departmentCode: 'LAB',
    vendorName: '',
    serialNumber: '',
    capitalizeToGl: true,
    paymentMethod: 'BANK_TRANSFER',
    notes: '',
  });
  const [showDepModal, setShowDepModal] = useState(false);
  const [depMonths, setDepMonths] = useState('1');
  const [depDate, setDepDate] = useState(new Date().toISOString().slice(0, 10));
  const [disposingAsset, setDisposingAsset] = useState<FixedAsset | null>(null);
  const [disposalValue, setDisposalValue] = useState('0');
  const [disposalMethod, setDisposalMethod] = useState('BANK_TRANSFER');

  // Budgets state
  const [selectedFyId, setSelectedFyId] = useState<number | undefined>(
    fiscalYears.find((f) => f.isCurrent)?.id ?? fiscalYears[0]?.id,
  );
  const [budgets, setBudgets] = useState<BudgetVsActualRow[]>([]);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetForm, setBudgetForm] = useState({
    accountId: '',
    departmentCode: 'ALL',
    budgetAmount: '',
    notes: '',
  });

  // Recurring Expenses state
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);
  const [showRecModal, setShowRecModal] = useState(false);
  const [recForm, setRecForm] = useState({
    templateName: '',
    vendorName: '',
    vendorPan: '',
    expenseAccountId: '',
    departmentCode: 'ADMIN',
    subtotal: '',
    vatApplicable: false,
    tdsRate: '0',
    frequency: 'MONTHLY',
    dayOfMonth: '1',
    nextRunDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (subTab === 'shifts') {
        setShifts(await accountingApi.listShifts());
      } else if (subTab === 'assets') {
        setAssetSummary(await accountingApi.listFixedAssets());
      } else if (subTab === 'budgets') {
        setBudgets(await accountingApi.listBudgets(selectedFyId));
      } else if (subTab === 'recurring') {
        setRecurring(await accountingApi.listRecurringExpenses());
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load treasury data');
    } finally {
      setLoading(false);
    }
  }, [subTab, selectedFyId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const denomTotal = useMemo(
    () =>
      NEPAL_DENOMS.reduce((sum, d) => {
        const qty = Number(denomCounts[d] || 0);
        return sum + (Number.isFinite(qty) && qty > 0 ? qty * d : 0);
      }, 0),
    [denomCounts],
  );

  const effectiveCountedCash = denomTotal > 0 ? denomTotal : Number(manualCounted || 0);

  const expenseAccounts = useMemo(
    () => accounts.filter((a) => a.active && a.accountType === 'EXPENSE'),
    [accounts],
  );
  const plAccounts = useMemo(
    () => accounts.filter((a) => a.active && (a.accountType === 'EXPENSE' || a.accountType === 'INCOME')),
    [accounts],
  );

  const handleOpenShift = async () => {
    try {
      await accountingApi.openShift({
        counterName: openCounter.trim() || 'Main Reception',
        openingFloat: Number(openFloat || 0),
        notes: openNotes.trim() || undefined,
      });
      toast.success('Cashier shift opened');
      setShowOpenShift(false);
      setOpenNotes('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to open shift');
    }
  };

  const handleCloseShift = async () => {
    if (!closingShift) return;
    try {
      const denomPayload = denomTotal > 0 ? JSON.stringify(denomCounts) : undefined;
      await accountingApi.closeShift(closingShift.id, {
        countedCash: effectiveCountedCash,
        denominationsJson: denomPayload,
        postVarianceJournal: postVarianceJv,
        notes: closeNotes.trim() || undefined,
      });
      toast.success(`Closed shift ${closingShift.shiftNumber}`);
      setClosingShift(null);
      setCloseNotes('');
      setManualCounted('');
      setDenomCounts({ 1000: '', 500: '', 100: '', 50: '', 20: '', 10: '', 5: '', 1: '' });
      await loadData();
      onAccountingChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to close shift');
    }
  };

  const handleVerifyShift = async (shift: CashierShift) => {
    try {
      await accountingApi.verifyShift(shift.id);
      toast.success(`Verified ${shift.shiftNumber}`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to verify shift');
    }
  };

  const handleCreateAsset = async () => {
    try {
      await accountingApi.createFixedAsset({
        name: assetForm.name.trim(),
        depreciationPool: assetForm.depreciationPool,
        depreciationRate: Number(assetForm.depreciationRate || 15),
        purchaseDate: assetForm.purchaseDate,
        purchaseCost: Number(assetForm.purchaseCost),
        salvageValue: Number(assetForm.salvageValue || 0),
        departmentCode: assetForm.departmentCode,
        vendorName: assetForm.vendorName.trim() || undefined,
        serialNumber: assetForm.serialNumber.trim() || undefined,
        capitalizeToGl: assetForm.capitalizeToGl,
        paymentMethod: assetForm.paymentMethod,
        notes: assetForm.notes.trim() || undefined,
      });
      toast.success('Fixed asset registered');
      setShowAssetModal(false);
      setAssetForm((f) => ({ ...f, name: '', purchaseCost: '', vendorName: '', serialNumber: '', notes: '' }));
      await loadData();
      onAccountingChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to register fixed asset');
    }
  };

  const handleRunDepreciation = async () => {
    try {
      const res = await accountingApi.runDepreciation({
        asOfDate: depDate,
        months: Number(depMonths || 1),
      });
      toast.success(
        `Posted ${formatMoney(res.totalDepreciationPosted)} depreciation across ${res.assetsDepreciated} asset(s)`,
      );
      setShowDepModal(false);
      await loadData();
      onAccountingChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to run depreciation');
    }
  };

  const handleDisposeAsset = async () => {
    if (!disposingAsset) return;
    try {
      await accountingApi.disposeFixedAsset(disposingAsset.id, {
        disposalValue: Number(disposalValue || 0),
        paymentMethod: disposalMethod,
      });
      toast.success(`Disposed asset ${disposingAsset.assetCode}`);
      setDisposingAsset(null);
      await loadData();
      onAccountingChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to dispose asset');
    }
  };

  const handleSaveBudget = async () => {
    try {
      await accountingApi.saveBudget({
        fiscalYearId: selectedFyId,
        accountId: Number(budgetForm.accountId),
        departmentCode: budgetForm.departmentCode,
        budgetAmount: Number(budgetForm.budgetAmount),
        notes: budgetForm.notes.trim() || undefined,
      });
      toast.success('Budget saved');
      setShowBudgetModal(false);
      setBudgetForm({ accountId: '', departmentCode: 'ALL', budgetAmount: '', notes: '' });
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save budget');
    }
  };

  const handleCreateRecurring = async () => {
    try {
      await accountingApi.createRecurringExpense({
        templateName: recForm.templateName.trim(),
        vendorName: recForm.vendorName.trim(),
        vendorPan: recForm.vendorPan.trim() || undefined,
        expenseAccountId: Number(recForm.expenseAccountId),
        departmentCode: recForm.departmentCode,
        subtotal: Number(recForm.subtotal),
        vatApplicable: recForm.vatApplicable,
        tdsRate: Number(recForm.tdsRate || 0),
        frequency: recForm.frequency,
        dayOfMonth: Number(recForm.dayOfMonth || 1),
        nextRunDate: recForm.nextRunDate,
        notes: recForm.notes.trim() || undefined,
      });
      toast.success('Recurring bill template created');
      setShowRecModal(false);
      setRecForm((f) => ({ ...f, templateName: '', vendorName: '', vendorPan: '', subtotal: '', notes: '' }));
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to create recurring expense');
    }
  };

  const handleGenerateRecurring = async (r: RecurringExpense) => {
    try {
      const exp = await accountingApi.generateRecurringExpenseBill(r.id);
      toast.success(`Created AP bill ${exp.expenseNumber} for ${r.vendorName}`);
      await loadData();
      onAccountingChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to generate bill');
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab Pill Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1">
          {[
            { key: 'shifts' as const, label: 'Cashier Shifts (Z-Report)', icon: Coins },
            { key: 'assets' as const, label: 'Fixed Assets & Depreciation', icon: Building2 },
            { key: 'budgets' as const, label: 'Budgets vs Actuals', icon: Target },
            { key: 'recurring' as const, label: 'Recurring Bills', icon: CalendarClock },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSubTab(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-foreground text-surface shadow-sm'
                    : 'text-muted hover:text-foreground hover:bg-surface-muted/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
        <Button size="sm" variant="ghost" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {/* 1. CASHIER SHIFT HANDOVER & DAILY Z-REPORT */}
      {subTab === 'shifts' && (
        <Card>
          <CardHeader
            title="Cashier Shift Handover & Cash-Drawer Z-Report"
            description="Track opening float, live cash/bank/wallet receipts, physical Nepal currency denomination count, and over/short variance journals."
            action={
              canWrite && (
                <Button size="sm" onClick={() => setShowOpenShift(true)}>
                  <Plus className="h-3.5 w-3.5" /> Open Shift
                </Button>
              )
            }
          />
          <CardBody className="p-0">
            {shifts.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No cashier shifts recorded yet. Open a shift at the start of Reception or Pharmacy duty.
              </div>
            ) : (
              <>
                <div className="hidden lg:block">
                  <table className="w-full table-fixed text-xs">
                    <thead className="border-b border-border bg-surface-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      <tr>
                        <th className="w-[15%] px-3 py-2.5 text-left">Shift & Counter</th>
                        <th className="w-[13%] px-3 py-2.5 text-left">Cashier</th>
                        <th className="w-[12%] px-3 py-2.5 text-right">Float</th>
                        <th className="w-[14%] px-3 py-2.5 text-right">Expected Cash</th>
                        <th className="w-[14%] px-3 py-2.5 text-right">Bank / Wallet</th>
                        <th className="w-[12%] px-3 py-2.5 text-right">Counted / Var</th>
                        <th className="w-[10%] px-3 py-2.5 text-center">Status</th>
                        <th className="w-[10%] px-3 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {shifts.map((s) => (
                        <tr key={s.id} className="hover:bg-surface-muted/30">
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-semibold text-foreground">{s.shiftNumber}</div>
                            <div className="truncate text-[11px] text-muted">{s.counterName}</div>
                          </td>
                          <td className="px-3 py-2.5 truncate">
                            <div className="font-medium text-foreground truncate">{s.cashierName}</div>
                            <div className="text-[10px] text-muted">{new Date(s.openedAt).toLocaleString()}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatMoney(s.openingFloat)}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {formatMoney(s.expectedCash)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">
                            {formatMoney(s.expectedBank + s.expectedWallet)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {s.countedCash != null ? (
                              <div>
                                <div className="font-semibold text-foreground">{formatMoney(s.countedCash)}</div>
                                <div
                                  className={`text-[10px] font-semibold ${
                                    s.varianceAmount === 0
                                      ? 'text-emerald-600'
                                      : s.varianceAmount < 0
                                        ? 'text-rose-600'
                                        : 'text-amber-600'
                                  }`}
                                >
                                  {s.varianceAmount === 0
                                    ? 'Balanced'
                                    : `${s.varianceAmount > 0 ? '+' : ''}${formatMoney(s.varianceAmount)}`}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted">Live</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <Badge
                              tone={
                                s.status === 'VERIFIED' ? 'success' : s.status === 'CLOSED' ? 'info' : 'warning'
                              }
                            >
                              {s.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {s.status === 'OPEN' && canWrite && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setClosingShift(s);
                                  setManualCounted(String(s.expectedCash));
                                }}
                              >
                                Close Z
                              </Button>
                            )}
                            {s.status === 'CLOSED' && canPost && (
                              <Button size="sm" variant="secondary" onClick={() => void handleVerifyShift(s)}>
                                <ShieldCheck className="h-3.5 w-3.5" /> Verify
                              </Button>
                            )}
                            {s.status === 'VERIFIED' && (
                              <span className="text-[10px] text-muted">{s.verifiedBy}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="divide-y divide-border lg:hidden">
                  {shifts.map((s) => (
                    <div key={s.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-bold">{s.shiftNumber}</div>
                          <div className="text-xs text-muted">
                            {s.counterName} · {s.cashierName}
                          </div>
                        </div>
                        <Badge tone={s.status === 'VERIFIED' ? 'success' : s.status === 'CLOSED' ? 'info' : 'warning'}>
                          {s.status}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-muted/40 p-2 text-[11px]">
                        <div>
                          <div className="text-muted">Float</div>
                          <div className="font-mono font-semibold">{formatMoney(s.openingFloat)}</div>
                        </div>
                        <div>
                          <div className="text-muted">Exp Cash</div>
                          <div className="font-mono font-semibold">{formatMoney(s.expectedCash)}</div>
                        </div>
                        <div>
                          <div className="text-muted">Variance</div>
                          <div className="font-mono font-semibold">
                            {s.countedCash != null ? formatMoney(s.varianceAmount) : 'Live'}
                          </div>
                        </div>
                      </div>
                      {s.status === 'OPEN' && canWrite && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full justify-center"
                          onClick={() => {
                            setClosingShift(s);
                            setManualCounted(String(s.expectedCash));
                          }}
                        >
                          Close Shift & Count Drawer
                        </Button>
                      )}
                      {s.status === 'CLOSED' && canPost && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full justify-center"
                          onClick={() => void handleVerifyShift(s)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Supervisor Verify
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>
      )}

      {/* 2. FIXED ASSETS & NEPAL POOL DEPRECIATION */}
      {subTab === 'assets' && (
        <div className="space-y-4">
          {assetSummary && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <div className="text-[11px] font-medium text-muted">Gross Asset Cost</div>
                <div className="mt-1 font-mono text-lg font-bold tabular-nums">
                  {formatMoney(assetSummary.totalPurchaseCost)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <div className="text-[11px] font-medium text-muted">Accumulated Depreciation</div>
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-600">
                  {formatMoney(assetSummary.totalAccumulatedDepreciation)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <div className="text-[11px] font-medium text-muted">Net Book Value (WDV)</div>
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-600">
                  {formatMoney(assetSummary.totalNetBookValue)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <div className="text-[11px] font-medium text-muted">Active Depreciable Assets</div>
                <div className="mt-1 font-mono text-lg font-bold tabular-nums">{assetSummary.activeCount}</div>
              </div>
            </div>
          )}

          <Card>
            <CardHeader
              title="Fixed Asset Register (Nepal Income Tax Act Pools A–D)"
              description="Diminishing balance pool depreciation auto-posting DR 5080 Depreciation Expense / CR 1510 Accumulated Depreciation."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {canPost && (
                    <Button size="sm" variant="secondary" onClick={() => setShowDepModal(true)}>
                      <TrendingDown className="h-3.5 w-3.5" /> Run Depreciation
                    </Button>
                  )}
                  {canWrite && (
                    <Button size="sm" onClick={() => setShowAssetModal(true)}>
                      <Plus className="h-3.5 w-3.5" /> Register Asset
                    </Button>
                  )}
                </div>
              }
            />
            <CardBody className="p-0">
              {!assetSummary || assetSummary.assets.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted">
                  No fixed assets registered yet. Register lab analyzers, X-Ray/USG machines, dental chairs, or IT equipment.
                </div>
              ) : (
                <div className="hidden lg:block">
                  <table className="w-full table-fixed text-xs">
                    <thead className="border-b border-border bg-surface-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      <tr>
                        <th className="w-[22%] px-3 py-2.5 text-left">Asset & Code</th>
                        <th className="w-[12%] px-3 py-2.5 text-left">Pool / Rate</th>
                        <th className="w-[10%] px-3 py-2.5 text-left">Dept / Date</th>
                        <th className="w-[14%] px-3 py-2.5 text-right">Gross Cost</th>
                        <th className="w-[14%] px-3 py-2.5 text-right">Accum Dep</th>
                        <th className="w-[14%] px-3 py-2.5 text-right">Net Book Value</th>
                        <th className="w-[7%] px-3 py-2.5 text-center">Status</th>
                        <th className="w-[7%] px-3 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {assetSummary.assets.map((a) => (
                        <tr key={a.id} className="hover:bg-surface-muted/30">
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-foreground truncate">{a.name}</div>
                            <div className="font-mono text-[10px] text-muted truncate">
                              {a.assetCode}
                              {a.serialNumber ? ` · SN: ${a.serialNumber}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-semibold">{a.depreciationPool.replace('_', ' ')}</div>
                            <div className="text-[10px] text-muted">{a.depreciationRate}% p.a.</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold">{a.departmentCode}</div>
                            <div className="text-[10px] text-muted">{a.purchaseDate}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatMoney(a.purchaseCost)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-600">
                            {formatMoney(a.accumulatedDepreciation)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {formatMoney(a.netBookValue)}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <Badge tone={a.status === 'ACTIVE' ? 'success' : a.status === 'DISPOSED' ? 'neutral' : 'info'}>
                              {a.status === 'FULLY_DEPRECIATED' ? 'FULL' : a.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {a.status !== 'DISPOSED' && canPost && (
                              <button
                                type="button"
                                className="text-[11px] font-semibold text-rose-600 hover:underline"
                                onClick={() => {
                                  setDisposingAsset(a);
                                  setDisposalValue(String(a.netBookValue));
                                }}
                              >
                                Dispose
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {assetSummary && assetSummary.assets.length > 0 && (
                <div className="divide-y divide-border lg:hidden">
                  {assetSummary.assets.map((a) => (
                    <div key={a.id} className="p-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold">{a.name}</div>
                          <div className="font-mono text-[10px] text-muted">
                            {a.assetCode} · {a.depreciationPool.replace('_', ' ')} ({a.depreciationRate}%) · {a.departmentCode}
                          </div>
                        </div>
                        <Badge tone={a.status === 'ACTIVE' ? 'success' : 'neutral'}>{a.status}</Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <span className="text-muted">Cost: </span>
                          <span className="font-mono font-semibold">{formatMoney(a.purchaseCost)}</span>
                        </div>
                        <div>
                          <span className="text-muted">Dep: </span>
                          <span className="font-mono font-semibold text-amber-600">
                            {formatMoney(a.accumulatedDepreciation)}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">WDV: </span>
                          <span className="font-mono font-semibold">{formatMoney(a.netBookValue)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* 3. BUDGETS VS ACTUALS */}
      {subTab === 'budgets' && (
        <Card>
          <CardHeader
            title="Department & Account Budgets vs Actuals"
            description="Real-time variance tracking directly against posted General Ledger activity."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedFyId ? String(selectedFyId) : ''}
                  onChange={(e) => setSelectedFyId(Number(e.target.value) || undefined)}
                  className="h-8 w-40 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
                >
                  {fiscalYears.map((fy) => (
                    <option key={fy.id} value={fy.id}>
                      {fy.code} {fy.isCurrent ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
                {canWrite && (
                  <Button size="sm" onClick={() => setShowBudgetModal(true)}>
                    <Plus className="h-3.5 w-3.5" /> Add Budget
                  </Button>
                )}
              </div>
            }
          />
          <CardBody className="p-0">
            {budgets.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No budgets defined for this fiscal year yet. Add account or department budgets to track spending variance.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {budgets.map((b) => {
                  const pct = Math.min(100, Math.max(0, b.utilizationPct));
                  const barTone =
                    b.status === 'OVER_BUDGET'
                      ? 'bg-rose-500'
                      : b.status === 'WARNING'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';
                  return (
                    <div key={b.id} className="p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-foreground">
                            <span className="font-mono text-muted mr-1.5">{b.accountCode}</span>
                            {b.accountName}
                            <span className="ml-2 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                              {b.departmentCode}
                            </span>
                          </div>
                          {b.notes && <div className="text-[11px] text-muted">{b.notes}</div>}
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <div className="text-right font-mono tabular-nums">
                            <span className="font-bold">{formatMoney(b.actualAmount)}</span>
                            <span className="text-muted"> / {formatMoney(b.budgetAmount)}</span>
                          </div>
                          <Badge
                            tone={
                              b.status === 'OVER_BUDGET' ? 'danger' : b.status === 'WARNING' ? 'warning' : 'success'
                            }
                          >
                            {b.utilizationPct.toFixed(1)}%
                          </Badge>
                          {canAdmin && (
                            <button
                              type="button"
                              className="text-muted hover:text-rose-600"
                              onClick={async () => {
                                await accountingApi.deleteBudget(b.id);
                                toast.success('Budget removed');
                                void loadData();
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div className={`h-full rounded-full transition-all ${barTone}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* 4. RECURRING MONTHLY BILLS */}
      {subTab === 'recurring' && (
        <Card>
          <CardHeader
            title="Recurring Bills & Fixed Commitments"
            description="Schedule Rent, Electricity, Internet, and Analyzer AMC bills — generate AP vouchers in 1 click."
            action={
              canWrite && (
                <Button size="sm" onClick={() => setShowRecModal(true)}>
                  <Plus className="h-3.5 w-3.5" /> New Template
                </Button>
              )
            }
          />
          <CardBody className="p-0">
            {recurring.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No recurring bill templates yet. Add Hospital Rent, Internet, or Analyzer AMC to automate monthly AP entry.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recurring.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground">{r.templateName}</span>
                        <Badge tone={r.dueNow ? 'warning' : r.active ? 'success' : 'neutral'}>
                          {r.dueNow ? 'DUE NOW' : r.active ? r.frequency : 'PAUSED'}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {r.vendorName} · {r.expenseAccountLabel} · Next: <span className="font-mono">{r.nextRunDate}</span>
                        {r.lastRunDate ? ` · Last: ${r.lastRunDate}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right font-mono text-xs">
                        <div className="font-bold">{formatMoney(r.totalAmount)}</div>
                        {r.tdsAmount > 0 && (
                          <div className="text-[10px] text-muted">TDS: {formatMoney(r.tdsAmount)}</div>
                        )}
                      </div>
                      {canWrite && r.active && (
                        <Button size="sm" variant="secondary" onClick={() => void handleGenerateRecurring(r)}>
                          <Play className="h-3 w-3" /> Generate Bill
                        </Button>
                      )}
                      {canWrite && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await accountingApi.toggleRecurringExpense(r.id);
                            void loadData();
                          }}
                        >
                          {r.active ? 'Pause' : 'Resume'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* OPEN SHIFT MODAL */}
      <Modal open={showOpenShift} onClose={() => setShowOpenShift(false)} title="Open Cashier Shift">
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-muted">Counter / Desk Name</label>
            <Input value={openCounter} onChange={(e) => setOpenCounter(e.target.value)} placeholder="Main Reception" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Opening Cash Float (NPR)</label>
            <Input type="number" min="0" value={openFloat} onChange={(e) => setOpenFloat(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Notes (Optional)</label>
            <Input value={openNotes} onChange={(e) => setOpenNotes(e.target.value)} placeholder="Morning shift drawer" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowOpenShift(false)}>Cancel</Button>
            <Button onClick={() => void handleOpenShift()}>Open Shift</Button>
          </div>
        </div>
      </Modal>

      {/* CLOSE SHIFT (Z-REPORT + NEPAL DENOMINATION COUNTER) MODAL */}
      <Modal
        open={Boolean(closingShift)}
        onClose={() => setClosingShift(null)}
        title={`Close Shift Z-Report · ${closingShift?.shiftNumber ?? ''}`}
      >
        {closingShift && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface-muted/40 p-3 text-xs">
              <div>
                <div className="text-muted">Expected Cash</div>
                <div className="font-mono font-bold text-foreground">{formatMoney(closingShift.expectedCash)}</div>
              </div>
              <div>
                <div className="text-muted">Bank Receipts</div>
                <div className="font-mono font-semibold">{formatMoney(closingShift.expectedBank)}</div>
              </div>
              <div>
                <div className="text-muted">Wallet / QR</div>
                <div className="font-mono font-semibold">{formatMoney(closingShift.expectedWallet)}</div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                <Calculator className="h-3.5 w-3.5" /> Nepal Currency Denomination Count (Optional)
              </div>
              <div className="grid grid-cols-4 gap-2">
                {NEPAL_DENOMS.map((d) => (
                  <div key={d} className="rounded-lg border border-border p-1.5">
                    <div className="text-[10px] font-mono font-bold text-muted">Rs. {d}</div>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={denomCounts[d]}
                      onChange={(e) => setDenomCounts((prev) => ({ ...prev, [d]: e.target.value }))}
                      className="mt-0.5 w-full bg-transparent font-mono text-xs font-semibold outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted">
                Physical Counted Cash (NPR) {denomTotal > 0 ? '— Auto-summed from denominations' : ''}
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={denomTotal > 0 ? String(denomTotal) : manualCounted}
                onChange={(e) => {
                  setDenomCounts({ 1000: '', 500: '', 100: '', 50: '', 20: '', 10: '', 5: '', 1: '' });
                  setManualCounted(e.target.value);
                }}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted/30 px-3 py-2 text-xs">
              <span className="font-semibold text-muted">Cash Over / Short Variance</span>
              <span
                className={`font-mono font-bold ${
                  effectiveCountedCash - closingShift.expectedCash === 0
                    ? 'text-emerald-600'
                    : effectiveCountedCash - closingShift.expectedCash < 0
                      ? 'text-rose-600'
                      : 'text-amber-600'
                }`}
              >
                {formatMoney(effectiveCountedCash - closingShift.expectedCash)}
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={postVarianceJv}
                onChange={(e) => setPostVarianceJv(e.target.checked)}
              />
              Auto-post Cash Over/Short variance voucher (GL 5075) if variance ≠ 0
            </label>

            <div>
              <label className="text-xs font-semibold text-muted">Handover Notes</label>
              <Input value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} placeholder="Sealed cash handed over" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setClosingShift(null)}>Cancel</Button>
              <Button onClick={() => void handleCloseShift()}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Close Shift
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* REGISTER FIXED ASSET MODAL */}
      <Modal open={showAssetModal} onClose={() => setShowAssetModal(false)} title="Register Fixed Asset">
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-muted">Asset Name</label>
            <Input
              value={assetForm.name}
              onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
              placeholder="Mindray Hematology Analyzer / Dental Chair"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Nepal Income Tax Act Depreciation Pool</label>
            <select
              value={assetForm.depreciationPool}
              onChange={(e) => {
                const found = POOL_OPTIONS.find((p) => p.value === e.target.value);
                setAssetForm({
                  ...assetForm,
                  depreciationPool: e.target.value,
                  depreciationRate: found ? found.rate : assetForm.depreciationRate,
                });
              }}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
            >
              {POOL_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Rate (%)</label>
              <Input
                type="number"
                value={assetForm.depreciationRate}
                onChange={(e) => setAssetForm({ ...assetForm, depreciationRate: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Purchase Cost</label>
              <Input
                type="number"
                value={assetForm.purchaseCost}
                onChange={(e) => setAssetForm({ ...assetForm, purchaseCost: e.target.value })}
                placeholder="450000"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Salvage Value</label>
              <Input
                type="number"
                value={assetForm.salvageValue}
                onChange={(e) => setAssetForm({ ...assetForm, salvageValue: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Purchase Date</label>
              <Input
                type="date"
                value={assetForm.purchaseDate}
                onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Department</label>
              <select
                value={assetForm.departmentCode}
                onChange={(e) => setAssetForm({ ...assetForm, departmentCode: e.target.value })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                {DEPT_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Vendor (Optional)</label>
              <Input
                value={assetForm.vendorName}
                onChange={(e) => setAssetForm({ ...assetForm, vendorName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Serial # (Optional)</label>
              <Input
                value={assetForm.serialNumber}
                onChange={(e) => setAssetForm({ ...assetForm, serialNumber: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={assetForm.capitalizeToGl}
              onChange={(e) => setAssetForm({ ...assetForm, capitalizeToGl: e.target.checked })}
            />
            Post capitalization voucher (DR 1500 Fixed Assets / CR Bank-Cash-AP)
          </label>
          {assetForm.capitalizeToGl && (
            <select
              value={assetForm.paymentMethod}
              onChange={(e) => setAssetForm({ ...assetForm, paymentMethod: e.target.value })}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
            >
              <option value="BANK_TRANSFER">Paid via Bank (1020)</option>
              <option value="CASH">Paid via Cash (1010)</option>
              <option value="AP">On Supplier Credit (2010 AP)</option>
            </select>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowAssetModal(false)}>Cancel</Button>
            <Button onClick={() => void handleCreateAsset()} disabled={!assetForm.name.trim() || !assetForm.purchaseCost}>
              Register Asset
            </Button>
          </div>
        </div>
      </Modal>

      {/* RUN DEPRECIATION MODAL */}
      <Modal open={showDepModal} onClose={() => setShowDepModal(false)} title="Run Pool Depreciation">
        <div className="space-y-3">
          <p className="text-xs text-muted">
            Calculates Nepal Income Tax Act diminishing balance depreciation across all active assets and posts one
            consolidated department-wise voucher (DR 5080 / CR 1510).
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">As of Date</label>
              <Input type="date" value={depDate} onChange={(e) => setDepDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Period (Months)</label>
              <select
                value={depMonths}
                onChange={(e) => setDepMonths(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="1">1 Month (Monthly)</option>
                <option value="3">3 Months (Quarterly)</option>
                <option value="6">6 Months (Half-Yearly)</option>
                <option value="12">12 Months (Full Fiscal Year)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowDepModal(false)}>Cancel</Button>
            <Button onClick={() => void handleRunDepreciation()}>Post Depreciation JV</Button>
          </div>
        </div>
      </Modal>

      {/* DISPOSE ASSET MODAL */}
      <Modal
        open={Boolean(disposingAsset)}
        onClose={() => setDisposingAsset(null)}
        title={`Dispose Asset · ${disposingAsset?.assetCode ?? ''}`}
      >
        {disposingAsset && (
          <div className="space-y-3">
            <div className="text-xs text-muted">
              Current Net Book Value: <span className="font-mono font-bold text-foreground">{formatMoney(disposingAsset.netBookValue)}</span>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Sale / Salvage Proceeds (NPR)</label>
              <Input type="number" min="0" value={disposalValue} onChange={(e) => setDisposalValue(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Proceeds Received In</label>
              <select
                value={disposalMethod}
                onChange={(e) => setDisposalMethod(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="BANK_TRANSFER">Bank Account (1020)</option>
                <option value="CASH">Cash in Hand (1010)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setDisposingAsset(null)}>Cancel</Button>
              <Button onClick={() => void handleDisposeAsset()}>Confirm Disposal & Post JV</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ADD BUDGET MODAL */}
      <Modal open={showBudgetModal} onClose={() => setShowBudgetModal(false)} title="Add Account / Department Budget">
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-muted">Account</label>
            <select
              value={budgetForm.accountId}
              onChange={(e) => setBudgetForm({ ...budgetForm, accountId: e.target.value })}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
            >
              <option value="">Select Income / Expense Account…</option>
              {plAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.name} ({a.accountType})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Department</label>
              <select
                value={budgetForm.departmentCode}
                onChange={(e) => setBudgetForm({ ...budgetForm, departmentCode: e.target.value })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="ALL">All Departments (Hospital-wide)</option>
                {DEPT_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">FY Budget Amount (NPR)</label>
              <Input
                type="number"
                value={budgetForm.budgetAmount}
                onChange={(e) => setBudgetForm({ ...budgetForm, budgetAmount: e.target.value })}
                placeholder="500000"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Notes (Optional)</label>
            <Input value={budgetForm.notes} onChange={(e) => setBudgetForm({ ...budgetForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowBudgetModal(false)}>Cancel</Button>
            <Button onClick={() => void handleSaveBudget()} disabled={!budgetForm.accountId || !budgetForm.budgetAmount}>
              Save Budget
            </Button>
          </div>
        </div>
      </Modal>

      {/* NEW RECURRING EXPENSE MODAL */}
      <Modal open={showRecModal} onClose={() => setShowRecModal(false)} title="New Recurring Monthly Bill">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Template Name</label>
              <Input
                value={recForm.templateName}
                onChange={(e) => setRecForm({ ...recForm, templateName: e.target.value })}
                placeholder="Hospital Building Rent"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Vendor / Landlord</label>
              <Input
                value={recForm.vendorName}
                onChange={(e) => setRecForm({ ...recForm, vendorName: e.target.value })}
                placeholder="ABC Properties Pvt. Ltd."
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Expense Account</label>
              <select
                value={recForm.expenseAccountId}
                onChange={(e) => setRecForm({ ...recForm, expenseAccountId: e.target.value })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="">Select Expense Account…</option>
                {expenseAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Frequency</label>
              <select
                value={recForm.frequency}
                onChange={(e) => setRecForm({ ...recForm, frequency: e.target.value })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Subtotal (NPR)</label>
              <Input
                type="number"
                value={recForm.subtotal}
                onChange={(e) => setRecForm({ ...recForm, subtotal: e.target.value })}
                placeholder="85000"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">TDS Rate (%)</label>
              <Input
                type="number"
                value={recForm.tdsRate}
                onChange={(e) => setRecForm({ ...recForm, tdsRate: e.target.value })}
                placeholder="10"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Next Run Date</label>
              <Input
                type="date"
                value={recForm.nextRunDate}
                onChange={(e) => setRecForm({ ...recForm, nextRunDate: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={recForm.vatApplicable}
              onChange={(e) => setRecForm({ ...recForm, vatApplicable: e.target.checked })}
            />
            13% VAT Applicable (Recoverable Input Tax Credit)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowRecModal(false)}>Cancel</Button>
            <Button
              onClick={() => void handleCreateRecurring()}
              disabled={!recForm.templateName.trim() || !recForm.vendorName.trim() || !recForm.expenseAccountId || !recForm.subtotal}
            >
              <Wallet className="h-3.5 w-3.5" /> Save Template
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
