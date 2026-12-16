import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { SelectiveReportModal } from './SelectiveReportModal';
import { reportsApi } from './api';
import type { ResultListItem } from '@/features/results/types';
import type { ReportDetail } from './types';

vi.mock('./api', () => ({
  reportsApi: {
    generate: vi.fn(),
    getByOrder: vi.fn(),
  },
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

const RESULTS: ResultListItem[] = [
  {
    id: 101,
    orderId: 50,
    orderNumber: 'ORD000001',
    sampleId: 1,
    accessionNumber: 'S000001',
    patientId: 1,
    patientName: 'Ram Thapa',
    patientMrn: 'P000001',
    testCode: 'CBC',
    testName: 'Complete Blood Count',
    departmentName: 'Hematology',
    resultMode: 'PARAMETRIC',
    status: 'APPROVED',
    priority: 'ROUTINE',
    dueAt: null,
    overdue: false,
    autoVerified: false,
    criticalAckRequired: false,
    hasAbnormal: false,
    hasCritical: false,
    complete: true,
    createdAt: '2026-12-16T04:00:00Z',
  },
  {
    id: 102,
    orderId: 50,
    orderNumber: 'ORD000001',
    sampleId: 1,
    accessionNumber: 'S000001',
    patientId: 1,
    patientName: 'Ram Thapa',
    patientMrn: 'P000001',
    testCode: 'LFT',
    testName: 'Liver Function Test',
    departmentName: 'Biochemistry',
    resultMode: 'PARAMETRIC',
    status: 'APPROVED',
    priority: 'ROUTINE',
    dueAt: null,
    overdue: false,
    autoVerified: false,
    criticalAckRequired: false,
    hasAbnormal: false,
    hasCritical: false,
    complete: true,
    createdAt: '2026-12-16T06:00:00Z',
  },
  {
    id: 103,
    orderId: 50,
    orderNumber: 'ORD000001',
    sampleId: 2,
    accessionNumber: 'S000002',
    patientId: 1,
    patientName: 'Ram Thapa',
    patientMrn: 'P000001',
    testCode: 'BCULT',
    testName: 'Blood Culture',
    departmentName: 'Microbiology',
    resultMode: 'CULTURE',
    status: 'PENDING',
    priority: 'ROUTINE',
    dueAt: null,
    overdue: false,
    autoVerified: false,
    criticalAckRequired: false,
    hasAbnormal: false,
    hasCritical: false,
    complete: false,
    createdAt: '2026-12-16T04:00:00Z',
  },
];

const EXISTING_REPORT: ReportDetail = {
  id: 901,
  reportNumber: 'RPT000001',
  orderId: 50,
  orderNumber: 'ORD000001',
  patientId: 1,
  patientName: 'Ram Thapa',
  patientMrn: 'P000001',
  patientGender: 'MALE',
  patientAgeYears: 35,
  referringDoctorName: null,
  status: 'RELEASED',
  reportType: 'FINAL',
  pendingTestsNote: 'Liver Function Test, Blood Culture',
  verificationToken: 'tok-1',
  contentHash: 'hash-1',
  signedBy: 'admin',
  signerCredentials: null,
  signedAt: '2026-12-16T04:05:00Z',
  reportVersion: 1,
  hasCritical: false,
  generatedAt: '2026-12-16T04:01:00Z',
  generatedBy: 'admin',
  releasedAt: '2026-12-16T04:05:00Z',
  releasedBy: 'admin',
  deliveredAt: null,
  deliveredBy: null,
  deliveryMethod: null,
  deliveryRecipient: null,
  laboratory: {
    name: 'GM Diagnostic Lab',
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
  tests: [
    {
      sourceResultId: 101,
      testCode: 'CBC',
      testName: 'Complete Blood Count',
      departmentName: 'Hematology',
      method: null,
      specimen: 'WHOLE_BLOOD',
      accessionNumber: 'S000001',
      collectedAt: null,
      receivedAt: null,
      comment: null,
      verifiedBy: null,
      approvedBy: 'admin',
      approvedAt: '2026-12-16T04:00:00Z',
      parameters: [],
    },
  ],
};

describe('SelectiveReportModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reportsApi.generate).mockResolvedValue({
      ...EXISTING_REPORT,
      id: 902,
      reportNumber: 'RPT000002',
      status: 'GENERATED',
      tests: [{ ...EXISTING_REPORT.tests[0]!, sourceResultId: 102, testCode: 'LFT', testName: 'Liver Function Test' }],
      pendingTestsNote: 'Blood Culture',
    });
  });

  it('pre-selects only newly ready approved tests and sends selective createNew request', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <SelectiveReportModal
          open={true}
          orderId={50}
          orderNumber="ORD000001"
          patientName="Ram Thapa"
          results={RESULTS}
          existingReports={[EXISTING_REPORT]}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('In RPT000001')).toBeInTheDocument();
    expect(screen.getByText('Blood Culture')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate Report \(1 Selected\)/i })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /Generate Report \(1 Selected\)/i }));

    await waitFor(() => {
      expect(reportsApi.generate).toHaveBeenCalledWith(50, false, {
        resultIds: [102],
        createNew: true,
        reportId: undefined,
        includePendingNote: true,
      });
    });
  });
});
