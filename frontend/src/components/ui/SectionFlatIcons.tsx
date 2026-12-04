/**
 * Flaticon-inspired multi-tone flat color SVG icons shared across Front Desk, Radiology,
 * IPD, Pharmacy sidebar, Finance, Communication, Operations & Support.
 * Cohesive Rose/Coral (#F43F5E / #FB7185 / #FDA4AF / #FFE4E6) paired with
 * Clinical Navy (#0F4C81 / #38BDF8), Mint (#10B981), and Amber (#F59E0B).
 */
export interface FlatIconProps {
  className?: string;
}

/* ==================== FRONT DESK ==================== */

export function FlatFrontDeskPatientsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FFE4E6" />
      <circle cx="24" cy="17" r="6.8" fill="#FDE68A" />
      <path d="M17 16c0-3.8 3.1-7 7-7s7 3.2 7 7" fill="#0F4C81" />
      <path d="M11 39c0-7.6 5.8-12.5 13-12.5S37 31.4 37 39H11z" fill="#F43F5E" />
      <path d="M24 29v7M20.5 32.5h7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function FlatFrontDeskDoctorsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#E0F2FE" />
      <circle cx="24" cy="16.5" r="6.5" fill="#FDE68A" />
      <path d="M17.5 15.5c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" fill="#0F4C81" />
      <path d="M11 39c0-7.5 5.8-12 13-12s13 4.5 13 12H11z" fill="#FFFFFF" stroke="#0F4C81" strokeWidth="2" />
      <path d="M19 27.5v5a5 5 0 0010 0v-5" stroke="#F43F5E" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="34.5" r="2.2" fill="#F43F5E" />
    </svg>
  );
}

export function FlatFrontDeskAppointmentsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="10" width="34" height="31" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <path d="M7 15a5 5 0 015-5h24a5 5 0 015 5v5H7v-5z" fill="#F43F5E" />
      <rect x="14" y="6" width="4" height="7" rx="2" fill="#0F4C81" />
      <rect x="30" y="6" width="4" height="7" rx="2" fill="#0F4C81" />
      <circle cx="24" cy="30" r="7.5" fill="#FFE4E6" />
      <path d="M24 26v4.5l3 1.8" stroke="#0F4C81" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatFrontDeskParametersIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="13" cy="24" r="6" fill="#F43F5E" />
      <circle cx="35" cy="12" r="5" fill="#0F4C81" />
      <circle cx="35" cy="24" r="5" fill="#10B981" />
      <circle cx="35" cy="36" r="5" fill="#38BDF8" />
      <path d="M19 24h11M18 21l12-8M18 27l12 8" stroke="#0F4C81" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/* ==================== RADIOLOGY & PACS ==================== */

export function FlatRadWorklistIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="34" height="34" rx="7" fill="#0F4C81" />
      <rect x="12" y="12" width="24" height="24" rx="4" fill="#1E3A8A" />
      <circle cx="24" cy="24" r="8" fill="#38BDF8" fillOpacity="0.3" stroke="#7DD3FC" strokeWidth="2" />
      <path d="M19 24h10M24 19v10" stroke="#F43F5E" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function FlatRadPacsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="9" width="36" height="26" rx="4" fill="#0F4C81" />
      <rect x="10" y="13" width="28" height="18" rx="2" fill="#1E293B" />
      <ellipse cx="24" cy="22" rx="9" ry="6" fill="#38BDF8" fillOpacity="0.35" stroke="#BAE6FD" strokeWidth="1.8" />
      <path d="M24 15v14M19 20h10M20 24h8" stroke="#F43F5E" strokeWidth="2" strokeLinecap="round" />
      <rect x="18" y="37" width="12" height="4" rx="2" fill="#FB7185" />
    </svg>
  );
}

export function FlatRadReportingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="6" width="30" height="36" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="9" y="6" width="30" height="10" rx="4" fill="#0F4C81" />
      <circle cx="24" cy="24" r="5" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="2" />
      <rect x="14" y="33" width="20" height="2.6" rx="1.3" fill="#94A3B8" />
      <circle cx="35" cy="35" r="6" fill="#10B981" />
      <path d="M32.5 35.2l1.8 1.8 3.4-3.4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatRadTemplatesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="8" width="34" height="32" rx="5" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />
      <rect x="7" y="8" width="34" height="9" rx="4" fill="#F43F5E" />
      <rect x="12" y="21" width="10" height="14" rx="2" fill="#0F4C81" />
      <rect x="25" y="21" width="11" height="5" rx="1.5" fill="#FB7185" />
      <rect x="25" y="29" width="11" height="6" rx="1.5" fill="#38BDF8" />
    </svg>
  );
}

