import { useEffect, useMemo, useState } from 'react';
import { Building2, Calculator, Landmark, PlusCircle, Printer, Receipt, ShieldAlert } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { LoadingState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { printThenClear } from '@/lib/print';
import { ApiError } from '@/types/api';
import { getLocale, LOCALE_TAG, useT } from '@/i18n';
import { accountingApi } from '@/features/accounting/api';
import { commissionApi } from './api';
import {
  PAYMENT_METHOD_LABEL,
  PAYOUT_METHOD_OPTIONS,
  type CommissionEntryType,
  type CommissionPayoutRow,
  type DoctorCommissionSummary,
  type PayoutPaymentMethod,
  type AdjustmentType,
} from './types';
import { DoctorStatementPrintView, PayoutVoucherPrintView } from './CommissionPrintViews';

function dt(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE_TAG[getLocale()], { dateStyle: 'medium', timeStyle: 'short' });
}

const ENTRY_BADGE: Record<CommissionEntryType, { label: string; tone: 'success' | 'danger' | 'warning' | 'info' }> = {
  EARNED: { label: 'Earned', tone: 'success' },
  CLAWBACK: { label: 'Clawback', tone: 'danger' },
  REFUND_ADJUSTMENT: { label: 'Refund Adj', tone: 'warning' },
  MANUAL_BONUS: { label: 'Bonus', tone: 'info' },
  MANUAL_DEDUCTION: { label: 'Deduction', tone: 'danger' },
};

