import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { FaHeartPulse, FaHospitalUser, FaFileInvoiceDollar } from 'react-icons/fa6';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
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

  return (
    <div className="bg-surface border-b border-border" data-print-hide>
      {/* Top Header & Telemetry Status Bar */}
      <div className="px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-border/70">
        <div className="flex items-center gap-3">
          <motion.div
            whileHover={skipMotion ? undefined : { rotate: [-5, 5, 0], scale: 1.08 }}
            transition={{ duration: 0.35 }}
            className="w-11 h-11 rounded-xl bg-rose-500/10 flex items-center justify-center shadow-sm border border-rose-500/20 shrink-0"
          >
            <FlatIpdCensusIcon className="h-7 w-7" />
          </motion.div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                {t('Live Census')}
              </span>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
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
            <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-muted bg-surface-muted px-3.5 py-1.5 rounded-lg border border-border">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {t('Vacant')}: <strong className="text-foreground font-bold">{stats.vacantBeds}</strong>
              </span>
              <span className="text-border">|</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                {t('Occupied')}: <strong className="text-foreground font-bold">{stats.occupiedBeds}</strong>
              </span>
              <span className="text-border">|</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                {t('Occupancy')}: <strong className="text-foreground font-bold">{stats.occupancyRate}%</strong>
              </span>
              <span className="text-border">|</span>
              <span className="flex items-center gap-1.5 text-rose-600">
                <FaHeartPulse className="text-xs animate-bounce" />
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
  );
}
