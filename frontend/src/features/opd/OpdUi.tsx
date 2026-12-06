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
  FlatCheckInIcon,
  FlatDoctorDeskIcon,
  FlatEmergencySirenIcon,
  FlatFlowArrowIcon,
  FlatQueueTvIcon,
  FlatReceptionDeskIcon,
  FlatRxPadIcon,
  FlatStethoscopeIcon,
  FlatTriageVitalsIcon,
} from './OpdFlatIcons';
import type { OpdStats, OpdTriagePriority, OpdVisitStatus, OpdVisitType } from './types';

export type OpdTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

const TONE_ICON_STYLES: Record<OpdTone, string> = {
  primary: 'bg-primary/10 text-primary border-primary/20',
  success: 'bg-success/10 text-success border-success/20',
  warning: 'bg-warning/15 text-warning border-warning/25',
  danger: 'bg-danger/10 text-danger border-danger/20',
  neutral: 'bg-surface-muted text-muted-foreground border-border',
};

const TONE_VALUE_STYLES: Record<OpdTone, string> = {
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-foreground',
};

export function OpdPageMotion({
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

export function OpdKpiGrid({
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

export interface OpdKpiCardProps {
  label: string;
  value?: ReactNode;
  numericValue?: number;
  formatValue?: (n: number) => string;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: OpdTone;
  highlight?: boolean;
  loading?: boolean;
  className?: string;
}

export function OpdKpiCard({
  label,
  value,
  numericValue,
  formatValue,
  subtitle,
  icon,
  tone = 'primary',
  highlight = false,
  loading = false,
  className,
}: OpdKpiCardProps) {
  const skipMotion = isTestEnv();

  return (
    <StaggerItem>
      <motion.div
        whileHover={skipMotion ? undefined : { y: -2 }}
        transition={SPRING_SNAPPY}
        className={cn(
          'relative h-full overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-border/80',
          className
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
              TONE_ICON_STYLES[tone]
            )}
          >
            {icon}
          </motion.div>
        </div>

        {loading ? (
          <div className="mt-2.5 space-y-2">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-3.5 w-36" />
          </div>
        ) : (
          <>
            <div
              className={cn(
                'mt-2 text-2xl font-bold tracking-tight tabular-nums',
                highlight ? TONE_VALUE_STYLES[tone] : 'text-foreground'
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
    </StaggerItem>
  );
}

/** Interactive 5-Step OPD Clinical Flow Direction Pipeline showing how patients move end-to-end. */
export function OpdFlowPipeline({
  currentPath,
  stats,
}: {
  currentPath: string;
  stats?: OpdStats | null;
}) {
  const t = useT();
  const skipMotion = isTestEnv();

  const activeIndex = currentPath.startsWith('/app/opd/triage')
    ? 1
    : currentPath.startsWith('/app/opd/doctor-desk')
      ? 2
      : currentPath.startsWith('/app/opd/consult')
        ? 3
        : currentPath.startsWith('/app/opd/display')
          ? 4
          : 0;

  const steps = [
    {
      step: 1,
      title: t('Register & Token'),
      subtitle: t('Check-in & fee'),
      to: '/app/opd',
      count: stats?.waitingCount,
      icon: FlatReceptionDeskIcon,
    },
    {
      step: 2,
      title: t('Nursing Triage'),
      subtitle: t('Vitals, BMI & acuity'),
      to: '/app/opd/triage',
      count: stats?.vitalsDoneCount,
      icon: FlatTriageVitalsIcon,
    },
    {
      step: 3,
      title: t('Doctor Desk'),
      subtitle: t('Call queued tokens'),
      to: '/app/opd/doctor-desk',
      count: stats?.inConsultationCount,
      icon: FlatDoctorDeskIcon,
    },
    {
      step: 4,
      title: t('Consult EMR & Orders'),
      subtitle: t('SOAP, Rx, Lab, Scan'),
      to: '/app/opd/doctor-desk',
      count: undefined,
      icon: FlatRxPadIcon,
    },
    {
      step: 5,
      title: t('Queue TV & Done'),
      subtitle: t('Live screen & slip'),
      to: '/app/opd/display',
      count: stats ? stats.completedCount + stats.admittedCount : undefined,
      icon: FlatQueueTvIcon,
    },
  ];

  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto border-t border-border/70 bg-surface-muted/35 px-3 py-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      aria-label={t('OPD clinical workflow direction')}
    >
      <span className="hidden xl:inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-500/10 border border-rose-500/20 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
        {t('OPD Flow')}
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
                    : 'border-border/80 bg-surface hover:border-primary/35 hover:bg-surface-muted/50'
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
                      isCurrent ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
                    )}
                  >
                    {s.step}. {s.title}
                  </span>
                  {s.count !== undefined && s.count > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[9px] font-extrabold tabular-nums',
                        isCurrent
                          ? 'bg-rose-500 text-white'
                          : 'bg-primary/10 text-primary'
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
                  isPast ? 'text-success' : isCurrent ? 'text-rose-500' : 'text-muted-foreground/60'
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

/** Per-patient progress stepper showing exact live position from Check-In to Sign-Off. */
export function OpdVisitJourneyBar({
  status,
  variant = 'compact',
}: {
  status: OpdVisitStatus;
  variant?: 'compact' | 'full';
}) {
  const t = useT();
  const skipMotion = isTestEnv();

  if (status === 'CANCELLED') {
    return (
      <span className="inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
        {t('Visit Cancelled')}
      </span>
    );
  }

  const stageIndex =
    status === 'WAITING'
      ? 0
      : status === 'VITALS_DONE'
        ? 1
        : status === 'IN_CONSULTATION'
          ? 2
          : 3;

  // "Checked In" rather than "Registered": the latter is the patients module's registration-date
  // label and carries that meaning in the dictionary.
  const labels =
    status === 'ADMITTED_TO_IPD'
      ? [t('Checked In'), t('Vitals Done'), t('Doctor Consult'), t('Admitted IPD')]
      : [t('Checked In'), t('Vitals Done'), t('Doctor Consult'), t('Completed')];

  if (variant === 'compact') {
    return (
      <div className="flex items-center gap-1" title={t('Stage: {stage}', { stage: labels[stageIndex] ?? '' })}>
        {labels.map((lbl, idx) => {
          const done = idx < stageIndex || (idx === 3 && stageIndex === 3);
          const current = idx === stageIndex && stageIndex < 3;
          return (
            <div key={lbl} className="flex items-center gap-1">
              <span
                className={cn(
                  'inline-flex h-2 w-2 rounded-full transition-colors',
                  done
                    ? 'bg-success'
                    : current
                      ? 'bg-rose-500 ring-2 ring-rose-500/30 animate-pulse'
                      : 'bg-border'
                )}
              />
              {idx < labels.length - 1 && (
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
    <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 px-3 py-2 overflow-x-auto">
      {labels.map((lbl, idx) => {
        const done = idx < stageIndex || (idx === 3 && stageIndex === 3);
        const current = idx === stageIndex && stageIndex < 3;
        return (
          <div key={lbl} className="flex flex-1 items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {done ? (
                <FlatCheckInIcon className="h-4 w-4 shrink-0" />
              ) : (
                <span
                  className={cn(
                    'flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold',
                    current
                      ? 'bg-rose-500 text-white ring-2 ring-rose-500/30'
                      : 'border border-border bg-surface text-muted-foreground'
                  )}
                >
                  {idx + 1}
                </span>
              )}
              <span
                className={cn(
                  'text-[11px] font-semibold whitespace-nowrap',
                  done ? 'text-success' : current ? 'text-foreground font-bold' : 'text-muted'
                )}
              >
                {lbl}
              </span>
            </div>
            {idx < labels.length - 1 && (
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

/** Animated Rose ECG heartbeat waveform SVG for nursing triage & live monitoring headers. */
export function OpdAnimatedEcgWave({ className = 'h-6 w-20' }: { className?: string }) {
  const skipMotion = isTestEnv();
  return (
    <svg viewBox="0 0 120 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M2 16 H26 L34 6 L42 26 L50 12 L56 16 H78 L86 4 L94 28 L102 14 L108 16 H118"
        stroke="#FDA4AF"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {skipMotion ? (
        <path
          d="M2 16 H26 L34 6 L42 26 L50 12 L56 16 H78 L86 4 L94 28 L102 14 L108 16 H118"
          stroke="#F43F5E"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <motion.path
          d="M2 16 H26 L34 6 L42 26 L50 12 L56 16 H78 L86 4 L94 28 L102 14 L108 16 H118"
          stroke="#F43F5E"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0.2, pathOffset: 0 }}
          animate={{ pathLength: [0.25, 0.75, 0.25], pathOffset: [0, 0.75, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
    </svg>
  );
}

/** Guided directional banner prompting the clinician or nurse to the recommended next step. */
export function OpdNextStepBanner({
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

export function OpdFilterPill({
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
      whileTap={isTestEnv() ? undefined : { scale: 0.96 }}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
        active
          ? activeStyle
          : 'border-border bg-surface-muted/70 text-muted-foreground hover:bg-surface-muted hover:text-foreground',
        className
      )}
    >
      {children}
    </motion.button>
  );
}

export function OpdPulseLoader({
  label,
  className,
}: {
  label?: string;
  className?: string;
}) {
  const t = useT();
  const text = label ?? t('Loading outpatient desk...');
  return (
    <div className={cn('flex flex-col items-center justify-center py-12 px-4 text-center', className)}>
      <div className="relative flex h-14 w-14 items-center justify-center">
        <motion.span
          aria-hidden="true"
          animate={{ scale: [1, 1.38, 1], opacity: [0.5, 0, 0.5] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full border-2 border-rose-500/40 bg-rose-500/10"
        />
        <motion.div
          animate={{ y: [-2, 2, -2], rotate: [-4, 4, -4] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface shadow-card"
        >
          <FlatStethoscopeIcon className="h-6 w-6" />
        </motion.div>
      </div>
      <p className="mt-3 text-xs font-semibold text-foreground">{text}</p>
      <div className="mt-2 h-1 w-28 overflow-hidden rounded-full bg-surface-muted">
        <motion.div
          animate={{ x: ['-100%', '220%'] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
          className="h-full w-1/2 rounded-full bg-rose-500"
        />
      </div>
    </div>
  );
}

export function OpdTableSkeleton({
  columns,
  rows = 6,
}: {
  columns: number;
  rows?: number;
}) {
  const widths = [78, 62, 74, 54, 68, 84, 58, 72];
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-border/60 last:border-0" aria-hidden="true">
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={cIdx} className="px-4 py-3.5">
              <div className="space-y-1.5">
                <Skeleton
                  className="h-3.5"
                  style={{ width: `${widths[(rIdx + cIdx) % widths.length]}%` }}
                />
                {cIdx === 0 && <Skeleton className="h-2.5 w-2/3 opacity-70" />}
              </div>
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function OpdCardGridSkeleton({
  count = 6,
  className = 'grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={className} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <Skeleton className="h-7 w-16 rounded-lg" />
          </div>
          <Skeleton className="h-3 w-full" />
          <div className="pt-2 border-t border-border/60 flex items-center justify-between">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OpdEmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-12 px-4 text-center', className)}>
      <motion.div
        animate={isTestEnv() ? undefined : { y: [-2, 3, -2] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-muted/70 shadow-sm"
      >
        {icon}
      </motion.div>
      <p className="mt-3 text-sm font-bold text-foreground">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-muted">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<OpdVisitStatus, { label: string; cls: string }> = {
  WAITING: { label: 'Waiting', cls: 'bg-warning/15 text-warning border-warning/30' },
  VITALS_DONE: { label: 'Triage Done', cls: 'bg-primary/10 text-primary border-primary/25' },
  IN_CONSULTATION: { label: 'In Consultation', cls: 'bg-success/15 text-success border-success/30' },
  COMPLETED: { label: 'Completed', cls: 'bg-surface-muted text-muted-foreground border-border' },
  ADMITTED_TO_IPD: { label: 'Admitted (IPD)', cls: 'bg-danger/10 text-danger border-danger/25' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-surface-muted text-muted-foreground border-border opacity-70' },
};

/** The English label of an OPD visit status, as a `t()` key. */
export function opdStatusLabel(status: OpdVisitStatus): string {
  return (STATUS_STYLES[status] ?? STATUS_STYLES.WAITING).label;
}

export function OpdStatusBadge({ status }: { status: OpdVisitStatus }) {
  const t = useT();
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.WAITING;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', cfg.cls)}>
      {status === 'IN_CONSULTATION' && <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />}
      {t(cfg.label)}
    </span>
  );
}

const PRIORITY_STYLES: Record<OpdTriagePriority, { label: string; cls: string }> = {
  ROUTINE: { label: 'Routine', cls: 'bg-surface-muted text-muted-foreground border-border' },
  URGENT: { label: 'Urgent', cls: 'bg-warning/15 text-warning border-warning/30' },
  EMERGENCY: { label: 'Emergency', cls: 'bg-danger text-danger-foreground border-danger shadow-sm' },
};

const VISIT_TYPE_LABELS: Record<OpdVisitType, string> = {
  NEW: 'New Consultation',
  FOLLOW_UP: 'Follow-Up Visit',
  REVIEW: 'Report Review',
  EMERGENCY: 'Emergency',
};

/** The English label of a visit type, as a `t()` key — the same wording the registration form offers. */
export function opdVisitTypeLabel(type: OpdVisitType): string {
  return VISIT_TYPE_LABELS[type] ?? type;
}

/** The English label of a triage priority, as a `t()` key. */
export function opdPriorityLabel(priority: OpdTriagePriority): string {
  return (PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.ROUTINE).label;
}

export function OpdPriorityBadge({ priority }: { priority: OpdTriagePriority }) {
  const t = useT();
  const cfg = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.ROUTINE;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider', cfg.cls)}>
      {priority === 'EMERGENCY' && <FlatEmergencySirenIcon className="h-3.5 w-3.5" />}
      {t(cfg.label)}
    </span>
  );
}

export function isVitalAbnormal(v: {
  bpSystolic?: number | null;
  bpDiastolic?: number | null;
  pulseBpm?: number | null;
  temperatureC?: number | null;
  spo2Percent?: number | null;
  respiratoryRate?: number | null;
} | null | undefined): boolean {
  if (!v) return false;
  if (v.bpSystolic != null && (v.bpSystolic >= 140 || v.bpSystolic < 90)) return true;
  if (v.bpDiastolic != null && (v.bpDiastolic >= 90 || v.bpDiastolic < 60)) return true;
  if (v.pulseBpm != null && (v.pulseBpm > 105 || v.pulseBpm < 55)) return true;
  if (v.temperatureC != null && (v.temperatureC >= 38.0 || v.temperatureC < 35.5)) return true;
  if (v.spo2Percent != null && v.spo2Percent < 94) return true;
  if (v.respiratoryRate != null && (v.respiratoryRate > 22 || v.respiratoryRate < 12)) return true;
  return false;
}
