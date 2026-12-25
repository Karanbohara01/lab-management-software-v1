import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppPostLaserMessage,
  buildWhatsAppSkincareMessage,
  buildWhatsAppUrl,
  calculateBsa,
  calculateGags,
  calculateIsotretinoin,
  calculateMmasi,
  normalizeWhatsAppPhone,
} from './dermScoring';
import {
  NEPAL_DERM_PROTOCOL_LIBRARY,
  buildWhatsAppFollowUpReminder,
  getAftercareProfileForCategory,
  getConsentProfileForCategory,
} from './dermConsentClauses';
import type { DermSession, DermVisit } from './types';

describe('dermScoring', () => {
  it('computes GAGS acne score and severity tiers accurately', () => {
    expect(
      calculateGags({ forehead: 0, rightCheek: 0, leftCheek: 0, nose: 0, chin: 0, chestBack: 0 }),
    ).toEqual({ score: 0, severity: 'None', summaryLine: 'GAGS Acne Score: 0/44 (None)' });

    // Mild: 1*2 + 1*2 + 1*2 = 6
    expect(
      calculateGags({ forehead: 1, rightCheek: 1, leftCheek: 1, nose: 0, chin: 0, chestBack: 0 }).severity,
    ).toBe('Mild');

    // Moderate: 2*2 + 2*2 + 2*2 + 2*1 + 2*1 + 2*3 = 22
    const mod = calculateGags({ forehead: 2, rightCheek: 2, leftCheek: 2, nose: 2, chin: 2, chestBack: 2 });
    expect(mod.score).toBe(22);
    expect(mod.severity).toBe('Moderate');

    // Very Severe: max 44
    const max = calculateGags({ forehead: 4, rightCheek: 4, leftCheek: 4, nose: 4, chin: 4, chestBack: 4 });
    expect(max.score).toBe(44);
    expect(max.severity).toBe('Very Severe');
  });

  it('computes mMASI melasma score accurately (0 to 24.0)', () => {
    const max = calculateMmasi({
      forehead: { area: 6, darkness: 4 },
      leftMalar: { area: 6, darkness: 4 },
      rightMalar: { area: 6, darkness: 4 },
      chin: { area: 6, darkness: 4 },
    });
    expect(max.score).toBe(24);
    expect(max.severity).toBe('Severe');

    // 0.3*(2*2) + 0.3*(3*2) + 0.3*(3*2) + 0.1*(0) = 1.2 + 1.8 + 1.8 = 4.8 (Mild)
    const mild = calculateMmasi({
      forehead: { area: 2, darkness: 2 },
      leftMalar: { area: 3, darkness: 2 },
      rightMalar: { area: 3, darkness: 2 },
      chin: { area: 0, darkness: 0 },
    });
    expect(mild.score).toBe(4.8);
    expect(mild.severity).toBe('Mild');
  });

  it('normalizes Nepali mobile numbers for WhatsApp links', () => {
    expect(normalizeWhatsAppPhone('9841-234567')).toBe('9779841234567');
    expect(normalizeWhatsAppPhone('09841234567')).toBe('9779841234567');
    expect(normalizeWhatsAppPhone('+977 974-7214634')).toBe('9779747214634');
    expect(normalizeWhatsAppPhone('')).toBe('');
    expect(buildWhatsAppUrl('9841234567', 'Hello')).toBe('https://wa.me/9779841234567?text=Hello');
  });

  it('formats AM/PM skincare and post-laser WhatsApp messages cleanly', () => {
    const visit = {
      id: 1,
      visitNumber: 'DRM-001',
      visitDate: '2026-12-26',
      patientId: 10,
      patientName: 'Sita Gurung',
      patientMrn: 'P00010',
      patientPhone: '9841234567',
      patientAgeGender: '29Y/F',
      doctorId: 2,
      doctorName: 'Dr. Namita Giri',
      status: 'COMPLETED',
      visitType: 'CONSULTATION',
      fitzpatrickType: 'TYPE_IV',
      skinType: 'COMBINATION',
      hairScalpType: null,
      chiefComplaint: 'Melasma',
      lesionLocation: 'Cheeks',
      lesionMorphology: 'Macules',
      dermoscopyFindings: null,
      diagnosis: 'Epidermal Melasma',
      treatmentPlan: 'Q-Switch 1064nm x4',
      homeCareRegimen:
        'AM (Morning): 1. Cleanser: Gentle wash → 4. Sunscreen: SPF 50+\nPM (Night): 2. Treatment / Active: Azelaic 20%',
      sunscreenAdvice: 'Reapply q3h',
      followUpDate: '2027-01-16',
      consultationFee: 800,
      paidAmount: 800,
      paymentStatus: 'PAID',
      paymentMethod: 'CASH',
      invoiceId: null,
      invoiceNumber: null,
      createdAt: '2026-12-26T05:00:00Z',
    } satisfies DermVisit;

    const msg = buildWhatsAppSkincareMessage(visit, 'Hair & Skin Care Laser Hospital');
    expect(msg).toContain('Sita Gurung');
    expect(msg).toContain('*AM · Morning Routine*');
    expect(msg).toContain('*PM · Night Routine*');
    expect(msg).toContain('2027-01-16');

    const session = {
      id: 5,
      sessionNumber: 'LAS-005',
      visitId: 1,
      patientId: 10,
      patientName: 'Sita Gurung',
      patientMrn: 'P00010',
      procedureId: 2,
      procedureName: 'Q-Switch Laser Toning',
      category: 'LASER',
      packageCode: 'PKG-1',
      sessionIndex: 2,
      totalSessions: 4,
      scheduledDate: '2026-12-26',
      performedAt: null,
      performedBy: 'Dr. Namita Giri',
      status: 'COMPLETED',
      bodyArea: 'Full Face',
      deviceUsed: 'Q-Switch Nd:YAG',
      fluenceJCm2: '1.8',
      pulseWidthMs: null,
      spotSizeMm: '8',
      wavelengthNm: '1064 nm',
      passesCount: 3,
      coolingMethod: 'Air',
      consentSigned: true,
      consentSignatureData: null,
      consentSignedAt: null,
      consentSignedBy: null,
      patchTestDone: true,
      postCareNotes: 'Apply SPF 50+ and avoid steam for 48 hours.',
      adverseReaction: null,
      consumableItemId: null,
      consumableQty: null,
      consumableDeducted: false,
      injectionMapJson: null,
      feeAmount: 5000,
      discountAmount: 0,
      paidAmount: 5000,
      paymentStatus: 'PAID',
      paymentMethod: 'CASH',
      invoiceId: null,
      invoiceNumber: null,
    } satisfies DermSession;

    const laserMsg = buildWhatsAppPostLaserMessage(session);
    expect(laserMsg).toContain('Q-Switch Laser Toning');
    expect(laserMsg).toContain('Session 2/4');
    expect(laserMsg).toContain('Apply SPF 50+');

    const reminder = buildWhatsAppFollowUpReminder(visit);
    expect(reminder).toContain('2027-01-16');
    expect(reminder).toContain('Epidermal Melasma');
  });

  it('returns distinct category-specific informed consent clauses and unique Nepal library codes', () => {
    expect(getConsentProfileForCategory('HAIR_PRP').departmentLine).toContain('PRP');
    expect(getConsentProfileForCategory('INJECTABLE').departmentLine).toContain('Injectables');
    expect(getConsentProfileForCategory('PEEL').departmentLine).toContain('Chemical Peel');
    expect(getConsentProfileForCategory('SURGICAL').departmentLine).toContain('Dermatosurgery');
    expect(getConsentProfileForCategory('LASER').clauses.length).toBeGreaterThanOrEqual(4);

    const codes = NEPAL_DERM_PROTOCOL_LIBRARY.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('computes Isotretinoin cumulative dose and BSA% accurately', () => {
    // 60 kg, 20 mg/day, 6 months => 3600 mg => 60 mg/kg => 50% of 120 mg/kg target (6 months remaining)
    const iso = calculateIsotretinoin({ weightKg: 60, dailyDoseMg: 20, monthsCompleted: 6, targetMgPerKg: 120 });
    expect(iso.cumulativeMg).toBe(3600);
    expect(iso.cumulativeMgPerKg).toBe(60);
    expect(iso.percentComplete).toBe(50);
    expect(iso.monthsRemaining).toBe(6);

    const bsa = calculateBsa({
      headNeck: 2,
      anteriorTrunk: 5,
      posteriorTrunk: 4,
      leftArm: 1,
      rightArm: 0,
      leftLeg: 0,
      rightLeg: 0,
      genitalia: 0,
    });
    expect(bsa.totalPercent).toBe(12);
    expect(bsa.severity).toBe('Severe (>10%)');

    expect(getAftercareProfileForCategory('HAIR_PRP').dos.length).toBeGreaterThanOrEqual(3);
    expect(getAftercareProfileForCategory('LASER').donts.length).toBeGreaterThanOrEqual(3);
  });
});
