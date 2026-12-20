import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReportDocument } from './ReportDocument';
import type { ReportDetail, ReportParameterLine, ReportTestBlock } from './types';
import type { ResultFlag } from '@/features/results/types';

// The letterhead falls back to the signed-in clinic's store; this report carries its own.
vi.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ status: 'loading', branding: null }),
}));

const COLLECTED_AT = '2026-12-11T18:15:00Z'; // 12 Dec 00:00 in Kathmandu (UTC+05:45)

function reportWith(overrides: Partial<ReportDetail>): ReportDetail {
  return {
    id: 1,
    reportNumber: 'RPT-2083-000012',
    orderId: 5,
    orderNumber: 'ORD000005',
    patientId: 7,
    patientName: 'Sarita Tamang',
    patientMrn: 'P000007',
    patientGender: 'FEMALE',
    patientAgeYears: 34,
    patientPhone: null,
    referringDoctorName: 'Dr. R. Sharma',
    status: 'RELEASED',
    reportType: 'FINAL',
    reportVersion: 1,
    hasCritical: true,
    verificationToken: null,
    contentHash: null,
    signedBy: null,
    signerCredentials: null,
    signedAt: null,
    generatedAt: COLLECTED_AT,
    generatedBy: 'labtech',
    releasedAt: null,
    releasedBy: null,
    deliveredAt: null,
    deliveredBy: null,
    deliveryMethod: null,
    deliveryRecipient: null,
    laboratory: {
      name: 'Himal Diagnostic Centre',
      addressLine: 'Lazimpat',
      city: 'Kathmandu',
      phone: '01-4411223',
      email: null,
      panNumber: '301234567',
      accreditationNumber: null,
      reportFooter: null,
      logoDataUri: null,
      printLetterhead: true,
    },
    signatories: [],
    tests: [],
    ...overrides,
  } as unknown as ReportDetail;
}

function param(name: string, flag: ResultFlag, value: string | null = '12.0'): ReportParameterLine {
  return {
    name,
    unit: 'g/dL',
    value,
    flag,
    referenceText: '11.0 – 15.0',
    comment: null,
    groupHeading: null,
  };
}

function panel(testName: string, parameters: ReportParameterLine[]): ReportTestBlock {
  return {
    testCode: testName.replace(/\s/g, '').toUpperCase(),
    testName,
    departmentName: 'Haematology',
    method: null,
    specimen: null,
    accessionNumber: null,
    collectedAt: null,
    receivedAt: null,
    comment: null,
    verifiedBy: null,
    approvedBy: null,
    approvedAt: null,
    parameters,
  };
}

describe('ReportDocument page frame', () => {
  it('puts the letterhead in a thead and the standing footer in a tfoot, so both repeat per page', () => {
    // The letterhead used to print once, at the top of page 1, leaving a two-page report's second
    // sheet with no laboratory identity at all. Pages get separated — filed, faxed, handed over
    // one at a time — and a sheet of results naming no lab is not a document anyone can act on.
    //
    // thead/tfoot repetition is the mechanism. A position:fixed running header was tried here
    // before and landed at inconsistent vertical positions per page in real print output, so
    // asserting the letterhead merely renders somewhere would not catch a regression to that.
    const { container } = render(
      <ReportDocument report={reportWith({ hasCritical: false })} isPreview />,
    );

    const thead = container.querySelector('thead');
    expect(thead?.textContent).toContain('Himal Diagnostic Centre');
    expect(thead?.textContent).toContain('RPT-2083-000012');

    const tfoot = container.querySelector('tfoot');
    expect(tfoot?.textContent).toContain('RPT-2083-000012');
    expect(tfoot?.textContent).toContain('P000007');
  });

  it('prints the laboratory name once, leaving the repeat to the print engine', () => {
    const { container } = render(
      <ReportDocument report={reportWith({ hasCritical: false })} isPreview />,
    );

    const occurrences = (container.textContent ?? '').split('Himal Diagnostic Centre').length - 1;
    expect(occurrences).toBe(1);
  });
});

