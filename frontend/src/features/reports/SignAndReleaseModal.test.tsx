import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SignAndReleaseModal } from './SignAndReleaseModal';
import { reportsApi } from './api';
import type { ReportDetail, ReportSignatoryLine } from './types';

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock('./api', () => ({
  reportsApi: {
    release: vi.fn(),
  },
}));

const SIGNATORIES: ReportSignatoryLine[] = [
  {
    id: 1,
    title: 'Consultant Pathologist',
    signatoryName: 'Dr. Om Prakash Jha',
    qualification: 'MBBS, MD',
    councilRegNo: 'NMC-23479',
    signatureDataUri: 'data:image/png;base64,AAA',
  },
  {
    id: 2,
    title: 'Technologist',
    signatoryName: 'Mr. Ramuji Psd Yadav',
    qualification: 'BSc.MLT',
    councilRegNo: 'A-2370',
    signatureDataUri: 'data:image/png;base64,BBB',
  },
  {
    id: 3,
    title: 'Biochemist',
    signatoryName: 'Mr. Rohit Sah',
    qualification: 'MSc',
    councilRegNo: 'NMC-121',
    signatureDataUri: null,
  },
];

describe('SignAndReleaseModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('pre-checks signatories with signatures, disables those without, and toggles all', async () => {
    const released = { id: 10, reportNumber: 'RPT000010', status: 'RELEASED' } as ReportDetail;
    vi.mocked(reportsApi.release).mockResolvedValue(released);
    const onReleased = vi.fn();

    render(
      <SignAndReleaseModal
        open={true}
        onClose={vi.fn()}
        reportId={10}
        reportNumber="RPT000010"
        patientName="ABC"
        signatories={SIGNATORIES}
        onReleased={onReleased}
      />,
    );

    const checkboxes = screen.getAllByRole('checkbox');
    // 3 signatories + 1 "Remember my signing credentials" checkbox
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).toBeChecked();
    expect(checkboxes[2]).not.toBeChecked();
    expect(checkboxes[2]).toBeDisabled();

    // Clear all signatures
    fireEvent.click(screen.getByRole('button', { name: /Clear all/i }));
    expect(checkboxes[0]).not.toBeChecked();
    expect(checkboxes[1]).not.toBeChecked();

    // Re-select all
    fireEvent.click(screen.getByRole('button', { name: /Select all/i }));
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).toBeChecked();

    // Uncheck the first and submit
    fireEvent.click(checkboxes[0]!);
    fireEvent.click(screen.getByRole('button', { name: /Sign & Release/i }));

    await waitFor(() => {
      expect(reportsApi.release).toHaveBeenCalledWith(10, 'MBBS, MD, NMC-23479', [2]);
    });
    expect(onReleased).toHaveBeenCalledWith(released);
  });
});