export function FlatRadMachinesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="22" r="14" fill="#0F4C81" />
      <circle cx="24" cy="22" r="7.5" fill="#E0F2FE" />
      <circle cx="24" cy="22" r="3" fill="#F43F5E" />
      <rect x="11" y="34" width="26" height="7" rx="3" fill="#FB7185" />
    </svg>
  );
}

/* ==================== INPATIENT (IPD) ==================== */

export function FlatIpdCensusIcon({ className = 'h-5 w-5' }: FlatIconProps) {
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

export function FlatIpdRosterIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="7" width="32" height="35" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="17" y="4" width="14" height="6" rx="3" fill="#0F4C81" />
      <circle cx="17" cy="20" r="3.5" fill="#F43F5E" />
      <rect x="23" y="18.5" width="12" height="3" rx="1.5" fill="#0F4C81" />
      <circle cx="17" cy="30" r="3.5" fill="#10B981" />
      <rect x="23" y="28.5" width="12" height="3" rx="1.5" fill="#94A3B8" />
    </svg>
  );
}

export function FlatIpdDischargeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="24" height="32" rx="4" fill="#0F4C81" />
      <path d="M26 24h15M36 19l5 5-5 5" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="17" cy="19" r="3.5" fill="#FDE68A" />
      <path d="M12 31c0-3 2.2-5 5-5s5 2 5 5" fill="#38BDF8" />
    </svg>
  );
}

export function FlatIpdWardsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="10" width="34" height="30" rx="4" fill="#EFF6FF" stroke="#0F4C81" strokeWidth="2" />
      <rect x="7" y="10" width="34" height="8" rx="3" fill="#0F4C81" />
      <rect x="12" y="23" width="9" height="6" rx="1.5" fill="#F43F5E" />
      <rect x="27" y="23" width="9" height="6" rx="1.5" fill="#10B981" />
      <rect x="12" y="32" width="9" height="5" rx="1.5" fill="#38BDF8" />
      <rect x="27" y="32" width="9" height="5" rx="1.5" fill="#FB7185" />
    </svg>
  );
}

/* ==================== PHARMACY SIDEBAR ==================== */

export function FlatPharmPosIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="12" width="34" height="24" rx="4.5" fill="#0F4C81" />
      <rect x="12" y="16" width="24" height="9" rx="2" fill="#E0F2FE" />
      <rect x="12" y="28" width="11" height="4" rx="2" fill="#F43F5E" />
      <rect x="26" y="28" width="10" height="4" rx="2" fill="#10B981" />
    </svg>
  );
}

export function FlatPharmRxIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="6" width="30" height="36" rx="4.5" fill="#FFE4E6" stroke="#FB7185" strokeWidth="2" />
      <path d="M16 18v12M16 18h5a3.5 3.5 0 010 7h-5M20 25l8 9M28 25l-6 9" stroke="#0F4C81" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="34" cy="14" r="4" fill="#F43F5E" />
    </svg>
  );
}

export function FlatPharmMedicinesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <g transform="rotate(-38 24 24)">
        <path d="M15 14a9 9 0 0118 0v10H15V14z" fill="#F43F5E" />
        <path d="M15 24h18v10a9 9 0 01-18 0V24z" fill="#0F4C81" />
        <rect x="18" y="12" width="3" height="8" rx="1.5" fill="#FDA4AF" />
      </g>
    </svg>
  );
}

export function FlatPharmGrnIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="13" width="23" height="22" rx="3.5" fill="#0F4C81" />
      <path d="M30 19h8l4 6v10H30V19z" fill="#F43F5E" />
      <circle cx="15" cy="37" r="4" fill="#38BDF8" stroke="#0F4C81" strokeWidth="2" />
      <circle cx="35" cy="37" r="4" fill="#FDE68A" stroke="#0F4C81" strokeWidth="2" />
    </svg>
  );
}

