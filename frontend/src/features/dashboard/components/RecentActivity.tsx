import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { adminApi } from '@/features/admin/api';
import { useNavigateFrom } from '@/lib/navigation';
import { FlatClipboardNoteIcon } from '@/features/opd/OpdFlatIcons';
import { SectionHeader } from './SectionHeader';
import { getLocale, LOCALE_TAG, useT } from '@/i18n';

export function RecentActivity() {
  const navigate = useNavigateFrom();
  const t = useT();
  const { data, loading, error, refetch } = useQuery(() => adminApi.audit({ page: 0, size: 8 }), []);

  return (
    <Card className="min-w-0 rounded-2xl border-border/80 p-5">
      <SectionHeader
        icon={FlatClipboardNoteIcon}
        title="Recent activity"
        description="Latest live actions across your organization."
        action={
          <Button size="sm" variant="ghost" onClick={() => navigate('/app/audit')}>
            {t('View log')}
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !data || data.content.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t('No recent activity.')}</p>
      ) : (
        <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-border/80">
          {data.content.map((a) => (
            <li key={a.id} className="relative flex items-start gap-3 pl-5 text-sm">
              <span
                className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-surface bg-primary/70 ring-1 ring-primary/20"
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {a.summary ?? `${a.action} · ${a.entityType ?? a.module}`}
                </p>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{a.actor}</span>
                  <span aria-hidden>·</span>
                  <span className="shrink-0 tabular-nums">
                    {new Date(a.createdAt).toLocaleTimeString(LOCALE_TAG[getLocale()], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
