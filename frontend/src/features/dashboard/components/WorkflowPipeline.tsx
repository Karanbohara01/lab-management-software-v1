import type { ComponentType } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui/Card';
import { AnimatedNumber } from '@/components/ui/motion';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import {
  FlatApproveStampIcon,
  FlatLabOrderIcon,
  FlatLabReceiveIcon,
  FlatLabReportIcon,
  FlatResultEntryIcon,
  FlatSampleTubeIcon,
  FlatVerifyCheckIcon,
} from '@/features/pathology/PathologyFlatIcons';
import { SectionHeader } from './SectionHeader';
import { FlatDashPatientsIcon } from './DashboardFlatIcons';
import type { DashboardSummary } from '../api';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';

interface Stage {
  key: string;
  label: string;
  value: number;
  to: string;
  permission: string;
  actionable?: boolean;
  icon: ComponentType<{ className?: string }>;
}

/**
 * End-to-end Laboratory Pipeline.
 * Structured 8-stage clinical workflow grid with zero icon/label crowding,
 * crisp step numbering, and a single actionable bottleneck callout in the header.
 */
export function WorkflowPipeline({
  summary,
  samplesCounts,
  resultCounts,
}: {
  summary: DashboardSummary;
  samplesCounts: Record<string, number>;
  resultCounts: Record<string, number>;
}) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const t = useT();

  const awaitingCollection = samplesCounts.AWAITING_COLLECTION ?? summary.pendingCollection;
  const pendingEntry = resultCounts.PENDING ?? summary.resultsPendingEntry;
  const pendingVerify = resultCounts.ENTERED ?? summary.resultsPendingVerification;
  const pendingApprove = resultCounts.VERIFIED ?? summary.resultsPendingApproval;

  const stages: Stage[] = (
    [
      {
        key: 'patients',
        label: 'Registered',
        value: summary.todayPatients,
        to: '/app/patients',
        permission: PERMISSIONS.PATIENT_READ,
        icon: FlatDashPatientsIcon,
      },
      {
        key: 'orders',
        label: 'Ordered',
        value: summary.todayOrders,
        to: '/app/orders',
        permission: PERMISSIONS.LAB_ORDER_READ,
        icon: FlatLabOrderIcon,
      },
      {
        key: 'collection',
        label: 'To collect',
        value: awaitingCollection,
        to: '/app/samples?status=AWAITING_COLLECTION',
        permission: PERMISSIONS.SAMPLE_READ,
        actionable: awaitingCollection > 0,
        icon: FlatSampleTubeIcon,
      },
      {
        key: 'lab',
        label: 'In lab',
        value: summary.samplesInLab,
        to: '/app/samples?status=RECEIVED',
        permission: PERMISSIONS.SAMPLE_READ,
        icon: FlatLabReceiveIcon,
      },
      {
        key: 'entry',
        label: 'Result entry',
        value: pendingEntry,
        to: '/app/results?status=PENDING',
        permission: PERMISSIONS.RESULT_READ,
        actionable: pendingEntry > 0,
        icon: FlatResultEntryIcon,
      },
      {
        key: 'verify',
        label: 'Verification',
        value: pendingVerify,
        to: '/app/results?status=ENTERED',
        permission: PERMISSIONS.RESULT_READ,
        actionable: pendingVerify > 0,
        icon: FlatVerifyCheckIcon,
      },
      {
        key: 'approve',
        label: 'Approval',
        value: pendingApprove,
        to: '/app/results?status=VERIFIED',
        permission: PERMISSIONS.RESULT_READ,
        actionable: pendingApprove > 0,
        icon: FlatApproveStampIcon,
      },
      {
        key: 'reports',
        label: 'Reported',
        value: summary.reportsToday,
        to: '/app/reports',
        permission: PERMISSIONS.REPORT_READ,
        icon: FlatLabReportIcon,
      },
    ] satisfies Stage[]
  ).filter((s) => hasPermission(s.permission));

  // Highlight the largest actionable backlog stage as the current operational bottleneck
  const bottleneck = stages
    .filter((s) => s.actionable && s.value > 0)
    .sort((a, b) => b.value - a.value)[0];

  return (
    <Card className="mb-5 p-5">
      <SectionHeader
        icon={FlatLabReceiveIcon}
        title="Laboratory pipeline"
        description="End-to-end status of today's diagnostic workload."
        action={
          bottleneck ? (
            <button
              type="button"
              onClick={() => navigate(bottleneck.to)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/15 dark:text-amber-300"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
              <span>
                {t('Bottleneck: {count} at {stage}', { count: bottleneck.value, stage: t(bottleneck.label) })}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : undefined
        }
      />

      <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
        {stages.map((s, i) => {
          const isBottleneck = bottleneck?.key === s.key;
          const Icon = s.icon;
          return (
            <li key={s.key} className="flex">
              <button
                type="button"
                onClick={() => navigate(s.to)}
                className={cn(
                  'group flex w-full flex-col justify-between rounded-xl border bg-surface p-3 text-left transition-colors hover:border-primary/40 hover:bg-surface-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                  isBottleneck
                    ? 'border-amber-500/45 border-t-2 border-t-amber-500 bg-amber-500/[0.03]'
                    : 'border-border',
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[10px] font-medium text-muted/80">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <Icon className="h-4 w-4 shrink-0 opacity-90" />
                </div>

                <div className="mt-2.5">
                  <span
                    className={cn(
                      'block text-2xl font-semibold leading-none tracking-tight tabular-nums',
                      isBottleneck
                        ? 'text-amber-700 dark:text-amber-400'
                        : s.value === 0
                          ? 'text-muted-foreground/50'
                          : 'text-foreground',
                    )}
                  >
                    <AnimatedNumber value={s.value} />
                  </span>
                  <span className="mt-1.5 block truncate text-[11px] font-medium text-muted group-hover:text-foreground">
                    {t(s.label)}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
