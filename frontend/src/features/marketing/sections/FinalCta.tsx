import { useState } from 'react';
import { ArrowRight, Check, FileText, Phone } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { LinkButton } from '../components/primitives';
import { RequestDemoButton } from '../components/RequestDemo';
import { SampleReportModal } from '../components/SampleReportModal';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import { useWebsiteContacts } from '../contacts';

const ONBOARDING_POINTS = [
  {
    title: '14-day full-access trial',
    detail: 'Try OPD, pathology, IPD, pharmacy, and IRD e-billing with no credit card required.',
  },
  {
    title: 'Free catalog & data import',
    detail: 'We import your existing test menu, reference ranges, and medicine formulary for you.',
  },
  {
    title: 'Local Nepal onboarding team',
    detail: 'Hands-on setup, staff training, and LIS analyzer configuration from Kathmandu.',
  },
];

export function FinalCta() {
  const [sampleOpen, setSampleOpen] = useState(false);
  const { phone, whatsapp } = useWebsiteContacts();

  return (
    <section className="border-t border-border/80 bg-surface py-14 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="rounded-2xl border border-border bg-surface-muted/40 p-6 sm:p-10 lg:p-12">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
              {/* Left: Editorial headline & primary actions */}
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                  Get started
                </p>
                <h2 className="mt-3 font-display text-balance text-display-2 text-foreground">
                  Ready to modernize your hospital or laboratory?
                </h2>
                <p className="mt-3.5 max-w-xl text-pretty text-lead text-muted">
                  Unify OPD, pathology, radiology, IPD, pharmacy, billing, and IRD e-billing in one connected platform.
                </p>

                <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  <LinkButton
                    to="/signup"
                    variant="primary"
                    size="lg"
                    className="w-full rounded-xl shadow-sm sm:w-auto sm:rounded-lg"
                  >
                    Start 14-day free trial
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </LinkButton>
                  <RequestDemoButton
                    variant="secondary"
                    size="lg"
                    className="w-full rounded-xl sm:w-auto sm:rounded-lg"
                  />
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setSampleOpen(true)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline cursor-pointer"
                  >
                    <FileText className="h-4 w-4 text-primary" aria-hidden />
                    <span>Preview a verified sample lab report</span>
                  </button>
                </div>
              </div>

              {/* Right: Structured onboarding assurances card */}
              <div className="rounded-xl border border-border bg-surface p-5 shadow-card sm:p-6 lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Included with every onboarding
                </p>
                <ul className="mt-4 divide-y divide-border/70">
                  {ONBOARDING_POINTS.map((item) => (
                    <li key={item.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{item.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/80 pt-4 text-xs">
                  <span className="font-medium text-muted-foreground">Prefer to talk first?</span>
                  <a
                    href={phone.href}
                    className="inline-flex items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                  >
                    <Phone className="h-3.5 w-3.5 text-primary" aria-hidden />
                    <span>{phone.display}</span>
                  </a>
                  <a
                    href={whatsapp.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-[#128C7E]"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      <SampleReportModal open={sampleOpen} onClose={() => setSampleOpen(false)} />
    </section>
  );
}
