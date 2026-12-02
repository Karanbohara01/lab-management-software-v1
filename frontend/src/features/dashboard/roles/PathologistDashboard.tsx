import { useQuery } from '@/hooks/useQuery';
import { resultsApi } from '@/features/results/api';
import { FlatApproveStampIcon, FlatCriticalAlertIcon } from '@/features/pathology/PathologyFlatIcons';
import { DashboardHeader } from '../components/DashboardHeader';
import { FlatDashReportsIcon } from '../components/DashboardFlatIcons';
import { StatTileRow } from '../components/StatTile';
import { TurnaroundPanel } from '../components/TurnaroundPanel';
import { CriticalResultsPanel } from '../components/CriticalResultsPanel';
import { ResultsToAuthorize } from '../components/queues/ResultsToAuthorize';
import { ReportsToRelease } from '../components/queues/ReportsToRelease';
import type { RoleDashboardProps } from './types';

/** Clinical oversight: critical results, approvals and report sign-off. */
export function PathologistDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const resultsSummaryQ = useQuery(() => resultsApi.summary(), []);
  const resultCounts = resultsSummaryQ.data ?? {};
  const criticalPending = resultCounts.CRITICAL_PENDING ?? summary.unresolvedCriticalResults;

  return (
    <>
      <DashboardHeader
        subtitle="Critical results, pending approvals and reports to sign."
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />

      <StatTileRow
        stats={[
          {
            label: 'Critical, unacknowledged',
            value: criticalPending,
            icon: FlatCriticalAlertIcon,
            tone: criticalPending > 0 ? 'warning' : 'neutral',
          },
          {
            label: 'Awaiting approval',
            value: summary.resultsPendingApproval,
            icon: FlatApproveStampIcon,
            tone: summary.resultsPendingApproval > 0 ? 'warning' : 'neutral',
          },
          { label: 'Reports today', value: summary.reportsToday, icon: FlatDashReportsIcon },
        ]}
      />

      <CriticalResultsPanel />

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ResultsToAuthorize />
        <ReportsToRelease />
      </div>

      <div className="mt-4">
        <TurnaroundPanel resultCounts={resultCounts} />
      </div>
    </>
  );
}
