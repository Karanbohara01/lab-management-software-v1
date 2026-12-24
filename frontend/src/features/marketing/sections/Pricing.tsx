import { useEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowRight, Star } from 'lucide-react';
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

export function Pricing() {
  const [livePlans, setLivePlans] = useState<Record<string, PublicPlan>>({});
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
                        <span>{live.priceMonthly.toLocaleString()}</span>
                      </span>
                      <span className="text-caption font-medium text-muted">/ mo</span>
                    </>
                  ) : (
                    <span>Request pricing</span>
                  )}
                </p>
                <p className={cn('mt-1', TYPE.bodySm)}>{plan.tagline}</p>

                <ul className="mt-5 flex-1 space-y-2.5 sm:space-y-3">
                  {plan.features.map((f) => (
                    <CheckBullet key={f} tileClassName={look.tile}>
                      {f}
                    </CheckBullet>
                  ))}
                </ul>

                <LinkButton
                  to={`/signup?plan=${plan.name.toUpperCase()}`}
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
    </Section>
  );
}
