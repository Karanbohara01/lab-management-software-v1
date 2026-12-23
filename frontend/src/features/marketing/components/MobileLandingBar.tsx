import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck2, CreditCard, Home, Layers, LogIn } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DemoDialog } from './RequestDemo';

type ActiveTab = 'home' | 'product' | 'pricing';

/**
 * Native-app bottom navigation dock for public marketing pages on mobile (< md).
 * Gives thumb-level access to Home, Modules (Suite), Request Demo sheet, Pricing, and Sign in,
 * with live scroll-spy highlighting as the visitor explores the landing page.
 */
export function MobileLandingBar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [active, setActive] = useState<ActiveTab>('home');
  const [demoOpen, setDemoOpen] = useState(false);
  const closeDemo = useCallback(() => setDemoOpen(false), []);

  const isLanding = pathname === '/' || pathname === '';

  useEffect(() => {
    if (!isLanding) {
      setActive('home');
      return;
    }

    const updateActive = () => {
      const pricingEl = document.getElementById('pricing');
      const productEl = document.getElementById('product');
      const pivot = window.innerHeight * 0.42;

      if (pricingEl) {
        const rect = pricingEl.getBoundingClientRect();
        if (rect.top <= pivot) {
          setActive('pricing');
          return;
        }
      }
      if (productEl) {
        const rect = productEl.getBoundingClientRect();
        if (rect.top <= pivot) {
          setActive('product');
          return;
        }
      }
      setActive('home');
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    return () => window.removeEventListener('scroll', updateActive);
  }, [isLanding]);

  const scrollToSection = (sectionId: 'top' | 'product' | 'pricing') => {
    if (!isLanding) {
      navigate(sectionId === 'top' ? '/' : `/#${sectionId}`);
      return;
    }
    if (sectionId === 'top') {
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
      setActive('home');
      return;
    }
    const target = document.getElementById(sectionId);
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    setActive(sectionId);
  };

  return (
    <>
      <nav
        aria-label="Mobile app navigation"
        className="pb-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-surface/95 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)] backdrop-blur-lg md:hidden"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1.5">
          <button
            type="button"
            onClick={() => scrollToSection('top')}
            aria-current={isLanding && active === 'home' ? 'page' : undefined}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isLanding && active === 'home' ? 'font-semibold text-primary' : 'text-muted',
            )}
          >
            {isLanding && active === 'home' && (
              <span className="absolute top-1 h-0.5 w-6 rounded-full bg-primary" aria-hidden />
            )}
            <Home className="h-5 w-5" strokeWidth={isLanding && active === 'home' ? 2.4 : 1.9} aria-hidden />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('product')}
            aria-current={isLanding && active === 'product' ? 'page' : undefined}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isLanding && active === 'product' ? 'font-semibold text-primary' : 'text-muted',
            )}
          >
            {isLanding && active === 'product' && (
              <span className="absolute top-1 h-0.5 w-6 rounded-full bg-primary" aria-hidden />
            )}
            <Layers className="h-5 w-5" strokeWidth={isLanding && active === 'product' ? 2.4 : 1.9} aria-hidden />
            <span>Suite</span>
          </button>

          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setDemoOpen(true)}
            className="flex h-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-primary transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-9 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
              <CalendarCheck2 className="h-[1.15rem] w-[1.15rem]" strokeWidth={2.2} aria-hidden />
            </span>
            <span className="leading-none">Demo</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('pricing')}
            aria-current={isLanding && active === 'pricing' ? 'page' : undefined}
            className={cn(
              'relative flex h-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isLanding && active === 'pricing' ? 'font-semibold text-primary' : 'text-muted',
            )}
          >
            {isLanding && active === 'pricing' && (
              <span className="absolute top-1 h-0.5 w-6 rounded-full bg-primary" aria-hidden />
            )}
            <CreditCard className="h-5 w-5" strokeWidth={isLanding && active === 'pricing' ? 2.4 : 1.9} aria-hidden />
            <span>Pricing</span>
          </button>

          <Link
            to="/login"
            className="relative flex h-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium text-muted transition-transform active:scale-95 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogIn className="h-5 w-5" strokeWidth={1.9} aria-hidden />
            <span>Sign in</span>
          </Link>
        </div>
      </nav>

      {demoOpen && <DemoDialog onClose={closeDemo} />}
    </>
  );
}
