/**
 * Bespoke Flaticon-inspired multi-tone flat color SVG icons for the Hospital Outpatient (OPD) Suite.
 * Styled with rose/coral accents (#F43F5E / #FB7185) + clinical navy (#0F4C81), mint (#10B981) and amber (#F59E0B).
 */
export interface FlatIconProps {
  className?: string;
}

export function FlatStethoscopeIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FFF1F2" />
      <path d="M15 10v10a9 9 0 0018 0V10" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="15" cy="10" r="2.6" fill="#F43F5E" />
      <circle cx="33" cy="10" r="2.6" fill="#F43F5E" />
      <path d="M24 29v5a6 6 0 0012 0v-2" stroke="#0F4C81" strokeWidth="3" strokeLinecap="round" />
      <circle cx="36" cy="29" r="5" fill="#FB7185" />
      <circle cx="36" cy="29" r="2.2" fill="#FFF1F2" />
    </svg>
  );
}

export function FlatTokenTicketIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="12" width="36" height="24" rx="5" fill="#F43F5E" />
      <circle cx="6" cy="24" r="4" fill="#FFF1F2" />
      <circle cx="42" cy="24" r="4" fill="#FFF1F2" />
      <rect x="13" y="17" width="12" height="5" rx="2" fill="#FFE4E6" />
      <rect x="13" y="25" width="22" height="4" rx="2" fill="#FFFFFF" />
      <circle cx="33" cy="19.5" r="3" fill="#FBBF24" />
    </svg>
  );
}

export function FlatTriageVitalsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path
        d="M24 41S8 31 8 18.5C8 12.7 12.5 8 18.2 8c3.2 0 5.8 1.6 5.8 3.8 0-2.2 2.6-3.8 5.8-3.8C35.5 8 40 12.7 40 18.5 40 31 24 41 24 41z"
        fill="#FB7185"
      />
      <path
        d="M12 24h6l3-6 4 12 3-6h8"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FlatDoctorDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="15" r="8" fill="#FDE68A" />
      <path d="M16 14c0-5 3.6-8 8-8s8 3 8 8" fill="#0F4C81" />
      <path d="M10 40c0-7.7 6.3-13 14-13s14 5.3 14 13H10z" fill="#E0F2FE" />
      <path d="M20 27l4 9 4-9" fill="#F43F5E" />
      <rect x="29" y="33" width="6" height="2.2" rx="1" fill="#0F4C81" />
    </svg>
  );
}

export function FlatRxPadIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="8" width="28" height="34" rx="4" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="17" y="5" width="14" height="6" rx="3" fill="#0F4C81" />
      <path d="M16 18h5c2 0 3.5 1.2 3.5 3s-1.5 3-3.5 3h-5v-6zm0 6l7 8m-1-7l5 7" stroke="#F43F5E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="16" y="35" width="16" height="2.6" rx="1.3" fill="#94A3B8" />
    </svg>
  );
}

export function FlatLabTubeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="18" y="8" width="12" height="5" rx="2" fill="#0F4C81" />
      <path d="M20 13h8v20a4 4 0 01-8 0V13z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2" />
      <path d="M21 24h6v9a3 3 0 01-6 0v-9z" fill="#F43F5E" />
      <circle cx="24" cy="28" r="1.5" fill="#FFE4E6" />
    </svg>
  );
}

export function FlatScanImagingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="32" height="32" rx="6" fill="#0F4C81" />
      <circle cx="24" cy="24" r="9" fill="#38BDF8" fillOpacity="0.3" stroke="#7DD3FC" strokeWidth="2.2" />
      <path d="M19 24h10M24 19v10" stroke="#F43F5E" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function FlatBedAdmitIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="24" width="36" height="10" rx="3" fill="#0F4C81" />
      <path d="M8 16v22M40 20v18" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="11" y="19" width="10" height="5" rx="2.5" fill="#FDA4AF" />
      <rect x="22" y="18" width="16" height="6" rx="2.5" fill="#10B981" />
    </svg>
  );
}

export function FlatQueueTvIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="9" width="36" height="24" rx="4" fill="#0F4C81" />
      <rect x="10" y="13" width="28" height="16" rx="2" fill="#E0F2FE" />
      <rect x="13" y="16" width="10" height="10" rx="2" fill="#F43F5E" />
      <rect x="26" y="16" width="9" height="4" rx="1.5" fill="#10B981" />
      <rect x="26" y="22" width="9" height="4" rx="1.5" fill="#94A3B8" />
      <path d="M18 38h12M24 33v5" stroke="#0F4C81" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function FlatCheckInIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#10B981" />
      <path d="M16 24.5l5.5 5.5L33 18.5" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatHeartPulseIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="6" fill="#FFE4E6" />
      <path d="M10 25h7l3.5-8 5 14 4-8 3 2H38" stroke="#F43F5E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatFollowUpIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="10" width="32" height="30" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <path d="M8 15a5 5 0 015-5h22a5 5 0 015 5v4H8v-4z" fill="#F43F5E" />
      <circle cx="24" cy="29" r="6" fill="#0F4C81" />
      <path d="M24 26v3.5l2.5 1.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatFeeCoinIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#F59E0B" />
      <circle cx="24" cy="24" r="13" fill="#FDE68A" />
      <path d="M19 18h10M19 23h9M20 18c3.5 0 5 1.6 5 4s-1.5 3.6-5 3.6l6 6.4" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatClipboardNoteIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="9" width="28" height="33" rx="4" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="18" y="5" width="12" height="7" rx="3" fill="#F43F5E" />
      <rect x="16" y="18" width="16" height="3" rx="1.5" fill="#0F4C81" />
      <rect x="16" y="25" width="16" height="3" rx="1.5" fill="#64748B" />
      <rect x="16" y="32" width="11" height="3" rx="1.5" fill="#10B981" />
    </svg>
  );
}
