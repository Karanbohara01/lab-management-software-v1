import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { isTestEnv } from '@/components/ui/motion';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { translate, getLocale, useT } from '@/i18n';
import {
  FlatApproveStampIcon,
  FlatFlowArrowIcon,
} from '@/features/pathology/PathologyFlatIcons';
import type { SampleListItem } from '@/features/samples/types';
import type { ResultListItem } from '@/features/results/types';
import type { ReportDetail, ReportStatus } from '@/features/reports/types';
import type { OrderDetail } from './types';

const STEPS = ['Draft', 'Confirmed', 'Collection', 'In lab', 'Results', 'Approved', 'Report', 'Delivered'];

export type WorkflowAction =
  | 'confirm'
  | 'collect'
  | 'receive'
  | 'enter'
  | 'verify'
  | 'approve'
  | 'report'
  | 'release'
  | 'deliver';

interface NextStep {
  action: WorkflowAction;
  label: string;
  permission: string;
  hint?: string;
}

interface Stage {
  index: number;
  next: NextStep | null;
  note?: string;
}

export function computeStage(
  order: OrderDetail,
  samples: SampleListItem[],
  results: ResultListItem[],
  report: { status: ReportStatus } | null,
  reports?: ReportDetail[],
): Stage {
  // A plain function, called outside any component — no hook access, so translate() is called
  // directly against the current locale rather than through useT().
  const tr = (key: string, vars?: Record<string, string | number>) => translate(getLocale(), key, vars);

  if (order.status === 'CANCELLED') return { index: -1, next: null, note: tr('Order cancelled.') };
  if (order.status === 'DRAFT')
    return {
      index: 0,
      next: { action: 'confirm', label: tr('Confirm order'), permission: PERMISSIONS.LAB_ORDER_WRITE },
      note: tr('Confirm to lock the order and generate samples.'),
    };

  const active = samples.filter((s) => s.status !== 'REJECTED');
  if (active.length === 0) return { index: 1, next: null, note: tr('Generating samples…') };

  if (active.some((s) => s.status === 'AWAITING_COLLECTION'))
    return {
      index: 2,
      next: { action: 'collect', label: tr('Collect samples'), permission: PERMISSIONS.SAMPLE_COLLECT },
    };
  if (active.some((s) => s.status === 'COLLECTED'))
    return {
      index: 2,
      next: { action: 'receive', label: tr('Receive into lab'), permission: PERMISSIONS.SAMPLE_RECEIVE },
    };

  // all active samples received
  if (results.length === 0) return { index: 3, next: null, note: tr('Opening result worklist…') };
  const count = (s: ResultListItem['status']) => results.filter((r) => r.status === s).length;

  if (count('PENDING') > 0)
    return {
      index: 4,
      next: {
        action: 'enter',
        label: tr('Enter results ({count} pending)', { count: count('PENDING') }),
        permission: PERMISSIONS.RESULT_ENTER,
      },
    };
  if (count('ENTERED') > 0)
    return {
      index: 4,
      next: {
        action: 'verify',
        label: tr('Verify results ({count})', { count: count('ENTERED') }),
        permission: PERMISSIONS.RESULT_VERIFY,
      },
    };
  if (count('VERIFIED') > 0)
    return {
      index: 4,
      next: {
        action: 'approve',
        label: tr('Approve results ({count})', { count: count('VERIFIED') }),
        permission: PERMISSIONS.RESULT_APPROVE,
      },
    };

  // all results approved
  if (reports && reports.length > 0) {
    const reportedIds = new Set<number>();
    const reportedCodes = new Set<string>();
    for (const rep of reports) {
      for (const blk of rep.tests) {
        if (blk.sourceResultId != null) reportedIds.add(blk.sourceResultId);
        if (blk.testCode) reportedCodes.add(blk.testCode.toUpperCase());
      }
    }
    const hasUnreported = results.some(
      (r) =>
        !reportedIds.has(r.id) &&
        !(r.testCode && reportedCodes.has(r.testCode.toUpperCase())),
    );
    if (hasUnreported) {
      return {
        index: 5,
        next: { action: 'report', label: tr('Generate report'), permission: PERMISSIONS.REPORT_GENERATE },
      };
    }
    if (reports.some((r) => r.status === 'GENERATED')) {
      return {
        index: 6,
        next: {
          action: 'release',
          label: tr('Sign & release report'),
          permission: PERMISSIONS.REPORT_GENERATE,
        },
      };
    }
    if (reports.some((r) => r.status === 'RELEASED')) {
      return {
        index: 6,
        next: { action: 'deliver', label: tr('Deliver report'), permission: PERMISSIONS.REPORT_DELIVER },
      };
    }
    return { index: 7, next: null, note: tr('Report delivered — this order is complete.') };
  }

  if (!report)
    return {
      index: 5,
      next: { action: 'report', label: tr('Generate report'), permission: PERMISSIONS.REPORT_GENERATE },
    };
  if (report.status === 'GENERATED')
    return {
      index: 6,
      next: {
        action: 'release',
        label: tr('Sign & release report'),
        permission: PERMISSIONS.REPORT_GENERATE,
      },
    };
  if (report.status === 'RELEASED')
    return {
      index: 6,
      next: { action: 'deliver', label: tr('Deliver report'), permission: PERMISSIONS.REPORT_DELIVER },
    };
  return { index: 7, next: null, note: tr('Report delivered — this order is complete.') };
}

