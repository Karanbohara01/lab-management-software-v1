import { CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { resultsApi } from '@/features/results/api';
import { useNavigateFrom } from '@/lib/navigation';
import { FlatCriticalAlertIcon } from '@/features/pathology/PathologyFlatIcons';
import { SectionHeader } from './SectionHeader';
import { getLocale, translate, useT } from '@/i18n';

function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return translate(getLocale(), 'just now');
  if (mins < 60) return translate(getLocale(), '{n}m ago', { n: mins });
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return translate(getLocale(), '{n}h ago', { n: hrs });
  return translate(getLocale(), '{n}d ago', { n: Math.round(hrs / 24) });
}

/** Critical values that still need a documented clinician callback — clinical priority, not decoration. */
export function CriticalResultsPanel() {
  const navigate = useNavigateFrom();
  const t = useT();
  const { data, loading, error, refetch } = useQuery(
    () => resultsApi.list({ criticalPendingOnly: true, size: 6, page: 0 }),
    [],
  );

  return (
    <Card className="min-w-0 p-5">
      <SectionHeader
        icon={FlatCriticalAlertIcon}
        title="Critical results"
        description="Awaiting a documented callback to the treating clinician."
        action={
          <Button size="sm" variant="ghost" onClick={() => navigate('/app/results?criticalPendingOnly=true')}>
            {t('View all')}
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !data || data.content.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          {t('All critical results have been acknowledged.')}
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {data.content.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {r.patientName} <span className="font-mono text-xs text-muted">{r.patientMrn}</span>
                </p>
                <p className="truncate text-xs text-muted">
                  {t('{test} · detected {time}', { test: r.testName, time: timeAgo(r.createdAt) })}
                </p>
              </div>
              <Badge tone="critical">{t('Critical')}</Badge>
              <Button size="sm" variant="secondary" onClick={() => navigate(`/app/results/${r.id}`)}>
                {t('Review')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