export function DoctorCommissionModal({
  summary,
  canManage,
  fromDate,
  toDate,
  onClose,
  onChanged,
}: {
  summary: DoctorCommissionSummary;
  canManage: boolean;
  fromDate?: string;
  toDate?: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const toast = useToast();

  const entriesQ = useQuery(
    () => commissionApi.entries(summary.doctorId, { fromDate, toDate }),
    [summary.doctorId, fromDate, toDate],
  );
  const payoutsQ = useQuery(
    () => commissionApi.payouts(summary.doctorId, { fromDate, toDate }),
    [summary.doctorId, fromDate, toDate],
  );
  const accountsQ = useQuery(
    () => (canManage ? accountingApi.listAccounts({ type: 'ASSET', activeOnly: true }).catch(() => []) : Promise.resolve([])),
    [canManage],
  );

  // Payout form state (synced live when summary.outstanding changes so partial payouts NEVER show stale balance!)
  const [activeForm, setActiveForm] = useState<'none' | 'payout' | 'adjust'>('none');
  const [amount, setAmount] = useState(String(Math.max(0, summary.outstanding)));
  const [tdsRate, setTdsRate] = useState(String(summary.tdsRate ?? 15));
  const [method, setMethod] = useState<PayoutPaymentMethod>('BANK_TRANSFER');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');

  // Manual adjustment state
  const [adjType, setAdjType] = useState<AdjustmentType>('MANUAL_BONUS');
  // Only meaningful for an opening balance: a liability from before go-live must not land in the
  // current period just because that is when it was typed in.
  const [adjEffectiveDate, setAdjEffectiveDate] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjRef, setAdjRef] = useState('');
  const [adjDesc, setAdjDesc] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Print mode state
  const [printMode, setPrintMode] = useState<'none' | 'statement' | 'voucher'>('none');
  const [voucherToPrint, setVoucherToPrint] = useState<CommissionPayoutRow | null>(null);

  // Keep amount synced whenever summary.outstanding updates after a partial payout or manual adjustment!
  useEffect(() => {
    setAmount(String(Math.max(0, Number(summary.outstanding.toFixed(2)))));
  }, [summary.outstanding]);

  useEffect(() => {
    setTdsRate(String(summary.tdsRate ?? 15));
  }, [summary.tdsRate, summary.doctorId]);

  const cashBankOptions = useMemo(() => {
    const list = accountsQ.data ?? [];
    return list
      .filter((a) => {
        const sub = (a.subType || '').toUpperCase();
        const code = a.code || '';
        return sub.includes('CASH') || sub.includes('BANK') || sub.includes('WALLET') || code.startsWith('10');
      })
      .map((a) => ({
        value: String(a.id),
        label: `${a.code} — ${a.name}`,
        description: a.subType || a.accountType,
      }));
  }, [accountsQ.data]);

  const numericAmount = Number(amount);
  const numericTds = Number(tdsRate);
  const validTds = Number.isFinite(numericTds) && numericTds >= 0 && numericTds <= 100;
  const computedTds =
    Number.isFinite(numericAmount) && numericAmount > 0 && validTds
      ? Math.round(numericAmount * numericTds) / 100
      : 0;
  const computedNet =
    Number.isFinite(numericAmount) && numericAmount > 0 ? Math.max(0, Math.round((numericAmount - computedTds) * 100) / 100) : 0;

  const payoutInvalid =
    !amount ||
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0 ||
    numericAmount > summary.outstanding + 0.001 ||
    !validTds;

  const numericAdj = Number(adjAmount);
  const adjInvalid = !adjAmount || !Number.isFinite(numericAdj) || numericAdj <= 0 || !adjDesc.trim();

  const triggerPrintStatement = () => {
    setVoucherToPrint(null);
    setPrintMode('statement');
    printThenClear(() => setPrintMode('none'), 120);
  };

  const triggerPrintVoucher = (p: CommissionPayoutRow) => {
    setVoucherToPrint(p);
    setPrintMode('voucher');
    printThenClear(() => {
      setPrintMode('none');
      setVoucherToPrint(null);
    }, 120);
  };

  const recordPayout = async () => {
    setSaving(true);
    setError(null);
    try {
      const created = await commissionApi.recordPayout({
        doctorId: summary.doctorId,
        amount: numericAmount,
        method,
        tdsRate: numericTds,
        paymentAccountId: paymentAccountId ? Number(paymentAccountId) : null,
        reference: reference || undefined,
        note: note || undefined,
      });
      toast.success(
        t('Payout {voucher} recorded (Net {net}, TDS {tds})', {
          voucher: created.voucherNumber || `#${created.id}`,
          net: formatMoney(created.netPaidAmount),
          tds: formatMoney(created.tdsAmount),
        }),
      );
      setActiveForm('none');
      setReference('');
      setNote('');
      payoutsQ.refetch();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Unable to record payout'));
    } finally {
      setSaving(false);
    }
  };

  const recordAdjustment = async () => {
    setSaving(true);
    setError(null);
    try {
      await commissionApi.createAdjustment({
        doctorId: summary.doctorId,
        entryType: adjType,
        amount: numericAdj,
        reference: adjRef || undefined,
        description: adjDesc.trim(),
        effectiveDate: adjType === 'OPENING_BALANCE' && adjEffectiveDate ? adjEffectiveDate : undefined,
      });
      toast.success(
        adjType === 'OPENING_BALANCE'
          ? t('Opening balance recorded')
          : adjType === 'MANUAL_BONUS'
            ? t('Commission bonus added')
            : t('Commission deduction recorded'),
      );
      setActiveForm('none');
      setAdjAmount('');
      setAdjRef('');
      setAdjDesc('');
      entriesQ.refetch();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Unable to record adjustment'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={summary.doctorName}
        description={t('Referral commission ledger, auto-clawbacks, IRD Section 88 TDS settlements, and printable statements.')}
        icon={<Receipt className="h-4 w-4" />}
        badge={
          summary.panNumber ? (
            <Badge tone="info">PAN {summary.panNumber}</Badge>
          ) : (
            <Badge tone="warning">{t('PAN Missing')}</Badge>
          )
        }
        size="xl"
      >
        <div className="space-y-5">
          {/* Doctor Profile & Tax Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/40 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
              {summary.specialization && <span className="font-medium text-foreground">{summary.specialization}</span>}
              <span>NMC: <strong className="font-mono text-foreground">{summary.nmcNumber || '—'}</strong></span>
              <span>
                IRD PAN:{' '}
                {summary.panNumber ? (
                  <strong className="font-mono text-foreground">{summary.panNumber}</strong>
                ) : (
                  <Badge tone="warning">{t('PAN Missing')}</Badge>
                )}
              </span>
              <span>
                Default: <strong className="text-foreground">{summary.commissionRate != null ? `${summary.commissionRate}%` : 'Rules only'}</strong>
                {' · '}TDS: <strong className="text-foreground">{summary.tdsRate}%</strong>
              </span>
              {(summary.bankName || summary.bankAccountNumber) && (
                <span className="inline-flex items-center gap-1">
                  <Landmark className="h-3.5 w-3.5" aria-hidden />
                  {summary.bankName || 'Bank'} {summary.bankAccountNumber ? `(${summary.bankAccountNumber})` : ''}
                </span>
              )}
              {summary.excludeReferralTests && (
                <Badge tone="info">{t('Outsourced Tests Excluded')}</Badge>
              )}
            </div>
            <Button variant="secondary" size="sm" onClick={triggerPrintStatement}>
              <Printer className="h-3.5 w-3.5" aria-hidden />
              {t('Print Statement')}
            </Button>
          </div>

          {/* 5-Card KPI Strip */}
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted">{t('Gross Earned')}</p>
              <p className="text-base font-semibold text-foreground">{formatMoney(summary.grossEarned)}</p>
              <p className="text-[11px] text-muted">{summary.referralCount} {t('referrals')}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted">{t('Clawbacks / Refunds')}</p>
              <p className="text-base font-semibold text-danger">-{formatMoney(summary.totalClawbacks)}</p>
              <p className="text-[11px] text-muted">{t('Auto-reversed')}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted">{t('Net Earned')}</p>
              <p className="text-base font-semibold text-foreground">{formatMoney(summary.totalEarned)}</p>
              <p className="text-[11px] text-success">
                {t('Collected')}: {formatMoney(summary.collectedCommission)}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted">{t('Paid (Gross)')}</p>
              <p className="text-base font-semibold text-foreground">{formatMoney(summary.totalPaid)}</p>
              <p className="text-[11px] text-muted">
                TDS: {formatMoney(summary.totalTdsWithheld)}
              </p>
            </div>
            <div className="rounded-md border border-warning/40 bg-warning/5 p-3">
              <p className="text-xs font-medium text-warning">{t('Payable Balance')}</p>
              <p className="text-base font-bold text-warning">{formatMoney(summary.outstanding)}</p>
              {summary.uncollectedCommission > 0 && (
                <p className="text-[11px] text-muted">
                  {t('Uncollected')}: {formatMoney(summary.uncollectedCommission)}
                </p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          {canManage && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {summary.outstanding > 0 && (
                  <Button
                    variant={activeForm === 'payout' ? 'primary' : 'primary'}
                    onClick={() => {
                      setError(null);
                      setActiveForm(activeForm === 'payout' ? 'none' : 'payout');
                    }}
                  >
                    <Receipt className="h-4 w-4" aria-hidden />
                    {t('Record Settlement Payout')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setError(null);
                    setActiveForm(activeForm === 'adjust' ? 'none' : 'adjust');
                  }}
                >
                  <PlusCircle className="h-4 w-4" aria-hidden />
                  {t('Manual Bonus / Deduction')}
                </Button>
              </div>

              {/* Payout Form with Live Nepal IRD TDS Split */}
              {activeForm === 'payout' && (
                <div className="space-y-4 rounded-lg border border-border bg-surface-muted/30 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-foreground">
                      {t('Commission Settlement & IRD TDS Withholding')}
                    </p>
                    {!summary.panNumber && (
                      <span className="inline-flex items-center gap-1 text-xs text-warning">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
                        {t('Add doctor PAN before IRD e-TDS filing')}
                      </span>
                    )}
                  </div>
                  {error && <Alert tone="danger">{error}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label={t('Gross Settlement Amount (NPR)')}
                      type="number"
                      step="any"
                      min={0.01}
                      max={summary.outstanding}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      hint={t('Clears GL 2200 Payable. Max: {max}', { max: formatMoney(summary.outstanding) })}
                    />
                    <div>
                      <Input
                        label={t('IRD TDS Rate % (Section 88)')}
                        type="number"
                        step="any"
                        min={0}
                        max={100}
                        value={tdsRate}
                        onChange={(e) => setTdsRate(e.target.value)}
                      />
                      <div className="mt-1.5 flex gap-1.5">
                        {[
                          { label: '15% IRD Std', val: '15' },
                          { label: '1.5% VAT Firm', val: '1.5' },
                          { label: '0% Exempt', val: '0' },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => setTdsRate(preset.val)}
                            className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted hover:border-primary hover:text-primary"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {numericAmount > summary.outstanding + 0.001 && (
                    <Alert tone="warning">
                      {t('Exceeds outstanding balance of {amount}.', { amount: formatMoney(summary.outstanding) })}
                    </Alert>
                  )}

                  {/* Live 3-Line GL Split Preview */}
                  <div className="rounded-md border border-primary/25 bg-primary/5 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Calculator className="h-3.5 w-3.5" aria-hidden />
                      {t('Live Settlement & Accounting GL Breakdown')}
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-muted block">{t('Gross Settled (DR 2200)')}</span>
                        <span className="text-sm font-semibold text-foreground">{formatMoney(Number.isFinite(numericAmount) ? numericAmount : 0)}</span>
                      </div>
                      <div>
                        <span className="text-muted block">{t('IRD TDS Withheld (CR 2110)')}</span>
                        <span className="text-sm font-semibold text-danger">-{formatMoney(computedTds)} ({validTds ? numericTds : 0}%)</span>
                      </div>
                      <div>
                        <span className="text-muted block">{t('Net Disbursed (CR Cash/Bank)')}</span>
                        <span className="text-sm font-bold text-success">{formatMoney(computedNet)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select
                      label={t('Payment Method')}
                      options={PAYOUT_METHOD_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
                      value={method}
                      onChange={(e) => setMethod(e.target.value as PayoutPaymentMethod)}
                    />
                    <Combobox
                      label={t('Disbursement GL Account (optional)')}
                      placeholder={t('Auto-select by payment method…')}
                      options={cashBankOptions}
                      value={paymentAccountId}
                      onChange={setPaymentAccountId}
                      clearable
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label={t('Bank / Cheque / ConnectIPS Ref (optional)')}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="e.g. IPS-2026-8842 / Chq #004512"
                    />
                    <Input
                      label={t('Narration / Note (optional)')}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Monthly settlement for Shrawan"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setActiveForm('none')}>
                      {t('Cancel')}
                    </Button>
                    <Button onClick={recordPayout} loading={saving} disabled={payoutInvalid}>
                      {t('Post Payout & GL Entry')}
                    </Button>
                  </div>
                </div>
              )}

              {/* Manual Adjustment Form */}
              {activeForm === 'adjust' && (
                <div className="space-y-3 rounded-lg border border-border bg-surface-muted/30 p-4">
                  <p className="text-sm font-semibold text-foreground">{t('Manual Bonus or Clawback Deduction')}</p>
                  {error && <Alert tone="danger">{error}</Alert>}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Select
                      label={t('Adjustment Type')}
                      options={[
                        { value: 'MANUAL_BONUS', label: t('Manual Bonus (+)') },
                        { value: 'MANUAL_DEDUCTION', label: t('Manual Deduction / Clawback (-)') },
                        { value: 'OPENING_BALANCE', label: t('Opening Balance — owed before go-live') },
                      ]}
                      value={adjType}
                      onChange={(e) => setAdjType(e.target.value as AdjustmentType)}
                    />
                    <Input
                      label={t('Amount (NPR)')}
                      type="number"
                      step="any"
                      min={0.01}
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                    />
                    {adjType === 'OPENING_BALANCE' ? (
                      <Input
                        label={t('Owed as of')}
                        type="date"
                        value={adjEffectiveDate}
                        onChange={(e) => setAdjEffectiveDate(e.target.value)}
                        hint={t('The date this was already owed, so it posts to the right period.')}
                      />
                    ) : null}
                    <Input
                      label={t('Reference (optional)')}
                      value={adjRef}
                      onChange={(e) => setAdjRef(e.target.value)}
                      placeholder="e.g. Q3-BONUS"
                    />
                  </div>
                  <Textarea
                    label={t('Reason / Audit Narration')}
                    value={adjDesc}
                    onChange={(e) => setAdjDesc(e.target.value)}
                    placeholder={t('Explain why this bonus or deduction is being posted (auto-posted to GL 5040/2200)')}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setActiveForm('none')}>
                      {t('Cancel')}
                    </Button>
                    <Button onClick={recordAdjustment} loading={saving} disabled={adjInvalid}>
                      {t('Post Adjustment')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Commission Entries Table */}
          <div>
            <p className="mb-2 text-sm font-semibold text-foreground">
              {t('Commission Ledger ({count})', { count: entriesQ.data?.length ?? 0 })}
            </p>
            {entriesQ.loading && !entriesQ.data ? (
              <LoadingState />
            ) : entriesQ.data && entriesQ.data.length === 0 ? (
              <p className="rounded-md border border-border p-4 text-center text-sm text-muted">
                {t('No entries in selected period.')}
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="border-b border-border text-left text-label uppercase text-muted">
                      <th className="px-3 py-2">{t('Type')}</th>
                      <th className="px-3 py-2">{t('Invoice / Ref')}</th>
                      <th className="px-3 py-2">{t('Patient / Details')}</th>
                      <th className="px-3 py-2">{t('Bill Status')}</th>
                      <th className="px-3 py-2 text-right">{t('Base')}</th>
                      <th className="px-3 py-2 text-right">{t('Rate')}</th>
                      <th className="px-3 py-2 text-right">{t('Commission')}</th>
                      <th className="px-3 py-2">{t('Date')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entriesQ.data?.map((e) => {
                      const badge = ENTRY_BADGE[e.entryType] ?? { label: e.entryType, tone: 'info' as const };
                      const isNeg = e.commissionAmount < 0;
                      return (
                        <tr key={e.id} className="border-b border-border last:border-0">
                          <td className="px-3 py-2 whitespace-nowrap">
                            <Badge tone={badge.tone}>{t(badge.label)}</Badge>
                          </td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            <div>{e.invoiceNumber || e.reference || '—'}</div>
                            {e.journalEntryId && (
                              <span className="text-[10px] text-muted">JE #{e.journalEntryId}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 max-w-[220px]">
                            {e.patientName && <div className="font-medium text-foreground truncate">{e.patientName}</div>}
                            {e.description && (
                              <div className="text-[11px] text-muted truncate" title={e.description}>
                                {e.description}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {e.invoicePaymentStatus ? (
                              <Badge
                                tone={
                                  e.invoicePaymentStatus === 'PAID'
                                    ? 'success'
                                    : e.invoicePaymentStatus === 'CANCELLED'
                                      ? 'danger'
                                      : 'warning'
                                }
                              >
                                {e.invoicePaymentStatus}
                              </Badge>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">{formatMoney(e.baseAmount)}</td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">{e.rate}%</td>
                          <td
                            className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${
                              isNeg ? 'text-danger' : 'text-foreground'
                            }`}
                          >
                            {formatMoney(e.commissionAmount)}
                          </td>
                          <td className="px-3 py-2 text-muted whitespace-nowrap">{dt(e.earnedAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Payout History with Printable Vouchers */}
          <div>
            <p className="mb-2 text-sm font-semibold text-foreground">
              {t('Payout & TDS History ({count})', { count: payoutsQ.data?.length ?? 0 })}
            </p>
            {payoutsQ.loading && !payoutsQ.data ? (
              <LoadingState />
            ) : payoutsQ.data && payoutsQ.data.length === 0 ? (
              <p className="rounded-md border border-border p-4 text-center text-sm text-muted">
                {t('No payouts recorded yet.')}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="border-b border-border text-left text-label uppercase text-muted">
                      <th className="px-3 py-2">{t('Voucher')}</th>
                      <th className="px-3 py-2 text-right">{t('Gross')}</th>
                      <th className="px-3 py-2 text-right">{t('TDS')}</th>
                      <th className="px-3 py-2 text-right">{t('Net Paid')}</th>
                      <th className="px-3 py-2">{t('Method / Account')}</th>
                      <th className="px-3 py-2">{t('Date / By')}</th>
                      <th className="px-3 py-2 text-right">{t('Voucher')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payoutsQ.data?.map((p) => (
                      <tr key={p.id} className="border-b border-border last:border-0">
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          <div className="font-medium text-foreground">{p.voucherNumber || `CMP-${p.id}`}</div>
                          {p.journalEntryId && <span className="text-[10px] text-muted">JE #{p.journalEntryId}</span>}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">{formatMoney(p.amount)}</td>
                        <td className="px-3 py-2 text-right text-danger">
                          {formatMoney(p.tdsAmount)} <span className="text-muted">({p.tdsRate}%)</span>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-success">{formatMoney(p.netPaidAmount)}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1">
                            <Building2 className="h-3 w-3 text-muted" aria-hidden />
                            {t(PAYMENT_METHOD_LABEL[p.method])}
                          </div>
                          {(p.paymentAccountName || p.reference) && (
                            <div className="text-[11px] text-muted">
                              {[p.paymentAccountName, p.reference].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-muted whitespace-nowrap">
                          <div>{dt(p.paidAt)}</div>
                          <div className="text-[10px]">{p.paidBy}</div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button variant="secondary" size="sm" onClick={() => triggerPrintVoucher(p)}>
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                            {t('Print')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {printMode === 'statement' && (
        <DoctorStatementPrintView
          summary={summary}
          entries={entriesQ.data ?? []}
          payouts={payoutsQ.data ?? []}
          fromDate={fromDate}
          toDate={toDate}
        />
      )}
      {printMode === 'voucher' && voucherToPrint && <PayoutVoucherPrintView payout={voucherToPrint} />}
    </>
  );
}
