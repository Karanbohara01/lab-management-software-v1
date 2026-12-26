import { describe, expect, it } from 'vitest';
import {
  NEPAL_DENTAL_PROTOCOL_LIBRARY,
  buildDentalWhatsAppCareMessage,
  buildDentalWhatsAppPostOpMessage,
  buildDentalWhatsAppRecallMessage,
  buildDentalWhatsAppUrl,
  computeDentalPackageSavings,
  draftTreatmentPlanFromOdontogram,
  getDentalConsentProfile,
  getDentalPostOpProfile,
  groupActiveDentalPackages,
  summarizeOdontogram,
} from './dentalPresets';
import type { DentalTreatment, DentalVisit, ToothChartEntry } from './types';

describe('dentalPresets', () => {
  it('computes DMFT and tooth status breakdown accurately from odontogram', () => {
    const chart: Record<string, ToothChartEntry> = {
      '16': { fdi: '16', status: 'CARIES', surfaces: ['M', 'O'], notes: 'Deep caries' },
      '26': { fdi: '26', status: 'FILLED', surfaces: ['O'] },
      '36': { fdi: '36', status: 'MISSING', surfaces: [] },
      '46': { fdi: '46', status: 'RCT', surfaces: [] },
      '48': { fdi: '48', status: 'EXTRACTION_NEEDED', surfaces: [] },
      '55': { fdi: '55', status: 'CARIES', surfaces: ['O'] },
    };

    const summary = summarizeOdontogram(chart);
    expect(summary.decayed).toBe(2);
    expect(summary.missing).toBe(1);
    expect(summary.filled).toBe(1);
    expect(summary.rct).toBe(1);
    expect(summary.extractions).toBe(1);
    expect(summary.dmft).toBe(4);
    expect(summary.totalCharted).toBe(6);

    const plan = draftTreatmentPlanFromOdontogram(chart);
    expect(plan).toContain('Extraction advised: #48');
    expect(plan).toContain('Root Canal Therapy (RCT) + Post-Endo Crown: #46');
    expect(plan).toContain('Composite Restoration / Caries excavation: #16(MO), #55(O)');
  });

  it('groups multi-session ortho/implant dental packages and tracks dues accurately', () => {
    const base: DentalTreatment = {
      id: 1,
      sessionNumber: 'DEN-001',
      visitId: 1,
      patientId: 20,
      patientName: 'Ramesh Karki',
      patientMrn: 'P00020',
      procedureId: 5,
      procedureName: 'Fixed Metal Braces (MBT)',
      category: 'ORTHODONTICS',
      packageCode: 'ORTHO-2026-01',
      sessionIndex: 1,
      totalSessions: 15,
      toothNumbers: null,
      toothSurfaces: null,
      arch: 'BOTH',
      scheduledDate: '2026-11-01',
      performedAt: null,
      performedBy: 'Dr. Suman',
      status: 'COMPLETED',
      anesthesiaUsed: null,
      clinicalNotes: null,
      postOpInstructions: null,
      complications: null,
      consentSigned: true,
      consentSignatureData: null,
      consentSignedAt: null,
      consentSignedBy: null,
      consumableItemId: null,
      consumableQty: null,
      consumableDeducted: false,
      feeAmount: 48000,
      discountAmount: 3000,
      paidAmount: 20000,
      paymentStatus: 'PARTIAL',
      paymentMethod: 'CASH',
      invoiceId: null,
      invoiceNumber: null,
    };

    const pkgs = groupActiveDentalPackages([
      base,
      { ...base, id: 2, sessionNumber: 'DEN-002', sessionIndex: 2, scheduledDate: '2026-12-01', status: 'SCHEDULED', feeAmount: 0, discountAmount: 0, paidAmount: 0, paymentStatus: 'PAID' },
      { ...base, id: 3, sessionNumber: 'DEN-003', packageCode: null, sessionIndex: 1, totalSessions: 1 },
    ]);

    expect(pkgs).toHaveLength(1);
    const pkg = pkgs[0]!;
    expect(pkg.packageCode).toBe('ORTHO-2026-01');
    expect(pkg.completedSessions).toBe(1);
    expect(pkg.bookedSessions).toBe(2);
    expect(pkg.totalSessions).toBe(15);
    expect(pkg.totalDue).toBe(25000);
    expect(pkg.canBookNext).toBe(true);
  });

  it('calculates package savings and validates unique Nepal dental library codes', () => {
    expect(computeDentalPackageSavings(4000, 15, 48000)).toEqual({ savedAmount: 12000, savedPercent: 20 });
    expect(computeDentalPackageSavings(2000, 1, 1500)).toBeNull();

    const codes = NEPAL_DENTAL_PROTOCOL_LIBRARY.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('returns distinct category-specific consent, post-op guides & WhatsApp messages', () => {
    expect(getDentalConsentProfile('ENDODONTICS').departmentLine).toContain('Root Canal');
    expect(getDentalConsentProfile('IMPLANTOLOGY').departmentLine).toContain('Implant');
    expect(getDentalConsentProfile('ORTHODONTICS').departmentLine).toContain('Orthodontics');
    expect(getDentalPostOpProfile('ORAL_SURGERY').dos.length).toBeGreaterThanOrEqual(3);
    expect(getDentalPostOpProfile('ENDODONTICS').donts.length).toBeGreaterThanOrEqual(2);

    const visit = {
      id: 1,
      visitNumber: 'DNT-001',
      visitDate: '2026-12-26',
      patientId: 20,
      patientName: 'Ramesh Karki',
      patientMrn: 'P00020',
      patientPhone: '9841234567',
      patientAgeGender: '32Y/M',
      doctorId: 1,
      doctorName: 'Dr. Suman Shrestha',
      status: 'COMPLETED',
      visitType: 'CONSULTATION',
      chiefComplaint: 'Toothache #46',
      medicalAlerts: null,
      oralHygieneStatus: 'FAIR',
      periodontalNotes: null,
      occlusionType: 'CLASS_I',
      diagnosis: 'Irreversible Pulpitis #46',
      treatmentPlan: '1. RCT #46 + Zirconia Crown',
      odontogramJson: null,
      homeCareAdvice: 'Soft diet until crown cemented',
      followUpDate: '2027-01-02',
      consultationFee: 600,
      paidAmount: 600,
      paymentStatus: 'PAID',
      paymentMethod: 'CASH',
      invoiceId: null,
      invoiceNumber: null,
      createdAt: '2026-12-26T08:00:00Z',
    } satisfies DentalVisit;

    expect(buildDentalWhatsAppUrl('9841234567', 'Hi')).toBe('https://wa.me/9779841234567?text=Hi');
    expect(buildDentalWhatsAppCareMessage(visit)).toContain('Irreversible Pulpitis #46');
    expect(buildDentalWhatsAppRecallMessage(visit)).toContain('2027-01-02');
    expect(
      buildDentalWhatsAppPostOpMessage({
        id: 1,
        sessionNumber: 'DEN-001',
        visitId: 1,
        patientId: 20,
        patientName: 'Ramesh Karki',
        patientMrn: 'P00020',
        procedureId: 1,
        procedureName: 'Surgical Extraction',
        category: 'ORAL_SURGERY',
        packageCode: null,
        sessionIndex: 1,
        totalSessions: 1,
        toothNumbers: '48',
        toothSurfaces: null,
        arch: 'LOWER',
        scheduledDate: '2026-12-26',
        performedAt: null,
        performedBy: 'Dr. Suman',
        status: 'COMPLETED',
        anesthesiaUsed: null,
        clinicalNotes: null,
        postOpInstructions: 'Bite gauze 45m',
        complications: null,
        consentSigned: true,
        consentSignatureData: null,
        consentSignedAt: null,
        consentSignedBy: null,
        consumableItemId: null,
        consumableQty: null,
        consumableDeducted: false,
        feeAmount: 6500,
        discountAmount: 0,
        paidAmount: 6500,
        paymentStatus: 'PAID',
        paymentMethod: 'CASH',
        invoiceId: null,
        invoiceNumber: null,
      }),
    ).toContain('Tooth #48');
  });
});
