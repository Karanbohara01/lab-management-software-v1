import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  AnimatedNumber,
  StaggerContainer,
  StaggerItem,
  SPRING_SNAPPY,
  isTestEnv,
} from '@/components/ui/motion';
import {
  FlatApproveStampIcon,
  FlatFlowArrowIcon,
  FlatLabOrderIcon,
  FlatLabReportIcon,
  FlatQcChartIcon,
  FlatResultEntryIcon,
  FlatSampleTubeIcon,
} from './PathologyFlatIcons';

export type PathologyTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

const TONE_ICON_STYLES: Record<PathologyTone, string> = {
  primary: 'bg-primary/10 text-primary border-primary/20',
  success: 'bg-success/10 text-success border-success/20',
  warning: 'bg-warning/15 text-warning border-warning/25',
  danger: 'bg-danger/10 text-danger border-danger/20',
  neutral: 'bg-surface-muted text-muted-foreground border-border',
};

const TONE_VALUE_STYLES: Record<PathologyTone, string> = {
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-foreground',
};

export function PathologyPageMotion({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  if (isTestEnv()) {
    return <div className={cn('space-y-4', className)}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={cn('space-y-4', className)}
    >
      {children}
    </motion.div>
  );
}

export function PathologyKpiGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div data-print-hide>
      <StaggerContainer className={className}>{children}</StaggerContainer>
    </div>
  );
}

export interface PathologyKpiCardProps {
  label: string;
  value?: ReactNode;
  numericValue?: number;
  formatValue?: (n: number) => string;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: PathologyTone;
  highlight?: boolean;
  loading?: boolean;
  onClick?: () => void;
  active?: boolean;
  className?: string;
}

export function PathologyKpiCard({
  label,
  value,
  numericValue,
  formatValue,
  subtitle,
  icon,
  tone = 'primary',
  highlight = false,
  loading = false,
  onClick,
  active = false,
  className,
}: PathologyKpiCardProps) {
  const skipMotion = isTestEnv();

  const cardInner = (
    <motion.div
      whileHover={skipMotion ? undefined : { y: -2 }}
      transition={SPRING_SNAPPY}
      className={cn(
        'relative h-full overflow-hidden rounded-xl border bg-surface p-4 shadow-card transition-colors',
        active ? 'border-rose-500/60 ring-1 ring-rose-500/30' : 'border-border hover:border-border/80',
        onClick && 'cursor-pointer text-left w-full',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted truncate">
          {label}
        </span>
        <motion.div
          whileHover={skipMotion ? undefined : { rotate: [-3, 3, 0], scale: 1.06 }}
          transition={{ duration: 0.35 }}
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
            TONE_ICON_STYLES[tone],
          )}
        >
          {icon}
        </motion.div>
      </div>

      {loading ? (
        <div className="mt-2.5 space-y-2">
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-3.5 w-32" />
        </div>
      ) : (
        <>
          <div
            className={cn(
              'mt-2 text-2xl font-bold tracking-tight tabular-nums',
              highlight ? TONE_VALUE_STYLES[tone] : 'text-foreground',
            )}
          >
            {numericValue !== undefined ? (
              <AnimatedNumber value={numericValue} format={formatValue} />
            ) : (
              value
            )}
          </div>
          {subtitle && (
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
              {subtitle}
            </div>
          )}
        </>
      )}
    </motion.div>
  );

  return (
    <StaggerItem>
      {onClick ? (
        <button type="button" onClick={onClick} className="block h-full w-full text-left">
          {cardInner}
        </button>
      ) : (
        cardInner
      )}
    </StaggerItem>
  );
}

