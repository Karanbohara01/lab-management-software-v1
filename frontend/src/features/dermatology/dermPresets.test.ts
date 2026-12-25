import { describe, expect, it } from 'vitest';
import {
  DERM_CLINICAL_TEMPLATES,
  LASER_PARAMETER_PRESETS,
  buildSamePatientCompareGroups,
  checkLaserFluenceSafety,
  computePackageSavings,
  formatAmPmRegimen,
  parseAmPmRegimen,
} from './dermPresets';
import type { DermPhoto } from './types';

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
});
