/**
 * Curated Flaticon-inspired multi-tone flat color icons for the Outpatient Department (OPD).
 * Palette anchored in Rose/Coral (#F43F5E / #FB7185 / #FDA4AF / #FFE4E6) paired with
 * Clinical Navy (#0F4C81 / #38BDF8), Mint (#10B981 / #6EE7B7), and Amber (#F59E0B / #FDE68A).
 */
export interface FlatIconProps {
  className?: string;
}

export function FlatStethoscopeIcon({ className = 'h-6 w-6' }: FlatIconProps) {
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

export function FlatReceptionDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="13" r="6" fill="#FDE68A" />
      <path d="M18 12c0-3.5 2.7-6 6-6s6 2.5 6 6" fill="#0F4C81" />
      <path d="M14 27c0-5 4.5-8 10-8s10 3 10 8H14z" fill="#FB7185" />
      <rect x="6" y="27" width="36" height="14" rx="3.5" fill="#0F4C81" />
      <rect x="6" y="27" width="36" height="4.5" rx="2" fill="#F43F5E" />
      <rect x="17" y="34" width="14" height="3.2" rx="1.6" fill="#BAE6FD" />
      <circle cx="36" cy="13" r="5" fill="#10B981" />
      <path d="M36 10.5v5M33.5 13h5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlatTokenTicketIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="11" width="38" height="26" rx="5" fill="#F43F5E" />
      <rect x="5" y="11" width="19" height="26" rx="5" fill="#FB7185" />
      <circle cx="5" cy="24" r="4.2" fill="#FFF1F2" />
      <circle cx="43" cy="24" r="4.2" fill="#FFF1F2" />
      <path d="M27 14v20" stroke="#FFE4E6" strokeWidth="1.8" strokeDasharray="3 3" />
      <rect x="11" y="17" width="12" height="5" rx="2" fill="#FFE4E6" />
      <rect x="11" y="25" width="13" height="4.5" rx="2" fill="#FFFFFF" />
      <circle cx="35" cy="24" r="5.5" fill="#0F4C81" />
      <path d="M32.8 24l1.6 1.6 3-3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatTriageVitalsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path
        d="M24 41S7 31 7 18.5C7 12.5 11.8 8 17.6 8c3.3 0 5.7 1.6 6.4 3.8C24.7 9.6 27.1 8 30.4 8 36.2 8 41 12.5 41 18.5 41 31 24 41 24 41z"
        fill="#F43F5E"
      />
      <path
        d="M24 41S7 31 7 18.5C7 12.5 11.8 8 17.6 8c3.3 0 5.7 1.6 6.4 3.8V41z"
        fill="#FB7185"
      />
      <path
        d="M11 23.5h6.5l3-6.5 4.2 13 3-6.5H37"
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
      <path d="M9 41c0-8 6.7-13.5 15-13.5S39 33 39 41H9z" fill="#E0F2FE" />
      <path d="M19.5 27.5L24 37l4.5-9.5" fill="#F43F5E" />
      <circle cx="34" cy="34" r="5" fill="#10B981" />
      <path d="M32 34h4M34 32v4" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlatRxPadIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="8" width="30" height="35" rx="4.5" fill="#0F4C81" />
      <rect x="13" y="13" width="22" height="26" rx="2.5" fill="#FFFFFF" />
      <rect x="18" y="4.5" width="12" height="6.5" rx="3" fill="#F43F5E" />
      <path
        d="M17 24.5v-7h3.8a2.3 2.3 0 010 4.6H17m2.8 0l3.7 4.4M25.5 21.5l4.2 4.5m0-4.5l-4.2 4.5"
        stroke="#F43F5E"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="16" y="30.5" width="16" height="2.4" rx="1.2" fill="#94A3B8" />
      <rect x="16" y="34.5" width="11" height="2.4" rx="1.2" fill="#CBD5E1" />
    </svg>
  );
}

