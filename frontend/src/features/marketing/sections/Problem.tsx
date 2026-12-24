import { ArrowRight, Check, X } from 'lucide-react';
import { FcDocument, FcMoneyTransfer, FcBinoculars, FcApproval, FcOpenedFolder, FcDatabase } from 'react-icons/fc';
import type { IconType } from 'react-icons';
import { cn } from '@/lib/cn';
import { Section } from '../components/primitives';
import { TYPE } from '../components/typography';
import { Reveal } from '../components/Reveal';
import { Photo } from '../components/Photo';
import { CONNECTED_WORKFLOW, IMAGES, TRADITIONAL_WORKFLOW } from '../data';

/** Each pain point gets its own icon. */
const PAIN_POINTS: { text: string; icon: IconType }[] = [
  { text: 'Paper OPD tokens, queues & scattered doctor notes', icon: FcDocument },
  { text: 'Lab, radiology & pharmacy billing that never talk', icon: FcMoneyTransfer },
  { text: 'No live tracking of lab samples or imaging scans', icon: FcBinoculars },
  { text: 'Result verification and critical callbacks missed', icon: FcApproval },
  { text: 'Pharmacy stock, batches & ward indents disconnected', icon: FcOpenedFolder },
  { text: 'IPD dues & multi-department revenue that never reconcile', icon: FcDatabase },
];

export function Problem() {
  return (
    <Section id="solutions" className="border-b border-border/60 bg-surface">
      <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12">
        <div>
          <Reveal>
            <h2 className="max-w-3xl text-balance text-display-2 text-foreground">
              Hospital &amp; lab operations shouldn&apos;t depend on{' '}
              <span className="text-primary">disconnected systems.</span>
            </h2>
            <p className="mt-3.5 max-w-xl text-pretty text-lead text-muted sm:mt-4">
              Most clinics and hospitals juggle separate software for OPD tokens, lab reporting,
              radiology, pharmacy POS, and IPD billing — costing time, errors, and leaked revenue.
            </p>
          </Reveal>

          <Reveal delay={80} className="mt-6 sm:mt-7">
            <div className="rounded-2xl border border-border/75 bg-surface-muted/40 p-2 shadow-[0_18px_44px_-24px_rgb(15_23_42/0.35)]">
              <Photo
                src={IMAGES.problem.src}
                alt={IMAGES.problem.alt}
                ratio="747 / 412"
                width={747}
                height={412}
                objectPosition="center"
                className="rounded-xl border-0 shadow-none"
              />
            </div>
          </Reveal>
        </div>

        <Reveal delay={120}>
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 sm:gap-3">
            {PAIN_POINTS.map(({ text, icon: Icon }) => (
              <li
                key={text}
                className="group flex items-start gap-3 rounded-2xl border border-border/80 bg-surface-muted/35 p-3.5 transition-all duration-200 hover:border-border hover:bg-surface hover:shadow-card sm:p-4"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-surface shadow-sm">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-body-sm font-medium leading-snug text-foreground">{text}</span>
                </div>
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-500">
                  <X className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      {/* High-contrast Before vs With LIMS Comparison */}
      <Reveal delay={120}>
        <div className="mt-8 grid gap-4 sm:mt-11 sm:gap-5 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
          <div className="rounded-2xl border border-border bg-surface-muted/45 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <p className={cn(TYPE.label, 'text-muted')}>Traditional workflow</p>
              <span className="rounded-full bg-red-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-600">
                Fragmented
              </span>
            </div>
            <ul className="mt-4 space-y-2.5">
              {TRADITIONAL_WORKFLOW.map((s) => (
                <li key={s} className="flex items-start gap-2.5 text-body-sm text-muted">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-slate-500">
                    <X className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-center">
            <span className="flex h-10 w-10 rotate-90 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary shadow-sm md:rotate-0">
              <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
            </span>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-b from-primary/[0.05] to-surface p-5 shadow-[0_14px_34px_-18px_hsl(var(--primary)/0.3)] sm:p-6">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-primary to-success" aria-hidden />
            <div className="flex items-center justify-between gap-2">
              <p className={cn(TYPE.label, 'text-primary')}>Connected workflow</p>
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                1 Unified Spine
              </span>
            </div>
            <ul className="mt-4 space-y-2.5">
              {CONNECTED_WORKFLOW.map((s) => (
                <li key={s} className="flex items-start gap-2.5 text-body-sm font-medium text-foreground">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden />
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
