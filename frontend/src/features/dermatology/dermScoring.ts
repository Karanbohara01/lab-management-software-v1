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
 * Oral Isotretinoin Cumulative Dose Calculator.
 * Standard dermatology target for nodulocystic / recalcitrant acne: 120–150 mg/kg.
 */
export interface IsotretinoinInput {
  weightKg: number;
  dailyDoseMg: number;
  monthsCompleted: number;
  targetMgPerKg?: number;
}

export interface IsotretinoinResult {
  mgPerKgPerDay: number;
  cumulativeMg: number;
  cumulativeMgPerKg: number;
  targetTotalMg: number;
  remainingMg: number;
  monthsRemaining: number;
  percentComplete: number;
  summaryLine: string;
}

export function calculateIsotretinoin(input: IsotretinoinInput): IsotretinoinResult {
  const weight = Math.max(20, input.weightKg || 60);
  const daily = Math.max(5, input.dailyDoseMg || 20);
  const months = Math.max(0, input.monthsCompleted || 0);
  const target = Math.max(100, Math.min(180, input.targetMgPerKg || 120));

  const mgPerKgPerDay = Math.round((daily / weight) * 100) / 100;
  const cumulativeMg = Math.round(daily * 30 * months);
  const cumulativeMgPerKg = Math.round((cumulativeMg / weight) * 10) / 10;
  const targetTotalMg = Math.round(weight * target);
  const remainingMg = Math.max(0, targetTotalMg - cumulativeMg);
  const monthsRemaining = remainingMg > 0 ? Math.round((remainingMg / (daily * 30)) * 10) / 10 : 0;
  const percentComplete = Math.min(100, Math.round((cumulativeMg / Math.max(1, targetTotalMg)) * 100));

  return {
    mgPerKgPerDay,
    cumulativeMg,
    cumulativeMgPerKg,
    targetTotalMg,
    remainingMg,
    monthsRemaining,
    percentComplete,
    summaryLine: `Isotretinoin ${daily}mg/d (${mgPerKgPerDay} mg/kg/d) · Cumulative: ${cumulativeMgPerKg}/${target} mg/kg (${percentComplete}% · ~${monthsRemaining} mo left)`,
  };
}

/**
 * Body Surface Area (BSA %) calculator using clinical Rule of 9s / palm percentages
 * for Psoriasis, Vitiligo, Eczema, and Drug Eruptions.
 */
export interface BsaInput {
  headNeck: number; // max 9%
  anteriorTrunk: number; // max 18%
  posteriorTrunk: number; // max 18%
  leftArm: number; // max 9%
  rightArm: number; // max 9%
  leftLeg: number; // max 18%
  rightLeg: number; // max 18%
  genitalia: number; // max 1%
}

export interface BsaResult {
  totalPercent: number;
  severity: 'Clear' | 'Mild (<3%)' | 'Moderate (3–10%)' | 'Severe (>10%)';
  summaryLine: string;
}

