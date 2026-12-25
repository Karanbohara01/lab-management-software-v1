import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Mail, MapPin, Phone } from 'lucide-react';
import { BrandMark } from '@/components/brand/BrandMark';
import { BrandWordmark } from '@/components/brand/BrandWordmark';
import { cn } from '@/lib/cn';
import { TYPE } from './typography';
import { WhatsAppIcon } from './WhatsAppIcon';
import {
  FOOTER_COLUMNS,
  PRODUCT_NAME,
} from '../data';
import { useWebsiteContacts } from '../contacts';

export function MarketingFooter() {
  const [openCol, setOpenCol] = useState<string | null>(FOOTER_COLUMNS[0]?.heading ?? null);
  const { email, phone, whatsapp, locationLabel } = useWebsiteContacts();

  return (
    <footer id="contact" className="scroll-mt-20 bg-surface-muted">
      {/* Echoes the logo's own navy-to-teal, so the footer reads as a deliberate close to the
          page rather than a plain gray band. */}
      <div className="h-[3px] bg-gradient-to-r from-primary via-primary/70 to-success" aria-hidden />

      {/* Extra bottom clearance on mobile stays cleanly above MobileLandingBar + safe area */}
      <div className="mx-auto max-w-page px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] pt-12 sm:px-6 sm:pt-16 md:pb-24 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(5,1fr)] lg:gap-10">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link to="/" className="flex items-center gap-2.5" aria-label={`${PRODUCT_NAME} home`}>
              <BrandMark className="h-9" />
              <BrandWordmark className="h-6" />
            </Link>
            <p className="mt-4 max-w-xs text-pretty text-body-sm text-muted">
              The connected platform for pathology labs, polyclinics, diagnostic centers, and multispecialty hospitals.
            </p>
            <ul className="mt-4 space-y-2.5 text-body-sm text-muted">
              <li>
                <a href={email.href} className="inline-flex items-center gap-2 transition-colors hover:text-primary">
                  <Mail className="h-4 w-4 text-primary" aria-hidden />
                  {email.display}
                </a>
              </li>
              <li>
                <a href={phone.href} className="inline-flex items-center gap-2 transition-colors hover:text-primary">
                  <Phone className="h-4 w-4 text-primary" aria-hidden />
                  {phone.display}
                </a>
              </li>
              <li>
                <a
                  href={whatsapp.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-[#25D366]"
                >
                  <WhatsAppIcon className="h-4 w-4 text-[#25D366]" />
                  <span>WhatsApp: {whatsapp.display}</span>
                </a>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" aria-hidden /> {locationLabel}
              </li>
            </ul>
          </div>

          {/* Mobile collapsible accordion groups */}
          <div className="divide-y divide-border/80 rounded-2xl border border-border/80 bg-surface px-4 sm:hidden">
            {FOOTER_COLUMNS.map((col) => {
              const isOpen = openCol === col.heading;
              return (
                <div key={col.heading}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenCol(isOpen ? null : col.heading)}
                    className="flex min-h-[48px] w-full items-center justify-between py-3 text-left"
                  >
                    <span className={cn(TYPE.label, 'text-primary')}>{col.heading}</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 text-muted transition-transform duration-200',
                        isOpen && 'rotate-180 text-primary',
                      )}
                      aria-hidden
                    />
                  </button>
                  {isOpen && (
                    <ul className="space-y-2 pb-4">
                      {col.links.map((link) => (
                        <li key={link.label}>
                          <Link
                            to={link.href}
                            className="block py-1 text-body-sm text-muted transition-colors hover:text-primary"
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tablet & Desktop multi-column footer */}
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="hidden sm:block">
              <h3 className={cn(TYPE.label, 'text-primary')}>{col.heading}</h3>
              <ul className="mt-3 space-y-2">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.href} className="text-body-sm text-muted transition-colors hover:text-primary">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-center text-caption text-muted sm:mt-12 sm:flex-row sm:text-left">
          <p>© {new Date().getFullYear()} {PRODUCT_NAME}. All rights reserved.</p>
          <p className="font-medium text-primary">Built for Nepali hospitals, clinics &amp; laboratories</p>
        </div>
      </div>
    </footer>
  );
}