/** Interactive 5-Stage Specimen-to-Report Clinical Workflow Direction Ribbon. */
export function PathologyFlowPipeline({
  currentPath,
  sampleCounts,
  resultCounts,
}: {
  currentPath: string;
  sampleCounts?: Record<string, number> | null;
  resultCounts?: Record<string, number> | null;
}) {
  const t = useT();
  const skipMotion = isTestEnv();

  const activeIndex = currentPath.startsWith('/app/orders')
    ? 0
    : currentPath.startsWith('/app/samples')
      ? 1
      : currentPath.startsWith('/app/results')
        ? 2
        : currentPath.startsWith('/app/reports')
          ? 3
          : currentPath.startsWith('/app/qc')
            ? 4
            : 0;

  const samplePending = sampleCounts
    ? (sampleCounts.AWAITING_COLLECTION ?? 0) + (sampleCounts.COLLECTED ?? 0)
    : undefined;
  const resultsPending = resultCounts
    ? (resultCounts.PENDING ?? 0) + (resultCounts.ENTERED ?? 0) + (resultCounts.VERIFIED ?? 0)
    : undefined;

  const steps = [
    {
      step: 1,
      title: t('Lab Orders'),
      subtitle: t('Requisition & pricing'),
      to: '/app/orders',
      count: undefined,
      icon: FlatLabOrderIcon,
    },
    {
      step: 2,
      title: t('Sample Collection'),
      subtitle: t('Phlebotomy & receive'),
      to: '/app/samples',
      count: samplePending,
      icon: FlatSampleTubeIcon,
    },
    {
      step: 3,
      title: t('Results & Verify'),
      subtitle: t('Entry, verify & sign'),
      to: '/app/results',
      count: resultsPending,
      icon: FlatResultEntryIcon,
    },
    {
      step: 4,
      title: t('Reports & Deliver'),
      subtitle: t('PDF, portal & SMS'),
      to: '/app/reports',
      count: undefined,
      icon: FlatLabReportIcon,
    },
    {
      step: 5,
      title: t('Quality Control'),
      subtitle: t('Westgard & L-J rules'),
      to: '/app/qc',
      count: undefined,
      icon: FlatQcChartIcon,
    },
  ];

  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto border-t border-border/70 bg-surface-muted/35 px-3 py-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      aria-label={t('Pathology clinical workflow direction')}
    >
      <span className="hidden xl:inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/20 bg-rose-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
        {t('Lab Flow')}
      </span>
      {steps.map((s, idx) => {
        const Icon = s.icon;
        const isCurrent = idx === activeIndex;
        const isPast = idx < activeIndex;

        return (
          <div key={s.step} className="flex items-center gap-1.5 shrink-0">
            <Link
              to={s.to}
              className={cn(
                'group flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-all',
                isCurrent
                  ? 'border-rose-500/40 bg-rose-500/5 shadow-sm ring-1 ring-rose-500/20'
                  : isPast
                    ? 'border-success/30 bg-success/5 hover:border-success/50'
                    : 'border-border/80 bg-surface hover:border-primary/35 hover:bg-surface-muted/50',
              )}
            >
              <motion.div
                whileHover={skipMotion ? undefined : { scale: 1.12, rotate: -4 }}
                transition={SPRING_SNAPPY}
                className="relative flex h-6 w-6 shrink-0 items-center justify-center"
              >
                <Icon className="h-5 w-5" />
                {isCurrent && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-surface animate-ping" />
                )}
              </motion.div>
              <div className="leading-tight">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-[11px] font-bold whitespace-nowrap',
                      isCurrent ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground',
                    )}
                  >
                    {s.step}. {s.title}
                  </span>
                  {s.count !== undefined && s.count > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[9px] font-extrabold tabular-nums',
                        isCurrent ? 'bg-rose-500 text-white' : 'bg-primary/10 text-primary',
                      )}
                    >
                      {s.count}
                    </span>
                  )}
                </div>
                <p className="hidden md:block text-[10px] text-muted whitespace-nowrap">{s.subtitle}</p>
              </div>
            </Link>

            {idx < steps.length - 1 && (
              <motion.span
                aria-hidden="true"
                animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                transition={{
                  duration: 1.6,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: idx * 0.2,
                }}
                className={cn(
                  'inline-flex shrink-0 items-center',
                  isPast ? 'text-success' : isCurrent ? 'text-rose-500' : 'text-muted-foreground/60',
                )}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </motion.span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Per-specimen / result / report visual stage tracker. */
export function PathologyJourneyBar({
  mode,
  status,
  variant = 'compact',
}: {
  mode: 'sample' | 'result' | 'report';
  status: string;
  variant?: 'compact' | 'full';
}) {
  const t = useT();
  const skipMotion = isTestEnv();

  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center rounded-md bg-danger/10 px-2 py-0.5 text-[10px] font-semibold text-danger">
        {t('Rejected · Needs Recollection')}
      </span>
    );
  }

  const labels =
    mode === 'sample'
      ? [t('Awaiting'), t('Collected'), t('In Lab')]
      : mode === 'result'
        ? [t('Pending'), t('Entered'), t('Verified'), t('Approved')]
        : [t('Generated'), t('Released'), t('Delivered')];

  const stageIndex =
    mode === 'sample'
      ? status === 'AWAITING_COLLECTION'
        ? 0
        : status === 'COLLECTED'
          ? 1
          : 2
      : mode === 'result'
        ? status === 'PENDING'
          ? 0
          : status === 'ENTERED'
            ? 1
            : status === 'VERIFIED'
              ? 2
              : 3
        : status === 'GENERATED'
          ? 0
          : status === 'RELEASED'
            ? 1
            : 2;

  const lastIndex = labels.length - 1;

  if (variant === 'compact') {
    return (
      <div className="flex items-center gap-1" title={t('Stage: {stage}', { stage: labels[stageIndex] ?? '' })}>
        {labels.map((lbl, idx) => {
          const done = idx < stageIndex || (idx === lastIndex && stageIndex === lastIndex);
          const current = idx === stageIndex && stageIndex < lastIndex;
          return (
            <div key={lbl} className="flex items-center gap-1">
              <span
                className={cn(
                  'inline-flex h-2 w-2 rounded-full transition-colors',
                  done
                    ? 'bg-success'
                    : current
                      ? 'bg-rose-500 ring-2 ring-rose-500/30 animate-pulse'
                      : 'bg-border',
                )}
              />
              {idx < lastIndex && (
                <span className={cn('h-0.5 w-3 rounded-full', idx < stageIndex ? 'bg-success' : 'bg-border')} />
              )}
            </div>
          );
        })}
        <span className="ml-1 text-[10px] font-semibold text-muted-foreground whitespace-nowrap">
          {labels[stageIndex]}
        </span>
      </div>
    );
  }

  return (
    <div
      data-print-hide
      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 px-3 py-2 overflow-x-auto"
    >
      {labels.map((lbl, idx) => {
        const done = idx < stageIndex || (idx === lastIndex && stageIndex === lastIndex);
        const current = idx === stageIndex && stageIndex < lastIndex;
        return (
          <div key={lbl} className="flex flex-1 items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {done ? (
                <FlatApproveStampIcon className="h-4 w-4 shrink-0" />
              ) : (
                <span
                  className={cn(
                    'flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold',
                    current
                      ? 'bg-rose-500 text-white ring-2 ring-rose-500/30'
                      : 'border border-border bg-surface text-muted-foreground',
                  )}
                >
                  {idx + 1}
                </span>
              )}
              <span
                className={cn(
                  'text-[11px] font-semibold whitespace-nowrap',
                  done ? 'text-success' : current ? 'text-foreground font-bold' : 'text-muted',
                )}
              >
                {lbl}
              </span>
            </div>
            {idx < lastIndex && (
              <div className="relative h-0.5 flex-1 min-w-[16px] overflow-hidden rounded-full bg-border">
                <motion.div
                  initial={skipMotion ? false : { width: 0 }}
                  animate={{ width: idx < stageIndex ? '100%' : current ? '50%' : '0%' }}
                  transition={{ duration: 0.4 }}
                  className={cn('h-full rounded-full', idx < stageIndex ? 'bg-success' : 'bg-rose-500')}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Animated Rose analyzer telemetry waveform SVG for QC & Lab status headers. */
export function PathologyAnimatedAnalyzerWave({ className = 'h-6 w-20' }: { className?: string }) {
  const skipMotion = isTestEnv();
  return (
    <svg viewBox="0 0 120 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M2 16 H22 L30 7 L38 25 L46 10 L54 22 L62 16 H84 L92 6 L100 26 L108 14 L118 16"
        stroke="#FDA4AF"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {skipMotion ? (
        <path
          d="M2 16 H22 L30 7 L38 25 L46 10 L54 22 L62 16 H84 L92 6 L100 26 L108 14 L118 16"
          stroke="#F43F5E"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <motion.path
          d="M2 16 H22 L30 7 L38 25 L46 10 L54 22 L62 16 H84 L92 6 L100 26 L108 14 L118 16"
          stroke="#F43F5E"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0.25, pathOffset: 0 }}
          animate={{ pathLength: [0.25, 0.75, 0.25], pathOffset: [0, 0.75, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
    </svg>
  );
}

export function PathologyNextStepBanner({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <motion.div
      data-print-hide
      initial={isTestEnv() ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-surface">
          {icon ?? <FlatFlowArrowIcon className="h-5 w-5" />}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-foreground">{title}</p>
          <p className="text-[11px] text-muted">{description}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>
    </motion.div>
  );
}

export function PathologyFilterPill({
  active,
  onClick,
  children,
  className,
  tone = 'primary',
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  tone?: 'primary' | 'warning' | 'danger';
}) {
  const activeStyle =
    tone === 'danger'
      ? 'bg-danger text-danger-foreground shadow-sm border-danger'
      : tone === 'warning'
        ? 'bg-warning text-warning-foreground shadow-sm border-warning'
        : 'bg-primary text-primary-foreground shadow-sm border-primary';

  return (
    <motion.button
      type="button"
      // Which filter is on was conveyed by colour alone, so it reached nobody using a screen
      // reader. These sets are mutually exclusive, and aria-pressed is right for that — the ARIA
      // practices' own example of mutually-exclusive pressed buttons is a text-alignment toolbar —
      // without taking on the roving-tabindex keyboard model that radio semantics would oblige.
      aria-pressed={active}
      whileTap={isTestEnv() ? undefined : { scale: 0.96 }}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
        active
          ? activeStyle
          : 'border-border bg-surface-muted/70 text-muted-foreground hover:bg-surface-muted hover:text-foreground',
        className,
      )}
    >
      {children}
    </motion.button>
  );
}
