import { type ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { opdApi } from './api';
import {
  FlatDoctorDeskIcon,
  FlatQueueTvIcon,
  FlatStethoscopeIcon,
  FlatTokenTicketIcon,
  FlatTriageVitalsIcon,
  type FlatIconProps,
} from './OpdFlatIcons';
import { OpdFlowPipeline } from './OpdUi';
import type { OpdStats } from './types';

interface OpdNavItem {
  to: string;
  exact?: boolean;
  label: string;
  title: string;
  icon: ComponentType<FlatIconProps>;
}

export function OpdHeader({
  rightSlot,
  stats,
}: {
  rightSlot?: React.ReactNode;
  stats?: OpdStats | null;
}) {
  const t = useT();
  const location = useLocation();
  const skipMotion = isTestEnv();

  const { data: fetchedStats } = useQuery(
    () => (stats !== undefined ? Promise.resolve(stats) : opdApi.stats().catch(() => null)),
    [stats !== undefined],
  );
  const liveStats = stats !== undefined ? stats : fetchedStats;

  const navItems: OpdNavItem[] = [
    {
      to: '/app/opd',
      exact: true,
      label: t('OPD Queue & Desk'),
      title: t('Outpatient Registration, Live Token Queue & Fee Desk'),
      icon: FlatTokenTicketIcon,
    },
    {
      to: '/app/opd/triage',
      label: t('Nursing Triage'),
      title: t('Pre-Consultation Nursing Vitals & Triage Priority'),
      icon: FlatTriageVitalsIcon,
    },
    {
      to: '/app/opd/doctor-desk',
      label: t('Doctor Desk'),
      title: t('Outpatient Doctor Consultation Queue & EMR'),
      icon: FlatDoctorDeskIcon,
    },
    {
      to: '/app/opd/display',
      label: t('Queue TV Display'),
      title: t('Waiting Room Live Token Calling Screen'),
      icon: FlatQueueTvIcon,
    },
  ];

  return (
    <div className="mb-5 overflow-hidden rounded-xl border border-border bg-surface shadow-card" data-print-hide>
      <div className="flex flex-col justify-between gap-3 border-b border-border/80 bg-surface-muted/40 px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3 min-w-0">
          <motion.div
            whileHover={skipMotion ? undefined : { scale: 1.08, rotate: -4 }}
            transition={SPRING_SNAPPY}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface shadow-sm"
          >
            <FlatStethoscopeIcon className="h-7 w-7" />
          </motion.div>
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight text-foreground sm:text-lg truncate">
              {t('Outpatient Department (OPD)')}
            </h1>
            <p className="text-xs text-muted truncate">
              {t('Token queue, nursing triage vitals, doctor consultation EMR & 1-click Rx / Lab / Radiology orders')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
            <span>{t('Triage · EMR · Rx')}</span>
          </span>
          {rightSlot}
        </div>
      </div>

      {/* Animated Navigation Tabs */}
      <nav
        aria-label={t('OPD sections')}
        className="flex items-center gap-1 overflow-x-auto bg-surface px-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {navItems.map((item) => {
          const isActive = item.exact
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              title={item.title}
              className={`group relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs transition-colors ${
                isActive
                  ? 'bg-primary/5 font-semibold text-primary'
                  : 'font-medium text-muted-foreground hover:bg-surface-muted/50 hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110" />
              <span>{item.label}</span>
              {isActive &&
                (skipMotion ? (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary" />
                ) : (
                  <motion.span
                    layoutId="opd-nav-active-bar"
                    transition={SPRING_SNAPPY}
                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary"
                  />
                ))}
            </Link>
          );
        })}
      </nav>

      {/* Live Directional OPD Workflow Pipeline */}
      <OpdFlowPipeline currentPath={location.pathname} stats={liveStats} />
    </div>
  );
}
