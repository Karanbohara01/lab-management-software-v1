import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Calculator,
  CheckCircle2,
  Coins,
  Layers,
  Plus,
  RefreshCw,
  Scissors,
  Users,
  Wallet,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { doctorsApi } from '@/features/doctors/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';
import type { DermPayout, DermPayoutPreview } from './types';

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoMonthStart(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function DermAnalyticsPanel() {
  const t = useT();
  const [rangePreset, setRangePreset] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  const [fromDate, setFromDate] = useState(isoDaysAgo(29));
  const [toDate, setToDate] = useState(isoDaysAgo(0));

  const applyPreset = (p: '7d' | '30d' | '90d') => {
    setRangePreset(p);
    setToDate(isoDaysAgo(0));
    setFromDate(isoDaysAgo(p === '7d' ? 6 : p === '30d' ? 29 : 89));
  };

  const { data, loading, error, refetch } = useQuery(
    () => dermatologyApi.analytics({ fromDate, toDate }),
    [fromDate, toDate],
  );

  const maxDaily = useMemo(
    () => Math.max(1, ...(data?.dailyTrend ?? []).map((d) => Number(d.collected || 0))),
    [data],
  );

  const maxCategory = useMemo(
    () => Math.max(1, ...(data?.revenueByCategory ?? []).map((c) => Number(c.collected || 0))),
    [data],
  );

  return (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" aria-hidden />
            <div>
              <h2 className="text-sm font-bold text-foreground">{t('Dermatology, Laser & Hair Analytics')}</h2>
              <p className="text-xs text-muted">{t('Revenue mix, multi-session package completion, hair transplant volume & provider utilization')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-0.5 text-[11px] font-semibold">
              {(['7d', '30d', '90d'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded px-2.5 py-1 uppercase ${
                    rangePreset === p ? 'bg-surface text-foreground shadow-xs' : 'text-muted hover:text-foreground'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setRangePreset('custom');
                setFromDate(e.target.value);
              }}
              className="w-36"
            />
            <span className="text-xs text-muted">→</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => {
                setRangePreset('custom');
                setToDate(e.target.value);
              }}
              className="w-36"
            />
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState label={t('Computing dermatology & laser analytics…')} />
      ) : error || !data ? (
        <ErrorState message={error ?? 'Failed to load analytics'} onRetry={refetch} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('Total Collected')}</span>
                <Coins className="h-4 w-4 text-emerald-600" aria-hidden />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatMoney(data.totalCollected)}</div>
              <div className="mt-1 text-[11px] text-muted">
                {t('Dues')}: <span className="font-mono font-semibold text-amber-600">{formatMoney(data.totalDues)}</span>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('Consults vs Procedures')}</span>
                <Activity className="h-4 w-4 text-primary" aria-hidden />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-foreground">
                {data.totalVisits} / {data.totalSessions}
              </div>
              <div className="mt-1 text-[11px] text-muted">
                {t('Completed sessions')}: <span className="font-semibold text-foreground">{data.completedSessions}</span>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('Procedure Revenue')}</span>
                <Layers className="h-4 w-4 text-sky-600" aria-hidden />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-foreground">{formatMoney(data.procedureRevenue)}</div>
              <div className="mt-1 text-[11px] text-muted">
                {t('Consults')}: <span className="font-mono">{formatMoney(data.consultationRevenue)}</span>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('Package Completion')}</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-foreground">{data.packageCompletionRatePct.toFixed(1)}%</div>
              <div className="mt-1 text-[11px] text-muted">
                {data.completedPackages} / {data.activePackages} {t('packages finished')}
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('Hair Transplants')}</span>
                <Scissors className="h-4 w-4 text-foreground" aria-hidden />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-foreground">
                {data.totalTransplantGrafts.toLocaleString()} <span className="text-xs font-normal text-muted">{t('grafts')}</span>
              </div>
              <div className="mt-1 text-[11px] text-muted">
                {data.hairTransplantCases} {t('cases')} · {formatMoney(data.transplantRevenue)}
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Daily Revenue SVG Bar Chart */}
            <Card className="p-4 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground">{t('Daily Collection Trend')}</h3>
                  <p className="text-xs text-muted">{t('Consultations, laser sessions & hair transplant receipts')}</p>
                </div>
                <span className="font-mono text-xs text-muted">
                  {data.fromDate} → {data.toDate}
                </span>
              </div>
              {data.dailyTrend.length === 0 ? (
                <EmptyState title={t('No daily activity in range')} message={t('Adjust the date range to inspect trends.')} />
              ) : (
                <div className="w-full">
                  <svg viewBox="0 0 640 190" className="h-48 w-full" role="img" aria-label={t('Daily revenue chart')}>
                    {[0.25, 0.5, 0.75, 1].map((ratio) => (
                      <line
                        key={ratio}
                        x1="8"
                        x2="632"
                        y1={162 - ratio * 140}
                        y2={162 - ratio * 140}
                        stroke="currentColor"
                        strokeOpacity="0.1"
                        strokeDasharray="3 3"
                      />
                    ))}
                    {data.dailyTrend.map((pt, i) => {
                      const n = data.dailyTrend.length;
                      const slot = 620 / Math.max(1, n);
                      const barW = Math.max(4, Math.min(22, slot - 4));
                      const x = 10 + i * slot + (slot - barW) / 2;
                      const h = Math.max(2, (Number(pt.collected || 0) / maxDaily) * 140);
                      const y = 162 - h;
                      const showLabel = n <= 10 || i === 0 || i === n - 1 || i % Math.ceil(n / 7) === 0;
                      return (
                        <g key={pt.date}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={h}
                            rx={3}
                            className="fill-primary/85 transition-opacity hover:fill-primary"
                          >
                            <title>
                              {pt.date}: {formatMoney(pt.collected)} ({pt.visits} visits, {pt.sessions} procedures)
                            </title>
                          </rect>
                          {showLabel && (
                            <text x={x + barW / 2} y="180" textAnchor="middle" className="fill-muted text-[9px] font-mono">
                              {pt.date.slice(5)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </Card>

            {/* Category Revenue Breakdown */}
            <Card className="p-4">
              <h3 className="text-sm font-bold text-foreground">{t('Revenue by Modality')}</h3>
              <p className="mb-3 text-xs text-muted">{t('Laser vs Hair PRP vs Injectables vs Transplant')}</p>
              {data.revenueByCategory.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted">{t('No revenue recorded in this period.')}</p>
              ) : (
                <div className="space-y-3">
                  {data.revenueByCategory.map((row) => {
                    const pct = Math.min(100, Math.round((Number(row.collected || 0) / maxCategory) * 100));
                    return (
                      <div key={row.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">{row.category.replace(/_/g, ' ')}</span>
                          <span className="font-mono font-semibold text-foreground">{formatMoney(row.collected)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>{row.sessions} {t('entries')}</span>
                          {row.dues > 0 && <span className="text-amber-600">{t('Due')}: {formatMoney(row.dues)}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Top Procedures & Provider Performance */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-primary" aria-hidden />
                  <h3 className="text-sm font-bold text-foreground">{t('Top Procedures')}</h3>
                </div>
                <span className="text-xs text-muted">{data.topProcedures.length} {t('ranked')}</span>
              </div>
              {data.topProcedures.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted">{t('No procedure sessions recorded in this period.')}</div>
              ) : (
                <table className="w-full table-fixed text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/40 text-left uppercase text-muted">
                      <th className="w-[48%] px-3 py-2">{t('Procedure')}</th>
                      <th className="w-[22%] px-3 py-2">{t('Category')}</th>
                      <th className="w-[12%] px-3 py-2 text-right">{t('Qty')}</th>
                      <th className="w-[18%] px-3 py-2 text-right">{t('Collected')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {data.topProcedures.map((row) => (
                      <tr key={`${row.procedureName}-${row.category}`} className="hover:bg-surface-muted/35">
                        <td className="truncate px-3 py-2 font-semibold text-foreground" title={row.procedureName}>{row.procedureName}</td>
                        <td className="truncate px-3 py-2 text-muted">{row.category.replace(/_/g, ' ')}</td>
                        <td className="px-3 py-2 text-right font-mono">{row.sessions}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">{formatMoney(row.collected)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" aria-hidden />
                  <h3 className="text-sm font-bold text-foreground">{t('Clinician & Therapist Performance')}</h3>
                </div>
                <span className="text-xs text-muted">{data.providerPerformance.length} {t('active')}</span>
              </div>
              {data.providerPerformance.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted">{t('No provider activity in this period.')}</div>
              ) : (
                <table className="w-full table-fixed text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/40 text-left uppercase text-muted">
                      <th className="w-[44%] px-3 py-2">{t('Clinician / Staff')}</th>
                      <th className="w-[16%] px-3 py-2 text-right">{t('Consults')}</th>
                      <th className="w-[18%] px-3 py-2 text-right">{t('Procedures')}</th>
                      <th className="w-[22%] px-3 py-2 text-right">{t('Collected')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {data.providerPerformance.map((row) => (
                      <tr key={row.providerName} className="hover:bg-surface-muted/35">
                        <td className="truncate px-3 py-2 font-semibold text-foreground" title={row.providerName}>{row.providerName}</td>
                        <td className="px-3 py-2 text-right font-mono">{row.visits}</td>
                        <td className="px-3 py-2 text-right font-mono">{row.sessions}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">{formatMoney(row.collected)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

export function DermProviderPayoutsPanel({ canBill }: { canBill: boolean }) {
  const t = useT();
  const toast = useToast();

  const { data: payouts, loading, error, refetch } = useQuery(() => dermatologyApi.payouts.list(), []);
  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true }).catch(() => null), []);
  const doctors = doctorsPage?.content ?? [];

  const [createOpen, setCreateOpen] = useState(false);
  const [providerName, setProviderName] = useState('');
  const [providerRole, setProviderRole] = useState('DERMATOLOGIST');
  const [periodFrom, setPeriodFrom] = useState(isoMonthStart());
  const [periodTo, setPeriodTo] = useState(isoDaysAgo(0));
  const [commissionPct, setCommissionPct] = useState('35');
  const [consumableDeduction, setConsumableDeduction] = useState('0');
  const [tdsPct, setTdsPct] = useState('15');
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState<DermPayoutPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const [payModal, setPayModal] = useState<DermPayout | null>(null);
  const [payMethod, setPayMethod] = useState('BANK_TRANSFER');
  const [payBusy, setPayBusy] = useState(false);

  const matchedDoctor = useMemo(
    () => doctors.find((d) => d.fullName.trim().toLowerCase() === providerName.trim().toLowerCase()) ?? null,
    [doctors, providerName],
  );

  const runPreview = async () => {
    if (!providerName.trim()) {
      toast.error(t('Enter or select a clinician / therapist name first'));
      return;
    }
    setPreviewBusy(true);
    try {
      const res = await dermatologyApi.payouts.preview({
        providerId: matchedDoctor?.id ?? undefined,
        providerName: providerName.trim(),
        fromDate: periodFrom,
        toDate: periodTo,
        commissionPct: Number(commissionPct) || 0,
        consumableDeduction: Number(consumableDeduction) || 0,
        tdsPct: Number(tdsPct) || 0,
      });
      setPreview(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to preview payout'));
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerName.trim()) {
      toast.error(t('Provider name is required'));
      return;
    }
    setSaving(true);
    try {
      await dermatologyApi.payouts.create({
        providerId: matchedDoctor?.id ?? null,
        providerName: providerName.trim(),
        providerRole,
        periodFrom,
        periodTo,
        sessionsCount: preview?.sessionsCount,
        grossProcedureRevenue: preview?.grossProcedureRevenue,
        consumableDeduction: Number(consumableDeduction) || 0,
        commissionPct: Number(commissionPct) || 0,
        tdsPct: Number(tdsPct) || 0,
        notes: notes.trim() || undefined,
      });
      toast.success(t('Provider commission payout created'));
      setCreateOpen(false);
      setPreview(null);
      setNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create payout'));
    } finally {
      setSaving(false);
    }
  };

  const handleSettle = async () => {
    if (!payModal) return;
    setPayBusy(true);
    try {
      await dermatologyApi.payouts.pay(payModal.id, payMethod);
      toast.success(t('Payout settled & auto-posted to Accounting GL 5046'));
      setPayModal(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to settle payout'));
    } finally {
      setPayBusy(false);
    }
  };

  const totals = useMemo(() => {
    const list = payouts ?? [];
    const paid = list.filter((p) => p.status === 'PAID').reduce((s, p) => s + Number(p.payoutAmount || 0), 0);
    const unpaid = list.filter((p) => p.status !== 'PAID').reduce((s, p) => s + Number(p.payoutAmount || 0), 0);
    return { paid, unpaid, count: list.length };
  }, [payouts]);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">{t('Dermatologist, Surgeon & Laser Therapist Payout Ledger')}</h2>
            <p className="text-xs text-muted">
              {t('Auto-calculates net commission after Botox / Filler / PRP kit consumables and posts directly to GL 5046 on settlement.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right text-xs">
              <div className="text-muted">{t('Pending Payouts')}</div>
              <div className="font-mono font-bold text-amber-600">{formatMoney(totals.unpaid)}</div>
            </div>
            <div className="text-right text-xs">
              <div className="text-muted">{t('Settled Total')}</div>
              <div className="font-mono font-bold text-emerald-600">{formatMoney(totals.paid)}</div>
            </div>
            {canBill && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('Calculate Payout')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label={t('Loading provider payouts…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !payouts || payouts.length === 0 ? (
          <EmptyState
            title={t('No specialist payouts recorded yet')}
            message={t('Calculate monthly or bi-weekly revenue splits for visiting dermatologists, hair transplant surgeons & laser therapists.')}
          />
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-border md:hidden">
              {payouts.map((p) => (
                <div key={p.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs text-muted">{p.payoutNumber}</div>
                      <div className="text-sm font-bold text-foreground">{p.providerName}</div>
                      <div className="text-xs text-muted">
                        {p.providerRole.replace(/_/g, ' ')} · {p.periodFrom} → {p.periodTo}
                      </div>
                    </div>
                    <Badge tone={p.status === 'PAID' ? 'success' : 'warning'}>{p.status}</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-muted/40 p-2.5 text-xs">
                    <div>
                      <span className="text-muted">{t('Gross')}:</span>{' '}
                      <span className="font-mono font-semibold">{formatMoney(p.grossProcedureRevenue)}</span>
                    </div>
                    <div>
                      <span className="text-muted">{t('Consumables')}:</span>{' '}
                      <span className="font-mono">-{formatMoney(p.consumableDeduction)}</span>
                    </div>
                    <div>
                      <span className="text-muted">{t('Split')}:</span>{' '}
                      <span className="font-mono font-semibold">{p.commissionPct}%</span>
                    </div>
                    <div>
                      <span className="text-muted">{t('Payout')}:</span>{' '}
                      <span className="font-mono font-bold text-foreground">{formatMoney(p.payoutAmount)}</span>
                    </div>
                  </div>
                  {canBill && p.status !== 'PAID' && (
                    <Button size="sm" className="w-full" onClick={() => setPayModal(p)}>
                      <Wallet className="h-3.5 w-3.5" aria-hidden />
                      {t('Settle & Post to GL')}
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Zero-Scroll Table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/40 text-left uppercase text-muted">
                    <th className="w-[15%] px-3 py-2.5">{t('Payout #')}</th>
                    <th className="w-[21%] px-3 py-2.5">{t('Clinician & Role')}</th>
                    <th className="w-[16%] px-3 py-2.5">{t('Period')}</th>
                    <th className="w-[15%] px-3 py-2.5 text-right">{t('Gross / Cons.')}</th>
                    <th className="w-[13%] px-3 py-2.5 text-right">{t('Payout')}</th>
                    <th className="w-[10%] px-3 py-2.5">{t('Status')}</th>
                    <th className="w-[10%] px-3 py-2.5 text-right">{t('Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-muted/35">
                      <td className="px-3 py-2.5 font-mono font-semibold text-foreground">
                        <div className="truncate">{p.payoutNumber}</div>
                        <div className="text-[10px] font-normal text-muted">{p.sessionsCount} {t('cases')}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="truncate font-semibold text-foreground" title={p.providerName}>{p.providerName}</div>
                        <div className="truncate text-[11px] text-muted">{p.providerRole.replace(/_/g, ' ')}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-muted">
                        <div>{p.periodFrom}</div>
                        <div>→ {p.periodTo}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        <div className="text-foreground">{formatMoney(p.grossProcedureRevenue)}</div>
                        {p.consumableDeduction > 0 && (
                          <div className="text-[10px] text-muted">-{formatMoney(p.consumableDeduction)}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        <div className="font-bold text-foreground">{formatMoney(p.netPayableAmount ?? p.payoutAmount)}</div>
                        <div className="text-[10px] text-muted">
                          {p.commissionPct}%{p.tdsAmount > 0 ? ` · TDS -${formatMoney(p.tdsAmount)}` : ` ${t('net')}`}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={p.status === 'PAID' ? 'success' : 'warning'}>{p.status}</Badge>
                        {p.journalEntryId && (
                          <div className="mt-0.5 font-mono text-[10px] text-muted">JE #{p.journalEntryId}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canBill && p.status !== 'PAID' ? (
                          <Button size="sm" variant="secondary" onClick={() => setPayModal(p)}>
                            {t('Pay')}
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted">{p.paymentMethod || '—'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Calculate Payout Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('Calculate Specialist Commission Payout')}
        description={t('Pulls collected consultations, laser sessions & hair transplants for this provider and deducts injectable/kit consumables.')}
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Clinician / Therapist Name')}</label>
              <Input
                list="derm-provider-names"
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder={t('e.g. Dr. Namita Giri or Laser Staff')}
                required
              />
              <datalist id="derm-provider-names">
                {doctors.map((d) => (
                  <option key={d.id} value={d.fullName} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Role')}</label>
              <select
                value={providerRole}
                onChange={(e) => setProviderRole(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="DERMATOLOGIST">{t('Visiting Dermatologist')}</option>
                <option value="TRANSPLANT_SURGEON">{t('Hair Transplant Surgeon')}</option>
                <option value="LASER_THERAPIST">{t('Laser Therapist')}</option>
                <option value="AESTHETICIAN">{t('Medical Aesthetician')}</option>
              </select>
            </div>
            <Input label={t('From Date')} type="date" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} required />
            <Input label={t('To Date')} type="date" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} required />
            <Input
              label={t('Consumable / Vial / Kit Cost Deduction (NPR)')}
              type="number"
              step="0.01"
              min="0"
              value={consumableDeduction}
              onChange={(e) => setConsumableDeduction(e.target.value)}
            />
            <Input
              label={t('Commission Share (%)')}
              type="number"
              step="0.5"
              min="0"
              max="100"
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              required
            />
            <Input
              label={t('Nepal TDS Withholding (%)')}
              type="number"
              step="0.5"
              min="0"
              max="100"
              value={tdsPct}
              onChange={(e) => setTdsPct(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="text-xs text-muted">
              {preview ? (
                <div className="space-y-0.5 text-foreground">
                  <div>
                    <span className="font-semibold">{preview.sessionsCount}</span> {t('consults/procedures found')} ·{' '}
                    {t('Gross')}: <span className="font-mono font-semibold">{formatMoney(preview.grossProcedureRevenue)}</span>
                  </div>
                  <div>
                    {t('Net Base')}: <span className="font-mono">{formatMoney(preview.netCommissionableBase)}</span> ×{' '}
                    {preview.commissionPct}% ={' '}
                    <span className="font-mono font-semibold">{formatMoney(preview.payoutAmount)}</span>
                    {preview.tdsAmount > 0 && (
                      <>
                        {' '}− TDS ({preview.tdsPct}%): <span className="font-mono text-amber-600">{formatMoney(preview.tdsAmount)}</span>
                      </>
                    )}
                    {' '}→ <span className="font-mono text-sm font-bold text-emerald-600">{formatMoney(preview.netPayableAmount)}</span>
                  </div>
                </div>
              ) : (
                t('Click "Compute From Records" to pull real revenue for this period.')
              )}
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={runPreview} disabled={previewBusy}>
              <Calculator className="h-3.5 w-3.5" aria-hidden />
              {previewBusy ? t('Computing…') : t('Compute From Records')}
            </Button>
          </div>

          <Input
            label={t('Notes (Optional)')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('e.g. Deducted 2 Botox vials + 4 PRP kits')}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t('Saving…') : t('Save Approved Payout')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Settle Payout Modal */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={payModal ? `${t('Settle Payout')} · ${payModal.payoutNumber}` : t('Settle Payout')}
        size="sm"
      >
        {payModal && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs space-y-1">
              <div className="font-bold text-foreground">{payModal.providerName}</div>
              <div className="text-muted">
                {payModal.periodFrom} → {payModal.periodTo} ({payModal.sessionsCount} {t('cases')})
              </div>
              <div className="pt-1 font-mono text-base font-bold text-foreground">
                {formatMoney(payModal.netPayableAmount ?? payModal.payoutAmount)}
              </div>
              {payModal.tdsAmount > 0 && (
                <div className="text-[11px] text-amber-600 font-mono">
                  {t('Gross')} {formatMoney(payModal.payoutAmount)} − TDS ({payModal.tdsPct}%) {formatMoney(payModal.tdsAmount)} → GL 2150
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Payment Mode')}</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="BANK_TRANSFER">{t('Bank Transfer / ConnectIPS')}</option>
                <option value="CASH">{t('Cash')}</option>
                <option value="DIGITAL_WALLET">{t('FonePay / eSewa / Khalti')}</option>
                <option value="CHEQUE">{t('Cheque')}</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setPayModal(null)}>{t('Cancel')}</Button>
              <Button onClick={handleSettle} disabled={payBusy}>
                {payBusy ? t('Posting…') : t('Confirm & Post GL 5046')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
