import type { ComponentType } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import {
  FlatApproveStampIcon,
  FlatCatalogFlaskIcon,
  FlatCriticalAlertIcon,
  FlatFlowArrowIcon,
  FlatSampleTubeIcon,
  FlatTurnaroundClockIcon,
  FlatVerifyCheckIcon,
} from '@/features/pathology/PathologyFlatIcons';
import { FlatDashDuesIcon } from './DashboardFlatIcons';
import { SectionHeader } from './SectionHeader';
import type { DashboardSummary } from '../api';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';

type Severity = 'critical' | 'warning' | 'info';

interface ActionItem {
  key: string;
  severity: Severity;
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  cta: string;
  to: string;
  permission: string;
}

const SEVERITY_STYLE: Record<Severity, { dot: string; badge: string }> = {
  critical: { dot: 'bg-danger', badge: 'bg-danger/10 text-danger' },
  warning: { dot: 'bg-warning', badge: 'bg-warning/10 text-warning' },
  info: { dot: 'bg-primary', badge: 'bg-primary/10 text-primary' },
};

/** "What should I do right now?" — a prioritised, actionable worklist derived from live counts. */
export function ActionCenter({
  summary,
  resultCounts,
  className,
}: {
  summary: DashboardSummary;
  resultCounts: Record<string, number>;
  /** Merged over the default bottom margin — e.g. `mb-0` inside a stack that spaces its own children. */
  className?: string;
}) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const t = useT();

  const criticalPending = resultCounts.CRITICAL_PENDING ?? summary.unresolvedCriticalResults;
  const overdue = resultCounts.OVERDUE ?? 0;

  const items: ActionItem[] = [
    {
      key: 'critical',
      severity: 'critical',
      icon: FlatCriticalAlertIcon,
      title: t('Critical results awaiting acknowledgment'),
      description: t('{count} result(s) need a documented callback to the clinician.', { count: criticalPending }),
      cta: t('Review critical results'),
      to: '/app/results?criticalPendingOnly=true',
      permission: PERMISSIONS.RESULT_READ,
    },
    {
      key: 'verify',
      severity: 'warning',
      icon: FlatVerifyCheckIcon,
      title: t('Results awaiting verification'),
      description: t('{count} result(s) entered and ready for technician verification.', {
        count: summary.resultsPendingVerification,
      }),
      cta: t('Review results'),
      to: '/app/results?status=ENTERED',
      permission: PERMISSIONS.RESULT_VERIFY,
    },
    {
      key: 'approve',
      severity: 'info',
      icon: FlatApproveStampIcon,
      title: t('Reports awaiting pathologist approval'),
      description: t('{count} verified result(s) ready for final sign-off.', { count: summary.resultsPendingApproval }),
      cta: t('Review & approve'),
      to: '/app/results?status=VERIFIED',
      permission: PERMISSIONS.RESULT_APPROVE,
    },
    {
      key: 'collect',
      severity: 'warning',
      icon: FlatSampleTubeIcon,
      title: t('Samples awaiting collection'),
      description: t('{count} sample(s) not yet collected from the patient.', { count: summary.pendingCollection }),
      cta: t('View samples'),
      to: '/app/samples?status=AWAITING_COLLECTION',
      permission: PERMISSIONS.SAMPLE_READ,
    },
    {
      key: 'overdue',
      severity: 'warning',
      icon: FlatTurnaroundClockIcon,
      title: t('Results past their turnaround target'),
      description: t('{count} result(s) are running behind the expected turnaround time.', { count: overdue }),
      cta: t('View overdue results'),
      to: '/app/results?overdueOnly=true',
      permission: PERMISSIONS.RESULT_READ,
    },
    {
      key: 'ird',
      severity: 'critical',
      icon: FlatDashDuesIcon,
      title: t('Failed IRD e-billing submissions'),
      description: t('{count} submission(s) failed and need to be retried or filed manually.', {
        count: summary.failedIrdSubmissions,
      }),
      cta: t('Review submissions'),
      to: '/app/ird?status=FAILED',
      permission: PERMISSIONS.IRD_SUBMISSION_READ,
    },
    {
      key: 'inventory',
      severity: 'warning',
      icon: FlatCatalogFlaskIcon,
      title: t('Inventory needs attention'),
      description: t('{count} item(s) are low, expiring soon, or out of stock.', { count: summary.inventoryAlerts }),
      cta: t('View inventory'),
      to: '/app/inventory',
      permission: PERMISSIONS.INVENTORY_READ,
    },
  ];

  const counts: Record<string, number> = {
    critical: criticalPending,
    verify: summary.resultsPendingVerification,
    approve: summary.resultsPendingApproval,
    collect: summary.pendingCollection,
    overdue,
    ird: summary.failedIrdSubmissions,
    inventory: summary.inventoryAlerts,
  };

  const severityRank: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
  const visible = items
    .filter((it) => hasPermission(it.permission) && (counts[it.key] ?? 0) > 0)
    .sort(
      (a, b) =>
        severityRank[a.severity] - severityRank[b.severity] || (counts[b.key] ?? 0) - (counts[a.key] ?? 0),
    );

  return (
    <Card className={cn('mb-5', className)}>
      <div className="px-5 pt-5">
        <SectionHeader
          icon={FlatFlowArrowIcon}
          title="Attention required"
          description="Prioritised across your entire laboratory."
        />
      </div>

      {visible.length === 0 ? (
        <div className="mx-5 mb-5 flex items-center gap-3 rounded-lg border border-success/20 bg-success/[0.06] px-4 py-3 text-sm font-medium text-success">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
          {t('Nothing needs attention right now — the laboratory is caught up.')}
        </div>
      ) : (
        <ul className="divide-y divide-border/80">
          {visible.map((it) => (
            <li
              key={it.key}
              className={cn(
                'flex items-center gap-3 border-l-[3px] px-5 py-3 transition-colors hover:bg-surface-muted/45',
                it.severity === 'critical'
                  ? 'border-l-danger bg-danger/[0.03]'
                  : it.severity === 'warning'
                    ? 'border-l-warning/70'
                    : 'border-l-transparent',
              )}
            >
              <span
                className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', SEVERITY_STYLE[it.severity].badge)}
              >
                <it.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', SEVERITY_STYLE[it.severity].dot)} aria-hidden />
                  {it.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted">{it.description}</p>
              </div>
              <Button size="sm" variant="secondary" className="shrink-0" onClick={() => navigate(it.to)}>
                {it.cta}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
