import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FaHeartPulse, FaHospitalUser, FaFileInvoiceDollar } from 'react-icons/fa6';
import { cn } from '@/lib/cn';
import { AnimatedNumber, isTestEnv } from '@/components/ui/motion';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
import {
  FlatIpdCensusIcon,
  FlatIpdDischargeIcon,
  FlatIpdRosterIcon,
  FlatIpdWardsIcon,
} from '@/components/ui/SectionFlatIcons';
import { useT } from '@/i18n';
import type { IpdStats } from './types';

interface NavItem {
  to: string;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
  badgeTone?: 'primary' | 'danger' | 'warning' | 'neutral';
}

interface IpdHeaderProps {
  stats?: IpdStats | null;
  onAdmitClick?: () => void;
  onPostDailyTariffs?: () => void;
}

const NAV_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };

export function IpdHeader({ stats, onAdmitClick, onPostDailyTariffs }: IpdHeaderProps) {
  const t = useT();
  const location = useLocation();
  const skipMotion = isTestEnv();

  const navItems: NavItem[] = [
    {
      to: '/app/ipd',
      label: t('Bed Census Matrix'),
      hint: t('Live ward floorplan'),
      icon: FlatIpdCensusIcon,
    },
    {
      to: '/app/ipd/rounds',
      label: t('Nursing Rounds'),
      hint: t('Due eMAR & vitals'),
      icon: FlatIpdRosterIcon,
    },
    {
      to: '/app/ipd/admissions',
      label: t('Admitted Roster'),
      hint: t('Active inpatients'),
      icon: FlatIpdRosterIcon,
      badge: stats ? `${stats.activeAdmissionsCount}` : undefined,
      badgeTone: 'primary',
    },
    {
      to: '/app/ipd/discharge',
      label: t('Discharge Clearances'),
      hint: t('Summary & billing'),
      icon: FlatIpdDischargeIcon,
      badge: undefined,
      badgeTone: 'warning',
    },
    {
      to: '/app/ipd/wards',
      label: t('Wards & Tariffs'),
      hint: t('Beds & daily rates'),
      icon: FlatIpdWardsIcon,
    },
  ];

  const activeNav = navItems.find((item) => location.pathname === item.to);
  const mobileActions =
    onAdmitClick || onPostDailyTariffs ? (
      <>
        {onAdmitClick && (
          <button
            type="button"
            onClick={onAdmitClick}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-xs font-bold text-primary-foreground shadow-sm active:scale-[0.98]"
          >
            <FaHospitalUser className="text-sm" />
            {t('Admit Inpatient')}
          </button>
        )}
        {onPostDailyTariffs && (
          <button
            type="button"
            onClick={onPostDailyTariffs}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-foreground shadow-xs active:scale-[0.98]"
          >
            <FaFileInvoiceDollar className="text-primary text-sm" />
            {t('Daily Tariffs')}
          </button>
        )}
      </>
    ) : undefined;

  return (
    <>
      {/* Native Mobile App Bar (< sm) */}
      <div className="px-3 pt-2 sm:hidden" data-print-hide>
        <MobileSectionAppBar
          department={
            stats
              ? `${t('Inpatient (IPD)')} · ${stats.occupiedBeds}/${stats.totalBeds} ${t('beds')}`
              : t('Inpatient (IPD)')
          }
          title={activeNav?.label ?? t('Bed Census Matrix')}
          icon={activeNav?.icon ?? FlatIpdCensusIcon}
          actions={mobileActions}
          className="mb-2"
          items={navItems.map((item) => ({
            to: item.to,
            label: item.label,
            hint: item.hint,
            icon: item.icon,
            active: location.pathname === item.to,
            badge: item.badge,
            badgeTone: item.badgeTone,
          }))}
        />
      </div>

      {/* Desktop Enterprise Command Header */}
      <div className="hidden bg-surface border-b border-border sm:block" data-print-hide>
        <div className="px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-border/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center border border-border shrink-0">
              <FlatIpdCensusIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-base font-semibold tracking-tight text-foreground">
                  {t('Inpatient Department (IPD)')}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-surface-muted text-muted-foreground border border-border">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {t('Live Census')}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {t('Ward floorplan, bedside eMAR, NEWS2 telemetry, folio billing & discharge clearance')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {stats && (
              <div className="hidden lg:flex items-center gap-3 text-xs text-muted-foreground bg-surface-muted/60 px-3 py-1.5 rounded-lg border border-border tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {t('Vacant')}{' '}
                  <strong className="font-semibold text-foreground">
                    <AnimatedNumber value={stats.vacantBeds} duration={0.45} />
                  </strong>
                </span>
                <span className="h-3 w-px bg-border" aria-hidden />
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  {t('Occupied')}{' '}
                  <strong className="font-semibold text-foreground">
                    <AnimatedNumber value={stats.occupiedBeds} duration={0.45} />
                  </strong>
                </span>
                <span className="h-3 w-px bg-border" aria-hidden />
                <span className="flex items-center gap-1.5">
                  {t('Occupancy')}{' '}
                  <strong className="font-semibold text-foreground">
                    <AnimatedNumber value={stats.occupancyRate} format={(n) => `${Math.round(n)}%`} duration={0.45} />
                  </strong>
                </span>
                {stats.criticalIcuBeds > 0 && (
                  <>
                    <span className="h-3 w-px bg-border" aria-hidden />
                    <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                      <FaHeartPulse className="text-[11px]" />
                      {t('ICU')}{' '}
                      <strong className="font-semibold">
                        <AnimatedNumber value={stats.criticalIcuBeds} duration={0.45} />
                      </strong>
                    </span>
                  </>
                )}
              </div>
            )}

            {onPostDailyTariffs && (
              <button
                type="button"
                onClick={onPostDailyTariffs}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium transition-colors cursor-pointer"
                title={t('Post daily bed tariffs for all currently admitted inpatients (idempotent per day)')}
              >
                <FaFileInvoiceDollar className="text-muted-foreground text-xs" />
                {t('Post Daily Tariffs')}
              </button>
            )}

            {onAdmitClick && (
              <button
                type="button"
                onClick={onAdmitClick}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <FaHospitalUser className="text-xs" />
                {t('Admit Inpatient')}
              </button>
            )}
          </div>
        </div>

        {/* Clean Enterprise Navigation Bar with Shared-Element Sliding Indicator */}
        <nav
          aria-label={t('IPD workflow')}
          className="px-4 lg:px-6 flex items-center gap-1 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {navItems.map((item) => {
            const isActive = location.pathname === item.to;
            const Icon = item.icon;

            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0 transition-opacity', isActive ? 'opacity-100' : 'opacity-70')} />
                <span className="whitespace-nowrap">{item.label}</span>
                {item.badge && (
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums leading-none',
                      isActive
                        ? 'bg-primary/12 text-primary'
                        : 'bg-surface-muted text-muted-foreground',
                    )}
                  >
                    {item.badge}
                  </span>
                )}

                {isActive &&
                  (skipMotion ? (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />
                  ) : (
                    <motion.span
                      layoutId="ipd-nav-active-underline"
                      transition={NAV_SPRING}
                      className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary"
                    />
                  ))}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