export function FlatLabTubeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="17" y="7" width="14" height="5.5" rx="2.2" fill="#0F4C81" />
      <path d="M19 12.5h10v22a5 5 0 01-10 0v-22z" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M20.5 23h7v11.5a3.5 3.5 0 01-7 0V23z" fill="#F43F5E" />
      <circle cx="24" cy="29" r="1.8" fill="#FFE4E6" />
      <circle cx="35" cy="18" r="5" fill="#FB7185" />
      <path d="M35 15.5v5M32.5 18h5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlatScanImagingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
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

export function FlatBedAdmitIcon({ className = 'h-5 w-5' }: FlatIconProps) {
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

export function FlatQueueTvIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="8" width="38" height="26" rx="4.5" fill="#0F4C81" />
      <rect x="9" y="12" width="30" height="18" rx="2.5" fill="#F8FAFC" />
      <rect x="12" y="15" width="11" height="12" rx="2.5" fill="#F43F5E" />
      <rect x="14.5" y="19.5" width="6" height="3" rx="1" fill="#FFFFFF" />
      <rect x="25.5" y="15.5" width="10.5" height="4.5" rx="1.5" fill="#10B981" />
      <rect x="25.5" y="22.5" width="10.5" height="4" rx="1.5" fill="#CBD5E1" />
      <path d="M17 39h14M24 34v5" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatCheckInIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#10B981" />
      <circle cx="24" cy="24" r="14" fill="#34D399" fillOpacity="0.4" />
      <path d="M15.5 24.5l5.5 5.5L33 18" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatHeartPulseIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="6.5" fill="#FFE4E6" />
      <rect x="6" y="10" width="36" height="6" rx="3" fill="#FDA4AF" />
      <path d="M10 26h7l3.5-8 5 14 4-8 3 2H38" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatFollowUpIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="10" width="32" height="30" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <path d="M8 15a5 5 0 015-5h22a5 5 0 015 5v4.5H8V15z" fill="#F43F5E" />
      <circle cx="24" cy="29.5" r="6.5" fill="#0F4C81" />
      <path d="M24 26v4l2.8 1.6" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatFeeCoinIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#F59E0B" />
      <circle cx="24" cy="24" r="13.5" fill="#FDE68A" />
      <path d="M19 18h10M19 23h9M20 18c3.5 0 5 1.6 5 4s-1.5 3.6-5 3.6l6 6.4" stroke="#B45309" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatClipboardNoteIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="9" width="28" height="33" rx="4.5" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="17.5" y="5" width="13" height="7" rx="3" fill="#F43F5E" />
      <rect x="16" y="18" width="16" height="3" rx="1.5" fill="#0F4C81" />
      <rect x="16" y="25" width="16" height="3" rx="1.5" fill="#FB7185" />
      <rect x="16" y="32" width="11" height="3" rx="1.5" fill="#10B981" />
    </svg>
  );
}

// --- New Clinical Vitals & Workflow Direction Icons ---

export function FlatBloodPressureIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="15" width="18" height="23" rx="4" fill="#0F4C81" />
      <rect x="10" y="19" width="12" height="6" rx="2" fill="#38BDF8" />
      <path d="M25 27h6c2.5 0 4-1.5 4-4v-3" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="35" cy="16" r="8" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="2.5" />
      <path d="M35 16l3.5-3.5" stroke="#0F4C81" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="35" cy="16" r="1.8" fill="#F43F5E" />
      <ellipse cx="34" cy="36" rx="5.5" ry="4" fill="#FB7185" />
    </svg>
  );
}

