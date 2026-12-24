import { useEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowRight, Check, ChevronDown, Minus, Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { signupApi, type PublicPlan } from '@/features/signup/api';
import { FlatDashLabIcon } from '@/features/dashboard/components/DashboardFlatIcons';
import { FlatPlatformClinicsIcon, FlatPlatformPlansIcon } from '@/features/platform/PlatformFlatIcons';
import { CheckBullet, Section, SectionHeading, LinkButton } from '../components/primitives';
import { TYPE } from '../components/typography';
import { Reveal, staggerDelay } from '../components/Reveal';
import { PLANS } from '../data';

interface PlanLook {
  icon: ComponentType<{ className?: string }>;
  /** the icon tile — also the tint of the check tiles in the feature list */
  tile: string;
  /** the button, for plans that aren't the highlighted one (that one is a solid primary button) */
  outline: string;
  /** the illustration in the card's top-right corner (`public/marketing/pricing/`) and its size */
  art: { src: string; width: number; height: number };
}

/** Each plan has its own accent paired with cohesive Rose flat icons. */
const LOOKS: Record<string, PlanLook> = {
  Starter: {
    icon: FlatDashLabIcon,
    tile: 'bg-success/10 text-success',
    outline: 'border-2 border-success/50 text-success hover:bg-success/5',
    art: { src: '/marketing/pricing/starter.webp', width: 124, height: 114 },
  },
  Professional: {
    icon: FlatPlatformPlansIcon,
    tile: 'bg-primary/10 text-primary',
    outline: 'border-2 border-primary/50 text-primary hover:bg-primary/5',
    art: { src: '/marketing/pricing/professional.webp', width: 118, height: 118 },
  },
  Enterprise: {
    icon: FlatPlatformClinicsIcon,
    tile: 'bg-primary/10 text-primary',
    outline: 'border-2 border-slate-300 text-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary',
    art: { src: '/marketing/pricing/enterprise.webp', width: 98, height: 114 },
  },
};
const FALLBACK_LOOK = LOOKS.Professional!;

interface CompareRow {
  feature: string;
  starter: boolean | string;
  professional: boolean | string;
  enterprise: boolean | string;
}

const COMPARE_ROWS: CompareRow[] = [
  { feature: 'Pathology LIMS, Barcodes & QR PDF Reports', starter: true, professional: true, enterprise: true },
  { feature: 'HL7 / ASTM Lab Analyzer LIS Bridge', starter: '1 analyzer', professional: 'Up to 4', enterprise: 'Unlimited' },
  { feature: 'OPD Queue, Triage Vitals & Doctor EMR', starter: true, professional: true, enterprise: true },
  { feature: 'WhatsApp / SMS Alerts & Bilingual Patient Portal', starter: true, professional: true, enterprise: true },
  { feature: 'IRD CBMS e-Billing, Sales Book & Gross Margin P&L', starter: true, professional: true, enterprise: true },
  { feature: 'Pharmacy POS, Doctor Rx Queue & Narcotics Register', starter: false, professional: true, enterprise: true },
  { feature: 'Radiology Worklists, PACS & Structured Reporting', starter: false, professional: true, enterprise: true },
  { feature: 'Inpatient (IPD) Wards, Bed Census & Discharge Billing', starter: false, professional: 'Add-on', enterprise: true },
  { feature: 'Multi-Branch Cloud & HQ Consolidated Rollup', starter: '1 branch', professional: 'Up to 3', enterprise: 'Unlimited' },
  { feature: 'Dedicated Onboarding, Data Migration & Priority SLA', starter: 'Email / Chat', professional: 'Priority Phone', enterprise: 'Dedicated 24/7' },
];

function CompareCell({ val }: { val: boolean | string }) {
  if (val === true) {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-700">
        <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-label="Included" />
      </span>
    );
  }
  if (val === false) {
    return <Minus className="mx-auto h-4 w-4 text-muted/45" aria-label="Not included" />;
  }
  return <span className="text-xs font-semibold text-foreground">{val}</span>;
}

