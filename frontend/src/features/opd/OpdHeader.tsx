import { type ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, ClipboardList, Monitor, Stethoscope } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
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
import type { OpdStats } from './types';

interface OpdNavItem {
  to: string;
  exact?: boolean;
  label: string;
  title: string;
  icon: ComponentType<{ className?: string }>;
  mobileIcon: ComponentType<FlatIconProps>;
  badge?: number;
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
      icon: ClipboardList,
      mobileIcon: FlatTokenTicketIcon,
      badge: liveStats?.totalVisitsToday,
    },
    {
      to: '/app/opd/triage',
      label: t('Nursing Triage'),
      title: t('Pre-Consultation Nursing Vitals & Triage Priority'),
      icon: Activity,
      mobileIcon: FlatTriageVitalsIcon,
      badge: liveStats?.waitingCount,
    },
    {
      to: '/app/opd/doctor-desk',
      label: t('Doctor Desk'),
      title: t('Outpatient Doctor Consultation Queue & EMR'),
      icon: Stethoscope,
      mobileIcon: FlatDoctorDeskIcon,
      badge: liveStats ? liveStats.vitalsDoneCount + liveStats.inConsultationCount : undefined,
    },
    {
      to: '/app/opd/display',
      label: t('Queue TV Display'),
      title: t('Waiting Room Live Token Calling Screen'),
      icon: Monitor,
      mobileIcon: FlatQueueTvIcon,
      badge: liveStats?.inConsultationCount,
    },
  ];

  const activeNav = navItems.find((item) =>
    item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );

  return (
    <>
      <MobileSectionAppBar
        department={t('Outpatient (OPD)')}
        title={activeNav?.label ?? t('OPD Queue & Desk')}
        icon={activeNav?.mobileIcon ?? FlatStethoscopeIcon}
        actions={rightSlot}
        items={navItems.map((item) => ({
          to: item.to,
          label: item.label,
          hint: item.title,
          icon: item.mobileIcon,
          active: item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to),
          badge: item.badge && item.badge > 0 ? item.badge : undefined,
          badgeTone: item.to === '/app/opd/doctor-desk' ? 'warning' : 'primary',
        }))}
      />

      {/* Clean Enterprise OPD Header */}
      <div className="mb-4 hidden overflow-hidden rounded-xl border border-border bg-surface shadow-card sm:block" data-print-hide>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3 lg:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground">
              <Stethoscope className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-base font-semibold tracking-tight text-foreground truncate">
                  {t('Outpatient Department (OPD)')}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {t('Live Queue')}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground truncate">
                {t('Registration, nursing triage vitals, doctor consultation EMR & waiting-room token display')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {liveStats && (
              <div className="hidden xl:flex items-center gap-3 rounded-lg border border-border bg-surface-muted/60 px-3 py-1.5 text-xs text-muted-foreground tabular-nums">
                <span>
                  {t('Waiting')}{' '}
                  <strong className="font-semibold text-foreground">
                    {liveStats.waitingCount + liveStats.vitalsDoneCount}
                  </strong>
                </span>
                <span className="h-3 w-px bg-border" aria-hidden />
                <span>
                  {t('In Consult')}{' '}
                  <strong className="font-semibold text-foreground">{liveStats.inConsultationCount}</strong>
                </span>
                <span className="h-3 w-px bg-border" aria-hidden />
                <span>
                  {t('Completed')}{' '}
                  <strong className="font-semibold text-foreground">{liveStats.completedCount}</strong>
                </span>
              </div>
            )}
            {rightSlot}
          </div>
        </div>

        {/* Clean Navigation Tabs */}
        <nav
          aria-label={t('OPD sections')}
          className="flex items-center gap-1 overflow-x-auto bg-surface px-3 lg:px-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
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
                className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs transition-colors ${
                  isActive
                    ? 'font-semibold text-foreground'
                    : 'font-medium text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-primary' : 'text-muted-foreground'}`} />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="rounded-md border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                    {item.badge}
                  </span>
                )}
                {isActive &&
                  (skipMotion ? (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-primary" />
                  ) : (
                    <motion.span
                      layoutId="opd-nav-active-bar"
                      transition={SPRING_SNAPPY}
                      className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-primary"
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
