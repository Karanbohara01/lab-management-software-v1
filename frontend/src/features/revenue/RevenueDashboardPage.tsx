import { useEffect, useState } from 'react';
import { Building2, Clock, FlaskConical, Stethoscope, BedDouble, Pill, Scan, Sparkles, Smile, Info, Printer } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { branchesApi } from '@/features/branches/api';
import { doctorsApi } from '@/features/doctors/api';
import { pathologyOpsApi } from '@/features/pathologyOps/api';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { LinkFrom } from '@/lib/navigation';
import { revenueApi } from './api';
import { useRevenueWindow } from './useRevenueWindow';
import { REVENUE_PRESET_LABEL, type Granularity } from './types';
import { RevenueFilters } from './components/RevenueFilters';
import { RevenueKpis } from './components/RevenueKpis';
import { ProfitabilityPanel } from './components/ProfitabilityPanel';
import { BilledVsCollectedChart } from './components/BilledVsCollectedChart';
import { PaymentMethodPanel } from './components/PaymentMethodPanel';
import { BreakdownPanels } from './components/BreakdownPanels';
import { TransactionRegisters, type AgingFilterKey } from './components/TransactionRegisters';
import { formatDateRange } from '@/components/ui/DateRangePicker';
import { useT } from '@/i18n';

/** "4 Nov 2026" or "1 Nov – 30 Nov 2026", from the window the server actually resolved. */
function periodLabel(from: string, to: string): string {
  return formatDateRange({ from, to }) ?? `${from} – ${to}`;
}

