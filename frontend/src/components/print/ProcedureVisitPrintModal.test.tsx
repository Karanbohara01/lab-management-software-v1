import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, within } from '@testing-library/react';
import { ProcedureVisitPrintModal } from './ProcedureVisitPrintModal';

// The document starts with PrintLetterhead, which falls back to the signed-in clinic's Redux
// store; these tests only care about the consent block, so the store is stubbed as "still loading".
vi.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ status: 'loading', branding: null }),
}));

describe('ProcedureVisitPrintModal', () => {
  afterEach(cleanup);

  it('renders the consent clauses and the captured signature when a consent block is given', () => {
    const { baseElement } = render(
      <ProcedureVisitPrintModal
        open
        onClose={vi.fn()}
        modalTitle="Laser & Procedure Consent · S-0001"
        printLabel="Print Consent Form"
        documentTitle="Informed Consent"
        refNumber="S-0001"
        date="2026-12-06"
        headerFields={[{ label: 'Patient', value: 'Sita Rai' }]}
        consent={{
          heading: 'Pre-Treatment Clinical Disclosure & Acknowledgment',
          clauses: ['Eye protection shields must remain in place throughout laser operation.'],
          signature: {
            dataUrl: 'data:image/png;base64,abc',
            signedBy: 'Sita Rai',
            signedAt: '2026-12-06T10:00:00Z',
          },
          fallbackDate: '2026-12-06',
          counterSignLabel: 'Physician / Laser Specialist Signature',
          counterSignName: 'Dr. Thapa',
        }}
      />,
    );

    // The document renders twice (modal preview + print portal), so scope to the dialog's own copy.
    const dialog = within(baseElement.querySelector('[role="dialog"]') as HTMLElement);
    expect(dialog.getByText('Pre-Treatment Clinical Disclosure & Acknowledgment')).toBeInTheDocument();
    expect(
      dialog.getByText('Eye protection shields must remain in place throughout laser operation.'),
    ).toBeInTheDocument();
    expect(dialog.getByText('Signed by: Sita Rai')).toBeInTheDocument();
    expect(dialog.getByText('Physician / Laser Specialist Signature')).toBeInTheDocument();
    expect(dialog.getByText('Dr. Thapa')).toBeInTheDocument();
    expect(dialog.getByAltText('Patient digital signature')).toHaveAttribute('src', 'data:image/png;base64,abc');
  });

  it('leaves the consent section out entirely when no consent block is given', () => {
    const { baseElement } = render(
      <ProcedureVisitPrintModal
        open
        onClose={vi.fn()}
        modalTitle="Clinical Summary · V-0001"
        printLabel="Print Summary"
        documentTitle="Clinical Summary"
        refNumber="V-0001"
        date="2026-12-06"
        headerFields={[{ label: 'Patient', value: 'Sita Rai' }]}
      />,
    );

    const dialog = within(baseElement.querySelector('[role="dialog"]') as HTMLElement);
    expect(dialog.queryByText('Patient / Guardian Signature')).toBeNull();
    expect(dialog.queryByAltText('Patient digital signature')).toBeNull();
  });
});
