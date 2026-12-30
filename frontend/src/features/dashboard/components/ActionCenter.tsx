import type { ComponentType } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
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
import {
  FlatDashDuesIcon,
  FlatDashOpdIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
} from './DashboardFlatIcons';
import { SectionHeader } from './SectionHeader';
import type { DashboardSummary, HospitalOverview } from '../api';
import type { OpdStats } from '@/features/opd/types';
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

/** "What should I do right now?" — a prioritised, actionable worklist across hospital & lab departments. */
export function ActionCenter({
  summary,
  resultCounts,
  hospital,
  opdStats,
  className,
}: {
  summary: DashboardSummary;
  resultCounts: Record<string, number>;
  hospital?: HospitalOverview | null;
  opdStats?: OpdStats | null;
  /** Merged over the default bottom margin — e.g. `mb-0` inside a stack that spaces its own children. */
  className?: string;
}) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const { hasAnyHospitalModule, hasIpd } = useModuleAccess();
  const isHospital = hasIpd;
  const t = useT();

  const criticalPending = resultCounts.CRITICAL_PENDING ?? summary.unresolvedCriticalResults;
  const overdue = resultCounts.OVERDUE ?? 0;
  const opdEmergency = opdStats?.emergencyCount ?? 0;
  const opdQueue = opdStats ? opdStats.waitingCount + opdStats.vitalsDoneCount : 0;
  const radCritical = hospital?.radiologyCriticalReports ?? 0;
  const radPending = hospital ? hospital.radiologyPendingAcquisitions + hospital.radiologyPendingReports : 0;
  const pharmacyRx = hospital?.pharmacyPendingPrescriptions ?? 0;

  const items: ActionItem[] = [
    {
      key: 'opd-emergency',
      severity: 'critical',
      icon: FlatDashOpdIcon,
      title: t('Urgent OPD cases waiting'),
      description: t('{count} urgent outpatient case(s) flagged in the OPD queue.', { count: opdEmergency }),
      cta: t('Open OPD queue'),
      to: '/app/opd',
      permission: PERMISSIONS.OPD_READ,
    },
    {
      key: 'rad-critical',
      severity: 'critical',
      icon: FlatDashRadiologyIcon,
      title: t('Critical radiology findings'),
      description: t('{count} imaging report(s) flagged with critical findings.', { count: radCritical }),
      cta: t('Open radiology'),
      to: '/app/radiology/reporting',
      permission: PERMISSIONS.RADIOLOGY_READ,
    },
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
      key: 'pharmacy-rx',
      severity: 'warning',
      icon: FlatDashPharmacyIcon,
      title: t('Doctor prescriptions awaiting dispensing'),
      description: t('{count} electronic prescription(s) queued at the pharmacy counter.', { count: pharmacyRx }),
      cta: t('Open Rx queue'),
      to: '/app/pharmacy/prescriptions',
      permission: PERMISSIONS.PHARMACY_READ,
    },
    {
      key: 'rad-pending',
      severity: 'warning',
      icon: FlatDashRadiologyIcon,
      title: t('Radiology scans & reports pending'),
      description: t('{count} imaging study/report(s) awaiting acquisition or reporting.', { count: radPending }),
      cta: t('Open worklist'),
      to: '/app/radiology',
      permission: PERMISSIONS.RADIOLOGY_READ,
    },
    {
      key: 'opd-queue',
      severity: 'info',
      icon: FlatDashOpdIcon,
      title: t('Patients waiting in OPD queue'),
      description: t('{count} outpatient(s) waiting for triage or doctor consultation.', { count: opdQueue }),
      cta: t('Open OPD queue'),
      to: '/app/opd',
      permission: PERMISSIONS.OPD_READ,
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
    'opd-emergency': opdEmergency,
    'rad-critical': radCritical,
    critical: criticalPending,
    'pharmacy-rx': pharmacyRx,
    'rad-pending': radPending,
    'opd-queue': opdQueue,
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
    <Card className={cn('mb-5 overflow-hidden rounded-2xl border-border/80', className)}>
      <div className="px-4 pt-4 sm:px-5 sm:pt-5">
        <SectionHeader
          icon={FlatFlowArrowIcon}
          title="Attention required"
          description={
            isHospital
              ? 'Prioritised across all hospital departments.'
              : hasAnyHospitalModule
                ? 'Prioritised across all clinic departments.'
                : 'Prioritised across your entire laboratory.'
          }
          action={
            visible.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-warning">
                {t('{count} open', { count: visible.length })}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {t('All clear')}
              </span>
            )
          }
        />
      </div>

      {visible.length === 0 ? (
        <div className="mx-4 mb-4 flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-400 sm:mx-5 sm:mb-5">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
          {isHospital
            ? t('Nothing needs attention right now — all hospital desks are caught up.')
            : hasAnyHospitalModule
              ? t('Nothing needs attention right now — all clinic desks are caught up.')
              : t('Nothing needs attention right now — the laboratory is caught up.')}
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {visible.map((it) => (
            <li
              key={it.key}
              className={cn(
                'flex flex-wrap items-center gap-3.5 border-l-[3px] px-4 py-3.5 transition-colors hover:bg-surface-muted/40 sm:flex-nowrap sm:px-5',
                it.severity === 'critical'
                  ? 'border-l-danger bg-danger/[0.025]'
                  : it.severity === 'warning'
                    ? 'border-l-warning/80'
                    : 'border-l-primary/50',
              )}
            >
              <it.icon className="h-6 w-6 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', SEVERITY_STYLE[it.severity].dot)} aria-hidden />
                  <span className="truncate">{it.title}</span>
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{it.description}</p>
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
