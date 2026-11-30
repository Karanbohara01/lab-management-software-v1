import { Link, useLocation } from 'react-router-dom';
import {
  FaXRay,
  FaListCheck,
  FaFilm,
  FaFileWaveform,
  FaSliders,
  FaBookMedical,
  FaCircleCheck,
} from 'react-icons/fa6';
import { useT } from '@/i18n';

interface NavItem {
  to: string;
  label: string;
  icon: typeof FaXRay;
  badge?: string;
  badgeTone?: 'primary' | 'danger' | 'warning' | 'neutral';
}

export function RadiologyHeader() {
  const t = useT();
  const location = useLocation();

  const navItems: NavItem[] = [
    {
      to: '/app/radiology',
      label: t('Worklist Queue'),
      icon: FaListCheck,
    },
    {
      to: '/app/radiology/studies',
      label: t('PACS & DICOM Studies'),
      icon: FaFilm,
    },
    {
      to: '/app/radiology/reporting',
      label: t('Reporting Workstation'),
      icon: FaFileWaveform,
    },
    {
      to: '/app/radiology/templates',
      label: t('Clinical Templates'),
      icon: FaSliders,
    },
    {
      to: '/app/radiology/catalog',
      label: t('Procedures & Modalities'),
      icon: FaBookMedical,
    },
  ];

  return (
    <div className="bg-white border-b border-neutral-200">
      {/* Top Header & Telemetry Status Bar */}
      <div className="px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center text-xl shadow-sm border border-cyan-500/20">
            <FaXRay />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-neutral-900 tracking-tight">
                {t('Radiology & Medical Imaging')}
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-800">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                RIS / PACS v2.0
              </span>
            </div>
            <p className="text-xs text-neutral-500">
              {t('Digital Radiography, Ultrasound, CT Scan, MRI & Diagnostic Workstation')}
            </p>
          </div>
        </div>

        {/* Modalities Telemetry Status */}
        <div className="hidden md:flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>DR-1 (Room 101): Online</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>USG Voluson: Ready</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>CT 128: Standby</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>MRI 1.5T: Ready</span>
          </div>
        </div>
      </div>

      {/* Navigation Submenu Tabs */}
      <nav className="flex items-center gap-1 px-4 lg:px-6 overflow-x-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive =
            item.to === '/app/radiology'
              ? location.pathname === '/app/radiology'
              : location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all ${
                isActive
                  ? 'border-cyan-600 text-cyan-700 bg-cyan-50/50'
                  : 'border-transparent text-neutral-600 hover:text-neutral-900 hover:border-neutral-300'
              }`}
            >
              <Icon className={isActive ? 'text-cyan-600' : 'text-neutral-400'} />
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    item.badgeTone === 'danger'
                      ? 'bg-red-100 text-red-700'
                      : item.badgeTone === 'warning'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
