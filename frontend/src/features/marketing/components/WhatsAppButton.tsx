import { useWebsiteContacts } from '../contacts';
import { WhatsAppIcon } from './WhatsAppIcon';

/**
 * Floating "chat on WhatsApp" button, fixed to the bottom-right of every marketing page. Opens the
 * chat directly (wa.me) in a new tab. On mobile (< md) it floats cleanly above the fixed
 * MobileLandingBar so it never overlaps any tab; on desktop it sits in the bottom-right corner.
 */
export function WhatsAppButton() {
  const { whatsapp } = useWebsiteContacts();
  return (
    <a
      href={whatsapp.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with us on WhatsApp: ${whatsapp.display}`}
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-[#25D366] shadow-lg transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:scale-100 md:bottom-6 md:right-6 md:h-14 md:w-14"
    >
      <WhatsAppIcon className="h-7 w-7 md:h-8 md:w-8" />
    </a>
  );
}