export function FlatThermometerIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="18" y="6" width="12" height="28" rx="6" fill="#E0F2FE" stroke="#0F4C81" strokeWidth="2.2" />
      <circle cx="24" cy="35" r="8" fill="#F43F5E" />
      <rect x="22" y="15" width="4" height="19" rx="2" fill="#F43F5E" />
      <circle cx="24" cy="35" r="3" fill="#FDA4AF" />
      <path d="M33 13h4M33 19h3M33 25h4" stroke="#0F4C81" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatSpO2OximeterIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="10" y="9" width="28" height="24" rx="6" fill="#0F4C81" />
      <rect x="14" y="13" width="20" height="13" rx="3" fill="#1E293B" />
      <circle cx="20" cy="19.5" r="3.5" stroke="#38BDF8" strokeWidth="2.2" />
      <path d="M26 22l2-4.5 2.5 3.5 1.5-2" stroke="#FB7185" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 33h24v5a3 3 0 01-3 3H15a3 3 0 01-3-3v-5z" fill="#F43F5E" />
    </svg>
  );
}

export function FlatLungsRespIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 8v12M24 20l-6 5M24 20l6 5" stroke="#0F4C81" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 18c-5 0-12 5-12 15 0 4 3 7 7 7h5V18z" fill="#FB7185" />
      <path d="M28 18c5 0 12 5 12 15 0 4-3 7-7 7h-5V18z" fill="#F43F5E" />
      <circle cx="15" cy="31" r="2.2" fill="#FFE4E6" />
      <circle cx="33" cy="31" r="2.2" fill="#FFE4E6" />
    </svg>
  );
}

export function FlatBodyScaleIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="32" height="32" rx="7" fill="#0F4C81" />
      <rect x="13" y="13" width="22" height="10" rx="4" fill="#FFFFFF" />
      <path d="M24 21l4-5" stroke="#F43F5E" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="21" r="1.8" fill="#F43F5E" />
      <rect x="13" y="28" width="9" height="7" rx="2" fill="#38BDF8" fillOpacity="0.4" />
      <rect x="26" y="28" width="9" height="7" rx="2" fill="#FB7185" />
    </svg>
  );
}

export function FlatBloodDropSugarIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 6C24 6 11 20.5 11 29.5a13 13 0 0026 0C37 20.5 24 6 24 6z" fill="#F43F5E" />
      <path d="M24 6C24 6 11 20.5 11 29.5A13 13 0 0024 42.5V6z" fill="#FB7185" />
      <circle cx="29" cy="30" r="6.5" fill="#FFFFFF" />
      <path d="M29 27v6M26 30h6" stroke="#0F4C81" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatAllergyShieldIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 6l15 6v12c0 9.5-6.4 16.5-15 19-8.6-2.5-15-9.5-15-19V12l15-6z" fill="#F43F5E" />
      <path d="M24 6v37c-8.6-2.5-15-9.5-15-19V12l15-6z" fill="#FB7185" />
      <path d="M24 16v10" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="24" cy="31.5" r="2" fill="#FFFFFF" />
    </svg>
  );
}

export function FlatPainGaugeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#FFE4E6" />
      <path d="M12 28a12 12 0 0124 0" stroke="#0F4C81" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 16a12 12 0 0112 12" stroke="#F43F5E" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 28l7-7" stroke="#F43F5E" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="24" cy="28" r="3" fill="#0F4C81" />
    </svg>
  );
}

export function FlatEmergencySirenIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M14 29c0-6.5 4.5-12 10-12s10 5.5 10 12v4H14v-4z" fill="#F43F5E" />
      <path d="M14 29c0-6.5 4.5-12 10-12v16H14v-4z" fill="#FB7185" />
      <rect x="10" y="33" width="28" height="7" rx="3" fill="#0F4C81" />
      <path d="M24 6v5M11 11l3.5 3.5M37 11l-3.5 3.5M6 23h4M38 23h4" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function FlatPrinterReceiptIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="14" y="7" width="20" height="11" rx="2" fill="#FFE4E6" stroke="#FB7185" strokeWidth="1.8" />
      <rect x="7" y="16" width="34" height="17" rx="4.5" fill="#0F4C81" />
      <circle cx="34" cy="22" r="2" fill="#10B981" />
      <rect x="14" y="27" width="20" height="14" rx="2" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.8" />
      <path d="M18 32h12M18 36h8" stroke="#F43F5E" strokeWidth="2" strokeLinecap="round" />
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
