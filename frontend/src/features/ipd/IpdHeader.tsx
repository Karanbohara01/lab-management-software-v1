import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { FaHeartPulse, FaHospitalUser, FaFileInvoiceDollar } from 'react-icons/fa6';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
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

export function IpdHeader({ stats, onAdmitClick, onPostDailyTariffs }: IpdHeaderProps) {
  const t = useT();
  const location = useLocation();
  const skipMotion = isTestEnv();

  const navItems: NavItem[] = [
    {
      to: '/app/ipd',
      label: t('Bed Census Matrix'),
      hint: t('Live ward matrix'),
      icon: FlatIpdCensusIcon,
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
      hint: t('Billing settlement'),
      icon: FlatIpdDischargeIcon,
      badge: undefined,
      badgeTone: 'warning',
    },
    {
      to: '/app/ipd/wards',
      label: t('Wards & Tariffs'),
      hint: t('Beds & rates'),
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
      <div className="px-3 pt-2 sm:hidden" data-print-hide>
        <MobileSectionAppBar
          department={
            stats
              ? `${t('Inpatient (IPD)')} · ${stats.occupiedBeds}/${stats.occupiedBeds + stats.vacantBeds} ${t('beds')}`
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

      <div className="hidden bg-surface border-b border-border sm:block" data-print-hide>
      {/* Top Header & Telemetry Status Bar */}
      <div className="px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-border/70">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0">
            <FlatIpdCensusIcon className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                {t('Live Census')}
              </span>
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-foreground">
                {t('Inpatient Department (IPD)')}
              </h1>
            </div>
            <p className="text-xs text-muted mt-0.5">
              {t('Interactive Ward Matrix, Electronic Inpatient Workstation, MAR, Vitals & Discharge Summaries')}
            </p>
          </div>
        </div>

        {/* Action Controls & Telemetry Pills */}
        <div className="flex items-center gap-3 flex-wrap">
          {stats && (
            <div className="hidden sm:flex items-center gap-3.5 text-xs font-medium text-muted bg-surface-muted px-3 py-1.5 rounded-lg border border-border tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {t('Vacant')}: <strong className="text-foreground font-bold">{stats.vacantBeds}</strong>
              </span>
              <span className="text-border">|</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary" />
                {t('Occupied')}: <strong className="text-foreground font-bold">{stats.occupiedBeds}</strong>
              </span>
              <span className="text-border">|</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                {t('Occupancy')}: <strong className="text-foreground font-bold">{stats.occupancyRate}%</strong>
              </span>
              <span className="text-border">|</span>
              <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                <FaHeartPulse className="text-xs" />
                {t('Critical ICU')}: <strong className="font-bold">{stats.criticalIcuBeds}</strong>
              </span>
            </div>
          )}

          {onPostDailyTariffs && (
            <button
              onClick={onPostDailyTariffs}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-input bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              title={t('Post daily bed tariffs for all currently admitted inpatients (idempotent per day)')}
            >
              <FaFileInvoiceDollar className="text-primary text-sm" />
              {t('Post Daily Tariffs')}
            </button>
          )}

          {onAdmitClick && (
            <button
              onClick={onAdmitClick}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <FaHospitalUser className="text-sm" />
              {t('Admit Inpatient')}
            </button>
          )}
        </div>
      </div>

      {/* Animated Guided Flow Navigation Ribbon */}
      <nav
        aria-label={t('IPD workflow')}
        className="px-4 lg:px-6 flex items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] py-2"
      >
        {navItems.map((item, i) => {
          const isActive = location.pathname === item.to;
          const Icon = item.icon;

          return (
            <div key={item.to} className="flex shrink-0 items-center gap-1.5">
              <motion.div
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.97 }}
                transition={SPRING_SNAPPY}
              >
                <Link
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors',
                    isActive
                      ? 'border-rose-500/40 bg-rose-500/10 shadow-sm'
                      : 'border-border/70 bg-surface hover:border-rose-500/35 hover:bg-rose-500/5',
                  )}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-110">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="leading-tight">
                    <span
                      className={cn(
                        'block whitespace-nowrap text-[11px] font-bold',
                        isActive ? 'text-rose-700 dark:text-rose-300' : 'text-foreground',
                      )}
                    >
                      {i + 1}. {item.label}
                    </span>
                    <span className="hidden whitespace-nowrap text-[10px] text-muted md:block">{item.hint}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={cn(
                        'ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                        item.badgeTone === 'danger'
                          ? 'bg-rose-500 text-white'
                          : item.badgeTone === 'warning'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              </motion.div>
              {i < navItems.length - 1 && (
                <motion.span
                  aria-hidden="true"
                  animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.16 }}
                  className="inline-flex shrink-0 text-rose-400"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </motion.span>
              )}
            </div>
          );
        })}
      </nav>
      </div>
    </>
  );
}
