import type { ComponentType } from 'react';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { AnimatedNumber } from '@/components/ui/motion';
import { useAuth } from '@/features/auth/useAuth';
import type { DashboardSummary } from '../api';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import {
  FlatDashOrdersIcon,
  FlatDashPatientsIcon,
  FlatDashReportsIcon,
  FlatDashRevenueIcon,
  FlatDashSamplesIcon,
} from './DashboardFlatIcons';

interface Metric {
  id: string;
  label: string;
  rawValue: number;
  format?: (n: number) => string;
  isZero?: boolean;
  caption: string;
  captionTone?: 'muted' | 'success' | 'warning';
  icon: ComponentType<{ className?: string }>;
  to?: string;
  permission?: string;
}

/**
 * Balanced 5-column executive KPI strip.
 * Uniform clean card surfaces, disciplined 3-line internal rhythm, tabular numerals,
 * and restrained semantic cues only where action or attention is warranted.
 */
export function KpiHero({ summary }: { summary: DashboardSummary }) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const t = useT();

  const avgOrderValue =
    summary.todayOrders > 0 && summary.todayRevenue > 0
      ? Math.round(summary.todayRevenue / summary.todayOrders)
      : 0;
  const reportPct =
    summary.todayOrders > 0 ? Math.min(100, Math.round((summary.reportsToday / summary.todayOrders) * 100)) : 0;

  const metrics: Metric[] = (
    [
      {
        id: 'patients',
        label: t('Patients today'),
        rawValue: summary.todayPatients,
        isZero: summary.todayPatients === 0,
        caption:
          summary.todayAppointments > 0
            ? t('{count} appointments booked', { count: summary.todayAppointments })
            : t('{count} orders placed today', { count: summary.todayOrders }),
        captionTone: 'muted',
        icon: FlatDashPatientsIcon,
        to: '/app/patients',
      },
      {
        id: 'orders',
        label: t("Today's orders"),
        rawValue: summary.todayOrders,
        isZero: summary.todayOrders === 0,
        caption:
          avgOrderValue > 0
            ? t('Avg {amount} / order', { amount: formatMoney(avgOrderValue) })
            : t('Requisitions today'),
        captionTone: 'muted',
        icon: FlatDashOrdersIcon,
        to: '/app/orders',
        permission: 'LAB_ORDER_READ',
      },
      {
        id: 'samples',
        label: t('Samples in lab'),
        rawValue: summary.samplesInLab,
        isZero: summary.samplesInLab === 0,
        caption:
          summary.pendingCollection > 0
            ? t('{count} awaiting collection', { count: summary.pendingCollection })
            : t('All collected'),
        captionTone: summary.pendingCollection > 0 ? 'warning' : 'success',
        icon: FlatDashSamplesIcon,
        to: '/app/samples',
        permission: 'SAMPLE_READ',
      },
      {
        id: 'reports',
        label: t('Reports issued'),
        rawValue: summary.reportsToday,
        isZero: summary.reportsToday === 0,
        caption:
          summary.todayOrders > 0
            ? t('{pct}% of today\'s orders', { pct: reportPct })
            : t('Released today'),
        captionTone: reportPct >= 80 && summary.reportsToday > 0 ? 'success' : 'muted',
        icon: FlatDashReportsIcon,
        to: '/app/reports',
        permission: 'REPORT_READ',
      },
      {
        id: 'revenue',
        label: t("Today's revenue"),
        rawValue: summary.todayRevenue,
        format: formatMoney,
        isZero: summary.todayRevenue === 0,
        caption:
          summary.outstandingBalance > 0
            ? t('{amount} outstanding', { amount: formatMoney(summary.outstandingBalance) })
            : t('Fully collected'),
        captionTone: summary.outstandingBalance > 0 ? 'warning' : 'success',
        icon: FlatDashRevenueIcon,
        to: '/app/invoices',
        permission: 'PAYMENT_READ',
      },
    ] satisfies Metric[]
  ).filter((m) => !m.permission || hasPermission(m.permission));

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {metrics.map((m) => {
        const Icon = m.icon;
        return (
          <button
            key={m.id}
            type="button"
            onClick={m.to ? () => navigate(m.to!) : undefined}
            className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-4 text-left shadow-xs transition-colors hover:border-primary/40 hover:bg-surface-muted/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-muted">{m.label}</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-surface-muted/50">
                <Icon className="h-5 w-5" />
              </span>
            </div>

            <div className="mt-3">
              <p
                className={cn(
                  'truncate text-2xl font-semibold leading-tight tracking-tight tabular-nums',
                  m.isZero ? 'text-muted-foreground/60' : 'text-foreground',
                )}
              >
                <AnimatedNumber value={m.rawValue} format={m.format} />
              </p>
              <p
                className={cn(
                  'mt-1.5 flex items-center gap-1.5 truncate text-xs tabular-nums',
                  m.captionTone === 'warning'
                    ? 'font-medium text-amber-600 dark:text-amber-400'
                    : m.captionTone === 'success'
                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                      : 'text-muted',
                )}
              >
                {m.captionTone === 'success' && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                )}
                {m.captionTone === 'warning' && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
                )}
                <span className="truncate">{m.caption}</span>
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
