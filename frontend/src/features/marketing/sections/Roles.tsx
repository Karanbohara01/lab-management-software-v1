import { Fragment, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Section, SectionHeading } from '../components/primitives';
import { TYPE } from '../components/typography';
import { Reveal, staggerDelay } from '../components/Reveal';
import { ROLES } from '../data';

export function Roles() {
  const railRef = useRef<HTMLDivElement>(null);
  const [activeSlide, setActiveSlide] = useState(0);

  const handleScroll = () => {
    const el = railRef.current;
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
    setActiveSlide(closest);
  };

  const scrollToCard = (idx: number) => {
    const el = railRef.current;
    const card = el?.children[idx] as HTMLElement | undefined;
    if (!el || !card || typeof el.scrollTo !== 'function') return;
    el.scrollTo({
      left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2,
      behavior: 'smooth',
    });
    setActiveSlide(idx);
  };

  return (
    <Section className="border-b border-border/60 bg-surface">
      <Reveal>
        <SectionHeading
          eyebrow="Role-based experience"
          size="lg"
          title="Built around every team in your hospital & lab."
          lead="Every role sees a focused workspace — the queues, actions and information that role needs, and nothing else."
        />
      </Reveal>

      {/* Mobile: horizontal snap-scroll swipe deck; Tablet/Desktop: uniform 2x3 / 3x2 grid. */}
      <div
        ref={railRef}
        onScroll={handleScroll}
        className="mobile-scroll-rail -mx-4 mt-8 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-3 md:mx-0 md:mt-12 md:grid md:grid-cols-6 md:gap-5 md:overflow-visible md:px-0 md:pb-0"
      >
        {ROLES.map((role, i) => {
          const FlatIcon = role.icon;
          return (
            <Reveal
              key={role.title}
              delay={staggerDelay(i)}
              as="div"
              className="w-[84vw] max-w-[330px] shrink-0 snap-center md:col-span-3 md:w-full md:max-w-none lg:col-span-2"
            >
              <div
                className={cn(
                  'group flex h-full flex-col justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-[0_6px_22px_-12px_rgb(15_23_42/0.16)] sm:p-5',
                  'transition-[transform,box-shadow,border-color] duration-200 ease-premium',
                  'hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_14px_32px_-12px_rgb(15_23_42/0.22)]',
                  'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
                )}
              >
                <div className="flex items-center gap-3.5 sm:gap-4">
                  {FlatIcon ? (
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-border/75 bg-gradient-to-br from-white via-slate-50 to-primary/[0.07] shadow-[0_4px_14px_-6px_rgba(15,23,42,0.14)] ring-1 ring-inset ring-white/80 transition-all duration-200 group-hover:scale-105 group-hover:border-primary/30 motion-reduce:transition-none motion-reduce:group-hover:scale-100 sm:h-[5.25rem] sm:w-[5.25rem]">
                      <FlatIcon className="h-10 w-10 sm:h-12 sm:w-12" />
                    </span>
                  ) : (
                    <img
                      src={role.image}
                      width={160}
                      height={160}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      className="h-16 w-16 shrink-0 select-none object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 sm:h-[5.5rem] sm:w-[5.5rem]"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className={TYPE.h3}>{role.title}</h3>
                    <p className={cn('mt-1 sm:mt-1.5', TYPE.bodySm)}>{role.blurb}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 border-t border-border/40 pt-3 sm:mt-5">
                  {role.flow.map((f, j) => (
                    <Fragment key={f}>
                      <span className="rounded-md bg-primary/10 px-2 py-0.5 text-caption font-semibold text-primary">{f}</span>
                      {j < role.flow.length - 1 && <ChevronRight className="h-3.5 w-3.5 text-muted" aria-hidden />}
                    </Fragment>
                  ))}
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>

      {/* Mobile swipe dots indicator */}
      <div className="mt-3 flex items-center justify-center gap-1.5 md:hidden" aria-label="Role slides">
        {ROLES.map((role, idx) => (
          <button
            key={role.title}
            type="button"
            aria-label={`View ${role.title}`}
            onClick={() => scrollToCard(idx)}
            className={cn(
              'h-2 rounded-full transition-all duration-200',
              activeSlide === idx ? 'w-6 bg-primary' : 'w-2 bg-border',
            )}
          />
        ))}
      </div>
    </Section>
  );
}
