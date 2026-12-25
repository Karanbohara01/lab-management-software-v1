import { parseAmPmRegimen } from './dermPresets';
import type { DermSession, DermVisit } from './types';

/**
 * Global Acne Grading System (GAGS) — Doshi et al.
 * Factor per region: Forehead (2), Right Cheek (2), Left Cheek (2), Nose (1), Chin (1), Chest & Upper Back (3).
 * Lesion grade: 0 = none, 1 = comedones, 2 = papules, 3 = pustules, 4 = nodules.
 * Max score = 44.
 */
export interface GagsInput {
  forehead: number;
  rightCheek: number;
  leftCheek: number;
  nose: number;
  chin: number;
  chestBack: number;
}

export interface GagsResult {
  score: number;
  severity: 'None' | 'Mild' | 'Moderate' | 'Severe' | 'Very Severe';
  summaryLine: string;
}

export function calculateGags(input: GagsInput): GagsResult {
  const clamp = (n: number) => Math.max(0, Math.min(4, Math.round(n || 0)));
  const score =
    clamp(input.forehead) * 2 +
    clamp(input.rightCheek) * 2 +
    clamp(input.leftCheek) * 2 +
    clamp(input.nose) * 1 +
    clamp(input.chin) * 1 +
    clamp(input.chestBack) * 3;

  let severity: GagsResult['severity'] = 'None';
  if (score >= 39) severity = 'Very Severe';
  else if (score >= 31) severity = 'Severe';
  else if (score >= 19) severity = 'Moderate';
  else if (score >= 1) severity = 'Mild';

  return {
    score,
    severity,
    summaryLine: `GAGS Acne Score: ${score}/44 (${severity})`,
  };
}

/**
 * Modified Melasma Area and Severity Index (mMASI) — Pandya et al.
 * mMASI = 0.3*A(f)*D(f) + 0.3*A(lm)*D(lm) + 0.3*A(rm)*D(rm) + 0.1*A(c)*D(c)
 * Area (A): 0 (0%), 1 (<10%), 2 (10-29%), 3 (30-49%), 4 (50-69%), 5 (70-89%), 6 (90-100%)
 * Darkness (D): 0 (absent) to 4 (severe)
 * Max score = 24.0
 */
export interface MmasiRegion {
  area: number; // 0..6
  darkness: number; // 0..4
}

export interface MmasiInput {
  forehead: MmasiRegion;
  leftMalar: MmasiRegion;
  rightMalar: MmasiRegion;
  chin: MmasiRegion;
}

export interface MmasiResult {
  score: number;
  severity: 'Clear' | 'Mild' | 'Moderate' | 'Severe';
  summaryLine: string;
}

export function calculateMmasi(input: MmasiInput): MmasiResult {
  const a = (n: number) => Math.max(0, Math.min(6, Math.round(n || 0)));
  const d = (n: number) => Math.max(0, Math.min(4, Math.round(n || 0)));

  const raw =
    0.3 * a(input.forehead.area) * d(input.forehead.darkness) +
    0.3 * a(input.leftMalar.area) * d(input.leftMalar.darkness) +
    0.3 * a(input.rightMalar.area) * d(input.rightMalar.darkness) +
    0.1 * a(input.chin.area) * d(input.chin.darkness);

  const score = Math.round(raw * 10) / 10;

  let severity: MmasiResult['severity'] = 'Clear';
  if (score >= 12) severity = 'Severe';
  else if (score >= 6) severity = 'Moderate';
  else if (score > 0) severity = 'Mild';

  return {
    score,
    severity,
    summaryLine: `mMASI Melasma Score: ${score.toFixed(1)}/24 (${severity})`,
  };
}

/**
 * Normalizes a Nepali or international phone number to digits for wa.me links.
 * 10-digit Nepali mobile numbers (98/97/96...) are prefixed with 977 automatically.
 */
export function normalizeWhatsAppPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && (digits.startsWith('98') || digits.startsWith('97') || digits.startsWith('96'))) {
    return `977${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `977${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppSkincareMessage(visit: DermVisit, clinicName?: string): string {
  const parsed = parseAmPmRegimen(visit.homeCareRegimen);
  const lines: string[] = [];
  lines.push(`Hello ${visit.patientName},`);
  lines.push(
    `Here is your Dermatology Care & Skincare Plan${clinicName ? ` from ${clinicName}` : ''} (${visit.visitNumber}, ${visit.visitDate}):`,
  );
  if (visit.diagnosis) {
    lines.push('');
    lines.push(`*Diagnosis:* ${visit.diagnosis}`);
  }
  if (visit.treatmentPlan) {
    lines.push(`*In-Clinic Plan:* ${visit.treatmentPlan}`);
  }

  const amList = [
    parsed.amCleanser && `1. Cleanser: ${parsed.amCleanser}`,
    parsed.amSerum && `2. Serum/Active: ${parsed.amSerum}`,
    parsed.amMoisturizer && `3. Moisturizer: ${parsed.amMoisturizer}`,
    parsed.amSunscreen && `4. Sunscreen: ${parsed.amSunscreen}`,
  ].filter(Boolean);

  const pmList = [
    parsed.pmCleanser && `1. Cleanser: ${parsed.pmCleanser}`,
    parsed.pmTreatment && `2. Treatment: ${parsed.pmTreatment}`,
    parsed.pmMoisturizer && `3. Barrier Cream: ${parsed.pmMoisturizer}`,
  ].filter(Boolean);

  if (amList.length > 0) {
    lines.push('');
    lines.push('*AM · Morning Routine*');
    lines.push(...(amList as string[]));
  }
  if (pmList.length > 0) {
    lines.push('');
    lines.push('*PM · Night Routine*');
    lines.push(...(pmList as string[]));
  }
  if (parsed.extraNotes) {
    lines.push('');
    lines.push(`*Care Notes:* ${parsed.extraNotes}`);
  }
  if (visit.sunscreenAdvice) {
    lines.push('');
    lines.push(`*Sun Protection:* ${visit.sunscreenAdvice}`);
  }
  if (visit.followUpDate) {
    lines.push('');
    lines.push(`*Next Follow-Up:* ${visit.followUpDate}`);
  }
  lines.push('');
  lines.push(`— Dr. ${visit.doctorName.replace(/^Dr\.?\s*/i, '')}`);
  return lines.join('\n');
}

export function buildWhatsAppPostLaserMessage(session: DermSession, clinicName?: string): string {
  const lines: string[] = [];
  lines.push(`Hello ${session.patientName},`);
  lines.push(
    `Thank you for completing *${session.procedureName}* (Session ${session.sessionIndex}/${session.totalSessions})${clinicName ? ` at ${clinicName}` : ''}.`,
  );
  if (session.bodyArea) {
    lines.push(`*Area Treated:* ${session.bodyArea}`);
  }
  if (session.postCareNotes) {
    lines.push('');
    lines.push('*Post-Procedure Care Instructions:*');
    lines.push(session.postCareNotes);
  }
  lines.push('');
  lines.push('Please contact the clinic immediately if you notice unexpected blistering, severe swelling, or dark spots.');
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
