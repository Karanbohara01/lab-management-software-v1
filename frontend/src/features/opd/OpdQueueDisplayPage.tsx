import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/PageState';
import { isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import {
  FlatDoctorDeskIcon,
  FlatFlowArrowIcon,
  FlatQueueTvIcon,
  FlatTokenTicketIcon,
} from './OpdFlatIcons';
import {
  OpdAnimatedEcgWave,
  OpdEmptyState,
  OpdPageMotion,
  OpdPriorityBadge,
  OpdPulseLoader,
} from './OpdUi';

export function OpdQueueDisplayPage() {
  const t = useT();
  // The waiting-room board polls every 15s; `error` was dropped, so an API outage left the whole
  // hall reading "No active tokens in consultation right now" with no sign anything was wrong.
  // The board is only replaced when there is nothing to show — a failed poll over a drawn queue
  // keeps the last good queue up rather than blanking the screen patients are watching.
  const { data: queue = [], loading, error, refetch } = useQuery(() => opdApi.visits.queue(), []);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString());
  const [fullscreen, setFullscreen] = useState(false);
  const skipMotion = isTestEnv();

  useEffect(() => {
    const queueTimer = window.setInterval(() => {
      refetch();
    }, 15_000);
    const clockTimer = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString());
    }, 1000);
    return () => {
      window.clearInterval(queueTimer);
      window.clearInterval(clockTimer);
    };
  }, [refetch]);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.().catch(() => {});
      setFullscreen(true);
    } else {
      await document.exitFullscreen?.().catch(() => {});
      setFullscreen(false);
    }
  };

  const nowServing = queue.filter((v) => v.status === 'IN_CONSULTATION');
  const upNext = queue.filter((v) => v.status === 'VITALS_DONE' || v.status === 'WAITING');

  return (
    <OpdPageMotion>
      {!fullscreen && <OpdHeader />}

      {/* Display Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-primary px-5 py-4 text-primary-foreground shadow-card">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
            <FlatQueueTvIcon className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-black tracking-tight">{t('OPD Waiting Lounge — Live Token Board')}</h2>
              <OpdAnimatedEcgWave className="hidden md:block h-5 w-16" />
            </div>
            <p className="text-xs opacity-85">
              {t('Auto-refreshes every 15 seconds · Watch your token arrow to proceed to your room')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xl font-black tabular-nums">{clock}</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={refetch}
            className="h-8 gap-1 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            {t('Refresh')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={toggleFullscreen}
            className="h-8 gap-1 text-xs"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullscreen ? t('Exit TV Mode') : t('TV Fullscreen')}
          </Button>
        </div>
      </div>

      {loading && queue.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
          <OpdPulseLoader label={t('Connecting to OPD Queue Display...')} />
        </div>
      ) : error && queue.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
          <ErrorState
            title={t('Queue display is offline')}
            message={error}
            onRetry={refetch}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* NOW SERVING */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-rose-500 animate-ping" />
              <h3 className="text-sm font-black uppercase tracking-wider text-foreground">
                {t('Now Serving in Consultation ({n})', { n: nowServing.length })}
              </h3>
            </div>

            {nowServing.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
                <OpdEmptyState
                  icon={<FlatDoctorDeskIcon className="h-8 w-8" />}
                  title={t('No active tokens in consultation right now')}
                  description={t('Doctors will call the next triaged token shortly.')}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <AnimatePresence>
                  {nowServing.map((v) => (
                    <motion.div
                      key={v.id}
                      initial={skipMotion ? false : { opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={skipMotion ? undefined : { opacity: 0 }}
                      className="rounded-2xl border-2 border-success/50 bg-surface p-5 shadow-card"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-xl bg-success px-3.5 py-1.5 font-mono text-2xl font-black text-success-foreground tabular-nums">
                          {v.tokenDisplay}
                        </span>
                        <motion.span
                          animate={skipMotion ? undefined : { x: [0, 4, 0] }}
                          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                        >
                          <FlatFlowArrowIcon className="h-6 w-6" />
                        </motion.span>
                        <span className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-1.5 text-sm font-extrabold text-primary">
                          {v.roomNumber || 'OPD-101'}
                        </span>
                      </div>
                      <p className="mt-3 text-lg font-extrabold text-foreground truncate">{v.patientName}</p>
                      <p className="text-xs font-semibold text-muted truncate">
                        {v.doctorName} · {v.departmentName || t('General Medicine')}
                      </p>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* UP NEXT */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center gap-2">
              <FlatTokenTicketIcon className="h-5 w-5" />
              <h3 className="text-sm font-black uppercase tracking-wider text-foreground">
                {t('Up Next in Queue ({n})', { n: upNext.length })}
              </h3>
            </div>

            <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden">
              {upNext.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted">{t('No other patients currently waiting.')}</div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {upNext.map((v, idx) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-bold text-muted w-4 tabular-nums">{idx + 1}.</span>
                        <span className="rounded-lg bg-primary/10 border border-primary/20 px-2.5 py-1 font-mono text-sm font-black text-primary tabular-nums">
                          {v.tokenDisplay}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">{v.patientName}</p>
                          <p className="truncate text-[11px] text-muted">
                            {v.doctorName} · {v.roomNumber || 'OPD'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <OpdPriorityBadge priority={v.triagePriority} />
                        <span className="text-[10px] font-semibold text-muted">
                          {v.status === 'VITALS_DONE' ? t('Triaged Ready →') : t('Triage Desk →')}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </OpdPageMotion>
  );
}