describe('ReportDocument page layout', () => {
  const threeTests = [
    panel('CBC', [param('Haemoglobin', 'NORMAL')]),
    panel('Liver Function Test', [param('ALT', 'NORMAL')]),
    panel('Renal Function Test', [param('Urea', 'NORMAL')]),
  ];

  function pageBreaks(container: HTMLElement): number {
    return container.querySelectorAll('.break-before-page').length;
  }

  it('runs tests on the same sheet by default', () => {
    const { container } = render(
      <ReportDocument report={reportWith({ hasCritical: false, tests: threeTests })} isPreview />,
    );

    expect(pageBreaks(container)).toBe(0);
  });

  it('starts each test on its own sheet when asked', () => {
    // For labs that distribute results by department, or hand a referring doctor only the test
    // they asked for: a sheet has to be separable without cutting a test in half.
    const { container } = render(
      <ReportDocument
        report={reportWith({ hasCritical: false, tests: threeTests })}
        pageLayout="TEST_PER_PAGE"
        isPreview
      />,
    );

    // Two breaks for three tests — never before the first, which would open with a blank sheet.
    expect(pageBreaks(container)).toBe(2);
  });

  it('never breaks before the only test', () => {
    const { container } = render(
      <ReportDocument
        report={reportWith({ hasCritical: false, tests: [threeTests[0]!] })}
        pageLayout="TEST_PER_PAGE"
        isPreview
      />,
    );

    expect(pageBreaks(container)).toBe(0);
  });
});

describe('ReportDocument enum wording', () => {
  it('never prints the raw wire constants', () => {
    const { container } = render(
      <ReportDocument
        report={reportWith({ hasCritical: false, status: 'RELEASED', reportType: 'FINAL' })}
        isPreview
      />,
    );

    // These reach the page straight off the DTO; printed raw they read as a database dump, and
    // being outside the dictionary they stay English even on a Nepali report.
    const text = container.textContent ?? '';
    expect(text).not.toContain('FEMALE');
    expect(text).not.toContain('RELEASED');
    expect(text).toContain('Female');
    expect(text).toContain('Released');
    expect(text).toContain('Final');
  });
});

describe('ReportDocument result table', () => {
  it('marks an abnormal value with its direction, right beside the number', () => {
    render(
      <ReportDocument
        report={reportWith({
          hasCritical: false,
          tests: [panel('CBC', [param('Haemoglobin', 'LOW', '8.2'), param('Platelets', 'HIGH', '540')])],
        })}
        isPreview
      />,
    );

    expect(screen.getByText('↓')).toBeInTheDocument();
    expect(screen.getByText('↑')).toBeInTheDocument();
  });

  it('leaves the status cell blank for an in-range result', () => {
    // Labelling every normal row "Normal" spends the reader's attention on the rows that need none.
    render(
      <ReportDocument
        report={reportWith({ hasCritical: false, tests: [panel('CBC', [param('Haemoglobin', 'NORMAL')])] })}
        isPreview
      />,
    );

    expect(screen.queryByText('Normal')).not.toBeInTheDocument();
    expect(screen.getByText('Haemoglobin')).toBeInTheDocument();
  });

  it('still names the flag on a row that is out of range', () => {
    render(
      <ReportDocument
        report={reportWith({
          hasCritical: false,
          tests: [panel('CBC', [param('Haemoglobin', 'CRITICAL_LOW', '4.1')])],
        })}
        isPreview
      />,
    );

    expect(screen.getByText('Critical Low')).toBeInTheDocument();
  });
});

describe('ReportDocument times', () => {
  it('prints times in the laboratory timezone, not the reader’s', () => {
    // 18:15 UTC is already the next day in Kathmandu (+05:45). A reader elsewhere must still see
    // the date the sample was actually handled at the bench.
    const kathmanduDay = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kathmandu',
      day: 'numeric',
    }).format(new Date(COLLECTED_AT));
    const utcDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', day: 'numeric' }).format(
      new Date(COLLECTED_AT),
    );
    expect(kathmanduDay).not.toEqual(utcDay); // guards the fixture itself

    render(<ReportDocument report={reportWith({})} isPreview />);

    const reportDate = screen.getByText(/Report date/i).parentElement?.textContent ?? '';
    expect(reportDate).toContain(kathmanduDay);
  });
});

