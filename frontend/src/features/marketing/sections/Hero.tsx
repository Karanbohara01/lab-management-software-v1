import { useState } from 'react';
import { FileText } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { AnchorButton, Eyebrow } from '../components/primitives';
import { RequestDemoButton } from '../components/RequestDemo';
import { SampleReportModal } from '../components/SampleReportModal';
import { buttonClasses } from '../components/buttonStyles';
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
  const [sampleOpen, setSampleOpen] = useState(false);

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#F4F8FC] via-surface to-surface pb-9 pt-20 sm:pb-14 sm:pt-28 lg:pt-32">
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
      <div className="mx-auto grid max-w-page items-center gap-8 px-4 sm:gap-12 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div className="min-w-0">
          <Reveal trigger="mount" delay={0}>
            <Eyebrow>Hospital & Diagnostic Operating System</Eyebrow>
          </Reveal>
          <Reveal trigger="mount" delay={60}>
            <h1 className="mt-3 max-w-[19ch] text-balance text-display-1 font-bold text-foreground sm:mt-5 sm:max-w-[18ch]">
              The operating system for modern hospitals & labs.
            </h1>
          </Reveal>
          <Reveal trigger="mount" delay={120}>
            <p className="mt-3 max-w-xl text-pretty text-lead text-muted sm:mt-5">
              Unify Outpatient (OPD), Pathology LIMS, Radiology &amp; PACS, Inpatient (IPD),
              Pharmacy POS, and IRD e-Billing in one connected platform.
            </p>
          </Reveal>
          <Reveal trigger="mount" delay={180}>
            <div className="mt-6 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <RequestDemoButton className="w-full rounded-2xl sm:w-auto sm:rounded-lg" />
              <AnchorButton
                href="#product"
                variant="secondary"
                size="lg"
                className="w-full rounded-2xl sm:w-auto sm:rounded-lg"
              >
                Explore Platform
              </AnchorButton>
              <button
                type="button"
                onClick={() => setSampleOpen(true)}
                className={buttonClasses({
                  variant: 'ghost',
                  size: 'md',
                  className: 'w-full rounded-2xl text-primary hover:bg-primary/5 sm:w-auto sm:rounded-lg',
                })}
              >
                <FileText className="h-4 w-4" aria-hidden />
                Preview Sample Report
              </button>
            </div>
          </Reveal>
          <Reveal trigger="mount" delay={220}>
            <p className="mt-5 text-caption text-muted sm:mt-6">
              Built for multispecialty hospitals, polyclinics, diagnostic centers, and pathology labs across Nepal.
            </p>
            {/* Horizontal swipeable module chip rail on mobile; wraps cleanly on tablet/desktop */}
            <div className="mobile-scroll-rail -mx-4 mt-3 flex flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1 snap-x sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
              {HERO_SUITE_PILLS.map(({ label, Icon }) => (
                <a
                  key={label}
                  href="#product"
                  className="inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full border border-border/80 bg-surface/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm transition-all active:scale-95 hover:border-primary/40 hover:bg-primary/[0.05] sm:px-2.5 sm:py-1"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </a>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-xs font-medium text-muted sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1.5">
              {HERO_TRUST_POINTS.map((point) => (
                <span key={point} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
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

      <SampleReportModal open={sampleOpen} onClose={() => setSampleOpen(false)} />
    </section>
  );
}
