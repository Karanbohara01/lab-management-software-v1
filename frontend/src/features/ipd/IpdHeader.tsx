import { Link, useLocation } from 'react-router-dom';
import {
  FaBedPulse,
  FaHospitalUser,
  FaFileWaveform,
  FaBuildingColumns,
  FaHeartPulse,
  FaFileInvoiceDollar,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import type { IpdStats } from './types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof FaBedPulse;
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

  const navItems: NavItem[] = [
    {
      to: '/app/ipd',
      label: t('Bed Census Matrix'),
      icon: FaBedPulse,
    },
    {
      to: '/app/ipd/admissions',
      label: t('Admitted Roster'),
      icon: FaHospitalUser,
      badge: stats ? `${stats.activeAdmissionsCount}` : undefined,
      badgeTone: 'primary',
    },
    {
      to: '/app/ipd/discharge',
      label: t('Discharge Clearances'),
      icon: FaFileWaveform,
      badge: undefined,
      badgeTone: 'warning',
    },
    {
      to: '/app/ipd/wards',
      label: t('Wards & Tariffs'),
      icon: FaBuildingColumns,
    },
  ];

  return (
    <div className="bg-surface border-b border-border">
      {/* Top Header & Telemetry Status Bar */}
      <div className="px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-border/70">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center text-xl shadow-sm border border-teal-500/20">
            <FaBedPulse />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                {t('Inpatient Department (IPD)')}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t('Live Census')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('Interactive Ward Matrix, Electronic Inpatient Workstation, MAR, Vitals & Discharge Summaries')}
            </p>
          </div>
        </div>

        {/* Action Controls & Telemetry Pills */}
        <div className="flex items-center gap-3 flex-wrap">
          {stats && (
            <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-muted-foreground bg-surface-muted px-3.5 py-1.5 rounded-lg border border-border">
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-input bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              title={t('Post daily bed tariffs for all currently admitted inpatients (idempotent per day)')}
            >
              <FaFileInvoiceDollar className="text-teal-600 text-sm" />
              {t('Post Daily Tariffs')}
            </button>
          )}

          {onAdmitClick && (
            <button
              onClick={onAdmitClick}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <FaHospitalUser className="text-sm" />
              {t('Admit Inpatient')}
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="px-4 lg:px-6 flex items-center gap-1 overflow-x-auto scrollbar-none py-1.5">
        {navItems.map((item) => {
          const isActive = location.pathname === item.to;
          const Icon = item.icon;

          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-surface-muted'
              }`}
            >
              <Icon className={isActive ? 'text-teal-600' : 'text-muted'} />
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    item.badgeTone === 'danger'
                      ? 'bg-rose-100 text-rose-700'
                      : item.badgeTone === 'warning'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
