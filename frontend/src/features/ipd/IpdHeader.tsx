import { Link, useLocation } from 'react-router-dom';
import {
  FaBedPulse,
  FaHospitalUser,
  FaFileWaveform,
  FaBuildingColumns,
  FaHeartPulse,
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
}

export function IpdHeader({ stats, onAdmitClick }: IpdHeaderProps) {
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
      badge: stats ? `${stats.activeAdmissions}` : undefined,
      badgeTone: 'primary',
    },
    {
      to: '/app/ipd/discharge',
      label: t('Discharge Clearances'),
      icon: FaFileWaveform,
      badge: stats?.pendingDischarges ? `${stats.pendingDischarges}` : undefined,
      badgeTone: 'warning',
    },
    {
      to: '/app/ipd/wards',
      label: t('Wards & Tariffs'),
      icon: FaBuildingColumns,
    },
  ];

  return (
    <div className="bg-white border-b border-neutral-200">
      {/* Top Header & Telemetry Status Bar */}
      <div className="px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center text-xl shadow-sm border border-teal-500/20">
            <FaBedPulse />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-neutral-900">
                {t('Inpatient Department (IPD)')}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t('Live Census')}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">
              {t('Interactive Ward Matrix, Electronic Inpatient Workstation, MAR, Vitals & Discharge Summaries')}
            </p>
          </div>
        </div>

        {/* Action Controls & Telemetry Pills */}
        <div className="flex items-center gap-3 flex-wrap">
          {stats && (
            <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-neutral-600 bg-neutral-50 px-3.5 py-1.5 rounded-lg border border-neutral-200">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {t('Vacant')}: <strong className="text-neutral-900 font-bold">{stats.vacantBeds}</strong>
              </span>
              <span className="text-neutral-300">|</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                {t('Occupied')}: <strong className="text-neutral-900 font-bold">{stats.occupiedBeds}</strong>
              </span>
              <span className="text-neutral-300">|</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                {t('Occupancy')}: <strong className="text-neutral-900 font-bold">{stats.occupancyRate}%</strong>
              </span>
              <span className="text-neutral-300">|</span>
              <span className="flex items-center gap-1.5 text-rose-600">
                <FaHeartPulse className="text-xs animate-bounce" />
                {t('Critical Care')}: <strong className="font-bold">{stats.criticalPatients}</strong>
              </span>
            </div>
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
                  ? 'bg-teal-50 text-teal-700 border border-teal-200 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
              }`}
            >
              <Icon className={isActive ? 'text-teal-600' : 'text-neutral-400'} />
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    item.badgeTone === 'danger'
                      ? 'bg-rose-100 text-rose-700'
                      : item.badgeTone === 'warning'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-teal-100 text-teal-800'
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
