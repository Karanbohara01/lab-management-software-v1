import { Reveal } from '../components/Reveal';
import { AnchorButton, Eyebrow } from '../components/primitives';
import { RequestDemoButton } from '../components/RequestDemo';
import { SCIENCE_TEXTURE } from '../components/Photo';
import { HeroCollage } from '../components/HeroCollage';
import { useHeroParallax } from '../components/useHeroParallax';
import {
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashOpdIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashRevenueIcon,
} from '@/features/dashboard/components/DashboardFlatIcons';

const HERO_SUITE_PILLS = [
  { label: 'OPD', Icon: FlatDashOpdIcon },
  { label: 'Pathology', Icon: FlatDashLabIcon },
  { label: 'Radiology', Icon: FlatDashRadiologyIcon },
  { label: 'IPD', Icon: FlatDashIpdBedIcon },
  { label: 'Pharmacy', Icon: FlatDashPharmacyIcon },
  { label: 'IRD Billing', Icon: FlatDashRevenueIcon },
];

const HERO_TRUST_POINTS = [
  '14-day free trial',
  'IRD e-Billing ready',
  'eSewa & Khalti built-in',
  'Multi-branch cloud',
];

export function Hero() {
  const glowRef = useHeroParallax<HTMLDivElement>(0.12, 36);
  const textureRef = useHeroParallax<HTMLDivElement>(0.06, 18);

  return (
    <section className="relative overflow-hidden pb-10 pt-28 sm:pb-12 sm:pt-32">
      <div
        ref={glowRef}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[500px] bg-gradient-to-b from-primary/10 via-primary/5 to-transparent blur-2xl"
      />
      <div
        ref={textureRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35] [mask-image:radial-gradient(60%_50%_at_70%_25%,black,transparent)]"
        style={{ backgroundImage: SCIENCE_TEXTURE }}
      />
      <div className="mx-auto grid max-w-page items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div className="min-w-0">
          <Reveal trigger="mount" delay={0}>
            <Eyebrow>Hospital & Diagnostic Operating System</Eyebrow>
          </Reveal>
          <Reveal trigger="mount" delay={60}>
            <h1 className="mt-5 max-w-[18ch] text-balance text-display-1 font-bold text-foreground">
              The operating system for modern hospitals & labs.
            </h1>
          </Reveal>
          <Reveal trigger="mount" delay={120}>
            <p className="mt-5 max-w-xl text-pretty text-lead text-muted">
              Unify Outpatient (OPD), Pathology LIMS, Radiology &amp; PACS, Inpatient (IPD),
              Pharmacy POS, and IRD e-Billing in one connected platform.
            </p>
          </Reveal>
          <Reveal trigger="mount" delay={180}>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <RequestDemoButton />
              <AnchorButton href="#product" variant="secondary" size="lg">
                Explore Platform
              </AnchorButton>
            </div>
          </Reveal>
          <Reveal trigger="mount" delay={220}>
            <p className="mt-6 text-caption text-muted">
              Built for multispecialty hospitals, polyclinics, diagnostic centers, and pathology labs across Nepal.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {HERO_SUITE_PILLS.map(({ label, Icon }) => (
                <a
                  key={label}
                  href="#features"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/90 px-2.5 py-1 text-xs font-semibold text-foreground shadow-sm transition-colors hover:border-rose-400/50 hover:bg-rose-500/5"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </a>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-muted">
              {HERO_TRUST_POINTS.map((point) => (
                <span key={point} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                  <span>{point}</span>
                </span>
              ))}
            </div>
          </Reveal>
        </div>

        <Reveal trigger="mount" delay={120} className="min-w-0 lg:pl-4">
          <HeroCollage />
        </Reveal>
      </div>
    </section>
  );
}