export function FlatPharmTransferIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#FFE4E6" />
      <path d="M14 19h18M27 14l5 5-5 5" stroke="#F43F5E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M34 29H16M21 24l-5 5 5 5" stroke="#0F4C81" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatPharmExpiryIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="25" r="16" fill="#0F4C81" />
      <circle cx="24" cy="25" r="11.5" fill="#F8FAFC" />
      <path d="M24 18v7.5l5 3" stroke="#F43F5E" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="12" r="5" fill="#F59E0B" />
    </svg>
  );
}

/* ==================== FINANCE ==================== */

export function FlatFinRevenueIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="5" fill="#0F4C81" />
      <rect x="11" y="25" width="5" height="8" rx="1.5" fill="#38BDF8" />
      <rect x="19" y="20" width="5" height="13" rx="1.5" fill="#FB7185" />
      <rect x="27" y="15" width="5" height="18" rx="1.5" fill="#F43F5E" />
      <circle cx="35" cy="14" r="4" fill="#10B981" />
    </svg>
  );
}

export function FlatFinInvoicesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M10 6h28a2 2 0 012 2v34l-4.5-3-4.5 3-4.5-3-4.5 3-4.5-3L8 42V8a2 2 0 012-2z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="14" y="12" width="16" height="3.2" rx="1.6" fill="#0F4C81" />
      <rect x="14" y="19" width="20" height="2.4" rx="1.2" fill="#94A3B8" />
      <rect x="14" y="24" width="14" height="2.4" rx="1.2" fill="#94A3B8" />
      <circle cx="33" cy="31" r="7" fill="#F43F5E" />
      <path d="M30 31h6M33 28v6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatFinRefundsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#FFE4E6" />
      <path d="M17 20l-6 5 6 5" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 25h15a7 7 0 110 14h-4" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatFinSalesBookIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="7" width="30" height="34" rx="4" fill="#0F4C81" />
      <rect x="9" y="7" width="7" height="34" rx="3" fill="#F43F5E" />
      <rect x="20" y="14" width="14" height="3.2" rx="1.6" fill="#BAE6FD" />
      <rect x="20" y="21" width="11" height="3" rx="1.5" fill="#FDE68A" />
      <rect x="20" y="28" width="14" height="3" rx="1.5" fill="#10B981" />
    </svg>
  );
}

export function FlatFinMasterBillIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="32" height="10" rx="3.5" fill="#F43F5E" />
      <rect x="8" y="21" width="32" height="9" rx="3" fill="#0F4C81" />
      <rect x="8" y="33" width="32" height="9" rx="3" fill="#38BDF8" />
      <circle cx="14" cy="13" r="2" fill="#FFE4E6" />
      <circle cx="14" cy="25.5" r="2" fill="#BAE6FD" />
      <circle cx="14" cy="37.5" r="2" fill="#0F4C81" />
    </svg>
  );
}

export function FlatFinCorrectionsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="28" height="32" rx="4" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
      <rect x="13" y="15" width="16" height="3" rx="1.5" fill="#0F4C81" />
      <rect x="13" y="22" width="12" height="3" rx="1.5" fill="#94A3B8" />
      <g transform="rotate(-35 33 29)">
        <rect x="30" y="18" width="6" height="18" rx="2" fill="#F43F5E" />
        <path d="M30 36l3 4 3-4h-6z" fill="#0F4C81" />
      </g>
    </svg>
  );
}

export function FlatFinIrdIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 6l15 6v12c0 9.5-6.4 16.5-15 19-8.6-2.5-15-9.5-15-19V12l15-6z" fill="#0F4C81" />
      <circle cx="24" cy="23" r="8" fill="#10B981" />
      <path d="M20 23.2l2.6 2.6 5.4-5.4" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="35" cy="13" r="4" fill="#F43F5E" />
    </svg>
  );
}

export function FlatFinCommissionIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#FEF3C7" />
      <circle cx="24" cy="24" r="13" fill="#F59E0B" />
      <path d="M19 29l10-10" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <circle cx="19.5" cy="19.5" r="2.3" fill="#F43F5E" />
      <circle cx="28.5" cy="28.5" r="2.3" fill="#0F4C81" />
    </svg>
  );
}

/* ==================== COMMUNICATION ==================== */

