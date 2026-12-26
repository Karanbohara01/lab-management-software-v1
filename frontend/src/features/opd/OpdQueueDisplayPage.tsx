import { useEffect, useRef, useState } from 'react';
import { Clock, Maximize2, Minimize2, Monitor, RefreshCw, Stethoscope, Users, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { ErrorState } from '@/components/ui/PageState';
import { isTestEnv } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import { OpdPageMotion } from './OpdUi';

export function OpdQueueDisplayPage() {
  const t = useT();
  // The waiting-room board polls every 15s; `error` is only shown when there is no queue cached so
  // a brief poll hiccup never blanks a live waiting-room screen.
  const { data: queue = [], loading, error, refetch } = useQuery(() => opdApi.visits.queue(), []);
  const [now, setNow] = useState(() => new Date());
  const [fullscreen, setFullscreen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const announcedIdsRef = useRef<Set<number>>(new Set());
  const initializedRef = useRef(false);
  const skipMotion = isTestEnv();

  const playChimeAndAnnounce = (tokenDisplay: string, room: string, doctor: string) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const playTone = (freq: number, start: number, dur: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
          gain.gain.setValueAtTime(0.12, ctx.currentTime + start);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + start);
          osc.stop(ctx.currentTime + start + dur);
        };
        playTone(659.25, 0, 0.25);
        playTone(880, 0.22, 0.4);
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          `Token ${tokenDisplay.replace('-', ' ')}, please proceed to ${room}, ${doctor}.`,
        );
        utter.rate = 0.92;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // ignore autoplay blocks until user interacts
    }
  };

  useEffect(() => {
    const queueTimer = window.setInterval(() => {
      refetch();
    }, 15_000);
    const clockTimer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.clearInterval(queueTimer);
      window.clearInterval(clockTimer);
      document.removeEventListener('fullscreenchange', onFsChange);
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

  useEffect(() => {
    if (!initializedRef.current) {
      if (queue.length > 0) {
        nowServing.forEach((v) => announcedIdsRef.current.add(v.id));
        initializedRef.current = true;
      }
      return;
    }
    if (!voiceEnabled) return;
    for (const v of nowServing) {
      if (!announcedIdsRef.current.has(v.id)) {
        announcedIdsRef.current.add(v.id);
        playChimeAndAnnounce(v.tokenDisplay, v.roomNumber || 'OPD Room', v.doctorName);
        break;
      }
    }
  }, [queue, voiceEnabled]);

  const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateLabel = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <OpdPageMotion className={cn(fullscreen && 'min-h-screen bg-background p-6 flex flex-col gap-5')}>
      {!fullscreen && <OpdHeader />}

      {/* Architectural Waiting-Room Board Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3.5 shadow-card sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
            <Monitor className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {t('Outpatient Waiting Room Display')}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {t('Live · 15s sync')}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('{serving} in consultation · {waiting} waiting in queue', {
                serving: nowServing.length,
                waiting: upNext.length,
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-baseline gap-2 rounded-lg border border-border bg-surface-muted/60 px-3 py-1.5 tabular-nums">
            <span className="font-mono text-sm font-semibold text-foreground sm:text-base">{timeLabel}</span>
            <span className="hidden sm:inline text-[11px] text-muted-foreground">{dateLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (next && nowServing[0]) {
                playChimeAndAnnounce(
                  nowServing[0].tokenDisplay,
                  nowServing[0].roomNumber || 'OPD Room',
                  nowServing[0].doctorName,
                );
              }
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
              voiceEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {voiceEnabled ? t('Voice ON') : t('Muted')}
          </button>

          <button
            type="button"
            onClick={refetch}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            {t('Refresh')}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullscreen ? t('Exit TV Mode') : t('TV Fullscreen')}
          </button>
        </div>
      </div>

      {loading && queue.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 h-[420px] rounded-xl border border-border bg-surface p-5 space-y-3">
            <div className="h-5 w-40 rounded bg-surface-muted animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="h-32 rounded-xl bg-surface-muted/60 animate-pulse" />
              <div className="h-32 rounded-xl bg-surface-muted/60 animate-pulse" />
            </div>
          </div>
          <div className="lg:col-span-5 h-[420px] rounded-xl border border-border bg-surface p-5 space-y-3">
            <div className="h-5 w-32 rounded bg-surface-muted animate-pulse" />
            <div className="h-14 rounded-lg bg-surface-muted/60 animate-pulse" />
            <div className="h-14 rounded-lg bg-surface-muted/60 animate-pulse" />
            <div className="h-14 rounded-lg bg-surface-muted/60 animate-pulse" />
          </div>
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
        <div
          className={cn(
            'grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch',
            fullscreen ? 'flex-1' : 'min-h-[420px]',
          )}
        >
          {/* LEFT: NOW SERVING */}
          <section className="lg:col-span-7 flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-card">
            <header className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  {t('Now Serving')}
                </h3>
                <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {nowServing.length}
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {t('Proceed to assigned room')}
              </span>
            </header>

            {nowServing.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted/60 text-muted-foreground">
                  <Stethoscope className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  {t('No active consultations')}
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  {t('Called tokens and assigned consultation rooms will appear here automatically.')}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2">
                <AnimatePresence>
                  {nowServing.map((v) => (
                    <motion.div
                      key={v.id}
                      initial={skipMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={skipMotion ? undefined : { opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="flex flex-col justify-between rounded-xl border border-border border-l-[3px] border-l-emerald-600 bg-surface p-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                            {t('Token')}
                          </span>
                          <span
                            className={cn(
                              'mt-0.5 block font-mono font-bold tracking-tight text-foreground tabular-nums',
                              fullscreen ? 'text-3xl' : 'text-2xl',
                            )}
                          >
                            {v.tokenDisplay}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                            {t('Room')}
                          </span>
                          <span
                            className={cn(
                              'mt-0.5 inline-block rounded-md border border-border bg-surface-muted px-2.5 py-0.5 font-mono font-semibold text-foreground',
                              fullscreen ? 'text-base' : 'text-sm',
                            )}
                          >
                            {v.roomNumber || 'OPD-101'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3.5 border-t border-border/70 pt-2.5">
                        <p className={cn('font-semibold text-foreground truncate', fullscreen ? 'text-base' : 'text-sm')}>
                          {v.patientName}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground truncate">
                          {v.doctorName} · {v.departmentName || t('General Medicine')}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* RIGHT: UP NEXT */}
          <section className="lg:col-span-5 flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-card">
            <header className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  {t('Up Next')}
                </h3>
                <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {upNext.length}
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground">{t('Call order')}</span>
            </header>

            {upNext.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted/60 text-muted-foreground">
                  <Clock className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">
                  {t('Queue is clear')}
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  {t('Patients checked in at the OPD desk will appear here in call order.')}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {upNext.map((v, idx) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground tabular-nums shrink-0">
                        {v.tokenDisplay}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{v.patientName}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {v.doctorName} · {v.roomNumber || 'OPD'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {v.triagePriority === 'EMERGENCY' ? (
                        <span className="rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                          {t('Emergency')}
                        </span>
                      ) : v.triagePriority === 'URGENT' ? (
                        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                          {t('Urgent')}
                        </span>
                      ) : null}
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {v.status === 'VITALS_DONE' ? t('Triaged') : t('Waiting')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </OpdPageMotion>
  );
}
