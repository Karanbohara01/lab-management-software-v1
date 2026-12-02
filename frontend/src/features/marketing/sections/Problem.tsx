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
    <Section id="solutions">
      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-14">
        <div>
          <Reveal>
            <h2 className="max-w-3xl text-balance text-display-2 text-foreground">
              Hospital &amp; lab operations shouldn&apos;t depend on{' '}
              <span className="text-primary">disconnected systems.</span>
            </h2>
            <p className="mt-5 max-w-xl text-pretty text-lead text-muted">
              Most clinics and hospitals juggle separate software for OPD tokens, lab reporting,
              radiology, pharmacy POS, and IPD billing — costing time, errors, and leaked revenue.
            </p>
          </Reveal>

          <Reveal delay={80} className="mt-8">
            {/* Shown at the photo's own 747:412 shape, uncropped — the crossed-out icons that run
                across it are the point, and a 4:3 crop would cut the right-hand ones off. */}
            <Photo
              src={IMAGES.problem.src}
              alt={IMAGES.problem.alt}
              ratio="747 / 412"
              width={747}
              height={412}
              objectPosition="center"
              className="border-0 shadow-[0_24px_50px_-28px_rgb(15_23_42/0.45)]"
            />
          </Reveal>
        </div>

        <Reveal delay={120}>
          <ul className="space-y-3.5">
            {PAIN_POINTS.map(({ text, icon: Icon }) => (
              <li
                key={text}
                className="flex items-center gap-4 rounded-2xl bg-surface px-4 py-3.5 shadow-[0_6px_20px_-10px_rgb(15_23_42/0.22)]"
              >
                <Icon className="h-12 w-12 shrink-0" aria-hidden />
                <span className="flex-1 text-body font-medium text-foreground">{text}</span>
                <X className="h-5 w-5 shrink-0 text-red-500" aria-hidden />
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <Reveal delay={120}>
        <div className="mt-12 grid gap-6 md:grid-cols-[1fr_auto_1fr] md:items-center">
          <div className="rounded-xl border border-border bg-surface p-5">
            <p className={cn(TYPE.label, 'text-muted')}>Traditional workflow</p>
            <ul className="mt-3 space-y-2">
              {TRADITIONAL_WORKFLOW.map((s) => (
                <li key={s} className="flex items-center gap-2 text-body-sm text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-300" aria-hidden />
                  {s}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-center">
            <span className="flex h-10 w-10 rotate-90 items-center justify-center rounded-full bg-primary/10 text-primary md:rotate-0">
              <ArrowRight className="h-5 w-5" aria-hidden />
            </span>
          </div>

          <div className="rounded-xl border border-primary/30 bg-primary/[0.04] p-5">
            <p className={cn(TYPE.label, 'text-primary')}>Connected workflow</p>
            <ul className="mt-3 space-y-2">
              {CONNECTED_WORKFLOW.map((s) => (
                <li key={s} className="flex items-center gap-2 text-body-sm text-foreground">
                  <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