export function calculateBsa(input: BsaInput): BsaResult {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round((v || 0) * 10) / 10));
  const total =
    clamp(input.headNeck, 9) +
    clamp(input.anteriorTrunk, 18) +
    clamp(input.posteriorTrunk, 18) +
    clamp(input.leftArm, 9) +
    clamp(input.rightArm, 9) +
    clamp(input.leftLeg, 18) +
    clamp(input.rightLeg, 18) +
    clamp(input.genitalia, 1);

  const totalPercent = Math.round(total * 10) / 10;
  let severity: BsaResult['severity'] = 'Clear';
  if (totalPercent > 10) severity = 'Severe (>10%)';
  else if (totalPercent >= 3) severity = 'Moderate (3–10%)';
  else if (totalPercent > 0) severity = 'Mild (<3%)';

  return {
    totalPercent,
    severity,
    summaryLine: `Affected BSA: ${totalPercent}% (${severity})`,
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

export function buildWhatsAppPostLaserMessage(session: DermSession, clinicName?: string, bilingual = true): string {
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
  if (bilingual) {
    lines.push('');
    lines.push('*नेपाली स्याहार निर्देशन (Post-Care Guide):*');
    lines.push('• कम्तिमा २ हप्तासम्म हरेक ३ घण्टामा SPF 50+ सनस्क्रिन लगाउनुहोस् र सिधा घामबाट जोगिनुहोस्।');
    lines.push('• ४८ घण्टासम्म तातो पानीले नुहाउने, स्टिम/सौना, जिम र कडा स्क्रब नगर्नुहोस्।');
    lines.push('• छालाको पाप्रा वा फ्लेक्स नउक्काउनुहोस्; चिकित्सकले दिएको मोइस्चराइजर मात्र प्रयोग गर्नुहोस्।');
    lines.push('• असामान्य फोका, अत्यधिक सुन्निने वा कालो दाग देखिएमा तुरुन्तै क्लिनिकमा सम्पर्क गर्नुहोस्।');
  } else {
    lines.push('');
    lines.push('Please contact the clinic immediately if you notice unexpected blistering, severe swelling, or dark spots.');
  }
  return lines.join('\n');
}

/**
 * Psoriasis Area and Severity Index (PASI, 0.0 – 72.0).
 * Weights: Head (0.1), Upper Limbs (0.2), Trunk (0.3), Lower Limbs (0.4).
 * Each region: (Erythema + Induration + Desquamation [0..4 each]) * Area [0..6].
 */
export interface PasiRegion {
  erythema: number;
  induration: number;
  desquamation: number;
  area: number; // 0..6
}

export interface PasiInput {
  head: PasiRegion;
  upperLimbs: PasiRegion;
  trunk: PasiRegion;
  lowerLimbs: PasiRegion;
}

export interface PasiResult {
  score: number;
  severity: 'Clear' | 'Mild (<5)' | 'Moderate (5–10)' | 'Severe (>10)';
  summaryLine: string;
}

export function calculatePasi(input: PasiInput): PasiResult {
  const c4 = (n: number) => Math.max(0, Math.min(4, Math.round(n || 0)));
  const c6 = (n: number) => Math.max(0, Math.min(6, Math.round(n || 0)));
  const reg = (r: PasiRegion, w: number) => w * (c4(r.erythema) + c4(r.induration) + c4(r.desquamation)) * c6(r.area);
  const raw = reg(input.head, 0.1) + reg(input.upperLimbs, 0.2) + reg(input.trunk, 0.3) + reg(input.lowerLimbs, 0.4);
  const score = Math.round(raw * 10) / 10;
  let severity: PasiResult['severity'] = 'Clear';
  if (score > 10) severity = 'Severe (>10)';
  else if (score >= 5) severity = 'Moderate (5–10)';
  else if (score > 0) severity = 'Mild (<5)';
  return {
    score,
    severity,
    summaryLine: `PASI Psoriasis Score: ${score.toFixed(1)}/72 (${severity})`,
  };
}

/**
 * Dermatology Life Quality Index (DLQI, 0 – 30) — Finlay & Khan.
 * 10 questions scored 0..3 each.
 */
export interface DlqiResult {
  score: number;
  band: string;
  summaryLine: string;
}

export function calculateDlqi(answers: number[]): DlqiResult {
  const score = answers.slice(0, 10).reduce((s, v) => s + Math.max(0, Math.min(3, Math.round(v || 0))), 0);
  let band = 'No effect on patient life';
  if (score >= 21) band = 'Extremely large effect';
  else if (score >= 11) band = 'Very large effect';
  else if (score >= 6) band = 'Moderate effect';
  else if (score >= 2) band = 'Small effect';
  return {
    score,
    band,
    summaryLine: `DLQI Quality-of-Life Score: ${score}/30 (${band})`,
  };
}

/**
 * Hair Loss Staging & Trichoscopy Follicular Density Assessment.
 */
export interface TrichoscopyInput {
  stage: string;
  frontalDensityFuCm2: number;
  crownDensityFuCm2: number;
  donorDensityFuCm2: number;
  miniaturizationPct: number;
  pullTestPositive: boolean;
}

export function formatTrichoscopySummary(input: TrichoscopyInput): string {
  const pull = input.pullTestPositive ? 'Hair Pull Test: Positive' : 'Hair Pull Test: Negative';
  return `Trichoscopy (${input.stage}) · Density FU/cm² — Frontal: ${input.frontalDensityFuCm2}, Crown: ${input.crownDensityFuCm2}, Donor: ${input.donorDensityFuCm2} · Miniaturization: ${input.miniaturizationPct}% · ${pull}`;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
