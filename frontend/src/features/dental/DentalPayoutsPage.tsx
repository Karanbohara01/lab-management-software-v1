import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  FlaskConical,
  Printer,
  Save,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print/PrintLetterhead';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import type { DentalPayoutSettlement, DoctorPayoutRow } from './types';

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function DentalPayoutsPage() {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.DENTAL_BILLING) || hasPermission(PERMISSIONS.DENTAL_WRITE);

  usePageTitle(t('Dental Specialist Payouts'));

  const today = useMemo(() => new Date(), []);
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date(today);
    d.setDate(d.getDate() - 29);
    return isoDate(d);
  });
  const [toDate, setToDate] = useState(() => isoDate(today));

  const { data, loading, error, refetch } = useQuery(
    () => dentalApi.payouts.summary({ from: fromDate, to: toDate }),
    [fromDate, toDate],
  );

  // Rule editor modal
  const [editingRule, setEditingRule] = useState<DoctorPayoutRow | null>(null);
  const [sharePctInput, setSharePctInput] = useState('40');
  const [deductLabInput, setDeductLabInput] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  // Settlement modal
  const [settlingRow, setSettlingRow] = useState<DoctorPayoutRow | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState('BANK_TRANSFER');
  const [settleRef, setSettleRef] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [settling, setSettling] = useState(false);

  // Printable statement
  const [printRow, setPrintRow] = useState<DoctorPayoutRow | null>(null);
  const [printSettlement, setPrintSettlement] = useState<DentalPayoutSettlement | null>(null);

  const applyPreset = (days: number | 'month') => {
    const end = new Date();
    const start = new Date();
    if (days === 'month') {
      start.setDate(1);
    } else {
      start.setDate(end.getDate() - (days - 1));
    }
    setFromDate(isoDate(start));
    setToDate(isoDate(end));
  };

  const openRuleEditor = (row: DoctorPayoutRow) => {
    setEditingRule(row);
    setSharePctInput(String(row.sharePercent));
    setDeductLabInput(row.deductLabCost);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    const pct = Number(sharePctInput);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      toast.error(t('Share percentage must be between 0 and 100'));
      return;
    }
    setSavingRule(true);
    try {
      await dentalApi.payouts.saveRule({
        doctorName: editingRule.doctorName,
        specialization: editingRule.specialization,
        sharePercent: pct,
        deductLabCost: deductLabInput,
      });
      toast.success(t('Updated specialist payout split'));
      setEditingRule(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save split rule'));
    } finally {
      setSavingRule(false);
    }
  };

  const openSettleModal = (row: DoctorPayoutRow) => {
    setSettlingRow(row);
    setSettleAmount(String(row.balancePayable > 0 ? row.balancePayable : row.specialistPayable));
    setSettleMethod('BANK_TRANSFER');
    setSettleRef('');
    setSettleNotes('');
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingRow || !data) return;
    const amt = Number(settleAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error(t('Enter a valid settlement amount'));
      return;
    }
    setSettling(true);
    try {
      await dentalApi.payouts.settle({
        doctorName: settlingRow.doctorName,
        periodFrom: data.periodFrom,
        periodTo: data.periodTo,
        sessionsCount: settlingRow.sessionsCount,
        grossRevenue: settlingRow.grossRevenue,
        labCostDeducted: settlingRow.labCostDeducted,
        netRevenue: settlingRow.netRevenue,
        sharePercent: settlingRow.sharePercent,
        payableAmount: amt,
        paymentMethod: settleMethod,
        referenceNumber: settleRef.trim() || undefined,
        notes: settleNotes.trim() || undefined,
      });
      toast.success(t('Specialist payout settled & recorded'));
      setSettlingRow(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to settle payout'));
    } finally {
      setSettling(false);
    }
  };

  const triggerPrintDoctor = (row: DoctorPayoutRow) => {
    setPrintSettlement(null);
    setPrintRow(row);
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrintRow(null), 300);
    }, 100);
  };

  const triggerPrintSettlement = (st: DentalPayoutSettlement) => {
    setPrintRow(null);
    setPrintSettlement(st);
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrintSettlement(null), 300);
    }, 100);
  };

  const maxGross = Math.max(1, ...(data?.doctors ?? []).map((d) => Number(d.grossRevenue) || 0));

  return (
    <div className="space-y-4">
      <DentalHeader
        title={t('Visiting Specialist Payouts')}
        description={t('Automated dental specialist commission calculation net of external prosthetics lab costs')}
      />

      {/* Period Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('month')}
            className="rounded-lg border border-border bg-surface-subtle px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 cursor-pointer"
          >
            {t('This Month')}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(30)}
            className="rounded-lg border border-border bg-surface-subtle px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 cursor-pointer"
          >
            {t('Last 30 Days')}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(90)}
            className="rounded-lg border border-border bg-surface-subtle px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 cursor-pointer"
          >
            {t('Last 90 Days')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-muted-foreground">
            <span>{t('From')}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 rounded-lg border border-input bg-surface px-2 text-xs text-foreground"
            />
          </label>
          <label className="flex items-center gap-1.5 text-muted-foreground">
            <span>{t('To')}</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 rounded-lg border border-input bg-surface px-2 text-xs text-foreground"
            />
          </label>
        </div>
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !data ? null : (
        <>
          {/* 4 Enterprise KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t('Gross Dental Procedures')}</span>
                <TrendingUp className="h-4 w-4 text-primary" />
              </div>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-foreground">
                {formatMoney(data.totalGrossRevenue)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {data.periodFrom} → {data.periodTo}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t('External Lab Cost Deducted')}</span>
                <FlaskConical className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                − {formatMoney(data.totalLabCost)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {t('Crowns, bridges, implants & aligners')}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t('Total Specialist Payout')}</span>
                <Wallet className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400">
                {formatMoney(data.totalSpecialistPayable)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {data.doctors.length} {t('active specialist(s)')}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t('Hospital Net Retained')}</span>
                <Building2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatMoney(data.totalClinicRetained)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {t('Net margin after lab & specialist split')}
              </p>
            </div>
          </div>

          {/* Revenue Split Breakdown Chart */}
          {data.doctors.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">{t('Specialist Revenue Split Chart')}</h2>
                  <p className="text-[11px] text-muted-foreground">
                    {t('Visual breakdown of Specialist Payout vs External Lab Deduction vs Clinic Net Share')}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> {t('Specialist')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> {t('Lab Cost')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> {t('Hospital Net')}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {data.doctors.map((d) => {
                  const g = Math.max(1, Number(d.grossRevenue));
                  const barScale = Math.max(12, Math.round((Number(d.grossRevenue) / maxGross) * 100));
                  const specW = Math.round((Number(d.specialistPayable) / g) * 100);
                  const labW = Math.round((Number(d.labCostDeducted) / g) * 100);
                  const clinicW = Math.max(0, 100 - specW - labW);
                  return (
                    <div key={d.doctorName} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-foreground truncate">{d.doctorName}</span>
                          <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                            {d.sharePercent}% {d.deductLabCost ? 'net of lab' : 'gross'}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                          {formatMoney(d.grossRevenue)}
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-surface-subtle overflow-hidden">
                        <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${barScale}%` }}>
                          <div className="bg-sky-500 transition-all" style={{ width: `${specW}%` }} title={`Specialist: ${formatMoney(d.specialistPayable)}`} />
                          <div className="bg-amber-500 transition-all" style={{ width: `${labW}%` }} title={`Lab Cost: ${formatMoney(d.labCostDeducted)}`} />
                          <div className="bg-emerald-500 transition-all" style={{ width: `${clinicW}%` }} title={`Clinic Retained: ${formatMoney(d.clinicRetained)}`} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Specialist Settlement Table */}
          <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden">
            <div className="border-b border-border px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">{t('Specialist Commission & Lab Deduction Ledger')}</h2>
              <span className="text-[11px] text-muted-foreground">{t('Formula: (Gross − Lab Cost) × Split %')}</span>
            </div>

            {data.doctors.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={t('No specialist procedures in this period')}
                  message={t('Expand the date range or record dental treatments to calculate specialist payouts.')}
                />
              </div>
            ) : (
              <>
                {/* Mobile / Tablet / Compact-Laptop Specialist Cards */}
                <div className="divide-y divide-border xl:hidden">
                  {data.doctors.map((row) => (
                    <div key={row.doctorName} className="space-y-3 p-4 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground truncate">{row.doctorName}</p>
                          <p className="text-[11px] text-muted-foreground">{row.specialization} · {row.sessionsCount} Tx / {row.labCasesCount} Labs</p>
                        </div>
                        <span className="shrink-0 rounded-full border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-semibold">
                          {row.sharePercent}% {row.deductLabCost ? 'net' : 'gross'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-border bg-surface-subtle p-2.5 font-mono tabular-nums">
                        <div>
                          <span className="block font-sans text-[10px] text-muted-foreground">{t('Gross Rev')}</span>
                          <strong className="text-foreground">{formatMoney(row.grossRevenue)}</strong>
                        </div>
                        <div>
                          <span className="block font-sans text-[10px] text-muted-foreground">{t('Lab Deduct')}</span>
                          <strong className="text-amber-600 dark:text-amber-400">
                            {row.labCostDeducted > 0 ? `− ${formatMoney(row.labCostDeducted)}` : '—'}
                          </strong>
                        </div>
                        <div>
                          <span className="block font-sans text-[10px] text-muted-foreground">{t('Specialist Due')}</span>
                          <strong className="text-sky-600 dark:text-sky-400">{formatMoney(row.specialistPayable)}</strong>
                        </div>
                        <div>
                          <span className="block font-sans text-[10px] text-muted-foreground">{t('Hospital Net')}</span>
                          <strong className="text-emerald-600 dark:text-emerald-400">{formatMoney(row.clinicRetained)}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {canManage && (
                          <Button size="sm" variant="secondary" onClick={() => openRuleEditor(row)}>
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            {t('Split')}
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => triggerPrintDoctor(row)}>
                          <Printer className="h-3.5 w-3.5" />
                          {t('Statement')}
                        </Button>
                        {canManage && (
                          <Button
                            size="sm"
                            variant={row.balancePayable > 0 ? 'primary' : 'secondary'}
                            onClick={() => openSettleModal(row)}
                          >
                            <Wallet className="h-3.5 w-3.5" />
                            {row.balancePayable > 0 ? t('Settle Payout') : t('Settled')}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Wide Desktop Table */}
                <div className="hidden overflow-x-auto xl:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">{t('Dental Specialist')}</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">{t('Tx / Labs')}</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">{t('Gross Rev')}</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">{t('Lab Deduct')}</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">{t('Net Base')}</th>
                        <th className="px-3 py-2.5 text-center whitespace-nowrap">{t('Split %')}</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">{t('Specialist Due')}</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">{t('Clinic Net')}</th>
                        <th className="px-4 py-2.5 text-right whitespace-nowrap">{t('Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.doctors.map((row) => (
                        <tr key={row.doctorName} className="hover:bg-surface-subtle/50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-semibold text-foreground">{row.doctorName}</p>
                            <p className="text-[11px] text-muted-foreground">{row.specialization}</p>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-muted-foreground">
                            {row.sessionsCount} / {row.labCasesCount}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap font-medium text-foreground">
                            {formatMoney(row.grossRevenue)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-amber-600 dark:text-amber-400">
                            {row.labCostDeducted > 0 ? `− ${formatMoney(row.labCostDeducted)}` : '—'}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-foreground">
                            {formatMoney(row.netRevenue)}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-semibold">
                              {row.sharePercent}%
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <p className="font-bold text-sky-600 dark:text-sky-400">{formatMoney(row.specialistPayable)}</p>
                            {row.alreadySettled > 0 && (
                              <p className="text-[10px] text-emerald-600">
                                {t('Paid')}: {formatMoney(row.alreadySettled)}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatMoney(row.clinicRetained)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {canManage && (
                                <Button size="sm" variant="ghost" onClick={() => openRuleEditor(row)} title={t('Edit split rule')}>
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" onClick={() => triggerPrintDoctor(row)} title={t('Print Statement')}>
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                              {canManage && (
                                <Button
                                  size="sm"
                                  variant={row.balancePayable > 0 ? 'primary' : 'secondary'}
                                  onClick={() => openSettleModal(row)}
                                >
                                  <Wallet className="h-3.5 w-3.5" />
                                  {row.balancePayable > 0 ? t('Settle') : t('Settled')}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Settlement History */}
          {data.recentSettlements.length > 0 && (
            <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden">
              <div className="border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-foreground">{t('Recent Specialist Payout Vouchers')}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">{t('Voucher #')}</th>
                      <th className="px-3 py-2.5">{t('Specialist')}</th>
                      <th className="px-3 py-2.5">{t('Period')}</th>
                      <th className="px-3 py-2.5">{t('Mode / Ref')}</th>
                      <th className="px-3 py-2.5 text-right">{t('Amount Paid')}</th>
                      <th className="px-4 py-2.5 text-right">{t('Voucher')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.recentSettlements.map((st) => (
                      <tr key={st.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-foreground">{st.settlementNumber}</td>
                        <td className="px-3 py-2.5 font-medium text-foreground">{st.doctorName}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">
                          {st.periodFrom} → {st.periodTo}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {st.paymentMethod}{st.referenceNumber ? ` · ${st.referenceNumber}` : ''}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatMoney(st.payableAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="ghost" onClick={() => triggerPrintSettlement(st)}>
                            <Printer className="h-3.5 w-3.5" />
                            {t('Print')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit Split Rule Modal */}
      <Modal
        open={Boolean(editingRule)}
        onClose={() => setEditingRule(null)}
        title={t('Configure Specialist Commission Split')}
        size="sm"
      >
        {editingRule && (
          <form onSubmit={handleSaveRule} className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-surface-subtle p-3">
              <p className="font-semibold text-foreground">{editingRule.doctorName}</p>
              <p className="text-[11px] text-muted-foreground">{editingRule.specialization}</p>
            </div>
            <Input
              label={t('Specialist Commission Share (%)')}
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={sharePctInput}
              onChange={(e) => setSharePctInput(e.target.value)}
              required
            />
            <label className="flex items-start gap-2 rounded-lg border border-border bg-surface-subtle p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={deductLabInput}
                onChange={(e) => setDeductLabInput(e.target.checked)}
                className="mt-0.5 rounded border-input"
              />
              <div>
                <span className="font-semibold text-foreground block">{t('Deduct External Dental Lab Cost First')}</span>
                <span className="text-[11px] text-muted-foreground">
                  {t('Standard Nepal dental practice: subtract crown/bridge/implant lab fees before multiplying by specialist share %.')}
                </span>
              </div>
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditingRule(null)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={savingRule}>
                <Save className="h-3.5 w-3.5" />
                {savingRule ? t('Saving...') : t('Save Rule')}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Settle Payout Modal */}
      <Modal
        open={Boolean(settlingRow)}
        onClose={() => setSettlingRow(null)}
        title={t('Record Specialist Payout Settlement')}
        size="md"
      >
        {settlingRow && (
          <form onSubmit={handleSettle} className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-surface-subtle p-3 space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-foreground">{settlingRow.doctorName}</span>
                <span className="font-mono text-muted-foreground">{settlingRow.sharePercent}% split</span>
              </div>
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Gross {formatMoney(settlingRow.grossRevenue)} − Lab {formatMoney(settlingRow.labCostDeducted)}</span>
                <span className="font-mono font-semibold text-foreground">Net Base: {formatMoney(settlingRow.netRevenue)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={t('Payout Amount (NPR)')}
                type="number"
                step="0.01"
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                required
              />
              <div>
                <label className="mb-1 block font-semibold text-foreground">{t('Payment Mode')}</label>
                <select
                  value={settleMethod}
                  onChange={(e) => setSettleMethod(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
                >
                  <option value="BANK_TRANSFER">Bank Transfer / ConnectIPS</option>
                  <option value="ESEWA">eSewa / Fonepay</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CASH">Cash</option>
                </select>
              </div>
            </div>

            <Input
              label={t('Bank / Cheque / Transaction Reference')}
              placeholder="e.g. IPS-9988221 / CHQ-00142"
              value={settleRef}
              onChange={(e) => setSettleRef(e.target.value)}
            />
            <Input
              label={t('Remarks (Optional)')}
              placeholder={t('e.g. December visiting specialist settlement')}
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" size="sm" onClick={() => setSettlingRow(null)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={settling}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {settling ? t('Settling...') : t('Confirm Payout')}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable A4 Specialist Payout Statement */}
      {(printRow || printSettlement) && (
        <PrintPortal>
          <div className="bg-white p-8 text-slate-900 space-y-5 text-xs">
            <PrintLetterhead
              documentTitle={printSettlement ? `SPECIALIST PAYOUT VOUCHER · ${printSettlement.settlementNumber}` : 'DENTAL SPECIALIST PAYOUT STATEMENT'}
            />
            <div className="grid grid-cols-2 gap-2 rounded border border-slate-300 p-3 text-[11px]">
              <div><span className="text-slate-500">Dental Specialist:</span> <strong>{printSettlement?.doctorName ?? printRow?.doctorName}</strong></div>
              <div><span className="text-slate-500">Period:</span> <strong className="font-mono">{printSettlement ? `${printSettlement.periodFrom} to ${printSettlement.periodTo}` : `${fromDate} to ${toDate}`}</strong></div>
              <div><span className="text-slate-500">Procedures Completed:</span> <strong className="font-mono">{printSettlement?.sessionsCount ?? printRow?.sessionsCount}</strong></div>
              <div><span className="text-slate-500">Commission Rate:</span> <strong className="font-mono">{printSettlement?.sharePercent ?? printRow?.sharePercent}%</strong></div>
            </div>

            <table className="w-full border-collapse border border-slate-300 text-xs">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5">Gross Clinical Procedure Revenue</td>
                  <td className="p-2.5 text-right font-mono font-semibold">{formatMoney(printSettlement?.grossRevenue ?? printRow?.grossRevenue ?? 0)}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-2.5">Less: External Dental Lab Cost (Crowns / Bridges / Implants)</td>
                  <td className="p-2.5 text-right font-mono text-rose-700">− {formatMoney(printSettlement?.labCostDeducted ?? printRow?.labCostDeducted ?? 0)}</td>
                </tr>
                <tr className="border-b border-slate-300 bg-slate-50">
                  <td className="p-2.5 font-semibold">Net Commissionable Revenue Base</td>
                  <td className="p-2.5 text-right font-mono font-bold">{formatMoney(printSettlement?.netRevenue ?? printRow?.netRevenue ?? 0)}</td>
                </tr>
                <tr className="bg-slate-100">
                  <td className="p-3 font-bold text-sm">Specialist Payout ({printSettlement?.sharePercent ?? printRow?.sharePercent}%)</td>
                  <td className="p-3 text-right font-mono font-bold text-sm">{formatMoney(printSettlement?.payableAmount ?? printRow?.specialistPayable ?? 0)}</td>
                </tr>
              </tbody>
            </table>

            {printSettlement && (
              <p className="text-[11px] text-slate-600">
                Payment Mode: <strong>{printSettlement.paymentMethod}</strong>
                {printSettlement.referenceNumber ? ` · Ref: ${printSettlement.referenceNumber}` : ''}
                {printSettlement.notes ? ` · ${printSettlement.notes}` : ''}
              </p>
            )}

            <div className="grid grid-cols-2 gap-12 pt-12 text-[11px]">
              <div className="border-t border-slate-400 pt-1 text-center">Accounts / Hospital Administrator</div>
              <div className="border-t border-slate-400 pt-1 text-center">Received By ({printSettlement?.doctorName ?? printRow?.doctorName})</div>
            </div>
          </div>
        </PrintPortal>
      )}
    </div>
  );
}
