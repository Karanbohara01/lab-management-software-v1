/**
 * Bespoke Flaticon-inspired multi-tone flat SVG icons for the Billing Counter workstation.
 * Matches the app's cohesive Clinical Navy (#0F4C81 / #38BDF8), Mint (#10B981),
 * Coral/Rose (#F43F5E), and Amber (#F59E0B) visual language.
 */
export interface BillingFlatIconProps {
  className?: string;
}

export function FlatCounterCollectionIcon({ className = 'h-7 w-7' }: BillingFlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 6h22a2 2 0 012 2v33l-3.6-2.5-3.6 2.5-3.6-2.5-3.6 2.5-3.6-2.5-3.6 2.5L8 41V8a2 2 0 012-2z"
        fill="#EFF6FF"
        stroke="#0F4C81"
        strokeWidth="2"
      />
      <rect x="13" y="12" width="12" height="3" rx="1.5" fill="#0F4C81" />
      <rect x="13" y="18.5" width="16" height="2.4" rx="1.2" fill="#94A3B8" />
      <rect x="13" y="23.5" width="12" height="2.4" rx="1.2" fill="#94A3B8" />
      <circle cx="34" cy="31" r="9" fill="#10B981" />
      <path
        d="M30.5 31.2l2.3 2.3 4.7-4.8"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FlatCashNoteIcon({ className = 'h-7 w-7' }: BillingFlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="15" width="34" height="22" rx="4" fill="#D1FAE5" stroke="#059669" strokeWidth="2" />
      <rect x="5" y="11" width="34" height="22" rx="4" fill="#10B981" />
      <rect x="9" y="15" width="26" height="14" rx="2" fill="#ECFDF5" />
      <circle cx="22" cy="22" r="5" fill="#10B981" />
      <path
        d="M20.2 19.8h3.6M20.2 21.8h3.2M20.8 19.8c1.6 0 2.3.8 2.3 1.7s-.8 1.5-2.3 1.5l2.4 2.1"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="36" cy="34" r="6.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.8" />
      <path d="M36 31.2v5.6M33.8 34h4.4" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlatQrTerminalIcon({ className = 'h-7 w-7' }: BillingFlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="8" width="24" height="32" rx="4.5" fill="#0F4C81" />
      <rect x="10.5" y="12.5" width="17" height="21" rx="2" fill="#E0F2FE" />
      <rect x="13" y="15" width="5" height="5" rx="1" fill="#0F4C81" />
      <rect x="20" y="15" width="5" height="5" rx="1" fill="#0F4C81" />
      <rect x="13" y="22" width="5" height="5" rx="1" fill="#0F4C81" />
      <rect x="20" y="22" width="2.2" height="2.2" rx="0.5" fill="#0EA5E9" />
      <rect x="22.8" y="24.8" width="2.2" height="2.2" rx="0.5" fill="#0F4C81" />
      <circle cx="19" cy="36.6" r="1.4" fill="#7DD3FC" />
      <rect x="23" y="25" width="18" height="12" rx="3" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.8" />
      <rect x="23" y="28.5" width="18" height="2.6" fill="#0F4C81" />
      <rect x="26" y="33" width="6" height="1.8" rx="0.9" fill="#FFFFFF" />
    </svg>
  );
}

export function FlatPendingQueueIcon({ className = 'h-7 w-7' }: BillingFlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="9" width="27" height="32" rx="4.5" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="2" />
      <rect x="15" y="5.5" width="13" height="6.5" rx="3" fill="#0F4C81" />
      <rect x="13" y="17" width="15" height="2.6" rx="1.3" fill="#0F4C81" />
      <rect x="13" y="23" width="17" height="2.4" rx="1.2" fill="#94A3B8" />
      <rect x="13" y="29" width="12" height="2.4" rx="1.2" fill="#94A3B8" />
      <circle cx="34.5" cy="31.5" r="8.5" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M34.5 27.5v4.5l3 1.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatPosTerminalIcon({ className = 'h-5 w-5' }: BillingFlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="14" y="5" width="20" height="13" rx="2" fill="#EFF6FF" stroke="#0F4C81" strokeWidth="2" />
      <rect x="18" y="9" width="12" height="2" rx="1" fill="#0F4C81" />
      <rect x="18" y="13" width="8" height="2" rx="1" fill="#94A3B8" />
      <path d="M9 21a4 4 0 014-4h22a4 4 0 014 4v18a4 4 0 01-4 4H13a4 4 0 01-4-4V21z" fill="#0F4C81" />
      <rect x="14" y="21" width="20" height="7" rx="2" fill="#38BDF8" />
      <circle cx="16.5" cy="33" r="2" fill="#E2E8F0" />
      <circle cx="24" cy="33" r="2" fill="#E2E8F0" />
      <circle cx="31.5" cy="33" r="2" fill="#10B981" />
      <rect x="14.5" y="37.5" width="19" height="2.4" rx="1.2" fill="#F43F5E" />
    </svg>
  );
}

export function FlatShiftDrawerIcon({ className = 'h-5 w-5' }: BillingFlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="13" width="36" height="26" rx="4.5" fill="#0F4C81" />
      <rect x="10" y="17" width="28" height="18" rx="2.5" fill="#E0F2FE" />
      <rect x="19" y="24" width="10" height="4" rx="2" fill="#F43F5E" />
      <circle cx="35" cy="14" r="8" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M35 10.5v3.8l2.5 1.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
