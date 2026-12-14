import { describe, expect, it } from 'vitest';
import { councilRegistration, signatoryName, signatoryRole } from './signatory';

/**
 * These came from one lab's three rows for the same pathologist: "Om Prakash Jha" / "23479" on the
 * case, "Dr.Om prakash jha" / "NMC-123" on another, and "NMC-23479" correct in the master. The
 * report has to read the same whichever row it was printed from.
 */
describe('signatoryName', () => {
  it('adds the title a clinician expects on a signed report', () => {
    expect(signatoryName('Om Prakash Jha')).toBe('Dr. Om Prakash Jha');
  });

  it('never doubles a title that is already there', () => {
    expect(signatoryName('Dr. Om Prakash Jha')).toBe('Dr. Om Prakash Jha');
    expect(signatoryName('Prof. Ramesh Shah')).toBe('Prof. Ramesh Shah');
  });

  it('repairs the missing space in "Dr.Om"', () => {
    expect(signatoryName('Dr.Om prakash jha')).toBe('Dr. Om prakash jha');
    expect(signatoryName('DR Om Prakash Jha')).toBe('Dr. Om Prakash Jha');
  });

  it('leaves other titles exactly as typed', () => {
    expect(signatoryName('Assoc. Prof. Sita Rai')).toBe('Assoc. Prof. Sita Rai');
  });

  /** A blank name must not print a bare "Dr." — the caller skips the line instead. */
  /**
   * Not every signatory is a physician. One lab's second signatory is a lab technologist recorded
   * as "Mr" with an NHPC number, and printing "Dr." over his name on a clinical report would state
   * a medical qualification he does not hold.
   */
  it('respects a non-medical title instead of asserting Dr.', () => {
    expect(signatoryName('Ramuji Psd Yadav', 'Mr')).toBe('Mr. Ramuji Psd Yadav');
    expect(signatoryName('Sita Rai', 'Mrs.')).toBe('Mrs. Sita Rai');
    expect(signatoryName('Anita Thapa', 'Ms')).toBe('Ms. Anita Thapa');
  });

  it('still titles a doctor, and a clinical role still means doctor', () => {
    expect(signatoryName('Om Prakash Jha', 'Dr')).toBe('Dr. Om Prakash Jha');
    expect(signatoryName('Om Prakash Jha', 'Consultant Pathologist')).toBe('Dr. Om Prakash Jha');
    expect(signatoryName('Om Prakash Jha')).toBe('Dr. Om Prakash Jha');
  });

  it('returns null for a blank name', () => {
    expect(signatoryName(null)).toBeNull();
    expect(signatoryName('   ')).toBeNull();
  });
});

describe('councilRegistration', () => {
  it('names the register a bare number belongs to', () => {
    expect(councilRegistration('23479')).toBe('NMC-23479');
  });

  it('leaves a registration that already carries its prefix', () => {
    expect(councilRegistration('NMC-23479')).toBe('NMC-23479');
    expect(councilRegistration('NMC 23479')).toBe('NMC 23479');
    expect(councilRegistration('NMC-123')).toBe('NMC-123');
  });

  /** Other councils sign reports too — NHPC for health professionals, NPC for pharmacists. */
  it('does not force NMC onto another council', () => {
    expect(councilRegistration('NHPC-4410')).toBe('NHPC-4410');
  });

  /**
   * A field holding "test" or "N/A" is not a registration, and prefixing it would have the report
   * assert one that does not exist. Seen in production on a finalised molecular case.
   */
  it('does not invent a registration out of a placeholder', () => {
    expect(councilRegistration('test')).toBe('test');
    expect(councilRegistration('N/A')).toBe('N/A');
    expect(councilRegistration('pending')).toBe('pending');
  });

  /**
   * NHPC numbers a lab technologist with a single-letter series. Requiring two letters to count as
   * "already prefixed" printed A-2370 as "NMC-A-2370" — the wrong council and a mangled number.
   */
  it('leaves a single-letter register series alone', () => {
    expect(councilRegistration('A-2370')).toBe('A-2370');
    expect(councilRegistration('B 118')).toBe('B 118');
  });

  it('returns null for a blank registration', () => {
    expect(councilRegistration(null)).toBeNull();
    expect(councilRegistration('  ')).toBeNull();
  });
});

describe('signatoryRole', () => {
  /** The bug in the screenshot: "Dr. Om Prakash Jha / NMC-23479 / DR". */
  it('drops a courtesy title the name already carries', () => {
    expect(signatoryRole('Dr', 'Consultant Pathologist')).toBe('Consultant Pathologist');
    expect(signatoryRole('Dr.', 'Consultant Pathologist')).toBe('Consultant Pathologist');
  });

  it('keeps a real designation', () => {
    expect(signatoryRole('Consultant Histopathologist', 'Consultant Pathologist')).toBe(
      'Consultant Histopathologist',
    );
  });

  /** "Dr" alone is an honorific; "Dr. of Pathology" is a designation that happens to start with it. */
  it('keeps a designation that merely starts with a title', () => {
    expect(signatoryRole('Prof. of Pathology', 'Consultant Pathologist')).toBe(
      'Prof. of Pathology',
    );
  });

  it('falls back when no title was recorded', () => {
    expect(signatoryRole(null, 'Consultant Pathologist')).toBe('Consultant Pathologist');
    expect(signatoryRole('  ', 'Consultant Pathologist')).toBe('Consultant Pathologist');
  });
});
