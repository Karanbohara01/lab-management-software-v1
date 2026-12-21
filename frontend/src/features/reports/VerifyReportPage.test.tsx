import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { VerifyReportPage } from './VerifyReportPage';
import { reportsApi } from './api';
import type { ReportDetail } from './types';

vi.mock('./api', () => ({
  reportsApi: {
    verify: vi.fn(),
    getDocumentByToken: vi.fn(),
    downloadPdfByToken: vi.fn(),
  },
}));

vi.mock('./ReportDocument', () => ({
  ReportDocument: ({ report }: any) => (
    <div data-testid="mock-report-document">Mocked Report Document: {report.reportNumber}</div>
  ),
}));

/**
 * The page auto-loads the full document as soon as the token verifies, so every genuine-token test
 * has to answer `getDocumentByToken` — an unanswered mock resolves to `undefined` and the page
 * never finishes rendering.
 */
function makeDocument(overrides: Partial<ReportDetail> = {}): ReportDetail {
  return {
    id: 42,
    reportNumber: 'RPT-2026-0042',
    orderId: 999,
    orderNumber: 'ORD-999',
    patientId: 10,
    patientName: 'Karan Bohara',
    patientMrn: 'MRN-777',
    patientGender: 'MALE',
    patientAgeYears: 29,
    referringDoctorName: null,
    status: 'RELEASED',
    reportType: 'FINAL',
    verificationToken: 'valid-token-123',
    contentHash: 'hash-abc-123',
    signedBy: 'Dr. Sarah Jenkins',
    signerCredentials: null,
    signedAt: null,
    reportVersion: 1,
    hasCritical: false,
    generatedAt: '2026-11-20T07:00:00Z',
    generatedBy: 'admin',
    releasedAt: '2026-11-20T08:00:00Z',
    releasedBy: 'dr.jenkins',
    deliveredAt: null,
    deliveredBy: null,
    deliveryMethod: null,
    deliveryRecipient: null,
    laboratory: {
      name: 'Apex Diagnostic Laboratory',
      addressLine: null,
      city: null,
      phone: null,
      email: null,
      panNumber: null,
      accreditationNumber: null,
      reportFooter: null,
      logoDataUri: null,
      printLetterhead: true,
    },
    signatories: [],
    tests: [],
    ...overrides,
  } as ReportDetail;
}

function renderPage(token = 'valid-token-123') {
  const router = createMemoryRouter(
    [
      {
        path: '/verify/:token',
        element: <VerifyReportPage />,
      },
    ],
    {
      initialEntries: [`/verify/${token}`],
    }
  );
  return render(<RouterProvider router={router} />);
}

