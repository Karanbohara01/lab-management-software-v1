import { useEffect, useState, type ReactNode } from 'react';
import { useForcedLightTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/cn';
import { useScrollToHash } from '../useScrollToHash';
import { MarketingNav } from './MarketingNav';
import { MarketingFooter } from './MarketingFooter';
import { MobileLandingBar } from './MobileLandingBar';
import { PhotoBackdrop } from './PhotoBackdrop';
import { WhatsAppButton } from './WhatsAppButton';
import './marketingType.css';

function ScrollProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  if (progress <= 0.01) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[55] h-[2.5px] bg-transparent print:hidden"
    >
      <div
        className="h-full origin-left bg-gradient-to-r from-primary via-sky-500 to-success transition-transform duration-100 motion-reduce:transition-none"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}

/**
 * Shell shared by every public marketing page: always-light theme, skip link, navbar and footer —
 * plus scroll handling for the navbar's section links. Type is the page font (Inter, set on
 * <body>) and the semantic text tokens in tailwind.config.js; `marketing-type` only scopes the
 * product mock-ups' smaller tier (marketingType.css). Keep the routes that use it in sync with
 * the light-theme paths in index.html's first-paint script.
 *
 * `photoBackdrop` lays the lab photo behind sections carrying `.lp-window` (between the navbar
 * and the footer, which stay plain). The root is `isolate`d so the photo's negative z-index lands
 * above the page background rather than underneath it.
 */
export function MarketingLayout({ children, photoBackdrop = false }: { children: ReactNode; photoBackdrop?: boolean }) {
  useForcedLightTheme();
  useScrollToHash();

  return (
    <div className={cn('marketing-type min-h-screen bg-background', photoBackdrop && 'isolate')}>
      {photoBackdrop && <PhotoBackdrop />}
      <ScrollProgressBar />

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-button focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <MarketingNav />

      <main id="main" className={photoBackdrop ? 'lp-photo' : undefined}>
        {children}
      </main>

      <MarketingFooter />

      <WhatsAppButton />

      <MobileLandingBar />
    </div>
  );
}
