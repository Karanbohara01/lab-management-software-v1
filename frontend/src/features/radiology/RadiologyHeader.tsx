import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
import {
  FlatRadMachinesIcon,
  FlatRadPacsIcon,
  FlatRadReportingIcon,
  FlatRadTemplatesIcon,
  FlatRadWorklistIcon,
} from '@/components/ui/SectionFlatIcons';
import { useT } from '@/i18n';

interface NavItem {
  to: string;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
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
      hint: t('Scheduled scans'),
      icon: FlatRadWorklistIcon,
    },
    {
      to: '/app/radiology/studies',
      label: t('PACS & DICOM Studies'),
      hint: t('Acquired studies'),
      icon: FlatRadPacsIcon,
    },
    {
      to: '/app/radiology/reporting',
      label: t('Reporting Workstation'),
      hint: t('Findings & sign'),
      icon: FlatRadReportingIcon,
    },
    {
      to: '/app/radiology/templates',
      label: t('Clinical Templates'),
      hint: t('Structured forms'),
      icon: FlatRadTemplatesIcon,
    },
    {
      to: '/app/radiology/catalog',
      label: t('Procedures & Modalities'),
      hint: t('Modalities'),
      icon: FlatRadMachinesIcon,
    },
  ];

  const isItemActive = (to: string) =>
    to === '/app/radiology' ? location.pathname === '/app/radiology' : location.pathname.startsWith(to);
  const activeNav = navItems.find((item) => isItemActive(item.to));

  return (
    <>
      <div className="px-3 pt-2 sm:hidden" data-print-hide>
        <MobileSectionAppBar
          department={t('Radiology & Imaging')}
          title={activeNav?.label ?? t('Worklist Queue')}
          icon={activeNav?.icon ?? FlatRadWorklistIcon}
          className="mb-2"
          items={navItems.map((item) => ({
            to: item.to,
            label: item.label,
            hint: item.hint,
            icon: item.icon,
            active: isItemActive(item.to),
            badge: item.badge,
            badgeTone: item.badgeTone,
          }))}
        />
      </div>

      <div className="hidden bg-surface border-b border-border sm:block" data-print-hide>
      {/* Top Header */}
      <div className="px-4 lg:px-6 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-semibold text-foreground tracking-tight">
            {t('Radiology & Medical Imaging')}
          </h1>
          <p className="text-xs text-muted mt-0.5">
            {t('Digital Radiography, Ultrasound, CT Scan, MRI & Diagnostic Workstation')}
          </p>
        </div>
      </div>

      {/* Clean Flat Tab Bar */}
      <nav
        aria-label={t('Radiology workflow')}
        className="flex items-center gap-1 px-4 lg:px-6 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {navItems.map((item) => {
          const isActive =
            item.to === '/app/radiology'
              ? location.pathname === '/app/radiology'
              : location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px',
                isActive
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:text-foreground hover:border-border',
              )}
            >
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded-full text-[10px] font-semibold',
                    item.badgeTone === 'danger'
                      ? 'bg-rose-100 text-rose-700'
                      : item.badgeTone === 'warning'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-surface-muted text-muted',
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      </div>
    </>
  );
}
