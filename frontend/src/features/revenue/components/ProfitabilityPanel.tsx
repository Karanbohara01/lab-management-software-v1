import { ArrowRight, BriefcaseMedical, FlaskConical, Info, Layers, TrendingUp, Wallet } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';
import { formatAmount, formatMoney } from '@/lib/money';
import { LinkFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { ProfitabilitySummary } from '../types';

function marginTone(pct: number | null): string {
  if (pct == null) return 'bg-surface-muted text-muted';
  if (pct >= 40) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400';
  if (pct >= 15) return 'bg-amber-500/15 text-amber-700 dark:text-amber-400';
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-400';
}

function pctLabel(pct: number | null): string {
  return pct == null ? '—' : `${pct.toFixed(1)}%`;
}

/**
 * Gross profit margin, referring-doctor commission (earned, paid, TDS, and payable),
 * reagent/pharmacy COGS, operating expenses, payroll, and cash retained after outflows.
 */
export function ProfitabilityPanel({
  profitability,
  netCollected,
  branchScoped,
}: {
  profitability: ProfitabilitySummary;
  netCollected: number;
  branchScoped: boolean;
}) {
  const t = useT();
  const p = profitability;
  const totalCogs = p.reagentCogs + p.pharmacyCogs;
  const totalOpex = p.operatingExpenses + p.payrollCost;

  // Stacked share bar over Net Revenue (clamped cleanly to 100%)
  const rev = p.netRevenue > 0 ? p.netRevenue : 0;
  const cogsPct = rev > 0 ? Math.min(100, (Math.max(0, totalCogs) / rev) * 100) : 0;
  const commPct = rev > 0 ? Math.min(100 - cogsPct, (Math.max(0, p.doctorCommissionEarned) / rev) * 100) : 0;
  const opexPct = rev > 0 ? Math.min(100 - cogsPct - commPct, (Math.max(0, totalOpex) / rev) * 100) : 0;
  const profitPct = rev > 0 ? Math.max(0, 100 - cogsPct - commPct - opexPct) : 0;

  const doctorRows = p.topDoctorCommissions ?? [];
  const docTotals = doctorRows.reduce(
    (acc, r) => ({
      earned: acc.earned + r.earnedInPeriod,
      paid: acc.paid + r.paidInPeriod,
      tds: acc.tds + r.tdsWithheldInPeriod,
      net: acc.net + r.netDisbursedInPeriod,
      payable: acc.payable + r.allTimePayable,
    }),
    { earned: 0, paid: 0, tds: 0, net: 0, payable: 0 },
  );

  return (
    <Card className="min-w-0">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" aria-hidden />
            {t('Profitability, Gross Margin & Doctor Commissions')}
          </span>
        }
        description={t(
          'Live P&L tying VAT-exclusive net revenue to Reagent BOM COGS, Pharmacy COGS, referring doctor commissions (earned & paid), operating expenses, and payroll.',
        )}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <LinkFrom
              to="/app/commissions"
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              {t('Doctor commissions')}
              <ArrowRight className="h-3 w-3" aria-hidden />
            </LinkFrom>
            <LinkFrom
              to="/app/accounting"
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              {t('Accounting')}
              <ArrowRight className="h-3 w-3" aria-hidden />
            </LinkFrom>
          </div>
        }
      />
      <CardBody className="space-y-5">
        {/* Top 4 Executive Profitability Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Gross Profit & Margin */}
          <div className="flex min-w-0 flex-col justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 sm:p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="flex items-start justify-between gap-2">
              <Tooltip content={t('Net revenue (ex-VAT & B2B discount) minus Reagent COGS, Pharmacy COGS, and Doctor Commissions accrued in this period.')}>
                <span className="cursor-help text-xs font-semibold text-foreground underline decoration-dotted underline-offset-2">
                  {t('Gross profit')}
                </span>
              </Tooltip>
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', marginTone(p.grossMarginPct))}>
                {pctLabel(p.grossMarginPct)} {t('margin')}
              </span>
            </div>
            <p className="mt-2 truncate text-price tabular-nums text-foreground" title={formatMoney(p.grossProfit)}>
              {formatMoney(p.grossProfit)}
            </p>
            <p className="mt-1.5 text-[11px] text-muted tabular-nums">
              {t('Net rev')} {formatMoney(p.netRevenue)} − {t('Direct costs')} {formatMoney(p.totalDirectCosts)}
            </p>
          </div>

          {/* 2. Doctor Commissions (Earned, Paid & Payable) */}
          <div className="flex min-w-0 flex-col justify-between rounded-xl border border-border bg-surface-muted/30 p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <Tooltip content={t('Commissions accrued on referrals in this period vs payouts disbursed to referring doctors (including Section 88 TDS withheld).')}>
                <span className="cursor-help inline-flex items-center gap-1.5 text-xs font-semibold text-foreground underline decoration-dotted underline-offset-2">
                  <BriefcaseMedical className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden />
                  {t('Paid to doctors')}
                </span>
              </Tooltip>
              <span className="shrink-0 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
                {t('Earned')}: {formatAmount(p.doctorCommissionEarned)}
              </span>
            </div>
            <p className="mt-2 truncate text-price tabular-nums text-foreground" title={formatMoney(p.doctorCommissionPaid)}>
              {formatMoney(p.doctorCommissionPaid)}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
              <span className="text-muted">
                {t('Net cash')}: {formatAmount(p.doctorCommissionNetPaid)}
                {p.doctorCommissionTds > 0 ? ` · TDS ${formatAmount(p.doctorCommissionTds)}` : ''}
              </span>
              <span className={p.doctorCommissionPayableAllTime > 0 ? 'font-semibold text-amber-700 dark:text-amber-400' : 'text-muted'}>
                {t('Payable')}: {formatAmount(p.doctorCommissionPayableAllTime)}
              </span>
            </div>
          </div>

          {/* 3. Direct COGS & Operating Costs */}
          <div className="flex min-w-0 flex-col justify-between rounded-xl border border-border bg-surface-muted/30 p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <Tooltip content={t('Reagent BOM consumption cost, Pharmacy batch COGS, approved Accounting operating expenses, and HR payroll cost for this period.')}>
                <span className="cursor-help inline-flex items-center gap-1.5 text-xs font-semibold text-foreground underline decoration-dotted underline-offset-2">
                  <FlaskConical className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden />
                  {t('COGS & OpEx')}
                </span>
              </Tooltip>
              <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted border border-border tabular-nums">
                {t('COGS')}: {formatAmount(totalCogs)}
              </span>
            </div>
            <p className="mt-2 truncate text-price tabular-nums text-foreground" title={formatMoney(totalCogs + totalOpex)}>
              {formatMoney(totalCogs + totalOpex)}
            </p>
            <p className="mt-1.5 text-[11px] text-muted tabular-nums">
              {t('Reagents')} {formatAmount(p.reagentCogs)} · {t('OpEx')} {formatAmount(p.operatingExpenses)} · {t('Payroll')} {formatAmount(p.payrollCost)}
            </p>
          </div>

          {/* 4. Net Operating Profit & Cash Retained */}
          <div className="flex min-w-0 flex-col justify-between rounded-xl border border-primary/35 bg-primary/[0.04] p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <Tooltip content={t('Gross profit less approved operating expenses and HR payroll. Cash retained below shows actual cash kept after doctor payouts, paid expenses, and paid payroll.')}>
                <span className="cursor-help inline-flex items-center gap-1.5 text-xs font-semibold text-foreground underline decoration-dotted underline-offset-2">
                  <Wallet className="h-3.5 w-3.5 text-primary" aria-hidden />
                  {t('Net operating profit')}
                </span>
              </Tooltip>
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', marginTone(p.netMarginPct))}>
                {pctLabel(p.netMarginPct)} {t('net')}
              </span>
            </div>
            <p
              title={formatMoney(p.netOperatingProfit)}
              className={cn(
                'mt-2 truncate text-price tabular-nums',
                p.netOperatingProfit < 0 ? 'text-danger' : 'text-foreground',
              )}
            >
              {formatMoney(p.netOperatingProfit)}
            </p>
            <p className="mt-1.5 text-[11px] text-muted tabular-nums">
              {t('Cash retained after outflows')}:{' '}
              <span className={cn('font-semibold', p.netCashAfterOutflows < 0 ? 'text-danger' : 'text-foreground')}>
                {formatMoney(p.netCashAfterOutflows)}
              </span>
            </p>
          </div>
        </div>

        {/* Visual Revenue Allocation Waterfall Bar */}
        {rev > 0 && (
          <div className="space-y-2 rounded-xl border border-border/80 bg-surface-muted/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <Layers className="h-3.5 w-3.5 text-primary" aria-hidden />
                {t('Where every NPR 100 of net revenue goes')}
              </span>
              <span className="text-muted tabular-nums">
                {t('Net revenue base')}: <strong className="text-foreground">{formatMoney(p.netRevenue)}</strong>
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-muted">
              {cogsPct > 0 && (
                <div
                  className="bg-violet-500 transition-all"
                  style={{ width: `${cogsPct}%` }}
                  title={`${t('Reagent & Pharmacy COGS')}: ${cogsPct.toFixed(1)}%`}
                />
              )}
              {commPct > 0 && (
                <div
                  className="bg-indigo-500 transition-all"
                  style={{ width: `${commPct}%` }}
                  title={`${t('Doctor commissions')}: ${commPct.toFixed(1)}%`}
                />
              )}
              {opexPct > 0 && (
                <div
                  className="bg-amber-500 transition-all"
                  style={{ width: `${opexPct}%` }}
                  title={`${t('OpEx & Payroll')}: ${opexPct.toFixed(1)}%`}
                />
              )}
              {profitPct > 0 && (
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${profitPct}%` }}
                  title={`${t('Net operating profit')}: ${profitPct.toFixed(1)}%`}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-violet-500" aria-hidden />
                {t('COGS')} {cogsPct.toFixed(1)}%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-500" aria-hidden />
                {t('Doctor commissions')} {commPct.toFixed(1)}%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden />
                {t('OpEx & Payroll')} {opexPct.toFixed(1)}%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                {t('Net profit')} {profitPct.toFixed(1)}%
              </span>
            </div>
          </div>
        )}

        {/* Dual Column P&L & Cash Outflow Reconciliation */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-border/80 bg-surface p-4">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-muted">
              {t('Accrual P&L & Margin Waterfall')}
            </h3>
            <dl className="space-y-1.5 text-body-sm">
              {[
                { label: t('Net earned revenue (ex-VAT & B2B discount)'), value: p.netRevenue },
                { label: t('Less reagent BOM COGS'), value: -p.reagentCogs, muted: p.reagentCogs === 0 },
                ...(p.pharmacyCogs > 0 ? [{ label: t('Less pharmacy batch COGS'), value: -p.pharmacyCogs }] : []),
                { label: t('Less doctor commission earned'), value: -p.doctorCommissionEarned, muted: p.doctorCommissionEarned === 0 },
                { label: `${t('Gross profit')} (${pctLabel(p.grossMarginPct)})`, value: p.grossProfit, strong: true },
                { label: t('Less operating expenses (approved)'), value: -p.operatingExpenses, muted: p.operatingExpenses === 0 },
                { label: t('Less staff payroll cost'), value: -p.payrollCost, muted: p.payrollCost === 0 },
                { label: `${t('Net operating profit')} (${pctLabel(p.netMarginPct)})`, value: p.netOperatingProfit, strong: true, accent: true },
              ].map((row) => (
                <div
                  key={row.label}
                  className={cn(
                    'flex items-baseline justify-between gap-4 border-b border-border/60 pb-1.5 last:border-b-0 last:pb-0',
                    row.strong && 'pt-1 font-semibold text-foreground',
                    row.muted && 'text-muted',
                  )}
                >
                  <dt>{row.label}</dt>
                  <dd
                    className={cn(
                      'shrink-0 tabular-nums',
                      row.accent && (row.value < 0 ? 'text-danger' : 'text-emerald-700 dark:text-emerald-400'),
                    )}
                  >
                    {row.value < 0 ? `− ${formatMoney(Math.abs(row.value))}` : formatMoney(row.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-xl border border-border/80 bg-surface p-4">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-muted">
              {t('Cash Flow After Outflows')}
            </h3>
            <dl className="space-y-1.5 text-body-sm">
              {[
                { label: t('Net cash collected (payments − refunds)'), value: netCollected },
                { label: t('Less cash paid to referring doctors (net of TDS)'), value: -p.doctorCommissionNetPaid, muted: p.doctorCommissionNetPaid === 0 },
                ...(p.doctorCommissionTds > 0
                  ? [{ label: t('Doctor commission TDS withheld (IRD Sec 88)'), value: p.doctorCommissionTds, infoOnly: true }]
                  : []),
                { label: t('Less operating expenses paid'), value: -p.operatingExpensesPaid, muted: p.operatingExpensesPaid === 0 },
                { label: t('Less staff payroll paid (net)'), value: -p.payrollNetPaid, muted: p.payrollNetPaid === 0 },
                { label: t('Net cash retained after outflows'), value: p.netCashAfterOutflows, strong: true, accent: true },
              ].map((row) => (
                <div
                  key={row.label}
                  className={cn(
                    'flex items-baseline justify-between gap-4 border-b border-border/60 pb-1.5 last:border-b-0 last:pb-0',
                    row.strong && 'pt-1 font-semibold text-foreground',
                    (row.muted || row.infoOnly) && 'text-muted',
                  )}
                >
                  <dt>{row.label}</dt>
                  <dd
                    className={cn(
                      'shrink-0 tabular-nums',
                      row.accent && (row.value < 0 ? 'text-danger' : 'text-primary'),
                    )}
                  >
                    {row.value < 0 ? `− ${formatMoney(Math.abs(row.value))}` : formatMoney(row.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Per-Doctor Commission Table (Earned vs Paid vs Payable) */}
        {doctorRows.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-foreground">
                  {t('Referring Doctor Commissions — Earned vs Paid')}
                </h3>
                <p className="text-[11px] text-muted">
                  {t('Period commission accrued, gross & net payouts disbursed, TDS withheld, and current unpaid balance.')}
                </p>
              </div>
              <LinkFrom
                to="/app/commissions"
                className="text-xs font-semibold text-primary hover:underline"
              >
                {t('Record payout →')}
              </LinkFrom>
            </div>
            <div className="touch-scroll overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/30 text-left text-[11px] font-semibold text-muted">
                    <th scope="col" className="px-4 py-2">{t('Referring doctor')}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t('Earned (period)')}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t('Paid gross')}</th>
                    <th scope="col" className="px-3 py-2 text-right hidden sm:table-cell">{t('TDS')}</th>
                    <th scope="col" className="px-3 py-2 text-right hidden md:table-cell">{t('Net cash paid')}</th>
                    <th scope="col" className="px-4 py-2 text-right">{t('All-time payable')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {doctorRows.map((row) => (
                    <tr key={row.doctorId} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-2 font-medium text-foreground">{row.doctorName}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground">{formatAmount(row.earnedInPeriod)}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                        {formatAmount(row.paidInPeriod)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted hidden sm:table-cell">
                        {formatAmount(row.tdsWithheldInPeriod)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground hidden md:table-cell">
                        {formatAmount(row.netDisbursedInPeriod)}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-2 text-right tabular-nums font-semibold',
                          row.allTimePayable > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-muted',
                        )}
                      >
                        {formatAmount(row.allTimePayable)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-surface-muted/40 font-semibold">
                    <td className="px-4 py-2 text-foreground">{t('Total ({count} doctors)', { count: doctorRows.length })}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">{formatAmount(docTotals.earned)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatAmount(docTotals.paid)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted hidden sm:table-cell">
                      {formatAmount(docTotals.tds)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground hidden md:table-cell">
                      {formatAmount(docTotals.net)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-amber-700 dark:text-amber-400">
                      {formatAmount(docTotals.payable)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {branchScoped && (
          <p className="flex items-start gap-2 rounded-lg border border-border/70 bg-surface-muted/40 px-3 py-2 text-[11px] text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              {t(
                'Revenue, Reagent/Pharmacy COGS, and Doctor Commissions Earned are filtered to the selected branch. Doctor Payouts, Operating Expenses, and Payroll are tracked at the organization level.',
              )}
            </span>
          </p>
        )}
      </CardBody>
    </Card>
  );
}
