/**
 * Flaticon-inspired multi-tone flat color SVG icons for Pathology & Clinical Laboratory.
 * Cohesive Rose/Coral (#F43F5E / #FB7185 / #FDA4AF / #FFE4E6) paired with
 * Clinical Navy (#0F4C81 / #38BDF8), Mint (#10B981), and Amber (#F59E0B).
 */
export interface FlatIconProps {
  className?: string;
}

export function FlatMicroscopeIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FFE4E6" />
      <path d="M12 39h24" stroke="#0F4C81" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M17 33h14" stroke="#FB7185" strokeWidth="3" strokeLinecap="round" />
      <path d="M27 12a10 10 0 015 18.5" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
      <g transform="rotate(-24 23 19)">
        <rect x="19" y="8" width="8" height="17" rx="2.5" fill="#F43F5E" />
        <rect x="20.5" y="6" width="5" height="3" rx="1" fill="#0F4C81" />
        <rect x="20.5" y="25" width="5" height="4" rx="1" fill="#FDA4AF" />
      </g>
      <circle cx="32" cy="24" r="3" fill="#10B981" />
    </svg>
  );
}

export function FlatLabOrderIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="8" width="30" height="34" rx="4.5" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="17" y="4.5" width="14" height="6.5" rx="3" fill="#F43F5E" />
      <rect x="14" y="17" width="14" height="3" rx="1.5" fill="#0F4C81" />
      <rect x="14" y="24" width="18" height="2.8" rx="1.4" fill="#FB7185" />
      <rect x="14" y="30" width="12" height="2.8" rx="1.4" fill="#94A3B8" />
      <circle cx="35" cy="34" r="7" fill="#10B981" />
      <path d="M35 30.5v7M31.5 34h7" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatSampleTubeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="17" y="6" width="14" height="6" rx="2.2" fill="#F43F5E" />
      <path d="M19 12h10v22.5a5 5 0 01-10 0V12z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M20.5 22h7v12.5a3.5 3.5 0 01-7 0V22z" fill="#FB7185" />
      <circle cx="24" cy="28" r="1.7" fill="#FFE4E6" />
      <path d="M25 16h3M25 20h3" stroke="#0F4C81" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function FlatBarcodeScanIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="11" width="34" height="26" rx="4" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <path d="M13 17v14M17 17v14M20 17v14M25 17v14M28 17v14M32 17v14M35 17v14" stroke="#0F4C81" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 24h32" stroke="#F43F5E" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function FlatLabReceiveIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="25" width="34" height="15" rx="4" fill="#0F4C81" />
      <rect x="13" y="31" width="22" height="3.5" rx="1.75" fill="#38BDF8" />
      <circle cx="24" cy="15" r="9" fill="#FFE4E6" />
      <path d="M24 10v10M19.5 16.5L24 21l4.5-4.5" stroke="#F43F5E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatResultEntryIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="7" width="28" height="34" rx="4" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="13" y="13" width="18" height="4" rx="2" fill="#0F4C81" />
      <rect x="13" y="21" width="12" height="3" rx="1.5" fill="#FB7185" />
      <rect x="13" y="28" width="16" height="3" rx="1.5" fill="#94A3B8" />
      <g transform="rotate(-35 33 30)">
        <rect x="30" y="19" width="6" height="18" rx="2" fill="#F43F5E" />
        <path d="M30 37l3 4 3-4h-6z" fill="#0F4C81" />
      </g>
    </svg>
  );
}