export function FlatCommOverviewIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M8 12a5 5 0 015-5h22a5 5 0 015 5v15a5 5 0 01-5 5H19l-8 7v-7h2a5 5 0 01-5-5V12z" fill="#0F4C81" />
      <circle cx="18" cy="19.5" r="2.4" fill="#FDA4AF" />
      <circle cx="24" cy="19.5" r="2.4" fill="#F43F5E" />
      <circle cx="30" cy="19.5" r="2.4" fill="#38BDF8" />
    </svg>
  );
}

export function FlatCommSendSmsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M7 22L40 9l-8 30-9-9-16-8z" fill="#F43F5E" />
      <path d="M23 30l17-21-12 25" fill="#0F4C81" />
    </svg>
  );
}

export function FlatCommCampaignsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M12 20h10l14-9v26l-14-9H12a4 4 0 01-4-4v0a4 4 0 014-4z" fill="#F43F5E" />
      <rect x="36" y="13" width="4" height="22" rx="2" fill="#0F4C81" />
      <path d="M15 28l3 9h5l-2-9" fill="#0F4C81" />
    </svg>
  );
}

export function FlatCommAutomationIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#FFE4E6" />
      <path d="M26 9L14 26h9l-2 13 13-17h-9l1-13z" fill="#F43F5E" />
    </svg>
  );
}

export function FlatCommOptOutIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="3" />
      <path d="M14 14l20 20" stroke="#F43F5E" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function FlatCommConfigIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="16" fill="#0F4C81" />
      <circle cx="24" cy="24" r="7" fill="#FFE4E6" />
      <circle cx="24" cy="24" r="3" fill="#F43F5E" />
      <rect x="22" y="4" width="4" height="7" rx="2" fill="#FB7185" />
      <rect x="22" y="37" width="4" height="7" rx="2" fill="#FB7185" />
      <rect x="4" y="22" width="7" height="4" rx="2" fill="#FB7185" />
      <rect x="37" y="22" width="7" height="4" rx="2" fill="#FB7185" />
    </svg>
  );
}

/* ==================== OPERATIONS & SUPPORT ==================== */

export function FlatOpsControlIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="15" height="15" rx="4" fill="#0F4C81" />
      <rect x="26" y="7" width="15" height="15" rx="4" fill="#F43F5E" />
      <rect x="7" y="26" width="15" height="15" rx="4" fill="#38BDF8" />
      <rect x="26" y="26" width="15" height="15" rx="4" fill="#10B981" />
    </svg>
  );
}

export function FlatOpsInventoryIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path d="M24 6l16 8v20l-16 8-16-8V14l16-8z" fill="#0F4C81" />
      <path d="M24 6l16 8-16 8-16-8 16-8z" fill="#F43F5E" />
      <path d="M24 22v20l16-8V14l-16 8z" fill="#1E3A8A" />
      <path d="M16 10l16 8" stroke="#FFE4E6" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function FlatOpsAnalyticsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="8" width="36" height="32" rx="5" fill="#0F4C81" />
      <rect x="12" y="26" width="5" height="9" rx="1.5" fill="#38BDF8" />
      <rect x="21" y="20" width="5" height="15" rx="1.5" fill="#FB7185" />
      <rect x="30" y="14" width="5" height="21" rx="1.5" fill="#F43F5E" />
    </svg>
  );
}

export function FlatSupportHelpIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#0F4C81" />
      <path d="M18.5 18.5a5.5 5.5 0 0110.2 2.8c0 3.2-4.7 4-4.7 7" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="24" cy="34.5" r="2.2" fill="#F43F5E" />
    </svg>
  );
}

export function FlatSupportTicketIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#FFE4E6" />
      <path d="M11 26v-4a13 13 0 0126 0v4" stroke="#0F4C81" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="8" y="23" width="6" height="11" rx="3" fill="#F43F5E" />
      <rect x="34" y="23" width="6" height="11" rx="3" fill="#F43F5E" />
      <path d="M35 34c0 3-3 5-7 5h-4" stroke="#0F4C81" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/* ==================== DERMATOLOGY & AESTHETICS ==================== */

