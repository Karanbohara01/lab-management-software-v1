import { useEffect, useState } from 'react';
import { httpClient } from '@/api/client';
import {
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_WHATSAPP,
  PRODUCT_NAME,
  TEAM_CONTACTS,
  type TeamContact,
} from './data';

export interface PublicTeamContact {
  id?: number;
  name: string;
  display: string;
  digits: string;
  leader: string | null;
  badgeLabel: string | null;
  displayOrder?: number;
}

export interface WebsiteContactsResponse {
  whatsappDisplay: string;
  whatsappDigits: string;
  phoneDisplay: string;
  phoneDigits: string;
  supportEmail: string;
  officeHours: string | null;
  locationLabel: string | null;
  teamContacts: PublicTeamContact[];
}

export interface ResolvedWebsiteContacts {
  whatsapp: { display: string; digits: string; href: string };
  phone: { display: string; digits: string; href: string };
  email: { display: string; href: string };
  demoWhatsappHref: string;
  officeHours: string;
  locationLabel: string;
  teamContacts: (TeamContact & { badgeLabel?: string | null })[];
}

const DEFAULT_FALLBACK_AVATARS: Record<string, string> = {
  karan: '/marketing/team/karan.webp',
  namita: '/marketing/team/namita.webp',
  neural: '/marketing/team/neural-software.webp',
};

function fallbackAvatarFor(name: string, leader?: string | null): string {
  const key = (leader ?? name.split(/\s+/)[0] ?? '').toLowerCase();
  return DEFAULT_FALLBACK_AVATARS[key] ?? '';
}

function buildResolved(raw: WebsiteContactsResponse): ResolvedWebsiteContacts {
  const waHref = `https://wa.me/${raw.whatsappDigits}`;
  return {
    whatsapp: {
      display: raw.whatsappDisplay,
      digits: raw.whatsappDigits,
      href: waHref,
    },
    phone: {
      display: raw.phoneDisplay,
      digits: raw.phoneDigits,
      href: `tel:+${raw.phoneDigits}`,
    },
    email: {
      display: raw.supportEmail,
      href: `mailto:${raw.supportEmail}`,
    },
    demoWhatsappHref: `${waHref}?text=${encodeURIComponent(
      `Hello, I would like to request a demo of ${PRODUCT_NAME}.`,
    )}`,
    officeHours: raw.officeHours?.trim() || 'Office: 9:00 AM – 6:00 PM NPT',
    locationLabel: raw.locationLabel?.trim() || 'Kathmandu, Nepal',
    teamContacts: raw.teamContacts.map((c) => ({
      name: c.name,
      display: c.display,
      digits: c.digits,
      avatar: fallbackAvatarFor(c.name, c.leader),
      leader: c.leader ?? undefined,
      badgeLabel: c.badgeLabel,
    })),
  };
}

export const DEFAULT_WEBSITE_CONTACTS: ResolvedWebsiteContacts = buildResolved({
  whatsappDisplay: CONTACT_WHATSAPP.display,
  whatsappDigits: CONTACT_WHATSAPP.href.replace(/\D/g, ''),
  phoneDisplay: CONTACT_PHONE.display,
  phoneDigits: CONTACT_PHONE.href.replace(/\D/g, ''),
  supportEmail: CONTACT_EMAIL,
  officeHours: 'Office: 9:00 AM – 6:00 PM NPT',
  locationLabel: 'Kathmandu, Nepal',
  teamContacts: TEAM_CONTACTS.map((c, idx) => ({
    name: c.name,
    display: c.display,
    digits: c.digits,
    leader: c.leader ?? null,
    badgeLabel: c.leader ? 'Direct' : 'Company',
    displayOrder: idx + 1,
  })),
});

export const websiteContactsApi = {
  get: () => httpClient.get<WebsiteContactsResponse>('/public/contacts').then((r) => r.data),
};

let cached: { fetcher: typeof websiteContactsApi.get; value: ResolvedWebsiteContacts } | null = null;
let inFlight: { fetcher: typeof websiteContactsApi.get; promise: Promise<ResolvedWebsiteContacts> } | null = null;

export function invalidateWebsiteContactsCache() {
  cached = null;
  inFlight = null;
}

function loadWebsiteContacts(): Promise<ResolvedWebsiteContacts> {
  const fetcher = websiteContactsApi.get;
  if (cached?.fetcher === fetcher) {
    return Promise.resolve(cached.value);
  }
  if (inFlight?.fetcher !== fetcher) {
    const promise = fetcher()
      .then((res) => {
        const resolved = buildResolved(res);
        cached = { fetcher, value: resolved };
        return resolved;
      })
      .finally(() => {
        if (inFlight?.promise === promise) inFlight = null;
      });
    inFlight = { fetcher, promise };
  }
  return inFlight.promise;
}

/**
 * Loads the live website contact channels configured by Super Admin, starting immediately with
 * safe defaults so marketing pages never flash blank or fail offline.
 */
export function useWebsiteContacts(): ResolvedWebsiteContacts {
  const fetcher = websiteContactsApi.get;
  const [contacts, setContacts] = useState<ResolvedWebsiteContacts>(() =>
    cached?.fetcher === fetcher ? cached.value : DEFAULT_WEBSITE_CONTACTS,
  );

  useEffect(() => {
    let live = true;
    loadWebsiteContacts()
      .then((res) => {
        if (live) setContacts(res);
      })
      .catch(() => {
        /* keep fallback defaults silently on marketing pages */
      });
    return () => {
      live = false;
    };
  }, []);

  return contacts;
}