describe('VerifyReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders not verified alert when token is invalid or not found', async () => {
    vi.mocked(reportsApi.verify).mockResolvedValueOnce({
      valid: false,
      reportNumber: null as any,
      reportVersion: 0,
      reportType: null as any,
      status: null as any,
      patientMrn: null,
      maskedPatientName: null,
      patientGender: null,
      patientAgeYears: null,
      orderNumber: null,
      testNames: [],
      laboratoryName: null,
      laboratoryAddress: null,
      laboratoryPhone: null,
      laboratoryEmail: null,
      panNumber: null,
      accreditationNumber: null,
      contentHash: null,
      signedBy: null,
      signerCredentials: null,
      signedAt: null,
      releasedAt: null,
    });

    renderPage('invalid-token');

    await waitFor(() => {
      expect(screen.getByText('Report Not Verified')).toBeInTheDocument();
    });
    expect(screen.getByText(/No genuine record matches this verification code/i)).toBeInTheDocument();
    // Nothing is fetched for a token that does not resolve.
    expect(reportsApi.getDocumentByToken).not.toHaveBeenCalled();
  });

  it('renders genuine report details with lab branding and masked patient name', async () => {
    vi.mocked(reportsApi.verify).mockResolvedValueOnce({
      valid: true,
      reportNumber: 'RPT-2026-0042',
      reportVersion: 1,
      reportType: 'FINAL',
      status: 'RELEASED',
      patientMrn: 'MRN-777',
      maskedPatientName: 'K**** B*****',
      patientGender: 'MALE',
      patientAgeYears: 29,
      orderNumber: 'ORD-999',
      testNames: ['Complete Blood Count (CBC)', 'Lipid Panel'],
      laboratoryName: 'Apex Diagnostic Laboratory',
      laboratoryAddress: 'Baneshwor, Kathmandu',
      laboratoryPhone: '+977-1-4444444',
      laboratoryEmail: 'info@apexdx.com',
      panNumber: '304958291',
      accreditationNumber: 'NABL-MED-2026',
      contentHash: 'a1b2c3d4e5f67890abcdef1234567890abcdef12',
      signedBy: 'Dr. Sarah Jenkins',
      signerCredentials: 'MD Pathologist (NMC 12345)',
      signedAt: '2026-11-20T08:00:00Z',
      releasedAt: '2026-11-20T08:00:00Z',
    });
    vi.mocked(reportsApi.getDocumentByToken).mockResolvedValue(makeDocument());

    renderPage('valid-token-123');

    await waitFor(() => {
      expect(screen.getByText('Verified Genuine Diagnostic Report')).toBeInTheDocument();
    });

    // Wait for the auto-displayed document to settle first: the verification certificate must still
    // identify the patient by the masked name once the full document is up, not only before it.
    await waitFor(() => {
      expect(screen.getAllByTestId('mock-report-document').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Apex Diagnostic Laboratory')).toBeInTheDocument();
    expect(screen.getByText('Baneshwor, Kathmandu')).toBeInTheDocument();
    expect(screen.getByText('NABL-MED-2026')).toBeInTheDocument();
    expect(screen.getByText('RPT-2026-0042')).toBeInTheDocument();
    expect(screen.getByText('Patient Verification (Masked)')).toBeInTheDocument();
    expect(screen.getByText('K**** B*****')).toBeInTheDocument();
    expect(screen.getByText('MRN-777')).toBeInTheDocument();
    expect(screen.getByText('Complete Blood Count (CBC)')).toBeInTheDocument();
    expect(screen.getByText('Lipid Panel')).toBeInTheDocument();
    expect(screen.getByText('Dr. Sarah Jenkins')).toBeInTheDocument();
    expect(screen.getByText('a1b2c3d4e5f67890abcdef1234567890abcdef12')).toBeInTheDocument();
  });

  it('auto-displays the full diagnostic document and lets it be hidden and shown again', async () => {
    vi.mocked(reportsApi.verify).mockResolvedValue({
      valid: true,
      reportNumber: 'RPT-2026-0042',
      reportVersion: 1,
      reportType: 'FINAL',
      status: 'RELEASED',
      patientMrn: 'MRN-777',
      maskedPatientName: 'K**** B*****',
      patientGender: 'MALE',
      patientAgeYears: 29,
      orderNumber: 'ORD-999',
      testNames: ['Complete Blood Count (CBC)'],
      laboratoryName: 'Apex Diagnostic Laboratory',
      laboratoryAddress: null,
      laboratoryPhone: null,
      laboratoryEmail: null,
      panNumber: null,
      accreditationNumber: null,
      contentHash: 'hash-abc-123',
      signedBy: 'Dr. Sarah Jenkins',
      signerCredentials: null,
      signedAt: null,
      releasedAt: null,
    });

    vi.mocked(reportsApi.getDocumentByToken).mockResolvedValue(makeDocument());

    renderPage('valid-token-123');

    // No click needed any more: scanning the QR code shows the document itself.
    await waitFor(() => {
      expect(reportsApi.getDocumentByToken).toHaveBeenCalledWith('valid-token-123');
      expect(screen.getByText(/Official Diagnostic Report Preview/)).toBeInTheDocument();
      expect(screen.getAllByText(/Mocked Report Document: RPT-2026-0042/i).length).toBeGreaterThanOrEqual(1);
    });

    // The toolbar toggle now hides the already-loaded document…
    fireEvent.click(screen.getByText('Hide Full Document'));
    await waitFor(() => {
      expect(screen.queryByText(/Official Diagnostic Report Preview/)).not.toBeInTheDocument();
    });

    // …and brings it back without a second fetch.
    fireEvent.click(screen.getByText('View Diagnostic Document'));
    await waitFor(() => {
      expect(screen.getByText(/Official Diagnostic Report Preview/)).toBeInTheDocument();
    });
    expect(reportsApi.getDocumentByToken).toHaveBeenCalledTimes(1);
  });

  it('triggers browser print when print button is clicked', async () => {
    vi.mocked(reportsApi.verify).mockResolvedValueOnce({
      valid: true,
      reportNumber: 'RPT-2026-0042',
      reportVersion: 1,
      reportType: 'FINAL',
      status: 'RELEASED',
      patientMrn: 'MRN-777',
      maskedPatientName: 'K**** B*****',
      patientGender: 'MALE',
      patientAgeYears: 29,
      orderNumber: 'ORD-999',
      testNames: [],
      laboratoryName: null,
      laboratoryAddress: null,
      laboratoryPhone: null,
      laboratoryEmail: null,
      panNumber: null,
      accreditationNumber: null,
      contentHash: null,
      signedBy: null,
      signerCredentials: null,
      signedAt: null,
      releasedAt: null,
    });
    vi.mocked(reportsApi.getDocumentByToken).mockResolvedValue(makeDocument());

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    renderPage('valid-token-123');

    // Print lives in the action toolbar, which the auto-displayed document is appended below.
    await waitFor(() => {
      expect(screen.getByText('Print')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Print'));
    await waitFor(() => {
      expect(printSpy).toHaveBeenCalled();
    });

    printSpy.mockRestore();
  });

  it('downloads the laboratory PDF for the scanned token', async () => {
    // Whoever scanned the QR — the patient, or a clinic that received this report — nearly always
    // wants the file, not a print of this page. Before the server could render one, there was no
    // file to offer.
    vi.mocked(reportsApi.verify).mockResolvedValue({
      found: true,
      valid: true,
      reportNumber: 'RPT-2083-000412',
      reportVersion: 1,
      reportType: 'FINAL',
      status: 'RELEASED',
      patientMrn: 'P000007',
      patientGender: 'FEMALE',
      patientAgeYears: 34,
      orderNumber: 'ORD000412',
      testNames: ['CBC'],
      panNumber: null,
      accreditationNumber: null,
      contentHash: 'abc',
      signedBy: 'Dr. R. Pandey',
      signerCredentials: null,
      signedAt: null,
      releasedAt: null,
    });
    vi.mocked(reportsApi.getDocumentByToken).mockResolvedValue(
      makeDocument({ reportNumber: 'RPT-2083-000412', orderNumber: 'ORD000412' })
    );
    vi.mocked(reportsApi.downloadPdfByToken).mockResolvedValue(undefined);

    renderPage('valid-token-123');

    // Download PDF sits in the same toolbar, which survives the auto-displayed document.
    await waitFor(() => {
      expect(screen.getByText('Download PDF')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Download PDF'));

    await waitFor(() => {
      expect(reportsApi.downloadPdfByToken).toHaveBeenCalledWith(
        'valid-token-123',
        'RPT-2083-000412',
        'CONTINUOUS',
        true,
      );
    });

    fireEvent.click(screen.getByText('Without Letterhead'));
    fireEvent.click(screen.getByText('Download PDF'));

    await waitFor(() => {
      expect(reportsApi.downloadPdfByToken).toHaveBeenCalledWith(
        'valid-token-123',
        'RPT-2083-000412',
        'CONTINUOUS',
        false,
      );
    });
  });
});