describe('ReportDocument narrative layout', () => {
  const NL = String.fromCharCode(10);

  function section(name: string, value: string | null): ReportParameterLine {
    return { name, unit: null, value, flag: 'NONE', referenceText: null, comment: null, groupHeading: null };
  }

  function smear(sections: ReportParameterLine[]): ReportTestBlock {
    return { ...panel('Peripheral Blood Smear', sections), reportLayout: 'NARRATIVE' };
  }

  it('prints prose under its heading instead of an analyte table', () => {
    render(
      <ReportDocument
        report={reportWith({
          tests: [smear([section('RBC', 'Predominantly normocytic normochromic red cells seen.')])],
        })}
      />,
    );

    expect(screen.getByText('Predominantly normocytic normochromic red cells seen.')).toBeInTheDocument();
    // The columns this format is defined by not having.
    expect(screen.queryByText('Biological Ref. Interval')).not.toBeInTheDocument();
    expect(screen.queryByText('Unit')).not.toBeInTheDocument();
    expect(screen.queryByText('Status')).not.toBeInTheDocument();
  });

  it('keeps the line breaks a pathologist typed', () => {
    const wbc = `TLC: 11,000/uL${NL}DLC: Neutrophils (34%), Lymphocytes (63%).`;
    render(<ReportDocument report={reportWith({ tests: [smear([section('WBC', wbc)])] })} />);

    // Without whitespace-pre-wrap the browser folds the newline into a space and the two lines run
    // together, which is how the WBC block used to print. The identity normalizer matters: the
    // default one collapses the newline before comparing, so it would pass either way.
    const cell = screen.getByText(wbc, { normalizer: (s) => s });
    expect(cell).toHaveClass('whitespace-pre-wrap');
    expect(cell.textContent).toContain(NL);
  });

  it('sets the impression apart from the other sections', () => {
    render(
      <ReportDocument
        report={reportWith({
          tests: [
            smear([
              section('RBC', 'Normocytic normochromic.'),
              section('Impression', 'Normocytic Normochromic Anaemia.'),
            ]),
          ],
        })}
      />,
    );

    expect(screen.getByText('Normocytic Normochromic Anaemia.')).toHaveClass('font-bold');
    expect(screen.getByText('Normocytic normochromic.')).not.toHaveClass('font-bold');
  });

  it('leaves out a section nobody filled in, and does not promise one below', () => {
    render(
      <ReportDocument
        report={reportWith({
          tests: [smear([section('RBC', 'Normocytic normochromic.'), section('Atypical Cells', null)])],
        })}
      />,
    );

    expect(screen.queryByText('Atypical Cells')).not.toBeInTheDocument();
    expect(screen.queryByText(/were not performed/)).not.toBeInTheDocument();
    expect(screen.queryByText('Not performed')).not.toBeInTheDocument();
  });

});

describe('ReportDocument unperformed parameters', () => {
  it('omits unperformed parameters, empty group headings, and the Not performed banner', () => {
    const lftTest: ReportTestBlock = {
      testCode: 'LFT',
      testName: 'LIVER FUNCTION TEST',
      departmentName: 'Biochemistry',
      method: 'Photometry',
      reportLayout: null,
      cutoffLegendJson: null,
      clinicalInterpretation: null,
      stripImageDataUri: null,
      lotNumber: null,
      incubationDate: null,
      specimen: 'BLOOD_SERUM',
      accessionNumber: 'S000010',
      collectedAt: COLLECTED_AT,
      receivedAt: COLLECTED_AT,
      comment: null,
      verifiedBy: 'S. Gurung',
      approvedBy: 'Dr. R. Pandey',
      approvedAt: COLLECTED_AT,
      parameters: [
        {
          name: 'Alkaline Phosphatase',
          unit: 'U/L',
          value: '123',
          flag: 'NORMAL',
          referenceText: '40 - 129',
          comment: null,
          groupHeading: 'LIVER ENZYMES',
        },
        {
          name: 'GGT',
          unit: 'U/L',
          value: null,
          flag: 'NONE',
          referenceText: '8 - 61',
          comment: null,
          groupHeading: 'LIVER ENZYMES',
        },
        {
          name: 'Globulin',
          unit: 'g/dL',
          value: '   ',
          flag: 'NONE',
          referenceText: '2.0 - 3.5',
          comment: null,
          groupHeading: 'EMPTY GROUP',
        },
      ],
    };

    render(<ReportDocument report={reportWith({ tests: [lftTest] })} isPreview />);

    expect(screen.getByText('Alkaline Phosphatase')).toBeInTheDocument();
    expect(screen.getByText('123')).toBeInTheDocument();
    expect(screen.getByText('LIVER ENZYMES')).toBeInTheDocument();
    expect(screen.queryByText('GGT')).not.toBeInTheDocument();
    expect(screen.queryByText('Globulin')).not.toBeInTheDocument();
    expect(screen.queryByText('EMPTY GROUP')).not.toBeInTheDocument();
    expect(screen.queryByText(/Not performed/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/were not performed/i)).not.toBeInTheDocument();
  });
});