const AGING_STYLES: Record<string, { border: string; badge: string }> = {
  '0_30': { border: 'border-emerald-200 dark:border-emerald-900/50 hover:border-emerald-400', badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  '31_60': { border: 'border-amber-200 dark:border-amber-900/50 hover:border-amber-400', badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  '61_90': { border: 'border-orange-200 dark:border-orange-900/50 hover:border-orange-400', badge: 'bg-orange-500/10 text-orange-700 dark:text-orange-400' },
  '91_PLUS': { border: 'border-rose-200 dark:border-rose-900/50 hover:border-rose-400', badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-400' },
};

/**
 * Revenue management: what the laboratory billed, what it collected, and what it is still owed —
 * for any day or date range, with every figure aggregated on the server from invoices, payments
 * and refunds.
 */
export function RevenueDashboardPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasPharmacy, hasRadiology, hasDermatology, hasDental, hasAnyHospitalModule } = useModuleAccess();
  const canReadPatients = hasPermission(PERMISSIONS.PATIENT_READ);
  const window = useRevenueWindow();
  const key = JSON.stringify(window.query);

  const [granularity, setGranularity] = useState<Granularity | undefined>(undefined);
  const [agingJump, setAgingJump] = useState<{ key: AgingFilterKey; seq: number } | null>(null);

  // Reset chart granularity to server default whenever the reporting window changes.
  useEffect(() => {
    setGranularity(undefined);
  }, [key]);

  const branches = useQuery(() => branchesApi.list(true), [], { cacheKey: 'revenue:branches' });
  const doctors = useQuery(
    () => doctorsApi.list({ activeOnly: true }).then((p) => p.content).catch(() => []),
    [],
    { cacheKey: 'revenue:doctors' },
  );
  const partners = useQuery(
    () => pathologyOpsApi.listPartners().catch(() => []),
    [],
    { cacheKey: 'revenue:partners' },
  );
  const summary = useQuery(() => revenueApi.summary(window.query), [key], { cacheKey: `revenue-summary:${key}` });
  const hospitalSummary = useQuery(
    () => (hasAnyHospitalModule ? revenueApi.hospitalSummary(window.query) : Promise.resolve(null)),
    [key, hasAnyHospitalModule],
    { cacheKey: hasAnyHospitalModule ? `hospital-revenue:${key}` : undefined },
  );
  const trend = useQuery(
    () => revenueApi.trend(window.query, granularity),
    [key, granularity],
    { cacheKey: `revenue-trend:${key}:${granularity ?? 'auto'}` },
  );
  const breakdown = useQuery(() => revenueApi.breakdown(window.query), [key], { cacheKey: `revenue-breakdown:${key}` });

  const period = summary.data?.period;
  const label = period ? periodLabel(period.from, period.to) : null;
  const activeGranularity = granularity ?? trend.data?.granularity ?? 'DAY';

  // Build enabled hospital department cards so Grand Hospital Total ALWAYS reconciles exactly to visible cards.
  const enabledDepartments = hospitalSummary.data
    ? [
        {
          key: 'pathology',
          title: t('Pathology / Lab'),
          icon: FlaskConical,
          tone: 'text-violet-600 dark:text-violet-400',
          data: hospitalSummary.data.pathology,
        },
        ...(hasOpd && hospitalSummary.data.opd
          ? [
              {
                key: 'opd',
                title: t('Outpatient (OPD)'),
                icon: Stethoscope,
                tone: 'text-rose-600 dark:text-rose-400',
                data: hospitalSummary.data.opd,
              },
            ]
          : []),
        ...(hasIpd
          ? [
              {
                key: 'ipd',
                title: t('IPD Admissions'),
                icon: BedDouble,
                tone: 'text-indigo-600 dark:text-indigo-400',
                data: hospitalSummary.data.ipd,
              },
            ]
          : []),
        ...(hasPharmacy
          ? [
              {
                key: 'pharmacy',
                title: t('Pharmacy POS'),
                icon: Pill,
                tone: 'text-emerald-600 dark:text-emerald-400',
                data: hospitalSummary.data.pharmacy,
              },
            ]
          : []),
        ...(hasRadiology
          ? [
              {
                key: 'radiology',
                title: t('Radiology'),
                icon: Scan,
                tone: 'text-cyan-600 dark:text-cyan-400',
                data: hospitalSummary.data.radiology,
              },
            ]
          : []),
        ...(hasDermatology && hospitalSummary.data.dermatology
          ? [
              {
                key: 'dermatology',
                title: t('Dermatology'),
                icon: Sparkles,
                tone: 'text-pink-600 dark:text-pink-400',
                data: hospitalSummary.data.dermatology,
              },
            ]
          : []),
        ...(hasDental && hospitalSummary.data.dental
          ? [
              {
                key: 'dental',
                title: t('Dental & Oral Surgery'),
                icon: Smile,
                tone: 'text-sky-600 dark:text-sky-400',
                data: hospitalSummary.data.dental,
              },
            ]
          : []),
      ]
    : [];

  const grandBilled = enabledDepartments.reduce((acc, d) => acc + d.data.billed, 0);
  const grandCollected = enabledDepartments.reduce((acc, d) => acc + d.data.collected, 0);
  const grandOutstanding = enabledDepartments.reduce((acc, d) => acc + d.data.outstanding, 0);

  const agingBuckets = summary.data?.outstanding.aging ?? [];
  const hasAgingDues = (summary.data?.outstanding.amount ?? 0) > 0 && agingBuckets.length > 0;

  return (
    <>
      <SectionWorkspaceHeader
        section="finance"
        active="revenue"
        title={t('Revenue')}
        description={t('Billed, collected and outstanding — aggregated from invoices, payments and refunds.')}
        actions={
          <LinkFrom to={`/app/revenue/report${window.search}`} target="_blank" rel="noopener">
            <Button>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print revenue report')}
            </Button>
          </LinkFrom>
        }
      />

      <Card className="mb-4 min-w-0">
        <RevenueFilters
          window={window}
          branches={branches.data ?? []}
          showBranch={(branches.data?.length ?? 0) > 1}
          doctors={doctors.data ?? []}
          partners={partners.data ?? []}
        />
        {label && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5 text-body-sm">
            <span className="text-muted">{t('Showing')}</span>
            <span className="font-semibold text-foreground">{label}</span>
            <span className="text-muted">
              · {t(period!.days === 1 ? '{count} day' : '{count} days', { count: period!.days })}
              {window.preset ? ` · ${t(REVENUE_PRESET_LABEL[window.preset])}` : ''} · {t('days as they fall in')}{' '}
              {period!.zone.replace('_', ' ')}
            </span>
          </div>
        )}
      </Card>

      {summary.loading && !summary.data ? (
        <LoadingState label={t('Totalling the period…')} />
      ) : summary.error ? (
        <ErrorState message={summary.error} onRetry={summary.refetch} />
      ) : summary.data ? (
        <div className="grid min-w-0 gap-4">
          {hasAnyHospitalModule && enabledDepartments.length > 0 && (
            <Card className="min-w-0">
              <CardHeader
                title={t('Unified Hospital Revenue Rollup')}
                description={t('Period billed & paid across enabled departments; due figures reflect all-time open balances.')}
                action={
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                    <Building2 className="h-3.5 w-3.5" aria-hidden />
                    {t('All Departments')}
                  </span>
                }
              />
              <CardBody>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                  {enabledDepartments.map((dept) => {
                    const Icon = dept.icon;
                    return (
                      <div
                        key={dept.key}
                        className="flex flex-col justify-between rounded-xl border border-border bg-surface-muted/35 p-3.5 space-y-2 transition-colors hover:border-primary/30 hover:bg-surface-muted/55"
                      >
                        <div className="flex items-start justify-between gap-2 text-xs font-semibold text-foreground">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <Icon className={`h-3.5 w-3.5 shrink-0 ${dept.tone}`} aria-hidden />
                            <span className="truncate">{dept.title}</span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-muted border border-border/70 tabular-nums">
                            {dept.data.transactionCount} {t('txns')}
                          </span>
                        </div>
                        <div className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                          {formatMoney(dept.data.billed)}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-[11px] tabular-nums">
                          <span className="whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-400">
                            {t('Paid')}: {formatMoney(dept.data.collected)}
                          </span>
                          <span
                            className={
                              dept.data.outstanding > 0
                                ? 'whitespace-nowrap font-semibold text-rose-600 dark:text-rose-400'
                                : 'whitespace-nowrap text-muted'
                            }
                          >
                            {t('All-time due')}: {formatMoney(dept.data.outstanding)}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  <div className="flex flex-col justify-between rounded-xl border-2 border-indigo-200 bg-indigo-50/70 p-3.5 space-y-2 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <div className="flex items-center justify-between text-xs font-bold text-indigo-900 dark:text-indigo-200">
                      <span>{t('Grand Hospital Total')}</span>
                    </div>
                    <div className="text-xl font-black tracking-tight text-indigo-950 dark:text-indigo-100 tabular-nums">
                      {formatMoney(grandBilled)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-indigo-200/70 pt-2 text-[11px] font-semibold dark:border-indigo-800/50 tabular-nums">
                      <span className="whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                        {t('Paid')}: {formatMoney(grandCollected)}
                      </span>
                      <span
                        className={
                          grandOutstanding > 0
                            ? 'whitespace-nowrap text-rose-600 dark:text-rose-400'
                            : 'whitespace-nowrap text-muted'
                        }
                      >
                        {t('All-time due')}: {formatMoney(grandOutstanding)}
                      </span>
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          )}

          <RevenueKpis summary={summary.data} />

          {summary.data.profitability && (
            <ProfitabilityPanel
              profitability={summary.data.profitability}
              netCollected={summary.data.netCollected}
              branchScoped={window.branchId != null}
            />
          )}

          {summary.data.cancelled.issuedThenCancelledCount > 0 && (
            <Alert tone="info">
              {t(
                summary.data.cancelled.issuedThenCancelledCount === 1
                  ? '{count} invoice issued in this period has since been cancelled, for {amount}. Billed at the time was {billedAmount}; the figures above exclude the cancelled invoice.'
                  : '{count} invoices issued in this period have since been cancelled, for {amount}. Billed at the time was {billedAmount}; the figures above exclude the cancelled invoices.',
                {
                  count: summary.data.cancelled.issuedThenCancelledCount,
                  amount: formatMoney(summary.data.cancelled.issuedThenCancelledAmount),
                  billedAmount: formatMoney(summary.data.cancelled.billedAsIssued),
                },
              )}
            </Alert>
          )}

          <div className="grid min-w-0 gap-4 xl:grid-cols-[2fr_1fr]">
            <Card className="min-w-0">
              <CardHeader
                title={t('Billed against collected')}
                description={t('Bars are what was invoiced; the line is cash received. Click any daily bar to drill in.')}
                action={
                  <div className="inline-flex rounded-md border border-border bg-surface-muted/40 p-0.5 text-xs">
                    {(['DAY', 'WEEK', 'MONTH'] as Granularity[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGranularity(g)}
                        className={cn(
                          'rounded px-2.5 py-1 font-medium transition-colors',
                          activeGranularity === g
                            ? 'bg-surface text-primary shadow-sm'
                            : 'text-muted hover:text-foreground',
                        )}
                      >
                        {t(g === 'DAY' ? 'Day' : g === 'WEEK' ? 'Week' : 'Month')}
                      </button>
                    ))}
                  </div>
                }
              />
              {trend.loading && !trend.data ? (
                <LoadingState />
              ) : trend.error ? (
                <ErrorState message={trend.error} onRetry={trend.refetch} />
              ) : trend.data ? (
                <BilledVsCollectedChart
                  trend={trend.data}
                  onSelectDay={(day) => window.setRange({ from: day, to: day })}
                />
              ) : null}
            </Card>

            <Card className="min-w-0">
              <CardHeader title={t('Cash reconciliation')} description={t('What came in, by tender, cashier, and shift drawer.')} />
              <PaymentMethodPanel collections={summary.data.collections} />
            </Card>
          </div>

          <Card className="min-w-0">
            <CardHeader
              title={t('How the period adds up')}
              description={t('Each line is a separate measurement, not a step in one calculation.')}
            />
            <dl className="grid gap-x-8 gap-y-2 px-5 py-4 text-body-sm sm:grid-cols-2">
              {[
                ['Gross test charges', summary.data.billing.grossCharges, 'Every billed line at its full price, before any discount.'],
                ['Less discounts', summary.data.billing.totalDiscounts, 'Per-line plus whole-invoice discounts.'],
                ...((summary.data.billing.b2bDiscounts ?? 0) > 0
                  ? [['B2B wholesale discounts', summary.data.billing.b2bDiscounts!, 'Contract partner discount deducted from payable receivables.']]
                  : []),
                ['Net of discounts (subtotal)', summary.data.billing.subtotal, 'What the invoice lines came to.'],
                ['Taxable amount', summary.data.billing.taxableAmount, 'The VAT-exclusive base the laboratory earns on.'],
                ['VAT', summary.data.billing.taxAmount, 'Collected on the government’s behalf, not laboratory income.'],
                ['Total billed', summary.data.billing.totalBilled, 'Taxable amount plus VAT — the invoice face value.'],
                ['Collected in period', summary.data.collections.grossCollected, 'All payments taken during the period.'],
                ['Less refunds approved', summary.data.refunds.amount, 'Refunds approved during the period.'],
                ['Net collections', summary.data.netCollected, 'What the laboratory actually kept this period.'],
                ['Outstanding on these invoices', summary.data.billing.outstanding, 'Still unpaid (net of B2B wholesale discounts), as things stand today.'],
              ].map(([name, value, hint]) => (
                <div key={name as string} className="flex items-baseline justify-between gap-4 border-b border-border/60 pb-1.5">
                  <dt className="min-w-0">
                    <span className="text-foreground">{t(name as string)}</span>
                    <span className="block text-caption text-muted">{t(hint as string)}</span>
                  </dt>
                  <dd className="shrink-0 font-medium tabular-nums text-foreground">{formatMoney(value as number)}</dd>
                </div>
              ))}
            </dl>
            <p className="flex items-start gap-2 border-t border-border bg-surface-muted/50 px-5 py-3 text-caption text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                {t(
                  'Billed figures count invoices by the date they were issued. Collections count payments by the date the money arrived, and refunds by the date they were approved — so an invoice billed in one period can be collected in another.',
                )}{' '}
                {t(
                  summary.data.outstanding.invoiceCount === 1
                    ? 'All-time outstanding across every unpaid invoice is {amount} over {count} invoice.'
                    : 'All-time outstanding across every unpaid invoice is {amount} over {count} invoices.',
                  { amount: formatMoney(summary.data.outstanding.amount), count: summary.data.outstanding.invoiceCount },
                )}
              </span>
            </p>
          </Card>

          {hasAgingDues && (
            <Card className="min-w-0">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary" aria-hidden />
                    {t('Receivables Aging (All-Time Open Invoices)')}
                  </span>
                }
                description={t('Click any aging bucket to filter the Outstanding register below.')}
              />
              <CardBody>
                <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                  {agingBuckets.map((bucket) => {
                    const style = AGING_STYLES[bucket.key] ?? AGING_STYLES['0_30']!;
                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        onClick={() => {
                          setAgingJump({ key: bucket.key as AgingFilterKey, seq: Date.now() });
                          document.getElementById('revenue-registers')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                        }}
                        className={cn(
                          'flex flex-col justify-between rounded-xl border bg-surface p-3.5 text-left transition-colors',
                          style.border,
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', style.badge)}>
                            {t(bucket.label)}
                          </span>
                          <span className="text-xs text-muted tabular-nums">
                            {t(bucket.invoiceCount === 1 ? '{count} inv' : '{count} invs', { count: bucket.invoiceCount })}
                          </span>
                        </div>
                        <p className="mt-2 text-lg font-bold tabular-nums text-foreground">
                          {formatMoney(bucket.amount)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </CardBody>
            </Card>
          )}

          {breakdown.loading && !breakdown.data ? (
            <LoadingState />
          ) : breakdown.error ? (
            <ErrorState message={breakdown.error} onRetry={breakdown.refetch} />
          ) : breakdown.data ? (
            <BreakdownPanels breakdown={breakdown.data} canReadPatients={canReadPatients} />
          ) : null}

          <TransactionRegisters
            window={window.query}
            windowLabel={period ? `${period.from}_${period.to}` : 'period'}
            summary={summary.data}
            agingJump={agingJump}
          />
        </div>
      ) : null}
    </>
  );
}
