import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileText } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { LinkButton } from '../components/primitives';
import { RequestDemoButton } from '../components/RequestDemo';
import { SampleReportModal } from '../components/SampleReportModal';
import { SCIENCE_TEXTURE } from '../components/Photo';

const CTA_ASSURANCES = ['14-day free trial', 'Free data & test catalog import', 'Local Nepal onboarding team'];

export function FinalCta() {
  const [sampleOpen, setSampleOpen] = useState(false);

  return (
    <section className="bg-surface py-10 sm:py-16 lg:py-24">
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#072C4F] via-[#0A487F] to-[#0B667C] px-5 py-10 text-center text-white shadow-[0_28px_60px_-24px_rgba(7,44,79,0.55)] sm:px-12 sm:py-16">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-sky-400/15 blur-3xl"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.14] [mask-image:radial-gradient(80%_80%_at_50%_0%,black,transparent_78%)]"
              style={{ backgroundImage: SCIENCE_TEXTURE }}
            />

            <div className="relative mx-auto max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-label uppercase text-white/90 backdrop-blur-sm">
                Ready in Minutes
              </span>
              <h2 className="mt-4 font-display text-balance text-display-2 text-white">
                Ready to modernize your hospital or laboratory?
              </h2>
              <p className="mt-3.5 text-pretty text-lead text-white/80 sm:mt-4">
                Unify OPD, pathology, radiology, IPD, pharmacy, billing, and IRD e-billing in one connected platform.
              </p>

              <div className="mt-7 flex flex-col justify-center gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <LinkButton
                  to="/signup"
                  size="lg"
                  className="w-full rounded-2xl bg-white text-[#0A487F] shadow-lg hover:bg-slate-50 sm:w-auto sm:rounded-lg"
                >
                  Start 14-day free trial
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </LinkButton>
                <RequestDemoButton
                  size="lg"
                  className="w-full rounded-2xl border border-white/30 bg-white/10 text-white shadow-none backdrop-blur-sm hover:bg-white/20 sm:w-auto sm:rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setSampleOpen(true)}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-button font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white sm:h-12 sm:w-auto sm:rounded-lg"
                >
                  <FileText className="h-4 w-4" aria-hidden />
                  Preview Sample Report
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/15 pt-6 text-xs font-medium text-white/80">
                {CTA_ASSURANCES.map((item) => (
                  <span key={item} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-300" aria-hidden />
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      <SampleReportModal open={sampleOpen} onClose={() => setSampleOpen(false)} />
    </section>
  );
}
