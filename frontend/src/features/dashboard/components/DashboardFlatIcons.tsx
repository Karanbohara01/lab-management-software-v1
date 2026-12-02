/**
 * Flaticon-inspired multi-tone flat icons for the Dashboard.
 * Rose/Coral (#F43F5E / #FB7185 / #FFE4E6) + Clinical Navy (#0F4C81 / #38BDF8) + Mint (#10B981) + Amber (#F59E0B).
 */
export interface FlatIconProps {
  className?: string;
}

export function FlatDashPatientsIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FFE4E6" />
      <circle cx="24" cy="17" r="7" fill="#FDE68A" />
      <path d="M17 15c0-4 3-7 7-7s7 3 7 7" fill="#0F4C81" />
      <path d="M10 40c0-8 6.3-13 14-13s14 5 14 13H10z" fill="#F43F5E" />
      <path d="M24 29v8M20 33h8" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDashOrdersIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="7" width="30" height="35" rx="4.5" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="17" y="4" width="14" height="7" rx="3" fill="#F43F5E" />
      <path d="M15 20l3 3 6-6M15 31l3 3 6-6" stroke="#10B981" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="27" y="20" width="8" height="2.6" rx="1.3" fill="#0F4C81" />
      <rect x="27" y="31" width="8" height="2.6" rx="1.3" fill="#94A3B8" />
    </svg>
  );
}

export function FlatDashSamplesIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="6" width="9" height="5" rx="2" fill="#0F4C81" />
      <path d="M11 11h7v20a3.5 3.5 0 01-7 0V11z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2" />
      <path d="M12 21h5v10a2.5 2.5 0 01-5 0V21z" fill="#F43F5E" />
      <rect x="27" y="6" width="9" height="5" rx="2" fill="#F43F5E" />
      <path d="M28 11h7v20a3.5 3.5 0 01-7 0V11z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2" />
      <path d="M29 24h5v7a2.5 2.5 0 01-5 0v-7z" fill="#FB7185" />
      <path d="M8 41h32" stroke="#0F4C81" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDashReportsIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="6" width="30" height="36" rx="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="9" y="6" width="30" height="10" rx="4" fill="#0F4C81" />
      <rect x="14" y="21" width="20" height="3" rx="1.5" fill="#F43F5E" />
      <rect x="14" y="27" width="14" height="2.6" rx="1.3" fill="#94A3B8" />
      <circle cx="34" cy="35" r="7" fill="#10B981" />
      <path d="M31 35l2.2 2.2 4-4" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatDashRevenueIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="12" width="38" height="26" rx="5" fill="#0F4C81" />
      <rect x="5" y="12" width="38" height="8" rx="4" fill="#F43F5E" />
      <circle cx="24" cy="29" r="7" fill="#FDE68A" />
      <path d="M21.5 26h5M21.5 29h4.5M22.5 26c2.5 0 3.5 1.2 3.5 2.6S25 31 22.5 31l3.5 3" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11" cy="31" r="2" fill="#38BDF8" />
    </svg>
  );
}

export function FlatDashIpdBedIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="18" width="4" height="20" rx="2" fill="#0F4C81" />
      <rect x="38" y="23" width="4" height="15" rx="2" fill="#0F4C81" />
      <rect x="6" y="28" width="36" height="5" rx="2" fill="#38BDF8" />
      <rect x="11" y="21" width="9" height="6" rx="3" fill="#FDA4AF" />
      <path d="M20 22h16a4 4 0 014 4v2H20v-6z" fill="#F43F5E" />
      <circle cx="29" cy="13" r="6" fill="#FFE4E6" />
      <path d="M29 10v6M26 13h6" stroke="#F43F5E" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDashRadiologyIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="34" height="34" rx="7" fill="#0F4C81" />
      <rect x="11" y="11" width="26" height="26" rx="4" fill="#1E3A8A" />
      <circle cx="24" cy="24" r="9" fill="#38BDF8" fillOpacity="0.28" stroke="#7DD3FC" strokeWidth="2.2" />
      <path d="M19 24h10M24 19v10" stroke="#F43F5E" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="35" cy="13" r="3.5" fill="#10B981" />
    </svg>
  );
}

export function FlatDashPharmacyIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <g transform="rotate(-40 24 24)">
        <path d="M14 14a10 10 0 0120 0v10H14V14z" fill="#F43F5E" />
        <path d="M14 24h20v10a10 10 0 01-20 0V24z" fill="#0F4C81" />
        <rect x="17" y="12" width="3.5" height="9" rx="1.75" fill="#FDA4AF" />
        <rect x="17" y="26" width="3.5" height="8" rx="1.75" fill="#38BDF8" />
      </g>
    </svg>
  );
}

export function FlatDashDuesIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M11 6h26a2 2 0 012 2v34l-4.5-3-4.5 3-4.5-3-4.5 3-4.5-3L9 42V8a2 2 0 012-2z" fill="#F1F5F9" />
      <rect x="14" y="12" width="14" height="3" rx="1.5" fill="#0F4C81" />
      <rect x="14" y="19" width="19" height="2.2" rx="1" fill="#94A3B8" />
      <rect x="14" y="24" width="14" height="2.2" rx="1" fill="#94A3B8" />
      <circle cx="34" cy="31" r="8" fill="#F43F5E" />
      <path d="M34 27v5M34 35v.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDashTrendIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="8" width="36" height="32" rx="5" fill="#0F4C81" />
      <rect x="11" y="27" width="5" height="9" rx="1.5" fill="#38BDF8" />
      <rect x="19" y="21" width="5" height="15" rx="1.5" fill="#FB7185" />
      <rect x="27" y="16" width="5" height="20" rx="1.5" fill="#F43F5E" />
      <path d="M11 20l9-6 7 3 9-7" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatDashWorkloadIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#0F4C81" />
      <path d="M24 24V6a18 18 0 0115.6 9L24 24z" fill="#F43F5E" />
      <path d="M24 24l15.6-9A18 18 0 0142 24H24z" fill="#FDE68A" />
      <path d="M24 24h18a18 18 0 01-8 15L24 24z" fill="#10B981" />
      <circle cx="24" cy="24" r="6" fill="#FFFFFF" />
    </svg>
  );
}

export function FlatDashNewOrderIcon({ className = 'h-4 w-4' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#FFFFFF" fillOpacity="0.22" />
      <path d="M24 12v24M12 24h24" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDashOpdIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FFE4E6" />
      <path d="M15 10v10a9 9 0 0018 0V10" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="15" cy="10" r="2.8" fill="#F43F5E" />
      <circle cx="33" cy="10" r="2.8" fill="#F43F5E" />
      <path d="M24 29v5a6 6 0 0012 0v-2" stroke="#0F4C81" strokeWidth="3" strokeLinecap="round" />
      <circle cx="36" cy="29" r="5.5" fill="#F43F5E" />
      <circle cx="36" cy="29" r="2.4" fill="#FFE4E6" />
    </svg>
  );
}

export function FlatDashLabIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="19" y="6" width="10" height="4" rx="1.5" fill="#0F4C81" />
      <path d="M20 10h8v8l9.5 17a4 4 0 01-3.5 6H14a4 4 0 01-3.5-6L20 18v-8z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M15 28h18l3 6.5a2.5 2.5 0 01-2.2 3.5H14.2a2.5 2.5 0 01-2.2-3.5L15 28z" fill="#F43F5E" />
      <circle cx="22" cy="33" r="1.8" fill="#FFE4E6" />
    </svg>
  );
}
