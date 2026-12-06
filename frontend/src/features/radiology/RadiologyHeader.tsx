import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { FaCircleCheck } from 'react-icons/fa6';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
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
            <FlatRadWorklistIcon className="h-7 w-7" />
          </motion.div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" aria-hidden />
                RIS / PACS
              </span>
              <h1 className="text-lg font-bold text-foreground tracking-tight">
                {t('Radiology & Medical Imaging')}
              </h1>
            </div>
            <p className="text-xs text-muted">
              {t('Digital Radiography, Ultrasound, CT Scan, MRI & Diagnostic Workstation')}
            </p>
          </div>
        </div>

        {/* Modalities Telemetry Status */}
        <div className="hidden md:flex items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>DR-1 (Room 101): {t('Online')}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>USG Voluson: {t('Ready')}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>CT 128: {t('Standby')}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
            <FaCircleCheck className="text-emerald-500 text-[10px]" />
            <span>MRI 1.5T: {t('Ready')}</span>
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
  );
}