export function Pricing() {
  const [livePlans, setLivePlans] = useState<Record<string, PublicPlan>>({});
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [compareOpen, setCompareOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    signupApi
      .plans()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const map: Record<string, PublicPlan> = {};
        for (const p of list) {
          map[p.code.toUpperCase()] = p;
        }
        setLivePlans(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.children.length === 0) return;
    const center = el.scrollLeft + el.clientWidth / 2;
    let closest = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((child, idx) => {
      const node = child as HTMLElement;
      const dist = Math.abs(node.offsetLeft + node.offsetWidth / 2 - center);
      if (dist < bestDist) {
        bestDist = dist;
        closest = idx;
      }
    });
    setActiveIdx(closest);
  };

  const scrollToPlan = (idx: number) => {
    const el = carouselRef.current;
    const card = el?.children[idx] as HTMLElement | undefined;
    if (!el || !card || typeof el.scrollTo !== 'function') return;
    el.scrollTo({
      left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2,
      behavior: 'smooth',
    });
    setActiveIdx(idx);
  };

  return (
    <Section id="pricing" className="border-b border-border/60 bg-[#F7FAFC]">
      <Reveal>
        <SectionHeading
          eyebrow="Pricing"
          title="A plan for every lab, clinic, and hospital."
          lead="Transparent tiers, no per-report fees. We'll scope the right modules with you during the demo."
          align="center"
        />

        {/* Monthly / Annual billing switcher */}
        <div className="mt-6 flex justify-center">
          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-sm"
          >
            <button
              type="button"
              aria-pressed={billingCycle === 'monthly'}
              onClick={() => setBillingCycle('monthly')}
              className={cn(
                'rounded-full px-4 py-1.5 text-xs font-semibold transition-all',
                billingCycle === 'monthly'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:text-foreground',
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={billingCycle === 'annual'}
              onClick={() => setBillingCycle('annual')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all',
                billingCycle === 'annual'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:text-foreground',
              )}
            >
              <span>Annual</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold',
                  billingCycle === 'annual'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-500/12 text-emerald-700',
                )}
              >
                2 mo free
              </span>
            </button>
          </div>
        </div>
      </Reveal>

      {/* Mobile app segmented tier switcher */}
      <div className="mx-auto mt-6 flex max-w-sm items-center rounded-2xl border border-border bg-surface-muted/70 p-1 lg:hidden">
        {PLANS.map((plan, idx) => (
          <button
            key={plan.name}
            type="button"
            onClick={() => scrollToPlan(idx)}
            className={cn(
              'flex-1 rounded-xl px-2.5 py-2 text-xs font-semibold transition-all active:scale-95',
              activeIdx === idx
                ? 'bg-surface text-primary shadow-sm'
                : 'text-muted hover:text-foreground',
            )}
          >
            {plan.name}
          </button>
        ))}
      </div>

      {/* Mobile: swipeable paywall cards; Desktop: 3-column grid */}
      <div
        ref={carouselRef}
        onScroll={handleCarouselScroll}
        className="mobile-scroll-rail -mx-4 mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-2 lg:mx-0 lg:mt-12 lg:grid lg:grid-cols-3 lg:gap-6 lg:overflow-visible lg:px-0 lg:pb-0 lg:pt-0"
      >
        {PLANS.map((plan, i) => {
          const look = LOOKS[plan.name] ?? FALLBACK_LOOK;
          const Icon = look.icon;
          const live = livePlans[plan.name.toUpperCase()];
          return (
            // The highlighted card is lifted on desktop: its negative top margin makes it grow upward, so all three end on the same line.
            <Reveal
              key={plan.name}
              delay={staggerDelay(i, 70)}
              as="div"
              className={cn(
                'w-[86vw] max-w-[360px] shrink-0 snap-center lg:w-full lg:max-w-none',
                plan.highlighted && 'lg:-mt-4',
              )}
            >
              <div
                className={cn(
                  'relative flex h-full flex-col rounded-3xl border bg-surface p-5 sm:p-7',
                  plan.highlighted
                    ? 'border-2 border-primary bg-gradient-to-b from-primary/[0.06] to-surface shadow-[0_0_0_4px_hsl(var(--primary)/0.08),0_24px_48px_-24px_hsl(var(--primary)/0.5)]'
                    : 'border-border shadow-[0_10px_30px_-18px_rgb(15_23_42/0.28)]',
                )}
              >
                {/* The corner picture is hidden where a card is too narrow to share its top row (phones, and the
                    three-across layout just above tablet size). Its edges fade out so it blends into any card colour. */}
                <img
                  src={look.art.src}
                  width={look.art.width}
                  height={look.art.height}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none absolute right-4 top-4 hidden h-24 w-auto select-none [-webkit-mask-image:radial-gradient(closest-side,#000_86%,transparent)] [mask-image:radial-gradient(closest-side,#000_86%,transparent)] sm:block lg:hidden xl:block 2xl:h-28"
                />

                {plan.highlighted && (
                  <span
                    className={cn(
                      'mb-3.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-primary-foreground sm:mb-4',
                      TYPE.label,
                    )}
                  >
                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden />
                    Most Popular
                  </span>
                )}

                <div className="flex items-center gap-3.5 sm:gap-4 xl:min-h-[4.25rem] xl:pr-24 2xl:min-h-0 2xl:pr-28">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border/80 bg-gradient-to-br from-white via-slate-50 to-primary/[0.06] shadow-[0_4px_12px_-5px_rgba(15,23,42,0.12)] sm:h-14 sm:w-14">
                    <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
                  </span>
                  <div className="min-w-0">
                    <h3 className={TYPE.h3}>{plan.name}</h3>
                    <p className={cn('mt-1 sm:mt-1.5', TYPE.bodySm)}>{plan.audience}</p>
                  </div>
                </div>

                <p className="mt-5 flex items-baseline gap-1.5 text-price tabular-nums text-foreground sm:mt-7">
                  {live && live.priceMonthly > 0 ? (
                    <>
                      <span className="inline-flex items-baseline gap-1">
                        <span className="text-[0.65em] font-semibold tracking-normal text-muted">NPR</span>
                        <span>
                          {(billingCycle === 'annual'
                            ? Math.round((live.priceMonthly * 10) / 12)
                            : live.priceMonthly
                          ).toLocaleString()}
                        </span>
                      </span>
                      <span className="text-caption font-medium text-muted">/ mo</span>
                    </>
                  ) : (
                    <span>Request pricing</span>
                  )}
                </p>
                {live && live.priceMonthly > 0 && billingCycle === 'annual' && (
                  <p className="mt-0.5 text-[11px] font-medium text-emerald-700 tabular-nums">
                    Billed NPR {(live.priceMonthly * 10).toLocaleString()}/yr · Save NPR{' '}
                    {(live.priceMonthly * 2).toLocaleString()}
                  </p>
                )}
                <p className={cn('mt-1', TYPE.bodySm)}>{plan.tagline}</p>

                <ul className="mt-5 flex-1 space-y-2.5 sm:space-y-3">
                  {plan.features.map((f) => (
                    <CheckBullet key={f} tileClassName={look.tile}>
                      {f}
                    </CheckBullet>
                  ))}
                </ul>

                <LinkButton
                  to={`/signup?plan=${plan.name.toUpperCase()}${billingCycle === 'annual' ? '&billing=ANNUAL' : ''}`}
                  variant={plan.highlighted ? 'primary' : 'secondary'}
                  size="lg"
                  className={cn('mt-6 w-full rounded-2xl sm:mt-8 sm:rounded-lg', !plan.highlighted && look.outline)}
                >
                  Start free trial
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </LinkButton>
              </div>
            </Reveal>
          );
        })}
      </div>

      {/* Expandable Plan Comparison Matrix */}
      <div className="mt-8 sm:mt-10">
        <div className="flex justify-center">
          <button
            type="button"
            aria-expanded={compareOpen}
            onClick={() => setCompareOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground shadow-sm transition-colors hover:border-primary/35 hover:text-primary"
          >
            <span>{compareOpen ? 'Hide module comparison' : 'Compare all modules & plan limits'}</span>
            <ChevronDown
              className={cn('h-4 w-4 transition-transform duration-200', compareOpen && 'rotate-180')}
              aria-hidden
            />
          </button>
        </div>

        {compareOpen && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            <div className="touch-scroll overflow-x-auto">
              <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 sm:px-5">Module / Capability</th>
                    <th className="px-3 py-3 text-center">Starter</th>
                    <th className="bg-primary/[0.05] px-3 py-3 text-center text-primary">Professional</th>
                    <th className="px-3 py-3 text-center">Enterprise</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {COMPARE_ROWS.map((row) => (
                    <tr key={row.feature} className="hover:bg-surface-muted/25">
                      <td className="px-4 py-3 font-medium text-foreground sm:px-5">{row.feature}</td>
                      <td className="px-3 py-3 text-center">
                        <CompareCell val={row.starter} />
                      </td>
                      <td className="bg-primary/[0.03] px-3 py-3 text-center">
                        <CompareCell val={row.professional} />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <CompareCell val={row.enterprise} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
