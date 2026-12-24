import { ArrowRight } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { LinkButton, SectionHeading } from '../components/primitives';
import { RequestDemoButton } from '../components/RequestDemo';
import { SCIENCE_TEXTURE } from '../components/Photo';

export function FinalCta() {
  return (
    <section className="bg-surface py-10 sm:py-16 lg:py-24">
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-primary/[0.04] px-5 py-10 text-center sm:px-12 sm:py-14">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 -top-24 h-48 bg-gradient-to-b from-primary/15 to-transparent blur-2xl"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.4] [mask-image:radial-gradient(80%_80%_at_50%_0%,black,transparent_75%)]"
              style={{ backgroundImage: SCIENCE_TEXTURE }}
            />
            <div className="relative">
              <SectionHeading
                align="center"
                title="Ready to modernize your hospital or laboratory?"
                lead="Unify OPD, pathology, radiology, IPD, pharmacy, billing, and IRD e-billing in one connected platform."
                className="max-w-xl"
              />
              <div className="mt-7 flex flex-col justify-center gap-2.5 sm:mt-8 sm:flex-row sm:gap-3">
                <LinkButton to="/signup" size="lg" className="w-full rounded-2xl sm:w-auto sm:rounded-lg">
                  Start free trial
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </LinkButton>
                <RequestDemoButton size="lg" className="w-full rounded-2xl sm:w-auto sm:rounded-lg" />
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
