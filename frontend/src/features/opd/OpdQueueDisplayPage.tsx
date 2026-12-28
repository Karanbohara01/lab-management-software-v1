import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Clock,
  Info,
  Maximize2,
  Minimize2,
  Monitor,
  Phone,
  RefreshCw,
  Stethoscope,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { useBranding } from '@/hooks/useBranding';
import { ErrorState } from '@/components/ui/PageState';
import { isTestEnv } from '@/components/ui/motion';
import { adToBs } from '@/lib/nepaliDate';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import { OpdPageMotion } from './OpdUi';

export function OpdQueueDisplayPage() {
  const t = useT();
  const { branding } = useBranding();
  // The waiting-room board polls every 15s; `error` is only shown when there is no queue cached so
  // a brief poll hiccup never blanks a live waiting-room screen.
  const { data: queue = [], loading, error, refetch } = useQuery(() => opdApi.visits.queue(), []);
  const { data: stats, refetch: refetchStats } = useQuery(() => opdApi.stats().catch(() => null), []);
  const [now, setNow] = useState(() => new Date());
  const [fullscreen, setFullscreen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const announcedIdsRef = useRef<Set<number>>(new Set());
  const initializedRef = useRef(false);
  const skipMotion = isTestEnv();

  const clinicName = branding?.name?.trim() || t('Outpatient Department');
  const clinicPhone = branding?.phone?.trim();

  const playChimeAndAnnounce = (tokenDisplay: string, room: string, doctor: string) => {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  const refreshAll = () => {
    refetch();
    refetchStats();
  };

  useEffect(() => {
    const queueTimer = window.setInterval(() => {
      refetch();
      refetchStats();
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
  }, [refetch, refetchStats]);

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

  const timeMain = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const timeSec = String(now.getSeconds()).padStart(2, '0');
  const dateLabel = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const bsDate = adToBs(now.toISOString())?.formatted;
  const completedToday = stats?.completedCount ?? 0;

  return (
    <OpdPageMotion className={cn(fullscreen && 'min-h-screen bg-background p-5 lg:p-7 flex flex-col gap-4')}>
      {!fullscreen && <OpdHeader stats={stats ?? undefined} />}

      {/* Broadcast TV Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-card sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          {branding?.logoDataUri ? (
            <img
              src={branding.logoDataUri}
              alt={clinicName}
              className="h-10 w-10 shrink-0 rounded-lg border border-border bg-surface-muted/40 object-contain p-1"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <Monitor className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className={cn('font-display font-bold tracking-tight text-foreground truncate', fullscreen ? 'text-xl' : 'text-base')}>
                {clinicName}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                {t('Live Display')}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('Outpatient Token Board')} · {t('{serving} serving · {waiting} waiting · {done} completed today', {
                serving: nowServing.length,
                waiting: upNext.length,
                done: completedToday,
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-muted/50 px-3.5 py-1.5 tabular-nums">
            <div className="flex items-baseline gap-1">
              <span className={cn('font-mono font-bold tracking-tight text-foreground', fullscreen ? 'text-2xl' : 'text-lg')}>
                {timeMain}
              </span>
              <span className="font-mono text-xs font-medium text-muted-foreground">:{timeSec}</span>
            </div>
            <span className="hidden h-5 w-px bg-border sm:inline-block" aria-hidden />
            <div className="hidden sm:block leading-tight">
              <div className="text-[11px] font-semibold text-foreground">{dateLabel}</div>
              {bsDate && <div className="font-mono text-[10px] text-muted-foreground">{bsDate} BS</div>}
            </div>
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
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer',
              voiceEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted',
            )}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {voiceEnabled ? t('Voice ON') : t('Muted')}
          </button>

          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            {t('Refresh')}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullscreen ? t('Exit TV Mode') : t('TV Fullscreen')}
          </button>
        </div>
      </div>

      {loading && queue.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 h-[460px] rounded-xl border border-border bg-surface p-5 space-y-3">
            <div className="h-5 w-40 rounded bg-surface-muted animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="h-36 rounded-xl bg-surface-muted/60 animate-pulse" />
              <div className="h-36 rounded-xl bg-surface-muted/60 animate-pulse" />
            </div>
          </div>
          <div className="lg:col-span-5 h-[460px] rounded-xl border border-border bg-surface p-5 space-y-3">
            <div className="h-5 w-32 rounded bg-surface-muted animate-pulse" />
            <div className="h-16 rounded-lg bg-surface-muted/60 animate-pulse" />
            <div className="h-16 rounded-lg bg-surface-muted/60 animate-pulse" />
            <div className="h-16 rounded-lg bg-surface-muted/60 animate-pulse" />
          </div>
        </div>
      ) : error && queue.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
          <ErrorState title={t('Queue display is offline')} message={error} onRetry={refreshAll} />
        </div>
      ) : (
        <div
          className={cn(
            'grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch',
            fullscreen ? 'flex-1' : 'min-h-[460px]',
          )}
        >
          {/* LEFT: NOW SERVING HERO BOARD */}
          <section className="lg:col-span-7 flex flex-col overflow-hidden rounded-xl border border-border border-t-2 border-t-emerald-500 bg-surface shadow-card">
            <header className="flex items-center justify-between gap-2 border-b border-border bg-emerald-500/[0.04] px-5 py-3">
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <h3 className="text-xs font-bold uppercase tracking-widest text-foreground">
                  {t('Now Serving')}
                </h3>
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {nowServing.length}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                <Bell className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t('Please proceed to your assigned room')}
              </span>
            </header>

            {nowServing.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Stethoscope className="h-7 w-7" />
                </div>
                <p className="mt-4 text-lg font-bold tracking-tight text-foreground">
                  {t('Ready for Next Consultation')}
                </p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground leading-relaxed">
                  {t('Tokens called by doctors will appear here with room numbers and an audio chime announcement.')}
                </p>

                {/* Live Lobby Throughput Strip */}
                <div className="mt-6 grid w-full max-w-md grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
                    <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      {t('Waiting')}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-foreground">
                      {upNext.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
                    <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <Activity className="h-3.5 w-3.5 text-primary" />
                      {t('In Consult')}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-foreground">
                      {nowServing.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
                    <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      {t('Completed')}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {completedToday}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <AnimatePresence>
                  {nowServing.map((v) => (
                    <motion.div
                      key={v.id}
                      initial={skipMotion ? false : { opacity: 0, scale: 0.98, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={skipMotion ? undefined : { opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex flex-col justify-between rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/[0.08] via-surface to-surface p-5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                            {t('Token Number')}
                          </span>
                          <span
                            className={cn(
                              'mt-1 block font-mono font-black tracking-tight text-foreground tabular-nums leading-none',
                              fullscreen ? 'text-5xl' : 'text-4xl',
                            )}
                          >
                            {v.tokenDisplay}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block">
                            {t('Room')}
                          </span>
                          <span
                            className={cn(
                              'mt-1 inline-block rounded-lg bg-emerald-600 px-3 py-1 font-mono font-bold text-white shadow-xs',
                              fullscreen ? 'text-xl' : 'text-base',
                            )}
                          >
                            {v.roomNumber || 'OPD-101'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 border-t border-border/70 pt-3">
                        <p className={cn('font-bold text-foreground truncate', fullscreen ? 'text-xl' : 'text-base')}>
                          {v.patientName}
                        </p>
                        <p className={cn('mt-0.5 text-muted-foreground truncate', fullscreen ? 'text-sm' : 'text-xs')}>
                          {v.doctorName} · {v.departmentName || t('Outpatient')}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* RIGHT: UP NEXT CALL ORDER BOARD */}
          <section className="lg:col-span-5 flex flex-col overflow-hidden rounded-xl border border-border border-t-2 border-t-primary bg-surface shadow-card">
            <header className="flex items-center justify-between gap-2 border-b border-border bg-primary/[0.04] px-5 py-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-widest text-foreground">
                  {t('Up Next')}
                </h3>
                <span className="rounded-md bg-primary/15 px-2 py-0.5 font-mono text-xs font-bold text-primary tabular-nums">
                  {upNext.length}
                </span>
              </div>
              <span className="text-xs font-medium text-muted-foreground">{t('Call order')}</span>
            </header>

            {upNext.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                  <Clock className="h-6 w-6" />
                </div>
                <p className="mt-4 text-base font-bold text-foreground">
                  {t('No Patients Waiting')}
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  {t('Checked-in patients appear here automatically in priority & token order.')}
                </p>

                {/* Clean 3-Step Patient Flow Guide */}
                <div className="mt-6 w-full max-w-xs space-y-2 text-left">
                  {[
                    { step: '01', title: t('Register at Front Desk'), desc: t('Collect your OPD token slip') },
                    { step: '02', title: t('Nursing Triage'), desc: t('Quick vitals check before consult') },
                    { step: '03', title: t('Doctor Consultation'), desc: t('Watch for your token & room') },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="flex items-center gap-3 rounded-lg border border-border/80 bg-surface-muted/35 px-3 py-2"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/15 font-mono text-[11px] font-bold text-primary">
                        {item.step}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-foreground">{item.title}</div>
                        <div className="text-[11px] text-muted-foreground">{item.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {upNext.map((v, idx) => (
                  <li
                    key={v.id}
                    className={cn(
                      'flex items-center justify-between gap-3 px-5 py-3.5 transition-colors',
                      idx === 0 && 'bg-primary/[0.04]',
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 font-mono text-xs font-bold text-muted-foreground tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={cn(
                          'rounded-lg px-2.5 py-1 font-mono font-bold tabular-nums shrink-0',
                          idx === 0
                            ? 'bg-primary text-primary-foreground text-sm'
                            : 'border border-border bg-surface-muted text-foreground text-xs',
                        )}
                      >
                        {v.tokenDisplay}
                      </span>
                      <div className="min-w-0">
                        <p className={cn('truncate font-bold text-foreground', fullscreen ? 'text-base' : 'text-sm')}>
                          {v.patientName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {v.doctorName} · {v.roomNumber || 'OPD'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {v.triagePriority === 'EMERGENCY' ? (
                        <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          {t('Emergency')}
                        </span>
                      ) : v.triagePriority === 'URGENT' ? (
                        <span className="rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                          {t('Urgent')}
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          'text-[11px] font-semibold',
                          v.status === 'VITALS_DONE'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-muted-foreground',
                        )}
                      >
                        {v.status === 'VITALS_DONE' ? t('Ready for Doctor') : t('Waiting Triage')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Bottom Hospital Lobby Information Strip */}
      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs text-muted-foreground shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Info className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">
            {t('Emergency cases and senior citizens are given priority. Please keep your token slip ready when called.')}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0 font-medium">
          {clinicPhone && (
            <span className="inline-flex items-center gap-1 text-foreground font-mono">
              <Phone className="h-3 w-3 text-primary" />
              {clinicPhone}
            </span>
          )}
          <span className="text-[11px]">{t('Auto-sync every 15s')}</span>
        </div>
      </footer>
    </OpdPageMotion>
  );
}
