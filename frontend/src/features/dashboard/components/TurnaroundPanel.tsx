import { CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SPRING_SMOOTH, isTestEnv } from '@/components/ui/motion';
import { useNavigateFrom } from '@/lib/navigation';
import { FlatTurnaroundClockIcon } from '@/features/pathology/PathologyFlatIcons';
import { SectionHeader } from './SectionHeader';
import { useT } from '@/i18n';

/** Turnaround risk, built from the results actually in flight — no fabricated average-minute figures. */
export function TurnaroundPanel({ resultCounts }: { resultCounts: Record<string, number> }) {
  const navigate = useNavigateFrom();
  const t = useT();
  const skipMotion = isTestEnv();
  const active = (resultCounts.PENDING ?? 0) + (resultCounts.ENTERED ?? 0) + (resultCounts.VERIFIED ?? 0);
  const overdue = resultCounts.OVERDUE ?? 0;
  const onTrack = Math.max(0, active - overdue);
  const overduePct = active > 0 ? Math.round((overdue / active) * 100) : 0;

  return (
    <Card className="min-w-0 p-5">
      <SectionHeader
        icon={FlatTurnaroundClockIcon}
        title="Turnaround risk"
        description="Results still in progress, against their due time."
        action={
          overdue > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => navigate('/app/results?overdueOnly=true')}>
              {t('View overdue')}
            </Button>
          ) : undefined
        }
      />
      {active === 0 ? (
        <div className="flex items-center gap-2 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          {t('No results currently in progress.')}
        </div>
      ) : (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-muted">
            <motion.div
              className="h-full bg-success"
              initial={skipMotion ? false : { width: 0 }}
              animate={{ width: `${100 - overduePct}%` }}
              transition={SPRING_SMOOTH}
            />
            {overdue > 0 && (
              <motion.div
                className="h-full bg-danger"
                initial={skipMotion ? false : { width: 0 }}
                animate={{ width: `${overduePct}%` }}
                transition={{ ...SPRING_SMOOTH, delay: skipMotion ? 0 : 0.08 }}
              />
            )}
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-full bg-success" aria-hidden />
              {t('{count} on track', { count: onTrack })}
            </span>
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-full bg-danger" aria-hidden />
              {t('{count} overdue', { count: overdue })}
            </span>
            <span className="font-medium text-foreground">{t('{count} in progress', { count: active })}</span>
          </div>
        </>
      )}
    </Card>
  );
}
