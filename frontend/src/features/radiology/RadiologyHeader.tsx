import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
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
  const skipMotion = isTestEnv();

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
      {/* Top Header & Status Bar */}
      <div className="px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-border/70">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0">
            <FlatRadWorklistIcon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                RIS / PACS
              </span>
              <h1 className="font-display text-base sm:text-lg font-bold text-foreground tracking-tight">
                {t('Radiology & Medical Imaging')}
              </h1>
            </div>
            <p className="text-xs text-muted">
              {t('Digital Radiography, Ultrasound, CT Scan, MRI & Diagnostic Workstation')}
            </p>
          </div>
        </div>
      </div>

      {/* Animated Guided Flow Navigation Ribbon */}
      <nav
        aria-label={t('Radiology workflow')}
        className="flex items-center gap-1.5 px-4 lg:px-6 py-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {navItems.map((item, i) => {
          const isActive =
            item.to === '/app/radiology'
              ? location.pathname === '/app/radiology'
              : location.pathname.startsWith(item.to);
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
                    'group flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors',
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
                        'px-1.5 py-0.5 rounded-full text-[10px] font-bold',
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
