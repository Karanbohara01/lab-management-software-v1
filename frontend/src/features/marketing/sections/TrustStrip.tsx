import { Building2, CalendarDays, Cpu, QrCode, ShieldCheck, Wallet } from 'lucide-react';
import { Reveal } from '../components/Reveal';

const TRUST_ANCHORS = [
  {
    icon: ShieldCheck,
    title: 'IRD CBMS Ready',
    sub: 'e-Billing & Anusuchi-5',
  },
  {
    icon: Cpu,
    title: 'HL7 / ASTM Bridge',
    sub: 'Direct analyzer sync',
  },
  {
    icon: Wallet,
    title: 'eSewa & Khalti',
    sub: 'Native digital wallets',
  },
  {
    icon: CalendarDays,
    title: 'Bikram Sambat (BS)',
    sub: 'Dual AD / BS & FY',
  },
  {
    icon: QrCode,
    title: 'QR Patient Reports',
    sub: 'Instant online verify',
  },
  {
    icon: Building2,
    title: 'Multi-Branch Cloud',
    sub: 'Isolated sites, HQ view',
  },
] as const;

/**
 * High-contrast Nepal healthcare trust & capability bar directly beneath the Hero so visitors
 * immediately verify local compliance, analyzer connectivity, and payment readiness.
 */
export function TrustStrip() {
  return (
    <section
      aria-label="Built for Nepal healthcare standards"
      className="border-y border-border/75 bg-surface py-4 sm:py-5"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mobile-scroll-rail -mx-4 flex snap-x items-stretch gap-2.5 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
            {TRUST_ANCHORS.map(({ icon: Icon, title, sub }) => (
              <div
                key={title}
                className="flex min-w-[168px] shrink-0 snap-start items-center gap-2.5 rounded-xl border border-border/70 bg-surface-muted/45 px-3 py-2.5 transition-colors hover:border-primary/25 hover:bg-primary/[0.03] sm:min-w-0"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-surface text-primary shadow-sm">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-xs font-bold leading-tight text-foreground">{title}</p>
                  <p className="mt-0.5 truncate text-[11px] leading-tight text-muted">{sub}</p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
