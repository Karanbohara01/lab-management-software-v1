import QRCode from 'qrcode';
import { settingsApi, type Branding } from '@/features/settings/api';

export interface SpecialtyQrCareCardInput {
  specialty: 'DENTAL' | 'DERMATOLOGY';
  clinicName?: string | null;
  clinicLogoDataUri?: string | null;
  clinicAddress?: string | null;
  clinicPhone?: string | null;
  clinicEmail?: string | null;
  branchName?: string | null;
  patientName: string;
  patientMrn?: string | null;
  patientAgeGender?: string | null;
  doctorName?: string | null;
  visitNumber: string;
  visitDate: string;
  diagnosis?: string | null;
  chiefComplaint?: string | null;
  medicalAlerts?: string | null;
  fitzpatrickLabel?: string | null;
  aftercareNotes?: string | null;
  followUpDate?: string | null;
  portalUrl: string;
}

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizePortalUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return window.location.origin;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${window.location.origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function formatPrettyDate(iso?: string | null): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const year = m[1];
  const monthIdx = Number(m[2]) - 1;
  const day = m[3];
  if (monthIdx < 0 || monthIdx > 11) return iso;
  return `${day} ${months[monthIdx]} ${year}`;
}

function buildDentalEmblemSvg(primary: string, bright: string): string {
  return `<svg width="46" height="46" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M21 12C14.5 12 10 17.4 10 24.5C10 31.2 13.5 36.2 15.6 42.4C17.2 47.2 18.6 53 22.3 53C25.5 53 26.8 47.4 29.2 43.3C30.4 41.3 33.6 41.3 34.8 43.3C37.2 47.4 38.5 53 41.7 53C45.4 53 46.8 47.2 48.4 42.4C50.5 36.2 54 31.2 54 24.5C54 17.4 49.5 12 43 12C38.6 12 35.6 14.4 32 14.4C28.4 14.4 25.4 12 21 12Z" stroke="${primary}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M8 38C18 33 34 29 56 27" stroke="${bright}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M18 22C18 19.2 20.2 17 23 17" stroke="${bright}" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`;
}

function buildDermEmblemSvg(primary: string, bright: string): string {
  return `<svg width="46" height="46" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="32" cy="32" r="22" stroke="${primary}" stroke-width="3.2"/>
    <path d="M32 14C34.5 24 40 29.5 50 32C40 34.5 34.5 40 32 50C29.5 40 24 34.5 14 32C24 29.5 29.5 24 32 14Z" fill="${bright}" fill-opacity="0.18" stroke="${primary}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="46" cy="18" r="3" fill="${bright}"/>
  </svg>`;
}

