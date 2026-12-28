/**
 * Flaticon-inspired multi-tone flat color SVG icons for the Platform Command Center.
 * Rose/Coral (#F43F5E / #FB7185 / #FDA4AF / #FFE4E6) paired with Clinical Navy (#0F4C81 / #38BDF8),
 * Mint (#10B981), and Amber (#F59E0B).
 */
export interface FlatIconProps {
  className?: string;
}

export function FlatPlatformCrownIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FFE4E6" />
      <path d="M24 7l14 6v11c0 8.5-5.8 14.8-14 17-8.2-2.2-14-8.5-14-17V13l14-6z" fill="#0F4C81" />
      <path d="M16 27l2-10 6 5 6-5 2 10H16z" fill="#F43F5E" />
      <rect x="16" y="29" width="16" height="3.2" rx="1.6" fill="#FDE68A" />
      <circle cx="18" cy="15.5" r="2" fill="#FDA4AF" />
      <circle cx="24" cy="14" r="2.2" fill="#FDE68A" />
      <circle cx="30" cy="15.5" r="2" fill="#FDA4AF" />
    </svg>
  );
}

export function FlatPlatformClinicsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="13" width="22" height="29" rx="3" fill="#0F4C81" />
      <rect x="29" y="21" width="12" height="21" rx="2.5" fill="#FB7185" />
      <path d="M13 6h10a2 2 0 012 2v5H11V8a2 2 0 012-2z" fill="#F43F5E" />
      <rect x="12" y="18" width="4" height="4" rx="1" fill="#BAE6FD" />
      <rect x="20" y="18" width="4" height="4" rx="1" fill="#BAE6FD" />
      <rect x="12" y="25" width="4" height="4" rx="1" fill="#BAE6FD" />
      <rect x="20" y="25" width="4" height="4" rx="1" fill="#BAE6FD" />
      <rect x="15" y="34" width="6" height="8" rx="1.5" fill="#FDE68A" />
      <rect x="33" y="26" width="4" height="4" rx="1" fill="#FFE4E6" />
      <rect x="33" y="33" width="4" height="4" rx="1" fill="#FFE4E6" />
    </svg>
  );
}

export function FlatPlatformActiveIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#D1FAE5" />
      <circle cx="24" cy="24" r="15" fill="#10B981" />
      <path d="M17.5 24.5l4.2 4.2 8.8-8.8" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="37" cy="12" r="4.5" fill="#F43F5E" />
    </svg>
  );
}

export function FlatPlatformTrialIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="11" width="34" height="30" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <path d="M7 16a5 5 0 015-5h24a5 5 0 015 5v4H7v-4z" fill="#F43F5E" />
      <rect x="14" y="6" width="4" height="8" rx="2" fill="#0F4C81" />
      <rect x="30" y="6" width="4" height="8" rx="2" fill="#0F4C81" />
      <circle cx="24" cy="30" r="7" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="2" />
      <path d="M24 26.5V30l2.5 1.8" stroke="#0F4C81" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatPlatformAlertIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M21.4 8.2a3 3 0 015.2 0l15.4 26.8a3 3 0 01-2.6 4.5H8.6a3 3 0 01-2.6-4.5L21.4 8.2z" fill="#F43F5E" />
      <path d="M24 18v10" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="24" cy="33.5" r="2.2" fill="#FDE68A" />
    </svg>
  );
}

export function FlatPlatformMrrIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="12" width="36" height="26" rx="5" fill="#0F4C81" />
      <rect x="6" y="12" width="36" height="8" rx="4" fill="#F43F5E" />
      <circle cx="24" cy="29" r="7.5" fill="#FDE68A" />
      <path d="M21 26h6M21 29h5M22 26c2.5 0 3.5 1.2 3.5 2.5S24.5 31 22 31l3.8 3" stroke="#B45309" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="30" r="2.2" fill="#38BDF8" />
      <circle cx="36" cy="30" r="2.2" fill="#10B981" />
    </svg>
  );
}

export function FlatPlatformPlansIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="14" width="16" height="24" rx="3.5" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2" />
      <rect x="26" y="14" width="16" height="24" rx="3.5" fill="#FFE4E6" stroke="#FB7185" strokeWidth="2" />
      <rect x="16" y="8" width="16" height="32" rx="4" fill="#0F4C81" />
      <rect x="16" y="8" width="16" height="8" rx="3" fill="#F43F5E" />
      <circle cx="24" cy="24" r="4" fill="#FDE68A" />
      <rect x="20" y="32" width="8" height="2.6" rx="1.3" fill="#38BDF8" />
    </svg>
  );
}

export function FlatPlatformCatalogIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="7" width="30" height="34" rx="4.5" fill="#0F4C81" />
      <rect x="13" y="11" width="22" height="26" rx="2.5" fill="#F8FAFC" />
      <rect x="9" y="7" width="7" height="34" rx="3" fill="#F43F5E" />
      <path d="M23 16h6v5l4 8a2.5 2.5 0 01-2.2 3.7h-9.6A2.5 2.5 0 0119 29l4-8v-5z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="1.8" />
      <path d="M21 26h10l1.6 3.2a1.5 1.5 0 01-1.3 2.2h-9.4a1.5 1.5 0 01-1.3-2.2L21 26z" fill="#FB7185" />
    </svg>
  );
}

export function FlatPlatformBillingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M10 6h28a2 2 0 012 2v34l-4.6-3-4.7 3-4.7-3-4.7 3-4.7-3L8 42V8a2 2 0 012-2z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="14" y="12" width="16" height="3.2" rx="1.6" fill="#0F4C81" />
      <rect x="14" y="19" width="20" height="2.4" rx="1.2" fill="#94A3B8" />
      <rect x="14" y="24" width="13" height="2.4" rx="1.2" fill="#94A3B8" />
      <circle cx="33" cy="31" r="7.5" fill="#F43F5E" />
      <path d="M30 31.2l2.1 2.1 4.2-4.2" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatPlatformRolesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 6l15 6v12c0 9.5-6.4 16.5-15 19-8.6-2.5-15-9.5-15-19V12l15-6z" fill="#0F4C81" />
      <rect x="17" y="22" width="14" height="11" rx="2.5" fill="#F43F5E" />
      <path d="M20 22v-3a4 4 0 018 0v3" stroke="#FDA4AF" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="27.5" r="2" fill="#FDE68A" />
    </svg>
  );
}

export function FlatPlatformLeadershipIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#FFE4E6" />
      <circle cx="24" cy="17" r="6.5" fill="#FDE68A" />
      <path d="M17.5 16c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" fill="#0F4C81" />
      <path d="M11 39c0-7.5 5.8-12 13-12s13 4.5 13 12H11z" fill="#0F4C81" />
      <path d="M21 27l3 8 3-8h-6z" fill="#F43F5E" />
    </svg>
  );
}

export function FlatPlatformInquiriesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M8 12a5 5 0 015-5h22a5 5 0 015 5v16a5 5 0 01-5 5H19l-8 7v-7h2a5 5 0 01-5-5V12z" fill="#0F4C81" />
      <circle cx="18" cy="20" r="2.4" fill="#FDA4AF" />
      <circle cx="24" cy="20" r="2.4" fill="#F43F5E" />
      <circle cx="30" cy="20" r="2.4" fill="#38BDF8" />
      <circle cx="37" cy="11" r="5" fill="#F43F5E" />
      <circle cx="37" cy="11" r="2" fill="#FFE4E6" />
    </svg>
  );
}
