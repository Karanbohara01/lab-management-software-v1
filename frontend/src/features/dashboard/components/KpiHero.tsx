import type { ComponentType } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import {
  AnimatedNumber,
  SPRING_SNAPPY,
  isTestEnv,
  staggerContainerVariants,
  staggerItemVariants,
} from '@/components/ui/motion';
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
  label: string;
  rawValue: number;
  format?: (n: number) => string;
  isZero?: boolean;
  caption?: string;
  icon: ComponentType<{ className?: string }>;
  to?: string;
  permission?: string;
  tone?: 'neutral' | 'warning';
}

function MetricIcon({ icon: Icon, size = 'h-11 w-11' }: { icon: ComponentType<{ className?: string }>; size?: string }) {
  const skipMotion = isTestEnv();
  return (
    <motion.span
      whileHover={skipMotion ? undefined : { rotate: [-4, 4, 0], scale: 1.1 }}
      transition={{ duration: 0.35 }}
      className="flex shrink-0 items-center justify-center"
    >
      <Icon className={size} />
    </motion.span>
  );
}

/** The dominant "today at a glance" row — one primary metric, four supporting ones, with spring entrances and animated counters. */
export function KpiHero({ summary }: { summary: DashboardSummary }) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const t = useT();
  const skipMotion = isTestEnv();

  const secondary = ([
    {
      label: t("Today's orders"),
      rawValue: summary.todayOrders,
      isZero: summary.todayOrders === 0,
      icon: FlatDashOrdersIcon,
      to: '/app/orders',
      permission: 'LAB_ORDER_READ',
    },
    {
      label: t('Samples in lab'),
      rawValue: summary.samplesInLab,
      isZero: summary.samplesInLab === 0,
      caption:
        summary.pendingCollection > 0
          ? t('{count} awaiting collection', { count: summary.pendingCollection })
          : t('All collected'),
      icon: FlatDashSamplesIcon,
      to: '/app/samples',
      permission: 'SAMPLE_READ',
      tone: summary.pendingCollection > 0 ? 'warning' : 'neutral',
    },
    {
      label: t('Reports issued'),
      rawValue: summary.reportsToday,
      isZero: summary.reportsToday === 0,
      icon: FlatDashReportsIcon,
      to: '/app/reports',
      permission: 'REPORT_READ',
    },
    {
      label: t("Today's revenue"),
      rawValue: summary.todayRevenue,
      format: formatMoney,
      isZero: summary.todayRevenue === 0,
      caption:
        summary.outstandingBalance > 0
          ? t('{amount} outstanding', { amount: formatMoney(summary.outstandingBalance) })
          : t('Fully collected'),
      icon: FlatDashRevenueIcon,
      to: '/app/invoices',
      permission: 'PAYMENT_READ',
      tone: summary.outstandingBalance > 0 ? 'warning' : 'neutral',
    },
  ] as Metric[]).filter((m) => !m.permission || hasPermission(m.permission));

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial={skipMotion ? false : 'hidden'}
      animate="show"
      className="mb-5 flex flex-wrap gap-3"
    >
      <motion.button
        variants={staggerItemVariants}
        whileHover={skipMotion ? undefined : { y: -3 }}
        whileTap={skipMotion ? undefined : { scale: 0.985 }}
        transition={SPRING_SNAPPY}
        type="button"
        onClick={() => navigate('/app/patients')}
        className="group flex flex-[2_2_20rem] items-center gap-4 rounded-xl border border-primary/25 bg-gradient-to-br from-primary/[0.08] via-primary/[0.04] to-surface px-4 py-3.5 text-left shadow-card transition-all duration-150 hover:border-primary/45 hover:shadow-card-hover"
      >
        <MetricIcon icon={FlatDashPatientsIcon} size="h-12 w-12" />
        <div className="min-w-0">
          <span className="block text-sm font-medium text-muted">{t('Patients registered today')}</span>
          <p
            className={cn(
              'my-0.5 text-price tabular-nums',
              summary.todayPatients > 0 ? 'text-foreground' : 'text-muted-foreground/50',
            )}
          >
            <AnimatedNumber value={summary.todayPatients} />
          </p>
          <p className="text-xs text-muted">
            {t('{count} order(s) placed so far today', { count: summary.todayOrders })}
          </p>
        </div>
        {summary.todayPatients > 0 && (
          <span className="relative ml-auto flex h-2.5 w-2.5 shrink-0" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
          </span>
        )}
      </motion.button>

      {secondary.map((m) => (
        <motion.button
          key={m.label}
          variants={staggerItemVariants}
          whileHover={skipMotion ? undefined : { y: -3 }}
          whileTap={skipMotion ? undefined : { scale: 0.985 }}
          transition={SPRING_SNAPPY}
          type="button"
          onClick={m.to ? () => navigate(m.to!) : undefined}
          className={cn(
            'group flex flex-[1_1_11rem] items-center gap-3 rounded-xl border bg-surface px-3.5 py-3 text-left shadow-card transition-all duration-150 hover:border-primary/35 hover:shadow-card-hover',
            m.tone === 'warning' ? 'border-warning/35 bg-warning/[0.02]' : 'border-border',
          )}
        >
          <MetricIcon icon={m.icon} />
          <div className="min-w-0">
            <span className="block text-xs font-medium text-muted">{m.label}</span>
            <p
              className={cn(
                'my-0.5 text-2xl font-semibold leading-none tracking-tight tabular-nums',
                m.isZero ? 'text-muted-foreground/50' : 'text-foreground',
              )}
            >
              <AnimatedNumber value={m.rawValue} format={m.format} />
            </p>
            {m.caption && (
              <p className={cn('text-xs', m.tone === 'warning' ? 'text-warning' : 'text-muted')}>{m.caption}</p>
            )}
          </div>
        </motion.button>
      ))}
    </motion.div>
  );
}