export function FlatVerifyCheckIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 6l15 6v12c0 9.5-6.4 16.5-15 19-8.6-2.5-15-9.5-15-19V12l15-6z" fill="#0F4C81" />
      <path d="M24 6v37c-8.6-2.5-15-9.5-15-19V12l15-6z" fill="#1D4ED8" />
      <circle cx="24" cy="24" r="8" fill="#F43F5E" />
      <path d="M20.2 24.2l2.6 2.6 5.2-5.2" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatApproveStampIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#10B981" />
      <circle cx="24" cy="24" r="13.5" fill="#34D399" fillOpacity="0.4" />
      <path d="M16 24.5l5.5 5.5L33 18.5" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatLabReportIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="6" width="30" height="36" rx="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="9" y="6" width="30" height="10" rx="4" fill="#0F4C81" />
      <rect x="14" y="21" width="20" height="3" rx="1.5" fill="#F43F5E" />
      <rect x="14" y="27" width="14" height="2.6" rx="1.3" fill="#94A3B8" />
      <rect x="14" y="33" width="17" height="2.6" rx="1.3" fill="#CBD5E1" />
      <circle cx="34" cy="35" r="7" fill="#FB7185" />
      <path d="M31.5 35l1.8 1.8 3.6-3.6" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatDeliverReportIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="12" width="36" height="24" rx="5" fill="#FFE4E6" stroke="#FB7185" strokeWidth="2" />
      <path d="M8 14l16 12 16-12" stroke="#F43F5E" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="14" r="6" fill="#10B981" />
      <path d="M33.8 14l1.6 1.6 3-3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatQcChartIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="8" width="36" height="32" rx="5" fill="#0F4C81" />
      <path d="M11 24h26" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 3" />
      <path d="M11 29l7-9 6 6 7-11 6 5" stroke="#FB7185" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18" cy="20" r="2.6" fill="#FFFFFF" />
      <circle cx="24" cy="26" r="2.6" fill="#FDE68A" />
      <circle cx="31" cy="15" r="2.6" fill="#10B981" />
    </svg>
  );
}

export function FlatCriticalAlertIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 7L42 38H6L24 7z" fill="#F43F5E" />
      <path d="M24 7L6 38h18V7z" fill="#FB7185" />
      <path d="M24 19v9" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="24" cy="33" r="2" fill="#FFFFFF" />
    </svg>
  );
}

export function FlatCulturePetriIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="2.4" />
      <circle cx="24" cy="24" r="13" fill="#FDA4AF" fillOpacity="0.45" />
      <circle cx="19" cy="20" r="2.5" fill="#F43F5E" />
      <circle cx="28" cy="22" r="3" fill="#0F4C81" />
      <circle cx="22" cy="29" r="2.2" fill="#10B981" />
      <circle cx="29" cy="30" r="1.6" fill="#F43F5E" />
    </svg>
  );
}

export function FlatUrineCupIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="13" y="8" width="22" height="6" rx="2" fill="#F43F5E" />
      <path d="M15 14h18l-2.5 25a3 3 0 01-3 2.5h-7a3 3 0 01-3-2.5L15 14z" fill="#FEF3C7" stroke="#0F4C81" strokeWidth="2" />
      <path d="M16.5 24h15l-1.5 14a2 2 0 01-2 1.8h-8a2 2 0 01-2-1.8L16.5 24z" fill="#F59E0B" fillOpacity="0.7" />
    </svg>
  );
}

export function FlatRejectSampleIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#F43F5E" />
      <path d="M17 17l14 14M31 17L17 31" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function FlatStatUrgentIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#FFE4E6" />
      <path d="M26 9L14 26h10l-2 13 12-17H24l2-13z" fill="#F43F5E" />
    </svg>
  );
}

export function FlatTurnaroundClockIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#0F4C81" />
      <circle cx="24" cy="24" r="13.5" fill="#FFFFFF" />
      <path d="M24 15v9l6 3.5" stroke="#F43F5E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatFlowArrowIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#FFE4E6" />
      <path d="M15 24h16M25 17l7 7-7 7" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatCatalogFlaskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="19" y="6" width="10" height="4" rx="1.5" fill="#0F4C81" />
      <path d="M20 10h8v8l9.5 17a4 4 0 01-3.5 6H14a4 4 0 01-3.5-6L20 18v-8z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M15 28h18l3 6.5a2.5 2.5 0 01-2.2 3.5H14.2a2.5 2.5 0 01-2.2-3.5L15 28z" fill="#F43F5E" />
      <circle cx="22" cy="33" r="1.8" fill="#FFE4E6" />
      <circle cx="27" cy="31" r="1.4" fill="#FFE4E6" />
    </svg>
  );
}

export function FlatReflexBoltIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="10" width="34" height="28" rx="6" fill="#0F4C81" />
      <path d="M26 14L17 26h7l-2 9 9-12h-7l2-9z" fill="#FB7185" />
    </svg>
  );
}
