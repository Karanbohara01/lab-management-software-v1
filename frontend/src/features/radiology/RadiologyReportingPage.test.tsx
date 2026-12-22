import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { RadiologyReportingPage } from './RadiologyReportingPage';
import { radiologyApi } from './api';
import { settingsApi } from '@/features/settings/api';

/**
 * The reporting workstation used to fabricate a study whenever PACS had none for an order: an
 * invented accession number, invented kVp/mAs, status ACQUIRED, the real patient's name and MRN —
 * and a stock photograph of a stranger's chest from the internet as the image. A radiologist could
 * then dictate findings against it and sign the report. These tests pin the replacement behaviour:
 * no study, no form.
 */

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({
    hasPermission: () => true,
    user: { id: 1, username: 'rad', fullName: 'Om Prakash Jha' },
  }),
}));

vi.mock('./RadiologyHeader', () => ({ RadiologyHeader: () => <div /> }));
vi.mock('./RadiologyReportPrint', () => ({ RadiologyReportPrint: () => <div /> }));
vi.mock('./RadiologyStudyViewer', () => ({
  RadiologyStudyViewer: () => <div data-testid="study-viewer" />,
}));

vi.mock('./api', () => ({
  radiologyApi: {
    orders: { list: vi.fn() },
    templates: { list: vi.fn() },
    studies: { list: vi.fn() },
    reports: { byStudy: vi.fn(), save: vi.fn() },
  },
}));

vi.mock('@/features/settings/api', () => ({
  settingsApi: { getReportSignatories: vi.fn() },
}));

const ORDER = {
  id: 7,
  orderNumber: 'RAD-2026-0007',
  patientName: 'Sunita Adhikari',
  patientMrn: 'MRN-10518',
  patientAgeGender: '28Y / F',
  clinicalIndication: 'Epigastric fullness',
  status: 'ORDERED',
  urgency: 'ROUTINE',
  createdAt: '2026-12-01T04:00:00Z',
  items: [{ id: 1, modalityCode: 'USG', procedureName: 'USG Whole Abdomen' }],
};

const ACQUIRED_STUDY = {
  id: 31,
  orderId: 7,
  accessionNumber: 'ACC-RAD-9001',
  modalityCode: 'USG',
  bodyPart: 'ABDOMEN',
  studyDate: '2026-12-01T05:00:00Z',
  status: 'ACQUIRED',
  patientName: 'Sunita Adhikari',
  patientMrn: 'MRN-10518',
  images: [{ id: 5, imageType: 'JPEG', imageUrl: '/pacs/31/1.jpg', instanceNumber: 1 }],
};

/**
 * A data router, not `MemoryRouter`: the page now guards a half-dictated report with
 * `useUnsavedChanges`, and react-router's `useBlocker` only exists inside a data router.
 */
function renderPage() {
  const router = createMemoryRouter(
    [{ path: '/app/radiology/reporting', element: <RadiologyReportingPage /> }],
    { initialEntries: ['/app/radiology/reporting?orderId=7'] },
  );
  return render(<RouterProvider router={router} />);
}

describe('RadiologyReportingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(radiologyApi.orders.list).mockResolvedValue({ content: [ORDER] } as never);
    vi.mocked(radiologyApi.templates.list).mockResolvedValue([] as never);
    vi.mocked(radiologyApi.reports.byStudy).mockRejectedValue(new Error('no report'));
    vi.mocked(settingsApi.getReportSignatories).mockResolvedValue([] as never);
  });

  it('refuses to open the reporting form when the order has no acquired study', async () => {
    vi.mocked(radiologyApi.studies.list).mockResolvedValue({ content: [] } as never);

    renderPage();

    // The empty state, and with it the explicit statement that nothing was acquired.
    await waitFor(() => {
      expect(screen.getByTestId('radiology-no-study')).toBeInTheDocument();
      expect(screen.getByText(/No images have been acquired for this study/i)).toBeInTheDocument();
    });

    // No findings/impression inputs, so nothing can be dictated or signed.
    expect(screen.queryByPlaceholderText(/Summary conclusion/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Detailed Findings/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('study-viewer')).not.toBeInTheDocument();

    // And the sign-off action cannot be reached.
    expect(screen.getByRole('button', { name: /Sign Off & Verify/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Save Draft/i })).toBeDisabled();
  });

  it('opens the form once PACS actually holds an acquired study', async () => {
    vi.mocked(radiologyApi.studies.list).mockResolvedValue({ content: [ACQUIRED_STUDY] } as never);

    renderPage();

    expect(await screen.findByTestId('study-viewer')).toBeInTheDocument();
    expect(screen.queryByTestId('radiology-no-study')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign Off & Verify/i })).not.toBeDisabled();
  });

  it('never pre-fills a radiologist name or council registration', async () => {
    vi.mocked(radiologyApi.studies.list).mockResolvedValue({ content: [ACQUIRED_STUDY] } as never);

    renderPage();

    const nameField = await screen.findByPlaceholderText(/Name of the radiologist signing/i);
    const nmcField = screen.getByPlaceholderText(/Council registration/i);
    expect(nameField).toHaveValue('');
    expect(nmcField).toHaveValue('');

    // The old defaults asserted a real person and a Nepal Medical Council number.
    expect(screen.queryByDisplayValue(/Subash Chandra Pokhrel/i)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('NMC-8419')).not.toBeInTheDocument();
  });

  it('fills the signing radiologist from the configured report signatory for the logged-in user', async () => {
    vi.mocked(radiologyApi.studies.list).mockResolvedValue({ content: [ACQUIRED_STUDY] } as never);
    vi.mocked(settingsApi.getReportSignatories).mockResolvedValue([
      {
        id: 3,
        title: 'Consultant Radiologist',
        signatoryName: 'Om Prakash Jha',
        qualification: 'MBBS, MD Radiodiagnosis',
        councilRegNo: '23479',
        signatureDataUri: null,
        displayOrder: 1,
      },
    ] as never);

    renderPage();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Dr. Om Prakash Jha')).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue('NMC-23479')).toBeInTheDocument();
  });

  it('leaves the comparison line empty rather than asserting there is no prior imaging', async () => {
    vi.mocked(radiologyApi.studies.list).mockResolvedValue({ content: [ACQUIRED_STUDY] } as never);

    renderPage();

    const comparison = await screen.findByPlaceholderText(/No prior relevant imaging available/i);
    expect(comparison).toHaveValue('');
  });
});
