import { useState } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { dashboardApi } from '../api';
import { formatMoney } from '@/lib/money';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { opdApi } from '@/features/opd/api';
import { dermatologyApi } from '@/features/dermatology/api';
import { dentalApi } from '@/features/dental/api';
import { resultsApi } from '@/features/results/api';
import { samplesApi } from '@/features/samples/api';
import { analyticsApi } from '@/features/analytics/api';
import { DashboardHeader, type DashboardRange } from '../components/DashboardHeader';
import {
  FlatDashDuesIcon,
  FlatDashIpdBedIcon,
  FlatDashNewOrderIcon,
  FlatDashOpdIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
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
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { RoleDashboardProps } from './types';

/** Enterprise-wide overview for SUPER_ADMIN / LAB_ADMINISTRATOR — the whole laboratory, end to end. */
export function AdminDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPermission } = useAuth();
  const [range, setRange] = useState<DashboardRange>(7);
  const skipMotion = isTestEnv();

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
  const hospitalQ = useQuery(() => dashboardApi.hospitalOverview(), []);
  const canOpd = hasPermission(PERMISSIONS.OPD_READ);
  const opdStatsQ = useQuery(
    () => (canOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)),
    [canOpd],
  );
  const canDerm = hasPermission(PERMISSIONS.DERMATOLOGY_READ);
  const dermStatsQ = useQuery(
    () => (canDerm ? dermatologyApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDerm],
  );
  const canDental = hasPermission(PERMISSIONS.DENTAL_READ);
  const canIpd = hasPermission(PERMISSIONS.IPD_READ);
  const canRadiology = hasPermission(PERMISSIONS.RADIOLOGY_READ);
  const canPharmacy = hasPermission(PERMISSIONS.PHARMACY_READ) || hasPermission(PERMISSIONS.PHARMACY_DISPENSE) || hasPermission(PERMISSIONS.PHARMACY_MANAGE);
  const dentalStatsQ = useQuery(
    () => (canDental ? dentalApi.stats().catch(() => null) : Promise.resolve(null)),
    [canDental],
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
  };

  const resultCounts = resultsSummaryQ.data ?? {};
  const samplesCounts = samplesSummaryQ.data ?? {};
  const showOpdTile = Boolean(canOpd && opdStatsQ.data);
  const showDermTile = Boolean(canDerm && dermStatsQ.data);
  const showDentalTile = Boolean(canDental && dentalStatsQ.data);

  return (
    <>
      <DashboardHeader
        subtitle="Here's what needs attention across your laboratory today."
        range={range}
        onRangeChange={setRange}
        lastUpdated={lastUpdated}
        refreshing={refreshing || resultsSummaryQ.loading}
        onRefresh={refreshAll}
        primaryAction={
          hasPermission(PERMISSIONS.LAB_ORDER_WRITE)
            ? { label: 'New order', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/orders/new') }
            : undefined
        }
      />

      <HospitalCareFlow hospital={hospitalQ.data} opdStats={opdStatsQ.data} />

      <KpiHero summary={summary} />

      {hospitalQ.data && (
        <div
          className={
            showOpdTile || showDermTile || showDentalTile
              ? 'mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4'
          }
        >
          {showOpdTile && opdStatsQ.data && (
            <motion.button
              type="button"
              onClick={() => navigate('/app/opd')}
              whileHover={skipMotion ? undefined : { y: -3 }}
              whileTap={skipMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-rose-400/60 hover:bg-surface-muted/40"
            >
              <div>
                <div className="text-xs font-semibold text-muted">{t('Outpatient (OPD)')}</div>
                <div className="mt-1 text-lg font-bold text-foreground">
                  {t('{queue} Queue · {consult} Consult', {
                    queue: opdStatsQ.data.waitingCount + opdStatsQ.data.vitalsDoneCount,
                    consult: opdStatsQ.data.inConsultationCount,
                  })}
                </div>
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {t('{count} visits today', { count: opdStatsQ.data.totalVisitsToday })}
                  {opdStatsQ.data.emergencyCount > 0
                    ? ` · ${t('{count} urgent', { count: opdStatsQ.data.emergencyCount })}`
                    : ''}
                </div>
              </div>
              <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
                <FlatDashOpdIcon className="h-9 w-9" />
              </span>
            </motion.button>
          )}

          {showDermTile && dermStatsQ.data && (
            <motion.button
              type="button"
              onClick={() => navigate('/app/dermatology')}
              whileHover={skipMotion ? undefined : { y: -3 }}
              whileTap={skipMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-rose-400/60 hover:bg-surface-muted/40"
            >
              <div>
                <div className="text-xs font-semibold text-muted">{t('Dermatology & Laser')}</div>
                <div className="mt-1 text-lg font-bold text-foreground">
                  {t('{visits} Visits · {active} Active', {
                    visits: dermStatsQ.data.totalVisitsToday,
                    active: dermStatsQ.data.activeProcedures,
                  })}
                </div>
                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                  {t('{done} done · {photos} photos', {
                    done: dermStatsQ.data.completedSessionsToday,
                    photos: dermStatsQ.data.totalPhotos,
                  })}
                </div>
              </div>
              <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
                <FlatDermDeskIcon className="h-9 w-9" />
              </span>
            </motion.button>
          )}

          {showDentalTile && dentalStatsQ.data && (
            <motion.button
              type="button"
              onClick={() => navigate('/app/dental')}
              whileHover={skipMotion ? undefined : { y: -3 }}
              whileTap={skipMotion ? undefined : { scale: 0.985 }}
              transition={SPRING_SNAPPY}
              className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-sky-400/60 hover:bg-surface-muted/40"
            >
              <div>
                <div className="text-xs font-semibold text-muted">{t('Dental & Oral Surgery')}</div>
                <div className="mt-1 text-lg font-bold text-foreground">
                  {t('{visits} Visits · {active} Active', {
                    visits: dentalStatsQ.data.totalVisitsToday,
                    active: dentalStatsQ.data.activeTreatments,
                  })}
                </div>
                <div className="text-[11px] text-sky-600 dark:text-sky-400">
                  {t('{done} done · {packages} packages', {
                    done: dentalStatsQ.data.completedTreatmentsToday,
                    packages: dentalStatsQ.data.activePackages,
                  })}
                </div>
              </div>
              <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
                <FlatDentalDeskIcon className="h-9 w-9" />
              </span>
            </motion.button>
          )}

          {canIpd && (
          <motion.button
            type="button"
            onClick={() => navigate('/app/ipd')}
            whileHover={skipMotion ? undefined : { y: -3 }}
            whileTap={skipMotion ? undefined : { scale: 0.985 }}
            transition={SPRING_SNAPPY}
            className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-rose-400/60 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">{t('IPD Occupancy & Admitted')}</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {t('{occupied} / {total} Beds', {
                  occupied: hospitalQ.data.ipdOccupiedBeds,
                  total: hospitalQ.data.ipdTotalBeds,
                })}
              </div>
              <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                {t('{count} active inpatients', { count: hospitalQ.data.ipdActiveAdmissions })}
              </div>
            </div>
            <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
              <FlatDashIpdBedIcon className="h-9 w-9" />
            </span>
          </motion.button>
          )}

          {canRadiology && (
          <motion.button
            type="button"
            onClick={() => navigate('/app/radiology')}
            whileHover={skipMotion ? undefined : { y: -3 }}
            whileTap={skipMotion ? undefined : { scale: 0.985 }}
            transition={SPRING_SNAPPY}
            className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-rose-400/60 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">{t('Radiology Worklist')}</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {t('{scans} Scan · {reports} Report', {
                  scans: hospitalQ.data.radiologyPendingAcquisitions,
                  reports: hospitalQ.data.radiologyPendingReports,
                })}
              </div>
              <div className="text-[11px] text-cyan-700 dark:text-cyan-400">
                {t('{total} total orders · {critical} critical', {
                  total: hospitalQ.data.radiologyTotalOrders,
                  critical: hospitalQ.data.radiologyCriticalReports,
                })}
              </div>
            </div>
            <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
              <FlatDashRadiologyIcon className="h-9 w-9" />
            </span>
          </motion.button>
          )}

          {canPharmacy && (
          <motion.button
            type="button"
            onClick={() => navigate('/app/pharmacy/prescriptions')}
            whileHover={skipMotion ? undefined : { y: -3 }}
            whileTap={skipMotion ? undefined : { scale: 0.985 }}
            transition={SPRING_SNAPPY}
            className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-rose-400/60 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">{t('Pharmacy & Prescriptions')}</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {t('{count} Pending Rx', { count: hospitalQ.data.pharmacyPendingPrescriptions })}
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {t('{count} total dispensed bills', { count: hospitalQ.data.pharmacyTotalSales })}
              </div>
            </div>
            <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
              <FlatDashPharmacyIcon className="h-9 w-9" />
            </span>
          </motion.button>
          )}

          <motion.button
            type="button"
            onClick={() => navigate('/app/invoices')}
            whileHover={skipMotion ? undefined : { y: -3 }}
            whileTap={skipMotion ? undefined : { scale: 0.985 }}
            transition={SPRING_SNAPPY}
            className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 text-left shadow-card transition-colors hover:border-rose-400/60 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">{t('Hospital-Wide Dues')}</div>
              <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">
                {formatMoney(
                  summary.outstandingBalance ??
                    hospitalQ.data.labTotalOutstanding +
                      hospitalQ.data.ipdTotalOutstanding +
                      hospitalQ.data.radiologyTotalOutstanding +
                      hospitalQ.data.pharmacyTotalOutstanding,
                )}
              </div>
              <div className="text-[11px] text-muted">
                {t('All Departments')}
              </div>
            </div>
            <span className="shrink-0 transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-110">
              <FlatDashDuesIcon className="h-9 w-9" />
            </span>
          </motion.button>
        </div>
      )}

      {/* Side by side when the page is wide enough for two readable panels (about 26rem each), stacked when it isn't. */}
      {canSeeAnalytics && analyticsQ.data && (
        <div className="mb-5 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(26rem,1fr))]">
          <RevenueTrend points={analyticsQ.data.revenueByDay} days={range} detailed />
          <DepartmentWorkload points={analyticsQ.data.testsByDepartment} days={range} />
        </div>
      )}

      <WorkflowPipeline summary={summary} samplesCounts={samplesCounts} resultCounts={resultCounts} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {hasPermission(PERMISSIONS.RESULT_READ) && <TurnaroundPanel resultCounts={resultCounts} />}
          <ActionCenter summary={summary} resultCounts={resultCounts} className="mb-0" />
          {hasPermission(PERMISSIONS.RESULT_READ) && <CriticalResultsPanel />}
        </div>

        <div className="min-w-0 space-y-4">
          {hasPermission(PERMISSIONS.INVENTORY_READ) && <InventoryHealthPanel />}
          {hasPermission(PERMISSIONS.AUDIT_READ) && <RecentActivity />}
        </div>
      </div>
    </>
  );
}
