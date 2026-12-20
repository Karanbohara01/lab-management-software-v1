import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Not every environment this runs in implements `matchMedia` — jsdom doesn't, so a component that
 * asks about reduced motion would throw inside its own unit test rather than in any browser. No
 * media support means no stated preference, which is the same answer as "no preference".
 */
function matchReducedMotion(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(QUERY);
}

/** True while the visitor's system asks for reduced motion; follows live changes to that setting. */
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => matchReducedMotion()?.matches ?? false);

  useEffect(() => {
    const media = matchReducedMotion();
    if (!media) return;
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return reduced;
}
