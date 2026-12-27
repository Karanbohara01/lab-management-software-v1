import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Tooltip } from '@/components/ui/Tooltip';
import { useToast } from '@/components/ui/toast';
import { useBranding } from '@/hooks/useBranding';
import { useT } from '@/i18n';
import {
  clearOfflineReadCache,
  discardOutboxItem,
  registerOfflineToastNotifier,
  retryFailedOutboxItems,
  syncOutboxNow,
  useOfflineStatus,
} from '@/lib/offline/offlineSync';
import type { OutboxItem } from '@/lib/offline/offlineDb';

export function OfflineStatusControl() {
  const t = useT();
  const toast = useToast();
  const { branding } = useBranding();
  const status = useOfflineStatus();
  const [open, setOpen] = useState(false);
  const [printItem, setPrintItem] = useState<OutboxItem | null>(null);

  useEffect(() => {
    registerOfflineToastNotifier((kind, msg) => {
      if (kind === 'success') toast.success(msg);
      else if (kind === 'error') toast.error(msg);
      else toast.info(msg);
    });
  }, [toast]);

  const totalQueued = status.pendingCount + status.failedCount;

  const pillTone = !status.isOnline
    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    : status.failedCount > 0
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
      : status.isSyncing || status.pendingCount > 0
        ? 'border-primary/40 bg-primary/10 text-primary'
        : 'border-border/70 bg-surface-muted/40 text-muted-foreground hover:text-foreground';

  const pillLabel = !status.isOnline
    ? totalQueued > 0
      ? t('Offline · {n} queued', { n: totalQueued })
      : t('Offline Mode')
    : status.isSyncing
      ? t('Syncing…')
      : status.failedCount > 0
        ? t('{n} Sync Issue', { n: status.failedCount })
        : status.pendingCount > 0
          ? t('{n} Pending Sync', { n: status.pendingCount })
          : '';

  return (
    <>
      <Tooltip
        content={
          !status.isOnline
            ? t('Internet offline — using local cache & queuing changes automatically')
            : totalQueued > 0
              ? t('{n} offline actions waiting to sync — click to review', { n: totalQueued })
              : t('Online · Offline outage protection active ({n} cached views)', { n: status.cachedReadCount })
        }
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors ${pillTone}`}
          aria-label={t('Offline & sync status')}
        >
          {!status.isOnline ? (
            <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : status.isSyncing ? (
            <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
          ) : status.failedCount > 0 ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : (
            <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          )}
          {pillLabel && <span className="hidden sm:inline">{pillLabel}</span>}
        </button>
      </Tooltip>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('Offline Resilience & Auto-Sync Queue')}
        description={t('Keeps clinical browsing & billing drafts alive during internet outages and syncs automatically on reconnect.')}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface-muted/35 p-3">
              <div className="text-[11px] font-semibold uppercase text-muted">{t('Connection')}</div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-foreground">
                {status.isOnline ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
                    {t('Online')}
                  </>
                ) : (
                  <>
                    <CloudOff className="h-4 w-4 text-amber-600" aria-hidden />
                    {t('Offline Mode')}
                  </>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/35 p-3">
              <div className="text-[11px] font-semibold uppercase text-muted">{t('Queued Writes')}</div>
              <div className="mt-1 font-mono text-sm font-bold text-foreground">
                {status.pendingCount} {t('pending')} · {status.failedCount} {t('failed')}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/35 p-3">
              <div className="text-[11px] font-semibold uppercase text-muted">{t('Offline Read Cache')}</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold text-foreground">
                <Database className="h-3.5 w-3.5 text-primary" aria-hidden />
                {status.cachedReadCount} {t('snapshots')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-muted">
              {status.lastSyncedAt
                ? t('Last synced: {time}', { time: new Date(status.lastSyncedAt).toLocaleTimeString() })
                : t('Queued writes automatically replay with idempotency keys as soon as internet returns.')}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {status.failedCount > 0 && (
                <Button size="sm" variant="secondary" onClick={() => retryFailedOutboxItems()} disabled={!status.isOnline || status.isSyncing}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  {t('Retry Failed')}
                </Button>
              )}
              <Button size="sm" onClick={() => syncOutboxNow()} disabled={!status.isOnline || status.isSyncing || status.pendingCount === 0}>
                <RefreshCw className={`h-3.5 w-3.5 ${status.isSyncing ? 'animate-spin' : ''}`} aria-hidden />
                {status.isSyncing ? t('Syncing…') : t('Sync Now')}
              </Button>
            </div>
          </div>

          {status.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted">
              {t('All records are synced with the server. Zero pending offline actions.')}
            </div>
          ) : (
            <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {status.items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={item.status === 'FAILED' ? 'danger' : item.status === 'SYNCING' ? 'info' : 'warning'}>
                        {item.status}
                      </Badge>
                      <span className="font-mono font-bold text-foreground">{item.provisionalRef}</span>
                      <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                        {item.module}
                      </span>
                    </div>
                    <div className="truncate font-medium text-foreground">{item.label}</div>
                    <div className="text-[11px] text-muted">
                      {new Date(item.createdAt).toLocaleString()}
                      {item.lastError && <span className="ml-2 text-rose-600">· {item.lastError}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setPrintItem(item)} title={t('Print Provisional Offline Slip')}>
                      <Printer className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => discardOutboxItem(item.id)}
                      title={t('Discard queued action')}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                clearOfflineReadCache().then(() => toast.success(t('Cleared local offline read cache')));
              }}
            >
              {t('Clear Read Cache')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              {t('Close')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Provisional Offline Receipt Slip (IRD-safe: official IRD invoice # assigned upon reconnect) */}
      <Modal
        open={Boolean(printItem)}
        onClose={() => setPrintItem(null)}
        title={printItem ? `${t('Provisional Offline Slip')} · ${printItem.provisionalRef}` : t('Provisional Offline Slip')}
        size="sm"
      >
        {printItem && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-white p-5 text-slate-900 space-y-3 print:border-0 print:p-0">
              <div className="border-b border-slate-300 pb-2 text-center">
                <div className="text-sm font-bold uppercase">{branding?.name || 'Hospital & Laboratory'}</div>
                <div className="text-[11px] text-slate-600">{branding?.addressLine || ''} {branding?.phone ? `· ${branding.phone}` : ''}</div>
                <div className="mt-1 inline-block rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  PROVISIONAL OFFLINE RECEIPT
                </div>
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span className="text-slate-500">Provisional Ref:</span> <strong className="font-mono">{printItem.provisionalRef}</strong></div>
                <div className="flex justify-between"><span className="text-slate-500">Department:</span> <strong>{printItem.module}</strong></div>
                <div className="flex justify-between"><span className="text-slate-500">Recorded At:</span> <span className="font-mono">{new Date(printItem.createdAt).toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Action:</span> <span className="text-right font-medium">{printItem.label}</span></div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2 text-[10px] text-slate-600">
                Recorded during a temporary internet outage. Official sequential IRD Tax Invoice number will be issued automatically once connection is restored.
              </div>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <Button size="sm" variant="secondary" onClick={() => setPrintItem(null)}>{t('Close')}</Button>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" aria-hidden />
                {t('Print Slip')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