export async function printSpecialtyQrCareCard(input: SpecialtyQrCareCardInput): Promise<void> {
  const fullUrl = normalizePortalUrl(input.portalUrl);
  const [qrDataUrl, branding] = await Promise.all([
    QRCode.toDataURL(fullUrl, {
      width: 300,
      margin: 1,
      color: { dark: '#0b1b2b', light: '#ffffff' },
    }),
    settingsApi.getBranding().catch((): Branding | null => null),
  ]);

  const isDental = input.specialty === 'DENTAL';
  const theme = isDental
    ? {
        primary: '#0b666a',
        primaryDark: '#074f52',
        bright: '#14b8a6',
        border: '#20b2aa',
        softBg: '#eefaf9',
        cardTint: '#f7fcfc',
        chipBg: '#d7f4f1',
        badgeTitle: 'DENTAL CARE CARD',
        tagline: 'DENTAL CARE  •  QUALITY CARE FOR A HEALTHY SMILE',
        mottoLine1: 'Your Oral Health,',
        mottoLine2: 'Our Priority',
        careTitle: 'POST-VISIT CARE INSTRUCTIONS',
        portalSub: 'Scan for your Odontogram,<br/>Past Visit History,<br/>Prescriptions &amp; Invoices',
        emblem: buildDentalEmblemSvg('#0b666a', '#14b8a6'),
      }
    : {
        primary: '#5b21b6',
        primaryDark: '#4c1d95',
        bright: '#8b5cf6',
        border: '#7c3aed',
        softBg: '#f5f3ff',
        cardTint: '#faf8ff',
        chipBg: '#ede9fe',
        badgeTitle: 'SKIN & LASER CARE CARD',
        tagline: 'DERMATOLOGY & AESTHETICS  •  SCIENCE-BACKED SKIN CARE',
        mottoLine1: 'Healthy Radiant Skin,',
        mottoLine2: 'Every Single Day',
        careTitle: 'AM / PM SKINCARE & AFTERCARE',
        portalSub: 'Scan for your AM/PM Regimen,<br/>Clinical Photos,<br/>Prescriptions &amp; Invoices',
        emblem: buildDermEmblemSvg('#5b21b6', '#8b5cf6'),
      };

  const instructions: { tag: string; text: string }[] = isDental
    ? [
        {
          tag: 'First 24h',
          text: 'Bite gently on gauze for 30–45 minutes after extraction or surgery; avoid vigorous rinsing, spitting, or straws.',
        },
        {
          tag: '48 Hours',
          text: 'Brush gently twice daily with a soft-bristle brush; avoid smoking, alcohol, and very hot or spicy foods.',
        },
        {
          tag: 'Medication',
          text: 'Complete prescribed antibiotics and analgesics on schedule. Contact the clinic immediately for persistent bleeding or swelling.',
        },
      ]
    : [
        {
          tag: 'AM Routine',
          text: 'Gentle cleanser → Prescribed morning serum/treatment → Broad-spectrum SPF 50+ sunscreen (reapply every 3 hours).',
        },
        {
          tag: 'PM Routine',
          text: 'Gentle cleanser → Wait 10 minutes → Prescribed night cream / retinoid → Soothing barrier moisturizer.',
        },
        {
          tag: 'Aftercare',
          text: 'Avoid harsh scrubs, direct midday sun, steam/sauna, and picking treated areas for 5–7 days post-procedure.',
        },
      ];

  const clinicDisplay = (
    branding?.name ||
    input.clinicName ||
    (isDental ? 'Dental & Oral Surgery Clinic' : 'Dermatology & Aesthetics Clinic')
  ).trim();
  const logoDataUri = input.clinicLogoDataUri || branding?.logoDataUri || null;
  const clinicPhone = input.clinicPhone || branding?.phone || null;
  const clinicAddress =
    input.clinicAddress ||
    [branding?.addressLine, branding?.city].filter(Boolean).join(', ') ||
    (input.branchName && input.branchName !== clinicDisplay ? input.branchName : null);
  const taglineLine = clinicAddress
    ? `${isDental ? 'DENTAL CARE' : 'DERMATOLOGY & AESTHETICS'}  •  ${clinicAddress.toUpperCase()}`
    : theme.tagline;
  const brandMarkHtml = logoDataUri
    ? `<img src="${logoDataUri}" alt="${esc(clinicDisplay)}" style="width:46px;height:46px;object-fit:contain;border-radius:8px;background:#ffffff;flex-shrink:0;" />`
    : theme.emblem;
  const formattedVisitDate = formatPrettyDate(input.visitDate);
  const formattedFollowUp = formatPrettyDate(input.followUpDate);
  const hasAlert = Boolean(input.medicalAlerts && input.medicalAlerts.trim());
  const careStepNum = hasAlert ? '03' : '02';
  const followStepNum = hasAlert ? '04' : '03';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(theme.badgeTitle)} — ${esc(input.patientName)}</title>
