import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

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

export interface PharmacyKpiCardProps {
  label: string;
  value: ReactNode;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: PharmacyTone;
  highlight?: boolean;
  className?: string;
}

/** Semantic theme-native KPI summary tile for Pharmacy dashboards. */
export function PharmacyKpiCard({
  label,
  value,
  subtitle,
  icon,
  tone = 'primary',
  highlight = false,
  className,
}: PharmacyKpiCardProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-border/80',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted truncate">
          {label}
        </span>
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
            TONE_ICON_STYLES[tone]
          )}
        >
          {icon}
        </div>
      </div>
      <div
        className={cn(
          'mt-2 text-2xl font-bold tracking-tight tabular-nums',
          highlight ? TONE_VALUE_STYLES[tone] : 'text-foreground'
        )}
      >
        {value}
      </div>
      {subtitle && (
        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          {subtitle}
        </div>
      )}
    </div>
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
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-card',
        tone === 'danger' && 'border-l-4 border-l-danger',
        className
      )}
      data-print-hide
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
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

/** Theme-compliant filter/tab pill button using valid semantic active states. */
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
    <button
      type="button"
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
    </button>
  );
}
