import { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  Layers,
  Printer,
  Receipt,
  Users,
  Wallet,
} from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { SearchInput } from '@/components/ui/SearchInput';
import { LoadingState, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { printThenClear } from '@/lib/print';
import { getLocale, LOCALE_TAG, useT } from '@/i18n';
import { commissionApi } from './api';
import {
  PAYMENT_METHOD_LABEL,
  type CommissionPayoutRow,
  type DoctorCommissionSummary,
} from './types';
import { DoctorCommissionModal } from './DoctorCommissionModal';
import { CommissionRulesTab } from './CommissionRulesTab';
import { DoctorStatementPrintView, PayoutVoucherPrintView } from './CommissionPrintViews';

type TabKey = 'ledger' | 'rules' | 'payouts';

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE_TAG[getLocale()], { dateStyle: 'medium', timeStyle: 'short' });
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function CommissionPage() {
  const t = useT();
  const { hasPermission, hasRole } = useAuth();
  const canManage = hasPermission(PERMISSIONS.COMMISSION_MANAGE);
  const isDoctorPortalOnly = hasRole('DOCTOR') && !canManage;

  const [tab, setTab] = useState<TabKey>('ledger');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [referrerFilter, setReferrerFilter] = useState<'ALL' | 'DOCTOR' | 'CLIENT'>('ALL');
  const [payableOnly, setPayableOnly] = useState(false);

  // Store selected doctor ID (NOT a stale snapshot object!) so modal balances refresh live after partial payout
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);
  const [voucherToPrint, setVoucherToPrint] = useState<CommissionPayoutRow | null>(null);
  const [printDoctorStatement, setPrintDoctorStatement] = useState(false);

  const summaryQ = useQuery(
    () => (isDoctorPortalOnly ? Promise.resolve([]) : commissionApi.summary({ fromDate, toDate })),
    [isDoctorPortalOnly, fromDate, toDate],
  );
  const payoutsQ = useQuery(
    () => (isDoctorPortalOnly ? Promise.resolve([]) : commissionApi.allPayouts({ fromDate, toDate })),
    [isDoctorPortalOnly, fromDate, toDate],
  );
  const portalQ = useQuery(
    () => (isDoctorPortalOnly ? commissionApi.myPortal({ fromDate, toDate }) : Promise.resolve(null)),
    [isDoctorPortalOnly, fromDate, toDate],
  );

  const applyDatePreset = (preset: 'all' | 'month' | 'lastMonth' | 'quarter') => {
    const now = new Date();
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
      return;
    }
    if (preset === 'month') {
      setFromDate(isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))));
      setToDate(isoDate(now));
      return;
    }
    if (preset === 'lastMonth') {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
      setFromDate(isoDate(start));
      setToDate(isoDate(end));
      return;
    }
    const qStart = new Date(Date.UTC(now.getUTCFullYear(), Math.floor(now.getUTCMonth() / 3) * 3, 1));
    setFromDate(isoDate(qStart));
    setToDate(isoDate(now));
  };

  const filteredDoctors = useMemo(() => {
    const list = summaryQ.data ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((d) => {
      if (referrerFilter !== 'ALL' && (d.referrerType ?? 'DOCTOR') !== referrerFilter) return false;
      if (payableOnly && d.outstanding <= 0) return false;
      if (!q) return true;
      return (
        d.doctorName.toLowerCase().includes(q) ||
        (d.panNumber && d.panNumber.toLowerCase().includes(q)) ||
        (d.nmcNumber && d.nmcNumber.toLowerCase().includes(q)) ||
        (d.specialization && d.specialization.toLowerCase().includes(q))
      );
    });
  }, [summaryQ.data, search, payableOnly, referrerFilter]);

  const selectedSummary: DoctorCommissionSummary | null = useMemo(
    () => (selectedDoctorId != null ? (summaryQ.data ?? []).find((d) => d.doctorId === selectedDoctorId) ?? null : null),
    [summaryQ.data, selectedDoctorId],
  );

  const totals = useMemo(
    () =>
      filteredDoctors.reduce(
        (acc, d) => ({
          grossEarned: acc.grossEarned + d.grossEarned,
          clawbacks: acc.clawbacks + d.totalClawbacks,
          netEarned: acc.netEarned + d.totalEarned,
          collected: acc.collected + d.collectedCommission,
          uncollected: acc.uncollected + d.uncollectedCommission,
          paidGross: acc.paidGross + d.totalPaid,
          tds: acc.tds + d.totalTdsWithheld,
          netPaid: acc.netPaid + d.totalNetPaid,
          outstanding: acc.outstanding + d.outstanding,
          referrals: acc.referrals + d.referralCount,
        }),
        {
          grossEarned: 0,
          clawbacks: 0,
          netEarned: 0,
          collected: 0,
          uncollected: 0,
          paidGross: 0,
          tds: 0,
          netPaid: 0,
          outstanding: 0,
          referrals: 0,
        },
      ),
    [filteredDoctors],
  );

  const exportIrdTdsCsv = () => {
    const rows = (payoutsQ.data ?? []).map((p) => [
      p.voucherNumber || `CMP-${p.id}`,
      p.paidAt.slice(0, 10),
      p.doctorPan || 'PAN_MISSING',
      p.doctorName,
      'Commission (IRD Sec 88)',
      p.amount.toFixed(2),
      p.tdsRate.toFixed(2),
      p.tdsAmount.toFixed(2),
      p.netPaidAmount.toFixed(2),
      PAYMENT_METHOD_LABEL[p.method] || p.method,
      p.paymentAccountName || '',
      p.reference || '',
      p.journalEntryId ? `JE-${p.journalEntryId}` : '',
    ]);
    downloadCsv(
      `ird-commission-etds-${fromDate || 'all'}-to-${toDate || 'today'}.csv`,
      [
        'Voucher No',
        'Payment Date',
        'Payee PAN',
        'Payee Name',
        'TDS Category',
        'Gross Commission (NPR)',
        'TDS Rate (%)',
        'TDS Withheld (NPR)',
        'Net Disbursed (NPR)',
        'Method',
        'GL Account',
        'Reference',
        'GL Journal',
      ],
      rows,
    );
  };

  const exportBankAdviceCsv = () => {
    const payable = filteredDoctors.filter((d) => d.outstanding > 0);
    const rows = payable.map((d) => {
      const tdsAmt = Math.round(d.outstanding * (d.tdsRate ?? 15)) / 100;
      const netTransfer = Math.max(0, d.outstanding - tdsAmt);
      return [
        d.doctorName,
        d.panNumber || '',
        d.bankName || 'BANK_MISSING',
        d.bankAccountNumber || 'ACCOUNT_MISSING',
        d.outstanding.toFixed(2),
        (d.tdsRate ?? 15).toFixed(2),
        tdsAmt.toFixed(2),
        netTransfer.toFixed(2),
        `Referral Commission Settlement`,
      ];
    });
    downloadCsv(
      `commission-bank-payout-advice-${isoDate(new Date())}.csv`,
      [
        'Beneficiary Doctor',
        'IRD PAN',
        'Bank Name',
        'Bank Account Number',
        'Gross Payable (NPR)',
        'Est. TDS Rate (%)',
        'Est. TDS (NPR)',
        'Est. Net Bank Transfer (NPR)',
        'Remarks',
      ],
      rows,
    );
  };

  const printPayoutVoucher = (p: CommissionPayoutRow) => {
    setPrintDoctorStatement(false);
    setVoucherToPrint(p);
    printThenClear(() => setVoucherToPrint(null), 120);
  };

  // ---- DOCTOR SELF-SERVICE PORTAL VIEW ----
  if (isDoctorPortalOnly) {
    const view = portalQ.data;
    return (
      <>
        <SectionWorkspaceHeader
          section="finance"
          active="commission"
          title={t('My Referral & Commission Portal')}
          description={t('Real-time referral earnings, auto-adjustments, IRD TDS deductions, and printable statements.')}
          actions={
            view ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setVoucherToPrint(null);
                  setPrintDoctorStatement(true);
                  printThenClear(() => setPrintDoctorStatement(false), 120);
                }}
              >
                <Printer className="h-4 w-4" aria-hidden />
                {t('Print My Statement')}
              </Button>
            ) : undefined
          }
        />

        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-3">
          <Input label={t('From Date')} type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input label={t('To Date')} type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <div className="flex gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => applyDatePreset('all')}>{t('All Time')}</Button>
            <Button size="sm" variant="secondary" onClick={() => applyDatePreset('month')}>{t('This Month')}</Button>
            <Button size="sm" variant="secondary" onClick={() => applyDatePreset('lastMonth')}>{t('Last Month')}</Button>
          </div>
        </div>

        {portalQ.loading && !view ? (
          <LoadingState />
        ) : portalQ.error ? (
          <ErrorState message={portalQ.error} onRetry={portalQ.refetch} />
        ) : view ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Card className="p-4">
                <p className="text-xs text-muted">{t('Referrals')}</p>
                <p className="mt-1 text-xl font-bold">{view.summary.referralCount}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted">{t('Net Earned')}</p>
                <p className="mt-1 text-xl font-bold">{formatMoney(view.summary.totalEarned)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted">{t('Settled Gross')}</p>
                <p className="mt-1 text-xl font-bold">{formatMoney(view.summary.totalPaid)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted">{t('IRD TDS Withheld')}</p>
                <p className="mt-1 text-xl font-bold text-danger">{formatMoney(view.summary.totalTdsWithheld)}</p>
              </Card>
              <Card className="p-4 border-warning/40 bg-warning/5">
                <p className="text-xs font-medium text-warning">{t('Payable Balance')}</p>
                <p className="mt-1 text-xl font-bold text-warning">{formatMoney(view.summary.outstanding)}</p>
              </Card>
            </div>

            <Card>
              <div className="border-b border-border px-4 py-3 font-semibold text-sm">{t('Referral Earnings & Adjustments')}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-label uppercase text-muted">
                      <th className="px-4 py-2">{t('Date')}</th>
                      <th className="px-4 py-2">{t('Type')}</th>
                      <th className="px-4 py-2">{t('Invoice / Ref')}</th>
                      <th className="px-4 py-2">{t('Patient')}</th>
                      <th className="px-4 py-2 text-right">{t('Base')}</th>
                      <th className="px-4 py-2 text-right">{t('Rate')}</th>
                      <th className="px-4 py-2 text-right">{t('Commission')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.entries.map((e) => (
                      <tr key={e.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-2 text-xs text-muted">{fmtDateTime(e.earnedAt)}</td>
                        <td className="px-4 py-2">
                          <Badge tone={e.commissionAmount < 0 ? 'danger' : 'success'}>{e.entryType}</Badge>
                        </td>
                        <td className="px-4 py-2 font-mono text-xs">{e.invoiceNumber || e.reference || '—'}</td>
                        <td className="px-4 py-2">{e.patientName || e.description || '—'}</td>
                        <td className="px-4 py-2 text-right">{formatMoney(e.baseAmount)}</td>
                        <td className="px-4 py-2 text-right">{e.rate}%</td>
                        <td className={`px-4 py-2 text-right font-semibold ${e.commissionAmount < 0 ? 'text-danger' : ''}`}>
                          {formatMoney(e.commissionAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card>
              <div className="border-b border-border px-4 py-3 font-semibold text-sm">{t('My Payouts & TDS Certificates')}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-label uppercase text-muted">
                      <th className="px-4 py-2">{t('Voucher')}</th>
                      <th className="px-4 py-2">{t('Date')}</th>
                      <th className="px-4 py-2 text-right">{t('Gross')}</th>
                      <th className="px-4 py-2 text-right">{t('TDS')}</th>
                      <th className="px-4 py-2 text-right">{t('Net Received')}</th>
                      <th className="px-4 py-2">{t('Method')}</th>
                      <th className="px-4 py-2 text-right">{t('Certificate')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.payouts.map((p) => (
                      <tr key={p.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-2 font-mono text-xs">{p.voucherNumber || `CMP-${p.id}`}</td>
                        <td className="px-4 py-2 text-xs text-muted">{fmtDateTime(p.paidAt)}</td>
                        <td className="px-4 py-2 text-right">{formatMoney(p.amount)}</td>
                        <td className="px-4 py-2 text-right text-danger">{formatMoney(p.tdsAmount)} ({p.tdsRate}%)</td>
                        <td className="px-4 py-2 text-right font-semibold text-success">{formatMoney(p.netPaidAmount)}</td>
                        <td className="px-4 py-2 text-xs">{t(PAYMENT_METHOD_LABEL[p.method])}</td>
                        <td className="px-4 py-2 text-right">
                          <Button size="sm" variant="secondary" onClick={() => printPayoutVoucher(p)}>
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                            {t('Voucher')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {printDoctorStatement && (
              <DoctorStatementPrintView
                summary={view.summary}
                entries={view.entries}
                payouts={view.payouts}
                fromDate={fromDate}
                toDate={toDate}
              />
            )}
            {voucherToPrint && <PayoutVoucherPrintView payout={voucherToPrint} />}
          </div>
        ) : null}
      </>
    );
  }

  // ---- ENTERPRISE FINANCE / ADMIN CONSOLE ----
  return (
    <>
      <SectionWorkspaceHeader
        section="finance"
        active="commission"
        title={t('Referral Commission (Doctors & Clients)')}
        description={t(
          'Tiered test/department commission rules for referring doctors and clients, automatic cancel/refund clawbacks, Nepal IRD Section 88 TDS withholding, and real-time GL accounting.',
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={exportIrdTdsCsv} disabled={(payoutsQ.data?.length ?? 0) === 0}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
              {t('IRD e-TDS CSV')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={exportBankAdviceCsv}
              disabled={!filteredDoctors.some((d) => d.outstanding > 0)}
            >
              <Download className="h-4 w-4" aria-hidden />
              {t('Bank Payout Advice CSV')}
            </Button>
          </div>
        }
      />

      {/* Enterprise Tab Switcher */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {(
            [
              { key: 'ledger', label: t('Doctor Ledger & Settlements'), icon: Users },
              { key: 'rules', label: t('Tiered Commission Rules'), icon: Layers },
              { key: 'payouts', label: t('Payout & e-TDS Register'), icon: Receipt },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === key ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        {/* Date Filter Bar for Ledger & Payout Register */}
        {tab !== 'rules' && (
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-4 w-4 text-muted hidden sm:block" aria-hidden />
            <input
              type="date"
              aria-label={t('From date')}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
            />
            <span className="text-xs text-muted">→</span>
            <input
              type="date"
              aria-label={t('To date')}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
            />
            <div className="flex gap-1">
              <Button size="sm" variant={!fromDate && !toDate ? 'primary' : 'secondary'} onClick={() => applyDatePreset('all')}>
                {t('All')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => applyDatePreset('month')}>
                {t('This Month')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => applyDatePreset('lastMonth')}>
                {t('Last Month')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => applyDatePreset('quarter')}>
                {t('Quarter')}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: DOCTOR LEDGER & SETTLEMENTS */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          {/* Executive KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Card className="p-4">
              <p className="text-xs font-medium text-muted">{t('Net Earned Commission')}</p>
              <p className="mt-1 text-xl font-bold text-foreground">{formatMoney(totals.netEarned)}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {totals.referrals} {t('referrals')} · {t('Clawbacks')}:{' '}
                <span className="text-danger">-{formatMoney(totals.clawbacks)}</span>
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-muted">{t('Collected vs Uncollected')}</p>
              <p className="mt-1 text-xl font-bold text-success">{formatMoney(totals.collected)}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {t('Credit risk / Unpaid bills')}:{' '}
                <span className="text-warning font-medium">{formatMoney(totals.uncollected)}</span>
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-muted">{t('Settled (Gross)')}</p>
              <p className="mt-1 text-xl font-bold text-foreground">{formatMoney(totals.paidGross)}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {t('Net Disbursed')}: {formatMoney(totals.netPaid)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-muted">{t('IRD TDS Withheld (GL 2110)')}</p>
              <p className="mt-1 text-xl font-bold text-danger">{formatMoney(totals.tds)}</p>
              <p className="mt-0.5 text-[11px] text-muted">{t('Section 88 Commission TDS')}</p>
            </Card>
            <Card className="p-4 border-warning/40 bg-warning/5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-warning">{t('Current Payable (GL 2200)')}</p>
                <Wallet className="h-4 w-4 text-warning" aria-hidden />
              </div>
              <p className="mt-1 text-xl font-bold text-warning">{formatMoney(totals.outstanding)}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {filteredDoctors.filter((d) => d.outstanding > 0).length} {t('doctors awaiting payout')}
              </p>
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
              <div className="w-full max-w-sm">
                <SearchInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('Search doctor or client by name, PAN, NMC, or specialty…')}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-1 text-xs">
                  {(
                    [
                      { value: 'ALL', label: t('All') },
                      { value: 'DOCTOR', label: t('Doctors') },
                      { value: 'CLIENT', label: t('Referring Clients') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setReferrerFilter(opt.value)}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        referrerFilter === opt.value
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted hover:text-foreground'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-border accent-primary"
                    checked={payableOnly}
                    onChange={(e) => setPayableOnly(e.target.checked)}
                  />
                  <span>{t('Payable > 0 only')}</span>
                </label>
              </div>
            </div>

            {summaryQ.loading && !summaryQ.data ? (
              <LoadingState />
            ) : summaryQ.error ? (
              <ErrorState message={summaryQ.error} onRetry={summaryQ.refetch} />
            ) : filteredDoctors.length === 0 ? (
              <EmptyState
                title={t('No commission activity found')}
                message={
                  fromDate || toDate || search || payableOnly
                    ? t('Try widening the date range or clearing filters.')
                    : t("Set a commission rate on a referring doctor's profile or add a Tiered Commission Rule, then issue a referred invoice.")
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-label uppercase text-muted">
                      <th className="px-4 py-2.5">{t('Doctor & Tax Profile')}</th>
                      <th className="px-4 py-2.5">{t('Rates')}</th>
                      <th className="px-4 py-2.5 text-right">{t('Net Earned')}</th>
                      <th className="px-4 py-2.5 text-right">{t('Collected')}</th>
                      <th className="px-4 py-2.5 text-right">{t('Settled / TDS')}</th>
                      <th className="px-4 py-2.5 text-right">{t('Payable Balance')}</th>
                      <th className="px-4 py-2.5 text-right" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDoctors.map((d) => (
                      <tr key={d.doctorId} className="border-b border-border last:border-0 hover:bg-surface-muted/30">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{d.doctorName}</span>
                            <Badge tone={d.referrerType === 'CLIENT' ? 'info' : 'neutral'}>
                              {d.referrerType === 'CLIENT' ? t('Client') : t('Doctor')}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                            {d.specialization && <span>{d.specialization}</span>}
                            <span>PAN: {d.panNumber ? <span className="font-mono text-foreground">{d.panNumber}</span> : <span className="text-warning">Missing</span>}</span>
                            {d.bankName && <span>· {d.bankName}</span>}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <div className="font-medium text-foreground">
                            {d.commissionRate != null ? `${d.commissionRate}%` : t('Rules')}
                          </div>
                          <div className="text-[11px] text-muted">TDS {d.tdsRate}% · {d.referralCount} ref</div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="font-medium">{formatMoney(d.totalEarned)}</div>
                          {d.totalClawbacks > 0 && (
                            <div className="text-[11px] text-danger">-{formatMoney(d.totalClawbacks)} clawback</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs">
                          <div className="font-medium text-success">{formatMoney(d.collectedCommission)}</div>
                          {d.uncollectedCommission > 0 && (
                            <div className="text-[11px] text-warning">{formatMoney(d.uncollectedCommission)} unpaid</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs">
                          <div className="font-medium text-foreground">{formatMoney(d.totalPaid)}</div>
                          {d.totalTdsWithheld > 0 && (
                            <div className="text-[11px] text-muted">TDS {formatMoney(d.totalTdsWithheld)}</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {d.outstanding > 0 ? (
                            <Badge tone="warning">{formatMoney(d.outstanding)}</Badge>
                          ) : d.outstanding < 0 ? (
                            <Badge tone="danger">{formatMoney(d.outstanding)}</Badge>
                          ) : (
                            <Badge tone="success">{formatMoney(0)}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button variant="secondary" size="sm" onClick={() => setSelectedDoctorId(d.doctorId)}>
                            {canManage ? t('Ledger / Pay') : t('View Ledger')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border bg-surface-muted/30 font-semibold">
                      <td className="px-4 py-2.5" colSpan={2}>
                        {t(filteredDoctors.length === 1 ? 'Total ({count} doctor)' : 'Total ({count} doctors)', {
                          count: filteredDoctors.length,
                        })}
                      </td>
                      <td className="px-4 py-2.5 text-right">{formatMoney(totals.netEarned)}</td>
                      <td className="px-4 py-2.5 text-right text-success">{formatMoney(totals.collected)}</td>
                      <td className="px-4 py-2.5 text-right">{formatMoney(totals.paidGross)}</td>
                      <td className="px-4 py-2.5 text-right text-warning">{formatMoney(totals.outstanding)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: TIERED COMMISSION RULES ENGINE */}
      {tab === 'rules' && <CommissionRulesTab canManage={canManage} />}

      {/* TAB 3: PAYOUT & IRD e-TDS REGISTER */}
      {tab === 'payouts' && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-foreground">{t('Commission Payout & IRD Section 88 e-TDS Register')}</p>
              <p className="text-xs text-muted">
                {t('All settlements with TDS withheld (GL 2110), net disbursed (Bank/Cash), and printable payment vouchers.')}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={exportIrdTdsCsv} disabled={(payoutsQ.data?.length ?? 0) === 0}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
              {t('Export e-TDS Annex CSV')}
            </Button>
          </div>
          {payoutsQ.loading && !payoutsQ.data ? (
            <LoadingState />
          ) : payoutsQ.error ? (
            <ErrorState message={payoutsQ.error} onRetry={payoutsQ.refetch} />
          ) : payoutsQ.data && payoutsQ.data.length === 0 ? (
            <EmptyState
              title={t('No payouts recorded in this period')}
              message={t('Record a settlement from the Doctor Ledger tab to generate vouchers and IRD e-TDS entries.')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-label uppercase text-muted">
                    <th className="px-4 py-2.5">{t('Voucher / GL')}</th>
                    <th className="px-4 py-2.5">{t('Date')}</th>
                    <th className="px-4 py-2.5">{t('Doctor & PAN')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Gross Settled')}</th>
                    <th className="px-4 py-2.5 text-right">{t('TDS Withheld')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Net Disbursed')}</th>
                    <th className="px-4 py-2.5">{t('Method / Account')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Print')}</th>
                  </tr>
                </thead>
                <tbody>
                  {payoutsQ.data?.map((p) => (
                    <tr key={p.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-2.5 font-mono text-xs">
                        <div className="font-semibold text-foreground">{p.voucherNumber || `CMP-${p.id}`}</div>
                        {p.journalEntryId && <span className="text-[11px] text-muted">JE #{p.journalEntryId}</span>}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted whitespace-nowrap">
                        <div>{fmtDateTime(p.paidAt)}</div>
                        <div className="text-[11px]">{p.paidBy}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-foreground">{p.doctorName}</div>
                        <div className="font-mono text-[11px] text-muted">PAN: {p.doctorPan || 'Missing'}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium">{formatMoney(p.amount)}</td>
                      <td className="px-4 py-2.5 text-right text-danger">
                        {formatMoney(p.tdsAmount)} <span className="text-xs text-muted">({p.tdsRate}%)</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-success">{formatMoney(p.netPaidAmount)}</td>
                      <td className="px-4 py-2.5 text-xs">
                        <div>{t(PAYMENT_METHOD_LABEL[p.method])}</div>
                        {(p.paymentAccountName || p.reference) && (
                          <div className="text-[11px] text-muted">
                            {[p.paymentAccountName, p.reference].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button variant="secondary" size="sm" onClick={() => printPayoutVoucher(p)}>
                          <Printer className="h-3.5 w-3.5" aria-hidden />
                          {t('Voucher')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {selectedSummary && (
        <DoctorCommissionModal
          summary={selectedSummary}
          canManage={canManage}
          fromDate={fromDate || undefined}
          toDate={toDate || undefined}
          onClose={() => setSelectedDoctorId(null)}
          onChanged={() => {
            summaryQ.refetch();
            payoutsQ.refetch();
          }}
        />
      )}

      {voucherToPrint && <PayoutVoucherPrintView payout={voucherToPrint} />}
    </>
  );
}
