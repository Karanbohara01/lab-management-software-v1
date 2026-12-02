import type { ComponentType } from 'react';
import { ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui/Card';
import {
  AnimatedNumber,
  SPRING_SNAPPY,
  isTestEnv,
  staggerContainerVariants,
  staggerItemVariants,
} from '@/components/ui/motion';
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
import { FlatDashPatientsIcon, FlatDashWorkloadIcon } from './DashboardFlatIcons';
import type { DashboardSummary } from '../api';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';

interface Stage {
  key: string;
  label: string;
  value: number;
  to: string;
  permission: string;
  tone?: 'warning';
  icon: ComponentType<{ className?: string }>;
}

/** Horizontal pipeline showing where today's work currently sits, end to end. */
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
  const skipMotion = isTestEnv();

  const stages = ([
    { key: 'patients', label: 'Patients registered', value: summary.todayPatients, to: '/app/patients', permission: PERMISSIONS.PATIENT_READ, icon: FlatDashPatientsIcon },
    { key: 'orders', label: 'Ordered', value: summary.todayOrders, to: '/app/orders', permission: PERMISSIONS.LAB_ORDER_READ, icon: FlatLabOrderIcon },
    {
      key: 'collection',
      label: 'Awaiting collection',
      value: samplesCounts.AWAITING_COLLECTION ?? summary.pendingCollection,
      to: '/app/samples?status=AWAITING_COLLECTION',
      permission: PERMISSIONS.SAMPLE_READ,
      tone: (samplesCounts.AWAITING_COLLECTION ?? summary.pendingCollection) > 0 ? 'warning' : undefined,
      icon: FlatSampleTubeIcon,
    },
    {
      key: 'lab',
      label: 'In the lab',
      value: summary.samplesInLab,
      to: '/app/samples?status=RECEIVED',
      permission: PERMISSIONS.SAMPLE_READ,
      icon: FlatLabReceiveIcon,
    },
    {
      key: 'entry',
      label: 'Result entry',
      value: resultCounts.PENDING ?? summary.resultsPendingEntry,
      to: '/app/results?status=PENDING',
      permission: PERMISSIONS.RESULT_READ,
      tone: (resultCounts.PENDING ?? summary.resultsPendingEntry) > 0 ? 'warning' : undefined,
      icon: FlatResultEntryIcon,
    },
    {
      key: 'verify',
      label: 'Verification',
      value: resultCounts.ENTERED ?? summary.resultsPendingVerification,
      to: '/app/results?status=ENTERED',
      permission: PERMISSIONS.RESULT_READ,
      icon: FlatVerifyCheckIcon,
    },
    {
      key: 'approve',
      label: 'Result approval',
      value: resultCounts.VERIFIED ?? summary.resultsPendingApproval,
      to: '/app/results?status=VERIFIED',
      permission: PERMISSIONS.RESULT_READ,
      icon: FlatApproveStampIcon,
    },
    { key: 'reports', label: 'Reported', value: summary.reportsToday, to: '/app/reports', permission: PERMISSIONS.REPORT_READ, icon: FlatLabReportIcon },
  ] as Stage[]).filter((s) => hasPermission(s.permission));

  const bottleneckKey = stages.find((s) => s.tone === 'warning')?.key;

  return (
    <Card className="mb-5 p-5">
      <SectionHeader
        icon={FlatDashWorkloadIcon}
        title="Laboratory pipeline"
        description="Where today's work currently stands, end to end."
      />
      <div className="-mx-1 overflow-x-auto pb-1">
        <motion.ol
          variants={staggerContainerVariants}
          initial={skipMotion ? false : 'hidden'}
          animate="show"
          className="flex items-stretch gap-0 px-1"
        >
          {stages.map((s, i) => (
            <motion.li
              key={s.key}
              variants={staggerItemVariants}
              className="flex flex-1 items-stretch"
            >
              <motion.button
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.985 }}
                transition={SPRING_SNAPPY}
                type="button"
                onClick={() => navigate(s.to)}
                className={cn(
                  'relative flex min-w-[104px] flex-1 flex-col justify-between rounded-lg border px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-surface-muted',
                  s.key === bottleneckKey
                    ? 'border-rose-500/50 bg-rose-500/5 ring-1 ring-rose-500/20'
                    : s.tone === 'warning'
                      ? 'border-warning/30'
                      : 'border-border',
                )}
              >
                <span className="flex items-center justify-between gap-1">
                  <span className="text-label uppercase text-muted">{t(s.label)}</span>
                  <s.icon className="h-5 w-5 shrink-0" />
                </span>
                <span
                  className={cn(
                    'mt-1.5 text-xl font-semibold tracking-tight tabular-nums',
                    s.tone === 'warning' ? 'text-warning' : 'text-foreground',
                  )}
                >
                  <AnimatedNumber value={s.value} />
                </span>
                {s.key === bottleneckKey && (
                  <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-rose-600">
                    {t('Needs attention')}
                  </span>
                )}
              </motion.button>
              {i < stages.length - 1 && (
                <motion.span
                  className="flex items-center px-1 text-rose-300"
                  aria-hidden
                  animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.15 }}
                >
                  <ChevronRight className="h-4 w-4" />
                </motion.span>
              )}
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </Card>
  );
}
