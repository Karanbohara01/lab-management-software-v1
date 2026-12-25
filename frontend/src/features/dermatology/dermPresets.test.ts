import { describe, expect, it } from 'vitest';
import {
  DERM_CLINICAL_TEMPLATES,
  LASER_PARAMETER_PRESETS,
  buildSamePatientCompareGroups,
  checkLaserFluenceSafety,
  computePackageSavings,
  formatAmPmRegimen,
  groupActivePackages,
  parseAmPmRegimen,
} from './dermPresets';
import { summarizeInjectionTotals } from './InjectionMapEditor';
import type { DermPhoto, DermSession } from './types';

function makePhoto(overrides: Partial<DermPhoto>): DermPhoto {
  return {
    id: 1,
    visitId: null,
    sessionId: null,
    patientId: 10,
    patientName: 'Sita Sharma',
    patientMrn: 'P000010',
    phase: 'BEFORE',
    bodyArea: 'Malar cheeks',
    caption: null,
    takenDate: '2026-12-01',
    fileName: 'photo.jpg',
    fileType: 'image/jpeg',
    fileSizeBytes: 12000,
    createdAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('dermPresets', () => {
  it('round-trips structured AM / PM skincare regimen cleanly', () => {
    const firstTpl = DERM_CLINICAL_TEMPLATES[0]!;
    const original = firstTpl.amPm;
    const formatted = formatAmPmRegimen(original);
    expect(formatted).toContain('AM (Morning):');
    expect(formatted).toContain('PM (Night):');

    const parsed = parseAmPmRegimen(formatted);
    expect(parsed.amCleanser).toBe(original.amCleanser);
    expect(parsed.amSerum).toBe(original.amSerum);
    expect(parsed.amMoisturizer).toBe(original.amMoisturizer);
    expect(parsed.amSunscreen).toBe(original.amSunscreen);
    expect(parsed.pmCleanser).toBe(original.pmCleanser);
    expect(parsed.pmTreatment).toBe(original.pmTreatment);
    expect(parsed.pmMoisturizer).toBe(original.pmMoisturizer);
    expect(parsed.extraNotes).toBe(original.extraNotes);
  });

  it('preserves legacy unstructured home-care notes when parsing', () => {
    const parsed = parseAmPmRegimen('Apply sunscreen daily and avoid scrubs');
    expect(parsed.extraNotes).toBe('Apply sunscreen daily and avoid scrubs');
    expect(parsed.amCleanser).toBe('');
  });

  it('flags unsafe laser parameters for Fitzpatrick IV-VI and passes safe defaults', () => {
    expect(checkLaserFluenceSafety('532 nm', '1.5', 'Q-Switched Nd:YAG')?.level).toBe('warning');
    expect(checkLaserFluenceSafety('1064 nm', '5.0', 'Q-Switched Nd:YAG')?.level).toBe('warning');
    expect(checkLaserFluenceSafety('808 nm', '24', 'Diode Laser')?.level).toBe('caution');
    expect(checkLaserFluenceSafety('10600 nm', '32', 'Fractional CO2')?.level).toBe('warning');

    // Every built-in preset must be safe by default
    for (const preset of LASER_PARAMETER_PRESETS) {
      expect(checkLaserFluenceSafety(preset.wavelengthNm, preset.fluenceJCm2, preset.deviceUsed)).toBeNull();
    }
  });

  it('calculates package savings accurately', () => {
    expect(computePackageSavings(5000, 6, 24000)).toEqual({ savedAmount: 6000, savedPercent: 20 });
    expect(computePackageSavings(5000, 1, 4500)).toBeNull();
    expect(computePackageSavings(5000, 6, 30000)).toBeNull();
    expect(computePackageSavings(5000, 6, null)).toBeNull();
  });

  it('never pairs BEFORE and AFTER photos across two different patients', () => {
    const photos: DermPhoto[] = [
      makePhoto({ id: 1, patientId: 101, patientName: 'Patient A', phase: 'BEFORE', takenDate: '2026-12-01' }),
      makePhoto({ id: 2, patientId: 202, patientName: 'Patient B', phase: 'AFTER', takenDate: '2026-12-15' }),
    ];
    expect(buildSamePatientCompareGroups(photos)).toHaveLength(0);
  });

  it('pairs oldest BEFORE with newest AFTER for the same patient', () => {
    const photos: DermPhoto[] = [
      makePhoto({ id: 1, patientId: 101, patientName: 'Patient A', phase: 'BEFORE', takenDate: '2026-11-01' }),
      makePhoto({ id: 2, patientId: 101, patientName: 'Patient A', phase: 'FOLLOW_UP', takenDate: '2026-11-21' }),
      makePhoto({ id: 3, patientId: 101, patientName: 'Patient A', phase: 'AFTER', takenDate: '2026-12-15' }),
      makePhoto({ id: 4, patientId: 202, patientName: 'Patient B', phase: 'BEFORE', takenDate: '2026-12-10' }),
    ];
    const groups = buildSamePatientCompareGroups(photos);
    expect(groups).toHaveLength(1);
    const firstGroup = groups[0]!;
    expect(firstGroup.patientId).toBe(101);
    expect(firstGroup.defaultBefore.id).toBe(1);
    expect(firstGroup.defaultAfter.id).toBe(3);
  });

  it('groups active multi-session laser packages and tracks remaining sessions & dues', () => {
    const baseSession: DermSession = {
      id: 1,
      sessionNumber: 'LAS-001',
      visitId: 1,
      patientId: 10,
      patientName: 'Asha Thapa',
      patientMrn: 'P00010',
      procedureId: 1,
      procedureName: 'Diode LHR Full Face',
      category: 'LASER',
      packageCode: 'PKG-LHR-01',
      sessionIndex: 1,
      totalSessions: 6,
      scheduledDate: '2026-11-01',
      performedAt: null,
      performedBy: 'Dr. Namita',
      status: 'COMPLETED',
      bodyArea: 'Full Face',
      deviceUsed: 'Diode 808nm',
      fluenceJCm2: '12',
      pulseWidthMs: '30',
      spotSizeMm: '12x12',
      wavelengthNm: '808 nm',
      passesCount: 2,
      coolingMethod: 'Sapphire',
      consentSigned: true,
      consentSignatureData: null,
      consentSignedAt: null,
      consentSignedBy: null,
      patchTestDone: true,
      postCareNotes: null,
      adverseReaction: null,
      consumableItemId: null,
      consumableQty: null,
      consumableDeducted: false,
      injectionMapJson: null,
      feeAmount: 22000,
      discountAmount: 2000,
      paidAmount: 15000,
      paymentStatus: 'PARTIAL',
      paymentMethod: 'CASH',
      invoiceId: null,
      invoiceNumber: null,
    };

    const sessions: DermSession[] = [
      baseSession,
      { ...baseSession, id: 2, sessionNumber: 'LAS-002', sessionIndex: 2, scheduledDate: '2026-12-01', status: 'SCHEDULED', feeAmount: 0, discountAmount: 0, paidAmount: 0, paymentStatus: 'PAID' },
      { ...baseSession, id: 3, sessionNumber: 'LAS-003', packageCode: null, sessionIndex: 1, totalSessions: 1 },
    ];

    const pkgs = groupActivePackages(sessions);
    expect(pkgs).toHaveLength(1);
    const pkg = pkgs[0]!;
    expect(pkg.packageCode).toBe('PKG-LHR-01');
    expect(pkg.completedSessions).toBe(1);
    expect(pkg.bookedSessions).toBe(2);
    expect(pkg.totalSessions).toBe(6);
    expect(pkg.totalDue).toBe(5000);
    expect(pkg.canBookNext).toBe(true);
  });

  it('sums Botox units and filler/PRP mL accurately across mapped sites', () => {
    const totals = summarizeInjectionTotals([
      { id: '1', x: 50, y: 40, zone: 'Glabella', units: '4U', view: 'face' },
      { id: '2', x: 45, y: 38, zone: 'Glabella', units: '4u', view: 'face' },
      { id: '3', x: 50, y: 65, zone: 'Lips', units: '0.5 ml', view: 'face' },
      { id: '4', x: 50, y: 30, zone: 'Mid-Scalp', units: '1.5mL', view: 'scalp' },
    ]);
    expect(totals).toEqual({ totalUnits: 8, totalMl: 2, siteCount: 4 });
  });
});
