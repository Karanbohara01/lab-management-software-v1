import { useState } from 'react';
import { BedDouble, Pill, Plus, Receipt, Scan } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { dashboardApi } from '../api';
import { formatMoney } from '@/lib/money';
import { resultsApi } from '@/features/results/api';
import { samplesApi } from '@/features/samples/api';
import { analyticsApi } from '@/features/analytics/api';
import { DashboardHeader, type DashboardRange } from '../components/DashboardHeader';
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
import type { RoleDashboardProps } from './types';

/** Enterprise-wide overview for SUPER_ADMIN / LAB_ADMINISTRATOR — the whole laboratory, end to end. */
export function AdminDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const [range, setRange] = useState<DashboardRange>(7);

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

  const refreshAll = () => {
    onRefresh();
    resultsSummaryQ.refetch();
    samplesSummaryQ.refetch();
    analyticsQ.refetch();
    hospitalQ.refetch();
  };

  const resultCounts = resultsSummaryQ.data ?? {};
  const samplesCounts = samplesSummaryQ.data ?? {};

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
            ? { label: 'New order', icon: Plus, onClick: () => navigate('/app/orders/new') }
            : undefined
        }
      />

      <KpiHero summary={summary} />

      {hospitalQ.data && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => navigate('/app/ipd')}
            className="flex items-center justify-between rounded-xl border border-border bg-surface p-3.5 text-left transition hover:border-indigo-400 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">IPD Occupancy & Admitted</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {hospitalQ.data.ipdOccupiedBeds} / {hospitalQ.data.ipdTotalBeds} Beds
              </div>
              <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                {hospitalQ.data.ipdActiveAdmissions} active inpatients
              </div>
            </div>
            <BedDouble className="h-6 w-6 text-indigo-500 shrink-0" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => navigate('/app/radiology')}
            className="flex items-center justify-between rounded-xl border border-border bg-surface p-3.5 text-left transition hover:border-cyan-400 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">Radiology Worklist</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {hospitalQ.data.radiologyPendingAcquisitions} Scan · {hospitalQ.data.radiologyPendingReports} Report
              </div>
              <div className="text-[11px] text-cyan-700 dark:text-cyan-400">
                {hospitalQ.data.radiologyTotalOrders} total orders · {hospitalQ.data.radiologyCriticalReports} critical
              </div>
            </div>
            <Scan className="h-6 w-6 text-cyan-500 shrink-0" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => navigate('/app/pharmacy/prescriptions')}
            className="flex items-center justify-between rounded-xl border border-border bg-surface p-3.5 text-left transition hover:border-emerald-400 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">Pharmacy & Prescriptions</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {hospitalQ.data.pharmacyPendingPrescriptions} Pending Rx
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {hospitalQ.data.pharmacyTotalSales} total dispensed bills
              </div>
            </div>
            <Pill className="h-6 w-6 text-emerald-500 shrink-0" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => navigate('/app/invoices')}
            className="flex items-center justify-between rounded-xl border border-border bg-surface p-3.5 text-left transition hover:border-rose-400 hover:bg-surface-muted/40"
          >
            <div>
              <div className="text-xs font-semibold text-muted">Hospital-Wide Dues</div>
              <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">
                {formatMoney(
                  hospitalQ.data.labTotalOutstanding +
                    hospitalQ.data.ipdTotalOutstanding +
                    hospitalQ.data.radiologyTotalOutstanding +
                    hospitalQ.data.pharmacyTotalOutstanding,
                )}
              </div>
              <div className="text-[11px] text-muted">
                Lab · IPD · Radiology · Pharmacy
              </div>
            </div>
            <Receipt className="h-6 w-6 text-rose-500 shrink-0" aria-hidden />
          </button>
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
