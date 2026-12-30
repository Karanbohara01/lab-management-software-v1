import QRCode from 'qrcode';
import { settingsApi, type Branding } from '@/features/settings/api';
import { patientsApi } from './api';
import type { PatientDetail } from './types';
import { formatAddress, formatDate } from './format';
import { bloodGroupLabel, categoryLabel } from './constants';
import { adToBs, formatBsDate, getDetailedAge } from '@/lib/nepaliDate';

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return window.location.origin;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${window.location.origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function initialsOf(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? '';
  const last = parts[parts.length - 1] ?? '';
  if (!first) return 'PT';
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

async function resolvePatientPhotoDataUri(patientId: number): Promise<string | null> {
  try {
    const docs = await patientsApi.documents.list(patientId);
    const photoDoc = docs.find((d) => {
      const raw = d as unknown as { category?: string; contentType?: string; mimeType?: string; fileName?: string };
      const cat = String(raw.category || '').toUpperCase();
      const ct = String(raw.contentType || raw.mimeType || '').toLowerCase();
      const name = String(raw.fileName || '').toLowerCase();
      const isImg = ct.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name);
      return (
        isImg &&
        (cat.includes('PHOTO') || cat.includes('AVATAR') || name.includes('photo') || name.includes('avatar') || name.includes('portrait'))
      );
    });
    if (!photoDoc) return null;
    const blobUrl = await patientsApi.documents.getBlobUrl(patientId, photoDoc.id);
    const resp = await fetch(blobUrl);
    const blob = await resp.blob();
    URL.revokeObjectURL(blobUrl);
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export interface PatientIdCardOptions {
  facilityBadge?: string; // e.g. "CLINIC", "HOSPITAL", "LABORATORY"
}

export async function printPatientIdCard(
  patient: PatientDetail,
  options: PatientIdCardOptions = {},
): Promise<void> {
  const [branding, portalRes, photoDataUri] = await Promise.all([
    settingsApi.getBranding().catch((): Branding | null => null),
    patientsApi.portalLink(patient.id).catch(() => null),
    resolvePatientPhotoDataUri(patient.id),
  ]);

  const qrTarget = portalRes?.url
    ? normalizeUrl(portalRes.url)
    : `${window.location.origin}/app/patients/${patient.id}`;

  const qrDataUrl = await QRCode.toDataURL(qrTarget, {
    width: 300,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#081b26', light: '#ffffff' },
  });

  const clinicName = (branding?.name || patient.registrationBranch || 'Healthcare Clinic').trim();
  const clinicAddress = [branding?.addressLine, branding?.city].filter(Boolean).join(', ');
  const clinicPhone = branding?.phone || null;
  const tagline = clinicAddress
    ? `PATIENT CARE  •  ${clinicAddress.toUpperCase()}`
    : 'QUALITY HEALTHCARE  •  DIGITAL PATIENT IDENTITY CARD';

  const badgeHeading = (options.facilityBadge || 'CLINICAL').toUpperCase();

  const fullName = `${patient.salutation ? `${patient.salutation} ` : ''}${patient.fullName}`.trim();
  const detailed = getDetailedAge(patient.dateOfBirth);
  const ageStr =
    detailed && detailed.years < 2
      ? detailed.formatted
      : patient.ageYears != null
        ? `${patient.ageYears} yrs`
        : patient.approximateAgeYears != null
          ? `~${patient.approximateAgeYears} yrs`
          : null;
  const bgLabel = bloodGroupLabel(patient.bloodGroup);
  const ageGenderLine = [ageStr, patient.gender].filter(Boolean).join(' · ') || '—';

  const dobText = patient.dateOfBirth
    ? `${formatDate(patient.dateOfBirth)}${adToBs(patient.dateOfBirth) ? ` (${formatBsDate(adToBs(patient.dateOfBirth))})` : ''}`
    : '—';

  const registeredText = `${formatDate(patient.createdAt)}${adToBs(patient.createdAt) ? ` (${adToBs(patient.createdAt)!.formatted} BS)` : ''}`;
  const addressText = formatAddress(patient.address) || formatAddress(patient.currentAddress) || '—';
  const referredBy = patient.referringDoctorName || patient.referralSourceName || 'Self';

  const emergencyName = patient.emergencyContact?.name?.trim() || '';
  const emergencyLine = emergencyName
    ? `${emergencyName}${patient.emergencyContact?.relationship ? ` (${patient.emergencyContact.relationship})` : ''}${patient.emergencyContact?.phone ? ` · ${patient.emergencyContact.phone}` : ''}`
    : '';

  const defaultEmblemSvg = `<svg width="44" height="44" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="6" y="6" width="52" height="52" rx="14" fill="#eefaf9" stroke="#0b666a" stroke-width="3.2"/>
    <path d="M32 18V46M18 32H46" stroke="#0b666a" stroke-width="6" stroke-linecap="round"/>
    <circle cx="48" cy="16" r="4" fill="#14b8a6"/>
  </svg>`;

  const brandMarkHtml = branding?.logoDataUri
    ? `<img src="${branding.logoDataUri}" alt="${esc(clinicName)}" style="width:44px;height:44px;object-fit:contain;border-radius:8px;background:#ffffff;flex-shrink:0;" />`
    : defaultEmblemSvg;

  const photoHtml = photoDataUri
    ? `<img src="${photoDataUri}" alt="${esc(fullName)}" class="photo-img" />`
    : `<div class="photo-fallback">
        <div class="photo-avatar-ring">
          <span class="photo-initials">${esc(initialsOf(patient.fullName))}</span>
        </div>
        <div class="photo-caption">${esc(patient.gender || 'PATIENT')}</div>
        ${bgLabel ? `<div class="photo-bg-chip">${esc(bgLabel)}</div>` : ''}
      </div>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Patient Card — ${esc(fullName)} (${esc(patient.mrn)})</title>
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
    color: #0a2234;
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
    border: 2.2px solid #16a3a4;
    border-radius: 18px;
    background: #ffffff;
    overflow: hidden;
    box-shadow: 0 4px 18px rgba(10, 34, 52, 0.08);
  }

  /* Header */
  .header {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px 10px 16px;
    border-bottom: 1.5px solid #d5f3f1;
    background: #ffffff;
    overflow: hidden;
  }
  .header-wave {
    position: absolute;
    right: 43mm;
    top: 0;
    bottom: 0;
    width: 66mm;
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
    max-width: 128mm;
  }
  .brand-divider {
    width: 2px;
    height: 36px;
    background: #0b666a;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .clinic-name {
    margin: 0;
    font-size: 19px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #082936;
    line-height: 1.1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .clinic-tagline {
    margin-top: 3px;
    font-size: 8.2px;
    font-weight: 700;
    letter-spacing: 0.07em;
    color: #1c3b4c;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .card-type-pill {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 13px;
    border-radius: 12px;
    background: linear-gradient(135deg, #075358 0%, #0d7a7f 100%);
    color: #ffffff;
    flex-shrink: 0;
  }
  .card-type-top {
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.05em;
    line-height: 1.1;
  }
  .card-type-sub {
    margin-top: 2px;
    font-size: 8.5px;
    font-weight: 600;
    letter-spacing: 0.07em;
    opacity: 0.92;
  }

  /* Main 2-column grid */
  .main {
    display: grid;
    grid-template-columns: 1fr 48mm;
    gap: 10px;
    padding: 10px 12px 9px 12px;
  }
  .left-col {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }

  /* Top row inside left col: Photo + 01 Patient Info */
  .identity-row {
    display: grid;
    grid-template-columns: 36mm 1fr;
    gap: 10px;
    align-items: stretch;
  }
  .photo-box {
    border: 1.8px solid #16a3a4;
    border-radius: 12px;
    overflow: hidden;
    background: linear-gradient(180deg, #eefaf9 0%, #dff5f3 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 46mm;
  }
  .photo-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .photo-fallback {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 10px;
    text-align: center;
  }
  .photo-avatar-ring {
    width: 58px;
    height: 58px;
    border-radius: 999px;
    background: linear-gradient(135deg, #075358 0%, #14b8a6 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 3px 10px rgba(7, 83, 88, 0.22);
  }
  .photo-initials {
    font-size: 22px;
    font-weight: 800;
    color: #ffffff;
    letter-spacing: 0.04em;
  }
  .photo-caption {
    margin-top: 8px;
    font-size: 8.5px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #0b666a;
    text-transform: uppercase;
  }
  .photo-bg-chip {
    margin-top: 5px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #fee2e2;
    border: 1px solid #fca5a5;
    color: #b91c1c;
    font-size: 9px;
    font-weight: 800;
  }

  /* Pill-header cards */
  .section-box {
    position: relative;
    border: 1.2px solid #99d8d5;
    border-radius: 12px;
    background: #f9fdfd;
    padding: 14px 11px 8px 11px;
    margin-top: 5px;
  }
  .section-pill {
    position: absolute;
    top: -10px;
    left: 10px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 11px 3px 8px;
    border-radius: 999px;
    background: linear-gradient(90deg, #075358 0%, #0d7a7f 100%);
    color: #ffffff;
    font-size: 8.8px;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .name-block {
    padding-bottom: 5px;
    border-bottom: 1px solid #d5e6e8;
    margin-bottom: 5px;
  }
  .kv-label {
    font-size: 7.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #475569;
  }
  .patient-name {
    margin-top: 1px;
    font-size: 14.5px;
    font-weight: 800;
    color: #082032;
    line-height: 1.15;
  }
  .patient-local {
    font-size: 9.5px;
    font-weight: 600;
    color: #475569;
  }
  .info-grid {
    display: grid;
    grid-template-columns: 1fr 1px 1fr;
    gap: 4px 10px;
  }
  .info-divider-v {
    background: #cbd5e1;
  }
  .info-cell {
    padding: 2px 0;
  }
  .info-row-sep {
    grid-column: 1 / -1;
    height: 1px;
    background: #e2eef0;
  }
  .kv-val {
    margin-top: 1px;
    font-size: 10.5px;
    font-weight: 800;
    color: #0b2236;
    line-height: 1.22;
  }
  .kv-val-mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    letter-spacing: 0.02em;
  }

  /* 02. Clinical Details row */
  .clinical-grid {
    display: grid;
    grid-template-columns: 36% 1px 1fr;
    gap: 0 12px;
    align-items: center;
  }
  .clinical-sep {
    height: 24px;
    background: #94a3b8;
    opacity: 0.55;
  }

  /* Emergency Contact crimson banner */
  .emergency-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 11px;
    border-radius: 10px;
    border: 1.5px solid #ef4444;
    background: linear-gradient(90deg, #ffe4e6 0%, #fff1f2 100%);
  }
  .emergency-sep {
    width: 1.8px;
    height: 24px;
    background: #ef4444;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .emergency-title {
    font-size: 8.5px;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: #b91c1c;
    text-transform: uppercase;
  }
  .emergency-val {
    margin-top: 1px;
    font-size: 10.5px;
    font-weight: 700;
    color: #7f1d1d;
  }

  /* Address & Notice rows */
  .address-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 4px;
  }
  .address-text {
    font-size: 10px;
    font-weight: 600;
    color: #0f2940;
    line-height: 1.25;
  }
  .notice-pill {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 10px;
    border-radius: 9px;
    border: 1px solid #99d8d5;
    background: #eefaf9;
    font-size: 8.8px;
    font-weight: 600;
    color: #0c3d44;
  }

  /* Right column: QR box + Patient Portal card */
  .right-col {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .qr-card {
    border: 1.6px solid #16a3a4;
    border-radius: 13px;
    background: linear-gradient(180deg, #f3fcfb 0%, #ffffff 100%);
    padding: 8px 8px 9px 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .qr-frame {
    background: #ffffff;
    padding: 5px;
    border-radius: 9px;
    border: 1px solid #cbd5e1;
  }
  .qr-frame img {
    display: block;
    width: 33mm;
    height: 33mm;
  }
  .scan-pill {
    margin-top: 7px;
    width: 100%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 5px 8px;
    border-radius: 999px;
    background: linear-gradient(90deg, #075358 0%, #0d7a7f 100%);
    color: #ffffff;
    font-size: 8.8px;
    font-weight: 700;
  }

  .portal-card {
    position: relative;
    flex: 1;
    border: 1.6px solid #16a3a4;
    border-radius: 13px;
    background: #ffffff;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .portal-head {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 6px 8px;
    background: linear-gradient(90deg, #075358 0%, #0d7a7f 100%);
    color: #ffffff;
    font-size: 9.2px;
    font-weight: 800;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .portal-list {
    position: relative;
    z-index: 1;
    padding: 8px 10px 18px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .portal-item {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 9.2px;
    font-weight: 700;
    color: #0b2236;
  }
  .portal-wave {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 22px;
    pointer-events: none;
    z-index: 0;
  }

  /* Dark Gradient Footer */
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 16px;
    background: linear-gradient(90deg, #074f52 0%, #0b666a 55%, #074f52 100%);
    color: #ffffff;
  }
  .footer-left {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .footer-sep {
    width: 1.5px;
    height: 13px;
    background: rgba(255, 255, 255, 0.45);
    margin: 0 3px;
  }
  .footer-phone {
    font-size: 9.2px;
    font-weight: 600;
    text-transform: none;
    letter-spacing: 0;
    opacity: 0.92;
  }
  .footer-right {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 9.2px;
    font-weight: 600;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="card">
      <!-- Top Header -->
      <div class="header">
        <svg class="header-wave" viewBox="0 0 240 80" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M120 80 C165 72, 185 20, 210 0 L240 0 L240 42 C205 64, 175 78, 120 80 Z" fill="#14b8a6" fill-opacity="0.24"/>
          <path d="M90 80 C150 76, 188 32, 232 0 L240 0 L240 16 C200 48, 162 78, 90 80 Z" fill="#0b666a" fill-opacity="0.9"/>
        </svg>

        <div class="brand">
          ${brandMarkHtml}
          <div class="brand-divider"></div>
          <div style="min-width:0">
            <h1 class="clinic-name">${esc(clinicName)}</h1>
            <div class="clinic-tagline">${esc(tagline)}</div>
          </div>
        </div>

        <div class="card-type-pill">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.31"/><path d="M14 9.3V2"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/></svg>
          <div>
            <div class="card-type-top">${esc(badgeHeading)}</div>
            <div class="card-type-sub">PATIENT CARD</div>
          </div>
        </div>
      </div>

      <!-- Main Body -->
      <div class="main">
        <div class="left-col">
          <!-- Photo + 01. Patient Information -->
          <div class="identity-row">
            <div class="photo-box">
              ${photoHtml}
            </div>

            <div class="section-box" style="margin-top:6px;">
              <div class="section-pill">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.7 0 5-2.3 5-5s-2.3-5-5-5-5 2.3-5 5 2.3 5 5 5zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z"/></svg>
                01. Patient Information
              </div>

              <div class="name-block">
                <div class="kv-label">Patient Name</div>
                <div class="patient-name">${esc(fullName)}</div>
                ${patient.nameLocal ? `<div class="patient-local">${esc(patient.nameLocal)}</div>` : ''}
              </div>

              <div class="info-grid">
                <div class="info-cell">
                  <div class="kv-label">Age / Gender${bgLabel ? ' / Blood' : ''}</div>
                  <div class="kv-val">${esc(ageGenderLine)}${bgLabel ? ` · ${esc(bgLabel)}` : ''}</div>
                </div>
                <div class="info-divider-v"></div>
                <div class="info-cell">
                  <div class="kv-label">MRN / Patient ID</div>
                  <div class="kv-val kv-val-mono">${esc(patient.mrn)}</div>
                </div>

                <div class="info-row-sep"></div>

                <div class="info-cell">
                  <div class="kv-label">Phone</div>
                  <div class="kv-val kv-val-mono">${esc(patient.phone || '—')}</div>
                </div>
                <div class="info-divider-v"></div>
                <div class="info-cell">
                  <div class="kv-label">Category</div>
                  <div class="kv-val">${esc(categoryLabel(patient.category))}</div>
                </div>

                <div class="info-row-sep"></div>

                <div class="info-cell">
                  <div class="kv-label">Referred By</div>
                  <div class="kv-val">${esc(referredBy)}</div>
                </div>
                <div class="info-divider-v"></div>
                <div class="info-cell">
                  <div class="kv-label">Date of Birth</div>
                  <div class="kv-val" style="font-size:9.5px;">${esc(dobText)}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 02. Clinical Details -->
          <div class="section-box">
            <div class="section-pill">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>
              02. Clinical Details
            </div>
            <div class="clinical-grid">
              <div>
                <div class="kv-label">Medical Record No.</div>
                <div class="kv-val kv-val-mono" style="font-size:12px;">${esc(patient.mrn)}</div>
              </div>
              <div class="clinical-sep"></div>
              <div>
                <div class="kv-label">Registered Date</div>
                <div class="kv-val" style="font-size:10.5px;">${esc(registeredText)}</div>
              </div>
            </div>
          </div>

          <!-- Emergency Contact Banner -->
          ${
            emergencyLine
              ? `<div class="emergency-banner">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="#dc2626" style="flex-shrink:0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><rect x="11" y="9" width="2" height="5" rx="1" fill="#ffffff"/><circle cx="12" cy="17" r="1.2" fill="#ffffff"/></svg>
                  <div class="emergency-sep"></div>
                  <div>
                    <div class="emergency-title">Emergency Contact</div>
                    <div class="emergency-val">${esc(emergencyLine)}</div>
                  </div>
                </div>`
              : ''
          }

          <!-- Address -->
          <div class="address-row">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#0b666a" style="flex-shrink:0"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
            <div>
              <div class="kv-label">Address</div>
              <div class="address-text">${esc(addressText)}</div>
            </div>
          </div>

          <!-- Notice strip -->
          <div class="notice-pill">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#0b666a" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><rect x="11" y="10" width="2" height="7" rx="1" fill="#ffffff"/><circle cx="12" cy="7.2" r="1.2" fill="#ffffff"/></svg>
            <span>Please bring this card on every visit and quote the MRN above for all enquiries.</span>
          </div>
        </div>

        <!-- Right Column: QR + Patient Portal -->
        <div class="right-col">
          <div class="qr-card">
            <div class="qr-frame">
              <img src="${qrDataUrl}" alt="Patient Portal QR Code" />
            </div>
            <div class="scan-pill">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
              <span>Scan to view record</span>
            </div>
          </div>

          <div class="portal-card">
            <div class="portal-head">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
              <span>Patient Portal</span>
            </div>
            <div class="portal-list">
              <div class="portal-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0b666a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
                <span>View Reports</span>
              </div>
              <div class="portal-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0b666a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span>Track Appointments</span>
              </div>
              <div class="portal-item">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0b666a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                <span>Manage Your Health</span>
              </div>
            </div>
            <svg class="portal-wave" viewBox="0 0 180 32" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M0 32 C55 28, 115 10, 180 0 L180 32 Z" fill="#14b8a6" fill-opacity="0.35"/>
              <path d="M35 32 C95 26, 138 14, 180 6 L180 32 Z" fill="#0b666a" fill-opacity="0.88"/>
            </svg>
          </div>
        </div>
      </div>

      <!-- Full-width Dark Footer -->
      <div class="footer">
        <div class="footer-left">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h.01"/><path d="M9 13h.01"/><path d="M9 17h.01"/></svg>
          <span>${esc(clinicName)}</span>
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
