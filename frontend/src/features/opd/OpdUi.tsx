import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  AnimatedNumber,
  StaggerContainer,
  StaggerItem,
  SPRING_SNAPPY,
  isTestEnv,
} from '@/components/ui/motion';
import { FlatStethoscopeIcon } from './OpdFlatIcons';
import type { OpdTriagePriority, OpdVisitStatus, OpdVital } from './types';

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
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
              TONE_ICON_STYLES[tone]
            )}
          >
            {icon}
          </div>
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
  label = 'Loading outpatient desk...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-12 px-4 text-center', className)}>
      <div className="relative flex h-14 w-14 items-center justify-center">
        <motion.span
          aria-hidden="true"
          animate={{ scale: [1, 1.35, 1], opacity: [0.45, 0, 0.45] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full border-2 border-primary/40 bg-primary/10"
        />
        <motion.div
          animate={{ y: [-2, 2, -2], rotate: [-4, 4, -4] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface shadow-card"
        >
          <FlatStethoscopeIcon className="h-6 w-6" />
        </motion.div>
      </div>
      <p className="mt-3 text-xs font-semibold text-foreground">{label}</p>
      <div className="mt-2 h-1 w-28 overflow-hidden rounded-full bg-surface-muted">
        <motion.div
          animate={{ x: ['-100%', '220%'] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
          className="h-full w-1/2 rounded-full bg-primary"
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

export function OpdStatusBadge({ status }: { status: OpdVisitStatus }) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.WAITING;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', cfg.cls)}>
      {status === 'IN_CONSULTATION' && <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />}
      {cfg.label}
    </span>
  );
}

const PRIORITY_STYLES: Record<OpdTriagePriority, { label: string; cls: string }> = {
  ROUTINE: { label: 'Routine', cls: 'bg-surface-muted text-muted-foreground border-border' },
  URGENT: { label: 'Urgent', cls: 'bg-warning/15 text-warning border-warning/30' },
  EMERGENCY: { label: 'Emergency', cls: 'bg-danger text-danger-foreground border-danger shadow-sm' },
};

export function OpdPriorityBadge({ priority }: { priority: OpdTriagePriority }) {
  const cfg = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.ROUTINE;
  return (
    <span className={cn('inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider', cfg.cls)}>
      {cfg.label}
    </span>
  );
}

export function isVitalAbnormal(v: OpdVital | null | undefined): boolean {
  if (!v) return false;
  if (v.bpSystolic != null && (v.bpSystolic >= 140 || v.bpSystolic < 90)) return true;
  if (v.bpDiastolic != null && (v.bpDiastolic >= 90 || v.bpDiastolic < 60)) return true;
  if (v.pulseBpm != null && (v.pulseBpm > 105 || v.pulseBpm < 55)) return true;
  if (v.temperatureC != null && (v.temperatureC >= 38.0 || v.temperatureC < 35.5)) return true;
  if (v.spo2Percent != null && v.spo2Percent < 94) return true;
  if (v.respiratoryRate != null && (v.respiratoryRate > 22 || v.respiratoryRate < 12)) return true;
  return false;
}
