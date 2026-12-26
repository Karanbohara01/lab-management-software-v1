import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { samplesApi } from '@/features/samples/api';
import { resultsApi } from '@/features/results/api';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
import { useT } from '@/i18n';
import {
  FlatLabOrderIcon,
  FlatLabReportIcon,
  FlatMicroscopeIcon,
  FlatQcChartIcon,
  FlatResultEntryIcon,
  FlatSampleTubeIcon,
  type FlatIconProps,
} from './PathologyFlatIcons';
import { PathologyFlowPipeline } from './PathologyUi';

interface PathologyNavItem {
  to: string;
  label: string;
  title: string;
  icon: ComponentType<FlatIconProps>;
  anyPermission: string[];
}

export function PathologyHeader({
  rightSlot,
  sampleCounts,
  resultCounts,
}: {
  rightSlot?: ReactNode;
  sampleCounts?: Record<string, number> | null;
  resultCounts?: Record<string, number> | null;
}) {
  const t = useT();
  const location = useLocation();
  const { hasAnyPermission } = useAuth();
  const skipMotion = isTestEnv();

  const canSamples = hasAnyPermission([PERMISSIONS.SAMPLE_READ]);
  const canResults = hasAnyPermission([PERMISSIONS.RESULT_READ]);

  const { data: fetchedSamples } = useQuery(
    () => (sampleCounts === undefined && canSamples ? samplesApi.summary().catch(() => null) : Promise.resolve(sampleCounts ?? null)),
    [sampleCounts === undefined, canSamples],
  );
  const { data: fetchedResults } = useQuery(
    () => (resultCounts === undefined && canResults ? resultsApi.summary().catch(() => null) : Promise.resolve(resultCounts ?? null)),
    [resultCounts === undefined, canResults],
  );

  const liveSampleCounts = sampleCounts !== undefined ? sampleCounts : fetchedSamples;
  const liveResultCounts = resultCounts !== undefined ? resultCounts : fetchedResults;

  const navItems: PathologyNavItem[] = [
    {
      to: '/app/orders',
      label: t('Lab orders'),
      title: t('Laboratory requisitions, panels & pricing'),
      icon: FlatLabOrderIcon,
      anyPermission: [PERMISSIONS.LAB_ORDER_READ],
    },
    {
      to: '/app/samples',
      label: t('Samples'),
      title: t('Phlebotomy collection, barcodes & lab receiving'),
      icon: FlatSampleTubeIcon,
      anyPermission: [PERMISSIONS.SAMPLE_READ],
    },
    {
      to: '/app/results',
      label: t('Results'),
      title: t('Analytical result entry, verification & pathologist sign-off'),
      icon: FlatResultEntryIcon,
      anyPermission: [PERMISSIONS.RESULT_READ],
    },
    {
      to: '/app/reports',
      label: t('Reports'),
      title: t('Released diagnostic reports, portal & delivery'),
      icon: FlatLabReportIcon,
      anyPermission: [PERMISSIONS.REPORT_READ],
    },
    {
      to: '/app/qc',
      label: t('Quality control'),
      title: t('Internal QC runs, Westgard rules & Levey-Jennings charts'),
      icon: FlatQcChartIcon,
      anyPermission: [PERMISSIONS.RESULT_READ],
    },
  ].filter((item) => item.anyPermission.length === 0 || hasAnyPermission(item.anyPermission));

  const activeNav = navItems.find((item) => location.pathname.startsWith(item.to));
  const pendingSamplesCount =
    (liveSampleCounts?.PENDING_COLLECTION ?? 0) + (liveSampleCounts?.COLLECTED ?? 0);
  const pendingResultsCount =
    (liveResultCounts?.PENDING ?? 0) +
    (liveResultCounts?.ENTERED ?? 0) +
    (liveResultCounts?.VERIFIED ?? 0);

  return (
    <>
      {/* Mobile-Native 1-Row App Header + Icon-Card Section Switcher (< sm) */}
      <MobileSectionAppBar
        department={t('Pathology Lab')}
        title={activeNav?.label ?? t('Pathology & Laboratory')}
        icon={activeNav?.icon ?? FlatMicroscopeIcon}
        actions={rightSlot}
        items={navItems.map((item) => ({
          to: item.to,
          label: item.label,
          hint: item.title,
          icon: item.icon,
          active: location.pathname.startsWith(item.to),
          badge:
            item.to === '/app/samples'
              ? pendingSamplesCount
              : item.to === '/app/results'
                ? pendingResultsCount
                : undefined,
          badgeTone: item.to === '/app/results' ? 'warning' : 'primary',
        }))}
      />

      {/* Desktop / Tablet Full Pathology Header + Pipeline (sm+) */}
      <div className="mb-4 hidden overflow-hidden rounded-xl border border-border bg-surface shadow-card sm:mb-5 sm:block" data-print-hide>
      <div className="flex flex-col justify-between gap-3 border-b border-border/80 bg-surface-muted/40 px-3.5 py-3 sm:flex-row sm:items-center sm:px-4">
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <motion.div
            whileHover={skipMotion ? undefined : { scale: 1.08, rotate: -4 }}
            transition={SPRING_SNAPPY}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface shadow-sm sm:h-10 sm:w-10"
          >
            <FlatMicroscopeIcon className="h-6 w-6 sm:h-7 sm:w-7" />
          </motion.div>
          <div className="min-w-0">
            <h1 className="font-display text-heading-4 font-bold text-foreground sm:text-heading-3">
              {t('Pathology & Clinical Laboratory')}
            </h1>
            <p className="line-clamp-2 text-caption text-muted sm:truncate">
              {t('Specimen tracking, analyzer QC, pathologist sign-off & clinical report delivery')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/[0.06] px-2.5 py-1 text-[11px] font-semibold text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            <span>{t('Pre · Analytical · Post')}</span>
          </span>
          {rightSlot}
        </div>
      </div>

      {/* Animated Navigation Strip */}
      <nav
        aria-label={t('Laboratory sections')}
        className="no-scrollbar touch-scroll flex snap-x items-center gap-1 overflow-x-auto bg-surface px-2"
      >
        {navItems.map((item) => {
          const isActive = location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              title={item.title}
              className={`group relative flex min-h-[42px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs transition-colors ${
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
                    layoutId="pathology-nav-active-bar"
                    transition={SPRING_SNAPPY}
                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary"
                  />
                ))}
            </Link>
          );
        })}
      </nav>

      {/* Interactive Specimen-to-Report Workflow Pipeline */}
      <PathologyFlowPipeline
        currentPath={location.pathname}
        sampleCounts={liveSampleCounts}
        resultCounts={liveResultCounts}
      />
      </div>
    </>
  );
}