export function FlatDermDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#FFE4E6" />
      <path d="M24 9c6.5 0 11 5.2 11 11.8 0 6.8-4.8 11.7-11 11.7S13 27.6 13 20.8C13 14.2 17.5 9 24 9z" fill="#FDE68A" stroke="#0F4C81" strokeWidth="2" />
      <path d="M16 14.5c2.2-3.3 5.2-5 8-5 3 0 6 1.7 8 5" fill="#0F4C81" />
      <circle cx="35.5" cy="34.5" r="7" fill="#F43F5E" />
      <path d="M35.5 31.2v6.6M32.2 34.5h6.6" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDermLaserIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="8" width="18" height="10" rx="3" transform="rotate(28 8 8)" fill="#0F4C81" />
      <path d="M20 19l11 9" stroke="#F43F5E" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="3 3" />
      <circle cx="35" cy="32" r="7.5" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="2.2" />
      <circle cx="35" cy="32" r="2.8" fill="#F43F5E" />
      <path d="M28 38h14" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDermPhotoIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="5" fill="#0F4C81" />
      <rect x="10" y="14" width="13" height="20" rx="2" fill="#FFE4E6" />
      <rect x="25" y="14" width="13" height="20" rx="2" fill="#D1FAE5" />
      <line x1="24" y1="10" x2="24" y2="38" stroke="#F43F5E" strokeWidth="2.5" />
      <circle cx="16.5" cy="21" r="3" fill="#FB7185" />
      <circle cx="31.5" cy="21" r="3" fill="#10B981" />
    </svg>
  );
}

export function FlatDermCatalogIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="7" width="30" height="34" rx="5" fill="#F8FAFC" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M9 14a5 5 0 015-5h20a5 5 0 015 5v3H9v-3z" fill="#F43F5E" />
      <path d="M15 24h18M15 31h12" stroke="#0F4C81" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="34" cy="32" r="5" fill="#10B981" />
      <path d="M32 32l1.5 1.5L36.5 30" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FlatDermEmrIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="6" width="32" height="36" rx="5" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="2" />
      <circle cx="24" cy="18" r="6" fill="#0F4C81" />
      <path d="M15 30h18M15 36h13" stroke="#0F4C81" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 15v6M21 18h6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDentalDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="36" height="36" rx="10" fill="#E0F2FE" />
      <path
        d="M17 13c-3.5 0-6 2.9-6 7 0 4.5 2 8.2 3.2 12.2.8 2.6 2 4.8 3.6 4.8 1.5 0 2.3-2.5 3.1-5.2.6-2 1.7-2.8 3.1-2.8s2.5.8 3.1 2.8c.8 2.7 1.6 5.2 3.1 5.2 1.6 0 2.8-2.2 3.6-4.8 1.2-4 3.2-7.7 3.2-12.2 0-4.1-2.5-7-6-7-2.2 0-3.9 1.1-7 1.1S19.2 13 17 13z"
        fill="#FFFFFF"
        stroke="#0284C7"
        strokeWidth="2.4"
      />
      <circle cx="34" cy="14" r="5" fill="#0F4C81" />
      <path d="M34 11.5v5M31.5 14h5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDentalToothIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="8" width="34" height="32" rx="6" fill="#F0F9FF" stroke="#0284C7" strokeWidth="2" />
      <path d="M13 18h22M13 28h22" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
      <rect x="13" y="14" width="6" height="8" rx="2" fill="#0284C7" />
      <rect x="21" y="14" width="6" height="8" rx="2" fill="#10B981" />
      <rect x="29" y="14" width="6" height="8" rx="2" fill="#F43F5E" />
      <rect x="13" y="25" width="6" height="8" rx="2" fill="#0F4C81" />
      <rect x="21" y="25" width="6" height="8" rx="2" fill="#0284C7" />
      <rect x="29" y="25" width="6" height="8" rx="2" fill="#F59E0B" />
    </svg>
  );
}

export function FlatDentalImplantIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="34" height="34" rx="9" fill="#ECFDF5" />
      <path d="M16 14c0-3 3-5 8-5s8 2 8 5l-2 8H18l-2-8z" fill="#FFFFFF" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M20 23h8v14l-4 3-4-3V23z" fill="#0284C7" />
      <path d="M19 27h10M19 31h10M19 35h10" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function FlatDentalCatalogIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="9" y="7" width="30" height="34" rx="5" fill="#F8FAFC" stroke="#0F4C81" strokeWidth="2.2" />
      <path d="M9 14a5 5 0 015-5h20a5 5 0 015 5v3H9v-3z" fill="#0284C7" />
      <path d="M15 24h18M15 31h12" stroke="#0F4C81" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="34" cy="32" r="5" fill="#10B981" />
      <path d="M32 32l1.5 1.5L36.5 30" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