export function OrderWorkflow({
  stage,
  busy,
  onAction,
}: {
  stage: Stage;
  busy: boolean;
  onAction: (a: WorkflowAction) => void;
}) {
  const t = useT();
  const { hasPermission } = useAuth();
  const cancelled = stage.index === -1;

  const skipMotion = isTestEnv();

  return (
    <div className="mb-4 rounded-xl border border-border bg-surface p-4 shadow-card">
      <ol className="flex flex-wrap items-center gap-y-2">
        {STEPS.map((label, i) => {
          const done = !cancelled && i < stage.index;
          const current = !cancelled && i === stage.index;
          return (
            <li key={label} className="flex items-center">
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-all',
                  done && 'border-success bg-success text-success-foreground',
                  current && 'border-rose-500 bg-rose-500 text-white ring-2 ring-rose-500/25',
                  !done && !current && 'border-border text-muted',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
              </span>
              <span
                className={cn(
                  'ml-1.5 text-xs',
                  done ? 'font-medium text-foreground' : current ? 'font-bold text-foreground' : 'text-muted',
                )}
              >
                {t(label)}
              </span>
              {i < STEPS.length - 1 && (
                <motion.span
                  aria-hidden="true"
                  animate={skipMotion ? undefined : { x: current ? [0, 3, 0] : 0 }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="mx-1 inline-flex shrink-0 items-center"
                >
                  <ChevronRight className={cn('h-4 w-4', done ? 'text-success' : current ? 'text-rose-500' : 'text-border')} aria-hidden />
                </motion.span>
              )}
            </li>
          );
        })}
      </ol>

      {(stage.next || stage.note) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/25 bg-rose-500/5 px-3 py-2.5">
          <div className="flex items-center gap-2 text-sm">
            {stage.next ? (
              <FlatFlowArrowIcon className="h-5 w-5 shrink-0" />
            ) : (
              <FlatApproveStampIcon className="h-5 w-5 shrink-0" />
            )}
            <div>
              <span className="text-muted">{t('Next step:')} </span>
              <span className="font-semibold text-foreground">
                {stage.next ? stage.next.label : stage.note}
              </span>
              {stage.next && stage.note && <span className="ml-2 text-xs text-muted">{stage.note}</span>}
            </div>
          </div>
          {stage.next && hasPermission(stage.next.permission) && (
            <Button size="sm" loading={busy} onClick={() => onAction(stage.next!.action)} className="gap-1.5">
              {stage.next.label}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
