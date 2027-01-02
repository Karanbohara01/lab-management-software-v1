import { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, BedDouble, Building2, CalendarCheck, ClipboardList, ClipboardPlus, CreditCard, FlaskConical, Pill, ScanLine, Smile, Sparkles, Stethoscope, UserPlus } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { dashboardApi } from '../api';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/cn';
import { AnimatedNumber, SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { opdApi } from '@/features/opd/api';
import { dermatologyApi } from '@/features/dermatology/api';
import { dentalApi } from '@/features/dental/api';
import { physioApi } from '@/features/physiotherapy/api';
import { ivfApi } from '@/features/ivf/api';
import { resultsApi } from '@/features/results/api';
import { samplesApi } from '@/features/samples/api';
import { analyticsApi } from '@/features/analytics/api';
import { DashboardHeader, type DashboardRange } from '../components/DashboardHeader';
import {
  FlatDashDuesIcon,
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashNewOrderIcon,
  FlatDashOpdIcon,
  FlatDashPatientsIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashRevenueIcon,
} from '../components/DashboardFlatIcons';
import { FlatDentalDeskIcon, FlatDermDeskIcon } from '@/components/ui/SectionFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { KpiHero } from '../components/KpiHero';
import { ActionCenter } from '../components/ActionCenter';
import { WorkflowPipeline } from '../components/WorkflowPipeline';
import { DepartmentWorkload } from '../components/DepartmentWorkload';
import { RevenueTrend } from '../components/RevenueTrend';
import { TurnaroundPanel } from '../components/TurnaroundPanel';
import { CriticalResultsPanel } from '../components/CriticalResultsPanel';
import { InventoryHealthPanel } from '../components/InventoryHealthPanel';
import { RecentActivity } from '../components/RecentActivity';
import { MobileHospitalAppHome } from '../components/MobileHospitalAppHome';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

type DashboardView = 'hospital' | 'lab';

/**
 * Enterprise overview for Hospital & Lab Administrators.
 *
 * When hospital modules (OPD, IPD, Radiology, Pharmacy, Dermatology, Dental) are enabled, opens
 * directly on the Hospital Command Center with a quick tab into the deep Pathology Lab view.
 * Pathology-only laboratories land directly on the streamlined Lab dashboard.
 */
export function AdminDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPermission, user } = useAuth();
  const [range, setRange] = useState<DashboardRange>(7);
  const skipMotion = isTestEnv();

  const {
    hasOpd: canOpd,
    hasDermatology: canDerm,
    hasDental: canDental,
    hasPhysio: canPhysio,
    hasIvf: canIvf,
    hasIpd: canIpd,
    hasRadiology: canRadiology,
    hasPharmacy: canPharmacy,
    hasPathology: canPathology,
    isDentalOnly,
    hasAnyHospitalModule,
  } = useModuleAccess();

  const [view, setView] = useState<DashboardView>(() => (hasAnyHospitalModule ? 'hospital' : 'lab'));
  const activeView: DashboardView = hasAnyHospitalModule ? (canPathology ? view : 'hospital') : 'lab';

  const resultsSummaryQ = useQuery(
    () => (hasPermission(PERMISSIONS.RESULT_READ) ? resultsApi.summary() : Promise.resolve({})),
    [],
  );
  const samplesSummaryQ = useQuery(
    () => (hasPermission(PERMISSIONS.SAMPLE_READ) ? samplesApi.summary() : Promise.resolve({})),
    [],
  );
  const canSeeAnalytics = hasPermission(PERMISSIONS.REPORTING_READ);
  const analyticsQ = useQuery(
    () => (canSeeAnalytics ? analyticsApi.overview(range) : Promise.resolve(null)),
    [range, canSeeAnalytics],
  );
  const hospitalQ = useQuery(
    () => (hasAnyHospitalModule ? dashboardApi.hospitalOverview() : Promise.resolve(null)),
    [hasAnyHospitalModule],
  );
  const opdStatsQ = useQuery(
    () => (canOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)),
    [canOpd],
  );
  const dermStatsQ = useQuery(
    () => (canDerm ? dermatologyApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDerm],
  );
  const dentalStatsQ = useQuery(
    () => (canDental ? dentalApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDental],
  );
  const physioStatsQ = useQuery(
    () => (canPhysio ? physioApi.stats().catch(() => null) : Promise.resolve(null)),
    [canPhysio],
  );
  const ivfStatsQ = useQuery(
    () => (canIvf ? ivfApi.stats().catch(() => null) : Promise.resolve(null)),
    [canIvf],
  );

  const refreshAll = () => {
    onRefresh();
    resultsSummaryQ.refetch();
    samplesSummaryQ.refetch();
    analyticsQ.refetch();
    hospitalQ.refetch();
    opdStatsQ.refetch();
    dermStatsQ.refetch();
    dentalStatsQ.refetch();
    physioStatsQ.refetch();
    ivfStatsQ.refetch();
  };

  const resultCounts = resultsSummaryQ.data ?? {};
  const samplesCounts = samplesSummaryQ.data ?? {};
  const isBranchScoped = user?.homeBranchId != null;

  const duesAmount = hospitalQ.data
    ? (summary.outstandingBalance ??
      hospitalQ.data.labTotalOutstanding +
        hospitalQ.data.ipdTotalOutstanding +
        hospitalQ.data.radiologyTotalOutstanding +
        hospitalQ.data.pharmacyTotalOutstanding)
    : summary.outstandingBalance;

  const hospitalQuickActions = [
    canPhysio && { label: t('Physio Desk'), to: '/app/physiotherapy', icon: Activity },
    canPhysio && { label: t('Rehab Plans'), to: '/app/physiotherapy/plans', icon: CalendarCheck },
    canPhysio && { label: t('P1–P6 Rate Card'), to: '/app/physiotherapy/catalog', icon: ClipboardList },
    canIvf && { label: t('IVF & Fertility'), to: '/app/ivf', icon: Activity },
    canDental && { label: t('Dental Desk'), to: '/app/dental', icon: Smile },
    canDerm && { label: t('Dermatology Desk'), to: '/app/dermatology', icon: Sparkles },
    canOpd && { label: t('OPD check-in'), to: '/app/opd', icon: Stethoscope },
    hasPermission(PERMISSIONS.PATIENT_WRITE) && { label: t('Register patient'), to: '/app/patients/new', icon: UserPlus },
    hasPermission(PERMISSIONS.INVOICE_READ) && { label: t('Billing Counter'), to: '/app/billing-counter', icon: CreditCard },
    canIpd && { label: t('Admit IPD'), to: '/app/ipd/admissions', icon: BedDouble },
    canPharmacy && { label: t('Pharmacy POS'), to: '/app/pharmacy/pos', icon: Pill },
    canRadiology && { label: t('Radiology'), to: '/app/radiology', icon: ScanLine },
    hasPermission(PERMISSIONS.LAB_ORDER_WRITE) && { label: t('New lab order'), to: '/app/orders/new', icon: ClipboardPlus },
  ].filter((x): x is { label: string; to: string; icon: typeof Stethoscope } => Boolean(x));

  const primaryAction =
    hasAnyHospitalModule && canOpd
      ? { label: 'OPD check-in', icon: FlatDashOpdIcon, onClick: () => navigate('/app/opd') }
      : canDental
        ? { label: 'Dental Desk', icon: FlatDentalDeskIcon, onClick: () => navigate('/app/dental') }
        : canDerm
          ? { label: 'Dermatology Desk', icon: FlatDermDeskIcon, onClick: () => navigate('/app/dermatology') }
          : canPhysio
            ? { label: 'Physio Desk', icon: FlatDashOpdIcon, onClick: () => navigate('/app/physiotherapy') }
            : hasPermission(PERMISSIONS.LAB_ORDER_WRITE)
              ? { label: 'New order', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/orders/new') }
              : canPharmacy
                ? { label: 'Pharmacy POS', icon: FlatDashPharmacyIcon, onClick: () => navigate('/app/pharmacy/pos') }
                : undefined;

  const isSpecialtyClinic = !canIpd && (canDental || canDerm || canPhysio || isDentalOnly);

  const showDentalKpi = canDental && !canOpd;
  const showDentalPkgKpi = canDental && !canIpd && !canPhysio;
  const showDermKpi = canDerm && !canOpd && !showDentalKpi;
  const showDermProcKpi = canDerm && !canIpd && !canPhysio && !showDentalPkgKpi;
  const showPhysioKpi = canPhysio && !canOpd && !showDentalKpi && !showDermKpi;
  const showPhysioPlansKpi = canPhysio && !canIpd && !showDentalPkgKpi && !showDermProcKpi;
  const showPharmacyKpi =
    canPharmacy && !canOpd && !showDentalKpi && !showDermKpi && !showPhysioKpi;
  const showLabKpi =
    canPathology && !canIpd && !showDentalPkgKpi && !showDermProcKpi && !showPhysioPlansKpi;

  const kpiCount =
    2 +
    (canOpd ? 1 : 0) +
    (canIpd ? 1 : 0) +
    (showDentalKpi ? 1 : 0) +
    (showDentalPkgKpi ? 1 : 0) +
    (showDermKpi ? 1 : 0) +
    (showDermProcKpi ? 1 : 0) +
    (showPhysioKpi ? 1 : 0) +
    (showPhysioPlansKpi ? 1 : 0) +
    (showPharmacyKpi ? 1 : 0) +
    (showLabKpi ? 1 : 0);

  const kpiGridCols =
    kpiCount <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : kpiCount === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';

  const deptTileCount =
    1 + // Dues tile is always shown
    (canOpd ? 1 : 0) +
    (canIpd ? 1 : 0) +
    (canRadiology ? 1 : 0) +
    (canPharmacy ? 1 : 0) +
    (hasPermission(PERMISSIONS.LAB_ORDER_READ) ? 1 : 0) +
    (canDerm ? 1 : 0) +
    (canDental ? 1 : 0) +
    (canPhysio ? 3 : 0);

  const deptGridCols =
    deptTileCount <= 2
      ? 'sm:grid-cols-2'
      : deptTileCount === 3
        ? 'sm:grid-cols-2 lg:grid-cols-3'
        : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  const opdWaiting = opdStatsQ.data ? opdStatsQ.data.waitingCount + opdStatsQ.data.vitalsDoneCount : 0;
  const opdConsult = opdStatsQ.data?.inConsultationCount ?? 0;
  const opdVisitsToday = opdStatsQ.data?.totalVisitsToday ?? 0;

  return (
    <>
      {/* Mobile-Native Hospital / Lab App Home Hub (< sm) */}
      <MobileHospitalAppHome
        summary={summary}
        hospital={hospitalQ.data}
        opdStats={opdStatsQ.data}
        dermStats={dermStatsQ.data}
        dentalStats={dentalStatsQ.data}
        duesAmount={duesAmount}
        range={range}
        onRangeChange={setRange}
        refreshing={refreshing || resultsSummaryQ.loading}
        onRefresh={refreshAll}
        revenueByDay={canSeeAnalytics ? analyticsQ.data?.revenueByDay : null}
      />

      {/* Desktop / Tablet Command Center (sm+) */}
      <div className="hidden sm:block">
      <DashboardHeader
        subtitle={
          isBranchScoped && user?.homeBranchName
            ? t('Operational overview for {branch}.', { branch: user.homeBranchName })
            : isSpecialtyClinic
              ? "Here's what needs attention across your clinic today."
              : hasAnyHospitalModule
                ? "Here's what needs attention across your hospital today."
                : "Here's what needs attention across your laboratory today."
        }
        range={range}
        onRangeChange={setRange}
        lastUpdated={lastUpdated}
        refreshing={refreshing || resultsSummaryQ.loading}
        onRefresh={refreshAll}
        primaryAction={primaryAction}
      />

      {hasAnyHospitalModule && (
        <>
          {/* Always-visible Hospital / Clinic Care Flow ribbon */}
          <HospitalCareFlow hospital={hospitalQ.data} opdStats={opdStatsQ.data} dentalStats={dentalStatsQ.data} />

          {/* Hospital Command vs Pathology Lab switcher (only when Pathology is enabled) + Quick Launch Bar */}
          {(canPathology || hospitalQuickActions.length > 0) && (
            <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-card lg:flex-row lg:items-center lg:justify-between">
              {canPathology && (
                <div className="inline-flex self-start rounded-lg border border-border bg-surface-muted/60 p-0.5">
                  <button
                    type="button"
                    aria-pressed={activeView === 'hospital'}
                    onClick={() => setView('hospital')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all',
                      activeView === 'hospital'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden />
                    {t('Hospital Command')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeView === 'lab'}
                    onClick={() => setView('lab')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all',
                      activeView === 'lab'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden />
                    {t('Pathology Lab')}
                  </button>
                </div>
              )}

              {hospitalQuickActions.length > 0 && (
                <div className="no-scrollbar touch-scroll flex items-center gap-1.5 overflow-x-auto">
                  {hospitalQuickActions.map((act) => {
                    const Icon = act.icon;
                    return (
                      <button
                        key={act.to}
                        type="button"
                        onClick={() => navigate(act.to)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border/80 bg-surface-muted/40 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                      >
                        <Icon className="h-3.5 w-3.5 text-primary" aria-hidden />
                        <span>{act.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {activeView === 'hospital' ? (
        <>
          {/* Hospital-Wide Executive KPI Strip — Clean Pastel Cards */}
          <div className={cn('mb-5 grid gap-3.5', kpiGridCols)}>
            <motion.button
              type="button"
              onClick={() => navigate('/app/patients')}
              whileHover={skipMotion ? undefined : { y: -2 }}
              whileTap={skipMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className="group relative flex min-w-0 items-start gap-3.5 overflow-hidden rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:border-foreground/25 hover:shadow-sm sm:p-5 cursor-pointer"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground">
                <FlatDashPatientsIcon className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="relative z-10 min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-muted-foreground">{t('Patients registered today')}</div>
                <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                  <AnimatedNumber value={summary.todayPatients} />
                </div>
                <div className="mt-1 truncate text-xs text-muted-foreground">
                  {t('{count} appointments today', { count: summary.todayAppointments })}
                </div>
              </div>
              <FlatDashPatientsIcon className="pointer-events-none absolute -bottom-2 -right-2 h-16 w-16 text-foreground/[0.045]" />
            </motion.button>

            {canOpd && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/opd')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Outpatient (OPD)')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={opdVisitsToday} />
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {t('{queue} Queue · {consult} Consult', { queue: opdWaiting, consult: opdConsult })}
                  </div>
                </div>
                <FlatDashOpdIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {canIpd && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/ipd')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('IPD Occupancy & Admitted')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    {t('{occupied} / {total} Beds', {
                      occupied: hospitalQ.data?.ipdOccupiedBeds ?? 0,
                      total: hospitalQ.data?.ipdTotalBeds ?? 0,
                    })}
                  </div>
                  <div className="mt-1 truncate text-xs text-indigo-600 dark:text-indigo-400">
                    {t('{count} active inpatients', { count: hospitalQ.data?.ipdActiveAdmissions ?? 0 })}
                  </div>
                </div>
                <FlatDashIpdBedIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showDentalKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/dental')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Dental Visits Today')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={dentalStatsQ.data?.totalVisitsToday ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-sky-600 dark:text-sky-400">
                    {t('{done} done · {active} active treatments', {
                      done: dentalStatsQ.data?.completedTreatmentsToday ?? 0,
                      active: dentalStatsQ.data?.activeTreatments ?? 0,
                    })}
                  </div>
                </div>
                <FlatDentalDeskIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showDentalPkgKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/dental/treatments')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Active Dental Packages')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={dentalStatsQ.data?.activePackages ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {t('{active} ongoing treatments', { active: dentalStatsQ.data?.activeTreatments ?? 0 })}
                  </div>
                </div>
                <FlatDashNewOrderIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showDermKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/dermatology')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Dermatology Visits Today')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={dermStatsQ.data?.totalVisitsToday ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-violet-600 dark:text-violet-400">
                    {t('{done} sessions done · {photos} clinical photos', {
                      done: dermStatsQ.data?.completedSessionsToday ?? 0,
                      photos: dermStatsQ.data?.totalPhotos ?? 0,
                    })}
                  </div>
                </div>
                <FlatDermDeskIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showDermProcKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/dermatology/procedures')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Active Skin & Laser Plans')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={dermStatsQ.data?.activeProcedures ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {t('{done} completed today', { done: dermStatsQ.data?.completedSessionsToday ?? 0 })}
                  </div>
                </div>
                <FlatDashNewOrderIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showPhysioKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/physiotherapy')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Physio Visits Today')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={physioStatsQ.data?.todayVisits ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-emerald-600 dark:text-emerald-400">
                    {physioStatsQ.data?.waitingVisits ?? 0} in queue · {physioStatsQ.data?.todaySessions ?? 0} sessions
                  </div>
                </div>
                <FlatDashOpdIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showPhysioPlansKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/physiotherapy/plans')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-4 text-left shadow-xs transition-all hover:border-primary/40 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Active Rehab Plans')}</div>
                  <div className="mt-1.5 text-price tabular-nums text-foreground">
                    <AnimatedNumber value={physioStatsQ.data?.activePlans ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-primary">
                    {physioStatsQ.data?.unpaidPendingCount ?? 0} pending at billing counter
                  </div>
                </div>
                <FlatDashNewOrderIcon className="h-9 w-9 shrink-0 transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10" />
              </motion.button>
            )}

            {showPharmacyKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/pharmacy/prescriptions')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group relative flex min-w-0 items-start gap-3.5 overflow-hidden rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:border-foreground/25 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground">
                  <FlatDashPharmacyIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Pending Prescriptions')}</div>
                  <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    <AnimatedNumber value={hospitalQ.data?.pharmacyPendingPrescriptions ?? 0} />
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {t('{count} dispensed bills', { count: hospitalQ.data?.pharmacyTotalSales ?? 0 })}
                  </div>
                </div>
                <FlatDashPharmacyIcon className="pointer-events-none absolute -bottom-2 -right-2 h-16 w-16 text-foreground/[0.045]" />
              </motion.button>
            )}

            {showLabKpi && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/orders')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group relative flex min-w-0 items-start gap-3.5 overflow-hidden rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:border-foreground/25 hover:shadow-sm sm:p-5 cursor-pointer"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground">
                  <FlatDashLabIcon className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-muted-foreground">{t('Lab Orders Today')}</div>
                  <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    <AnimatedNumber value={summary.todayOrders} />
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {t('{reports} reports · {samples} in lab', {
                      reports: summary.reportsToday,
                      samples: summary.samplesInLab,
                    })}
                  </div>
                </div>
                <FlatDashLabIcon className="pointer-events-none absolute -bottom-2 -right-2 h-16 w-16 text-foreground/[0.045]" />
              </motion.button>
            )}

            <motion.button
              type="button"
              onClick={() => navigate('/app/revenue')}
              whileHover={skipMotion ? undefined : { y: -2 }}
              whileTap={skipMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className="group relative flex min-w-0 items-start gap-3.5 overflow-hidden rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:border-foreground/25 hover:shadow-sm sm:p-5 cursor-pointer"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground">
                <FlatDashRevenueIcon className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              </div>
              <div className="relative z-10 min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-muted-foreground">{t("Today's revenue")}</div>
                <div className="mt-1 whitespace-nowrap text-lg font-bold tracking-tight tabular-nums text-foreground xl:text-xl">
                  <AnimatedNumber value={summary.todayRevenue} format={formatMoney} />
                </div>
                <div className={cn('mt-1 truncate text-xs tabular-nums', duesAmount > 0 ? 'font-medium text-danger' : 'text-muted-foreground')}>
                  {duesAmount > 0
                    ? t('{amount} outstanding', { amount: formatMoney(duesAmount) })
                    : t('All departments')}
                </div>
              </div>
              <FlatDashRevenueIcon className="pointer-events-none absolute -bottom-2 -right-2 h-16 w-16 text-foreground/[0.045]" />
            </motion.button>
          </div>

          {/* Live Hospital Department Command Matrix */}
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted-foreground">
              {t('Live Departments')}
            </h2>
            <span className="text-xs text-muted-foreground">{t('Click any desk to open')}</span>
          </div>
          <div className={cn('mb-6 grid gap-3', deptGridCols)}>
            {canOpd && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/opd')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Outpatient (OPD)')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{queue} Queue · {consult} Consult', { queue: opdWaiting, consult: opdConsult })}
                  </div>
                  <div className="text-[11px] text-primary">
                    {t('{count} visits today', { count: opdVisitsToday })}
                    {(opdStatsQ.data?.emergencyCount ?? 0) > 0
                      ? ` · ${t('{count} urgent', { count: opdStatsQ.data!.emergencyCount })}`
                      : ''}
                  </div>
                </div>
                <FlatDashOpdIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {canIpd && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/ipd')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Inpatient (IPD)')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{occupied} / {total} Beds', {
                      occupied: hospitalQ.data?.ipdOccupiedBeds ?? 0,
                      total: hospitalQ.data?.ipdTotalBeds ?? 0,
                    })}
                  </div>
                  <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                    {t('{count} active inpatients', { count: hospitalQ.data?.ipdActiveAdmissions ?? 0 })}
                  </div>
                </div>
                <FlatDashIpdBedIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {canRadiology && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/radiology')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Radiology Worklist')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{scans} Scan · {reports} Report', {
                      scans: hospitalQ.data?.radiologyPendingAcquisitions ?? 0,
                      reports: hospitalQ.data?.radiologyPendingReports ?? 0,
                    })}
                  </div>
                  <div className="text-[11px] text-cyan-700 dark:text-cyan-400">
                    {t('{total} total orders · {critical} critical', {
                      total: hospitalQ.data?.radiologyTotalOrders ?? 0,
                      critical: hospitalQ.data?.radiologyCriticalReports ?? 0,
                    })}
                  </div>
                </div>
                <FlatDashRadiologyIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {canPharmacy && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/pharmacy/prescriptions')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Pharmacy & Prescriptions')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{count} Pending Rx', { count: hospitalQ.data?.pharmacyPendingPrescriptions ?? 0 })}
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {t('{count} total dispensed bills', { count: hospitalQ.data?.pharmacyTotalSales ?? 0 })}
                  </div>
                </div>
                <FlatDashPharmacyIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {hasPermission(PERMISSIONS.LAB_ORDER_READ) && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/orders')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Pathology Lab')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{orders} Orders · {reports} Reports', {
                      orders: summary.todayOrders,
                      reports: summary.reportsToday,
                    })}
                  </div>
                  <div className="text-[11px] text-muted">
                    {t('{count} samples in lab', { count: summary.samplesInLab })}
                  </div>
                </div>
                <FlatDashLabIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {canDerm && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/dermatology')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Dermatology & Laser')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{visits} Visits · {active} Active', {
                      visits: dermStatsQ.data?.totalVisitsToday ?? 0,
                      active: dermStatsQ.data?.activeProcedures ?? 0,
                    })}
                  </div>
                  <div className="text-[11px] text-muted">
                    {t('{done} done · {photos} photos', {
                      done: dermStatsQ.data?.completedSessionsToday ?? 0,
                      photos: dermStatsQ.data?.totalPhotos ?? 0,
                    })}
                  </div>
                </div>
                <FlatDermDeskIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {canDental && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/dental')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('Dental & Oral Surgery')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground">
                    {t('{visits} Visits · {active} Active', {
                      visits: dentalStatsQ.data?.totalVisitsToday ?? 0,
                      active: dentalStatsQ.data?.activeTreatments ?? 0,
                    })}
                  </div>
                  <div className="text-[11px] text-sky-600 dark:text-sky-400">
                    {t('{done} done · {packages} packages', {
                      done: dentalStatsQ.data?.completedTreatmentsToday ?? 0,
                      packages: dentalStatsQ.data?.activePackages ?? 0,
                    })}
                  </div>
                </div>
                <FlatDentalDeskIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            {canPhysio && (
              <>
                <motion.button
                  type="button"
                  onClick={() => navigate('/app/physiotherapy')}
                  whileHover={skipMotion ? undefined : { y: -2 }}
                  whileTap={skipMotion ? undefined : { scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-muted">{t('Physiotherapy Desk')}</div>
                    <div className="mt-1 truncate text-base font-bold text-foreground">
                      {physioStatsQ.data?.todayVisits ?? 0} Visits · {physioStatsQ.data?.waitingVisits ?? 0} Queue
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      {physioStatsQ.data?.todaySessions ?? 0} therapy sessions today
                    </div>
                  </div>
                  <FlatDashOpdIcon className="h-9 w-9 shrink-0" />
                </motion.button>

                <motion.button
                  type="button"
                  onClick={() => navigate('/app/physiotherapy/plans')}
                  whileHover={skipMotion ? undefined : { y: -2 }}
                  whileTap={skipMotion ? undefined : { scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-muted">{t('Rehab Plans & Attendance')}</div>
                    <div className="mt-1 truncate text-base font-bold text-foreground">
                      {physioStatsQ.data?.activePlans ?? 0} Active Plans
                    </div>
                    <div className="text-[11px] text-primary">
                      VAS Pain &amp; daily session tracker
                    </div>
                  </div>
                  <FlatDashNewOrderIcon className="h-9 w-9 shrink-0" />
                </motion.button>

                <motion.button
                  type="button"
                  onClick={() => navigate('/app/physiotherapy/catalog')}
                  whileHover={skipMotion ? undefined : { y: -2 }}
                  whileTap={skipMotion ? undefined : { scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-muted">{t('P1–P6 Rate Card')}</div>
                    <div className="mt-1 truncate text-base font-bold text-foreground">
                      27 Modalities
                    </div>
                    <div className="text-[11px] text-muted">
                      Senior 15% · Indigent Free Charter
                    </div>
                  </div>
                  <FlatDashLabIcon className="h-9 w-9 shrink-0" />
                </motion.button>
              </>
            )}

            {canIvf && (
              <motion.button
                type="button"
                onClick={() => navigate('/app/ivf')}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">{t('IVF & Fertility Center')}</div>
                  <div className="mt-1 truncate text-base font-bold text-foreground tabular-nums">
                    {ivfStatsQ.data?.activeCycles ?? 0} Active Cycles · {ivfStatsQ.data?.totalCouples ?? 0} Couples
                  </div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {ivfStatsQ.data?.clinicalPregnancyRatePct ?? 0}% pregnancy · {ivfStatsQ.data?.storedCryoStraws ?? 0} cryo straws
                  </div>
                </div>
                <FlatDashOpdIcon className="h-9 w-9 shrink-0" />
              </motion.button>
            )}

            <motion.button
              type="button"
              onClick={() => navigate(hasPermission(PERMISSIONS.INVOICE_READ) ? '/app/billing-counter' : '/app/invoices')}
              whileHover={skipMotion ? undefined : { y: -2 }}
              whileTap={skipMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className="group flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-muted">
                  {isBranchScoped ? t('Branch Dues') : isSpecialtyClinic ? t('Clinic Dues') : t('Hospital-Wide Dues')}
                </div>
                <div className="mt-1 truncate text-base font-bold tabular-nums text-danger">
                  {formatMoney(duesAmount)}
                </div>
                <div className="text-[11px] text-muted">
                  {isBranchScoped && user?.homeBranchName ? user.homeBranchName : t('Billing Counter')}
                </div>
              </div>
              <FlatDashDuesIcon className="h-9 w-9 shrink-0" />
            </motion.button>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <div className="min-w-0 space-y-4 lg:col-span-2">
              <ActionCenter
                summary={summary}
                resultCounts={resultCounts}
                hospital={hospitalQ.data}
                opdStats={opdStatsQ.data}
                className="mb-0"
              />
              {canSeeAnalytics && analyticsQ.data && (
                <RevenueTrend points={analyticsQ.data.revenueByDay} days={range} detailed />
              )}
            </div>

            <div className="min-w-0 space-y-4">
              {hasPermission(PERMISSIONS.INVENTORY_READ) && <InventoryHealthPanel />}
              {hasPermission(PERMISSIONS.AUDIT_READ) && <RecentActivity />}
            </div>
          </div>
        </>
      ) : (
        <>
          <KpiHero summary={summary} />

          {canSeeAnalytics && analyticsQ.data && (
            <div className="mb-5 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(26rem,100%),1fr))]">
              <RevenueTrend points={analyticsQ.data.revenueByDay} days={range} detailed />
              <DepartmentWorkload points={analyticsQ.data.testsByDepartment} days={range} />
            </div>
          )}

          <WorkflowPipeline summary={summary} samplesCounts={samplesCounts} resultCounts={resultCounts} />

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <div className="min-w-0 space-y-4 lg:col-span-2">
              {hasPermission(PERMISSIONS.RESULT_READ) && <TurnaroundPanel resultCounts={resultCounts} />}
              <ActionCenter
                summary={summary}
                resultCounts={resultCounts}
                hospital={hospitalQ.data}
                opdStats={opdStatsQ.data}
                className="mb-0"
              />
              {hasPermission(PERMISSIONS.RESULT_READ) && <CriticalResultsPanel />}
            </div>

            <div className="min-w-0 space-y-4">
              {hasPermission(PERMISSIONS.INVENTORY_READ) && <InventoryHealthPanel />}
              {hasPermission(PERMISSIONS.AUDIT_READ) && <RecentActivity />}
            </div>
          </div>
        </>
      )}
      </div>
    </>
  );
}