<style>
  @page {
    size: A5 landscape;
    margin: 5mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #0b1f33;
  }
  .page {
    width: 198mm;
    min-height: 136mm;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .card {
    position: relative;
    width: 196mm;
    border: 2.2px solid ${theme.border};
    border-radius: 18px;
    background: #ffffff;
    overflow: hidden;
    box-shadow: 0 4px 18px rgba(11, 31, 51, 0.08);
  }

  /* Header ribbon */
  .header {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px 11px 16px;
    border-bottom: 1.5px solid ${theme.chipBg};
    background: #ffffff;
    overflow: hidden;
  }
  .header-wave {
    position: absolute;
    right: 46mm;
    top: 0;
    bottom: 0;
    width: 64mm;
    pointer-events: none;
    z-index: 0;
  }
  .brand {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
  }
  .brand-divider {
    width: 2px;
    height: 36px;
    background: ${theme.primary};
    border-radius: 2px;
    flex-shrink: 0;
  }
  .clinic-name {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #0a2a36;
    line-height: 1.1;
  }
  .clinic-tagline {
    margin-top: 3px;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #1e3a4c;
    text-transform: uppercase;
  }
  .visit-badge {
    position: relative;
    z-index: 1;
    min-width: 47mm;
    padding: 6px 11px;
    border-radius: 12px;
    border: 1.6px solid ${theme.border};
    background: linear-gradient(135deg, ${theme.softBg} 0%, #ffffff 100%);
    text-align: right;
  }
  .visit-badge-title {
    font-size: 9.5px;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: ${theme.primary};
    text-transform: uppercase;
  }
  .visit-badge-num {
    margin-top: 1px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    font-weight: 800;
    color: #0b1f33;
  }
  .visit-badge-date {
    margin-top: 2px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 9.5px;
    font-weight: 600;
    color: #1e3a4c;
  }

  /* Main two-column layout */
  .main {
    display: grid;
    grid-template-columns: 1fr 48mm;
    gap: 10px;
    padding: 10px 12px 9px 12px;
  }
  .left-col {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  /* Numbered pill section container */
  .section-box {
    position: relative;
    border: 1.2px solid #cbd5e1;
    border-radius: 12px;
    background: ${theme.cardTint};
    padding: 15px 12px 9px 12px;
    margin-top: 6px;
  }
  .section-pill {
    position: absolute;
    top: -10px;
    left: 10px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 11px 3px 9px;
    border-radius: 999px;
    background: linear-gradient(90deg, ${theme.primaryDark} 0%, ${theme.primary} 100%);
    color: #ffffff;
    font-size: 9.2px;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  /* Patient info 2-column grid */
  .patient-grid {
    display: grid;
    grid-template-columns: 44% 1px 1fr;
    gap: 0 12px;
    align-items: stretch;
  }
  .v-sep {
    background: #94a3b8;
    opacity: 0.5;
  }
  .kv-stack {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .kv-label {
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #475569;
  }
  .kv-value {
    margin-top: 1px;
    font-size: 12px;
    font-weight: 800;
    color: #0b1f33;
    line-height: 1.22;
  }
  .kv-value-sm {
    margin-top: 1px;
    font-size: 10.5px;
    font-weight: 600;
    color: #0f2940;
    line-height: 1.3;
  }
  .fitz-chip {
    display: inline-block;
    margin-left: 4px;
    padding: 1px 6px;
    border-radius: 999px;
    background: ${theme.chipBg};
    color: ${theme.primaryDark};
    font-size: 8.5px;
    font-weight: 800;
    vertical-align: middle;
  }

  /* Medical alert banner */
  .alert-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
    border-radius: 10px;
    border: 1.6px solid #ef4444;
    background: linear-gradient(90deg, #ffe4e6 0%, #fff1f2 100%);
  }
  .alert-sep {
    width: 1.8px;
    height: 26px;
    background: #ef4444;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .alert-title {
    font-size: 10.5px;
    font-weight: 800;
    color: #b91c1c;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .alert-body {
    margin-top: 1px;
    font-size: 9.8px;
    font-weight: 600;
    color: #991b1b;
    line-height: 1.28;
  }

  /* Care instructions list */
  .care-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .care-item {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    font-size: 9.6px;
    color: #1e293b;
    line-height: 1.32;
  }
  .care-check {
    flex-shrink: 0;
    margin-top: 1px;
  }
  .care-tag {
    display: inline-block;
    padding: 0.5px 5px;
    margin-right: 4px;
    border-radius: 4px;
    background: ${theme.chipBg};
    color: ${theme.primaryDark};
    font-size: 8.2px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .custom-notes {
    margin-top: 6px;
    padding: 5px 8px;
    border-left: 3px solid ${theme.primary};
    background: #ffffff;
    border-radius: 0 6px 6px 0;
    font-size: 9.2px;
    color: #0f2940;
  }

  /* Follow-up strip */
  .followup-strip {
    display: grid;
    grid-template-columns: 1fr 1.5px 1fr;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
    border-radius: 11px;
    border: 1.3px solid ${theme.border};
    background: linear-gradient(90deg, ${theme.softBg} 0%, #f8ffff 100%);
  }
  .followup-left {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .followup-label {
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: ${theme.primary};
    text-transform: uppercase;
  }
  .followup-date {
    font-size: 13px;
    font-weight: 800;
    color: #0b1f33;
    line-height: 1.15;
  }
  .followup-sub {
    font-size: 8.5px;
    color: #475569;
  }
  .followup-sep {
    height: 28px;
    background: ${theme.primary};
    opacity: 0.45;
  }
  .motto {
    text-align: center;
    font-size: 12.5px;
    font-weight: 800;
    font-style: italic;
    color: ${theme.primaryDark};
    line-height: 1.18;
  }
  .motto-underline {
    width: 68px;
    height: 2.5px;
    margin: 3px auto 0;
    border-radius: 999px;
    background: linear-gradient(90deg, ${theme.primary} 0%, ${theme.bright} 100%);
  }

  /* Right QR Portal Column */
  .qr-col {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 10px 8px 14px 8px;
    border: 1.8px solid ${theme.border};
    border-radius: 14px;
    background: linear-gradient(180deg, ${theme.softBg} 0%, #ffffff 62%, ${theme.softBg} 100%);
    overflow: hidden;
    text-align: center;
  }
  .qr-frame {
    position: relative;
    z-index: 1;
    background: #ffffff;
    padding: 6px;
    border-radius: 10px;
    border: 1.2px solid #cbd5e1;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
  }
  .qr-frame img {
    display: block;
    width: 34mm;
    height: 34mm;
  }
  .portal-pill {
    position: relative;
    z-index: 1;
    margin-top: 8px;
    width: 100%;
    padding: 5px 8px;
    border-radius: 999px;
    background: linear-gradient(90deg, ${theme.primaryDark} 0%, ${theme.primary} 100%);
    color: #ffffff;
    font-size: 9.8px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .portal-desc {
    position: relative;
    z-index: 1;
    margin-top: 7px;
    font-size: 9.2px;
    font-weight: 600;
    color: #1e293b;
    line-height: 1.35;
  }
  .portal-rule {
    position: relative;
    z-index: 1;
    width: 70%;
    height: 1px;
    background: ${theme.border};
    opacity: 0.4;
    margin-top: 8px;
  }
  .qr-wave {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 24px;
    pointer-events: none;
    z-index: 0;
  }

  /* Full-width dark footer bar */
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 16px;
    background: linear-gradient(90deg, ${theme.primaryDark} 0%, ${theme.primary} 55%, ${theme.primaryDark} 100%);
    color: #ffffff;
  }
  .footer-left {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .footer-sep {
    width: 1.5px;
    height: 14px;
    background: rgba(255, 255, 255, 0.45);
    margin: 0 4px;
  }
  .footer-phone {
    font-size: 9.5px;
    font-weight: 600;
    opacity: 0.92;
    text-transform: none;
    letter-spacing: 0;
  }
  .footer-right {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="card">
      <!-- Top Header -->
      <div class="header">
        <svg class="header-wave" viewBox="0 0 240 80" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M120 80 C165 72, 185 20, 210 0 L240 0 L240 42 C205 64, 175 78, 120 80 Z" fill="${theme.bright}" fill-opacity="0.22"/>
          <path d="M90 80 C150 76, 188 32, 232 0 L240 0 L240 16 C200 48, 162 78, 90 80 Z" fill="${theme.primary}" fill-opacity="0.88"/>
        </svg>

        <div class="brand">
          ${brandMarkHtml}
          <div class="brand-divider"></div>
          <div>
            <h1 class="clinic-name">${esc(clinicDisplay)}</h1>
            <div class="clinic-tagline">${esc(taglineLine)}</div>
          </div>
        </div>

        <div class="visit-badge">
          <div class="visit-badge-title">${esc(theme.badgeTitle)}</div>
          <div class="visit-badge-num">${esc(input.visitNumber)}</div>
          <div class="visit-badge-date">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="${theme.primary}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            ${esc(formattedVisitDate)}
          </div>
        </div>
      </div>

      <!-- Main Body -->
      <div class="main">
        <div class="left-col">
          <!-- 01. Patient Information -->
          <div class="section-box">
            <div class="section-pill">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.7 0 5-2.3 5-5s-2.3-5-5-5-5 2.3-5 5 2.3 5 5 5zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z"/></svg>
              01. Patient Information
            </div>
            <div class="patient-grid">
              <div class="kv-stack">
                <div>
                  <div class="kv-label">Patient Name</div>
                  <div class="kv-value">${esc(input.patientName)}</div>
                </div>
                <div>
                  <div class="kv-label">Attending Specialist</div>
                  <div class="kv-value">${esc(input.doctorName || '—')}</div>
                </div>
              </div>
              <div class="v-sep"></div>
              <div class="kv-stack">
                <div>
                  <div class="kv-label">MRN / Age</div>
                  <div class="kv-value">${esc(input.patientMrn || 'WALK-IN')}${input.patientAgeGender ? ` • ${esc(input.patientAgeGender)}` : ''}</div>
                </div>
                <div>
                  <div class="kv-label">${isDental ? 'Clinical Impression' : 'Diagnosis &amp; Skin Phototype'}</div>
                  <div class="kv-value-sm">
                    ${esc(input.diagnosis || input.chiefComplaint || (isDental ? 'Routine Dental Consultation' : 'Dermatology Consultation'))}
                    ${input.fitzpatrickLabel ? `<span class="fitz-chip">Fitz ${esc(input.fitzpatrickLabel)}</span>` : ''}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 02. Medical Alert (when present) -->
          ${
            hasAlert
              ? `<div class="alert-banner">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="#dc2626" style="flex-shrink:0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><rect x="11" y="9" width="2" height="5" rx="1" fill="#ffffff"/><circle cx="12" cy="17" r="1.2" fill="#ffffff"/></svg>
                  <div class="alert-sep"></div>
                  <div>
                    <div class="alert-title">Medical Alert</div>
                    <div class="alert-body">${esc(input.medicalAlerts)}</div>
                  </div>
                </div>`
              : ''
          }

          <!-- Post-Visit Care Instructions -->
          <div class="section-box">
            <div class="section-pill">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/></svg>
              ${careStepNum}. ${esc(theme.careTitle)}
            </div>
            <ul class="care-list">
              ${instructions
                .map(
                  (item) => `<li class="care-item">
                    <svg class="care-check" width="13" height="13" viewBox="0 0 20 20" fill="${theme.primary}"><circle cx="10" cy="10" r="9"/><path d="M6.2 10.2l2.4 2.4 5.2-5.2" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    <span><span class="care-tag">${esc(item.tag)}</span>${esc(item.text)}</span>
                  </li>`,
                )
                .join('')}
            </ul>
            ${input.aftercareNotes ? `<div class="custom-notes"><strong>Doctor's Notes:</strong> ${esc(input.aftercareNotes)}</div>` : ''}
          </div>

          <!-- Next Follow-Up Strip -->
          <div class="followup-strip">
            <div class="followup-left">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${theme.primaryDark}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><rect x="7" y="14" width="3" height="3" fill="${theme.primaryDark}" stroke="none"/></svg>
              <div>
                <div class="followup-label">${followStepNum}. Next Follow-Up</div>
                <div class="followup-date">${esc(formattedFollowUp || 'As Advised by Specialist')}</div>
                <div class="followup-sub">${formattedFollowUp ? 'Your next scheduled visit' : 'Bring this care card on your next visit'}</div>
              </div>
            </div>
            <div class="followup-sep"></div>
            <div class="motto">
              ${esc(theme.mottoLine1)}<br/>${esc(theme.mottoLine2)}
              <div class="motto-underline"></div>
            </div>
          </div>
        </div>

        <!-- Right QR Column -->
        <div class="qr-col">
          <div style="width:100%;display:flex;flex-direction:column;align-items:center;">
            <div class="qr-frame">
              <img src="${qrDataUrl}" alt="Patient Portal QR Code" />
            </div>
            <div class="portal-pill">Patient Portal</div>
            <div class="portal-desc">${theme.portalSub}</div>
            <div class="portal-rule"></div>
          </div>

          <svg class="qr-wave" viewBox="0 0 180 34" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 34 C55 30, 115 12, 180 0 L180 34 Z" fill="${theme.bright}" fill-opacity="0.35"/>
            <path d="M35 34 C95 28, 138 16, 180 6 L180 34 Z" fill="${theme.primary}" fill-opacity="0.88"/>
          </svg>
        </div>
      </div>

      <!-- Dark Gradient Footer Bar -->
      <div class="footer">
        <div class="footer-left">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h.01"/><path d="M9 13h.01"/><path d="M9 17h.01"/></svg>
          <span>${esc(clinicDisplay)}</span>
          ${clinicPhone ? `<span class="footer-sep"></span><span class="footer-phone">Helpline: ${esc(clinicPhone)}</span>` : ''}
        </div>
        <div class="footer-right">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>
          <span>Digital Care Card • No Login Required</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
