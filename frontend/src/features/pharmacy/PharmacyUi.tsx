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
import { FlatCapsuleIcon } from './PharmacyFlatIcons';

export type PharmacyTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

const TONE_ICON_STYLES: Record<PharmacyTone, string> = {
  primary: 'bg-primary/10 text-primary border-primary/20',
  success: 'bg-success/10 text-success border-success/20',
  warning: 'bg-warning/15 text-warning border-warning/25',
  danger: 'bg-danger/10 text-danger border-danger/20',
  neutral: 'bg-surface-muted text-muted-foreground border-border',
};

const TONE_VALUE_STYLES: Record<PharmacyTone, string> = {
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-foreground',
};

/** Smooth entrance wrapper for Pharmacy routed workspaces. */
export function PharmacyPageMotion({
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

/** Staggered grid wrapper for Pharmacy KPI strips. */
export function PharmacyKpiGrid({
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

export interface PharmacyKpiCardProps {
  label: string;
  value: ReactNode;
  numericValue?: number;
  formatValue?: (n: number) => string;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: PharmacyTone;
  highlight?: boolean;
  loading?: boolean;
  className?: string;
}

/** Semantic theme-native KPI summary tile with Flat Icon support, AnimatedNumber & Skeleton loading. */
export function PharmacyKpiCard({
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
}: PharmacyKpiCardProps) {
  const skipMotion = isTestEnv();

  return (
    <StaggerItem>
      <motion.div
        whileHover={skipMotion ? undefined : { y: -2 }}
        transition={SPRING_SNAPPY}
        className={cn(
          'relative h-full overflow-hidden rounded-2xl border border-border bg-surface p-3 sm:rounded-xl sm:p-4 shadow-card transition-colors hover:border-border/80',
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-muted truncate">
            {label}
          </span>
          <div
            className={cn(
              'flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border',
              TONE_ICON_STYLES[tone]
            )}
          >
            {icon}
          </div>
        </div>

        {loading ? (
          <div className="mt-2 space-y-1.5 sm:mt-2.5 sm:space-y-2">
            <Skeleton className="h-6 sm:h-7 w-20 sm:w-24" />
            <Skeleton className="h-3 sm:h-3.5 w-28 sm:w-36" />
          </div>
        ) : (
          <>
            <div
              className={cn(
                'mt-1.5 sm:mt-2 text-lg sm:text-2xl font-bold tracking-tight tabular-nums leading-tight',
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
              <div className="mt-1 flex items-center gap-1 text-[11px] sm:text-xs text-muted line-clamp-1">
                {subtitle}
              </div>
            )}
          </>
        )}
      </motion.div>
    </StaggerItem>
  );
}

export interface PharmacySectionBarProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  tone?: 'primary' | 'danger';
  actions?: ReactNode;
  className?: string;
}

/** Compact clinical section header bar aligned with the Brand Navy theme. */
export function PharmacySectionBar({
  title,
  subtitle,
  icon,
  tone = 'primary',
  actions,
  className,
}: PharmacySectionBarProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 rounded-2xl sm:rounded-xl border border-border bg-surface px-3.5 py-3 sm:px-4 shadow-card',
        tone === 'danger' && 'border-l-4 border-l-danger',
        className
      )}
      data-print-hide
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
              tone === 'danger'
                ? 'bg-danger/10 text-danger border-danger/20'
                : 'bg-primary/10 text-primary border-primary/20'
            )}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-muted leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export interface PharmacyFilterPillProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  tone?: 'primary' | 'warning' | 'danger';
}

/** Theme-compliant filter/tab pill button with tactile spring feedback. */
export function PharmacyFilterPill({
  active,
  onClick,
  children,
  className,
  tone = 'primary',
}: PharmacyFilterPillProps) {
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

/** Branded Pharmacy animated loader with floating flat capsule & pulsing ring halo. */
export function PharmacyPulseLoader({
  label = 'Loading pharmacy data...',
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
          <FlatCapsuleIcon className="h-6 w-6" />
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

/** Semantic shimmer skeleton rows for Pharmacy HTML <tbody> tables. */
export function PharmacyTableSkeleton({
  columns,
  rows = 6,
}: {
  columns: number;
  rows?: number;
}) {
  const widths = [82, 64, 74, 52, 68, 86, 58, 72, 60];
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

/** Shimmer card placeholders for Pharmacy POS product grid and directory grids. */
export function PharmacyCardGridSkeleton({
  count = 6,
  columnsClass = 'grid grid-cols-1 gap-3 sm:grid-cols-2',
}: {
  count?: number;
  columnsClass?: string;
}) {
  return (
    <div className={columnsClass} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="h-5 w-14 rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <div className="flex items-center justify-between border-t border-border pt-2.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-7 w-16 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Animated empty state showcase with floating Flat Color Icon. */
export function PharmacyEmptyState({
  icon,
  title,
  subtitle,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto flex max-w-md flex-col items-center justify-center py-10 px-4 text-center', className)}>
      <motion.div
        animate={isTestEnv() ? undefined : { y: [0, -4, 0] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-muted/60 shadow-sm"
      >
        {icon}
      </motion.div>
      <p className="font-bold text-sm text-foreground">{title}</p>
      {subtitle && <p className="mt-1 text-xs text-muted leading-relaxed">{subtitle}</p>}
      {action && <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
