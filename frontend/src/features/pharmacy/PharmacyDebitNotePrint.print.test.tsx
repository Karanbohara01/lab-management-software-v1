import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Branding } from '@/features/settings/api';
import type { SupplierReturn } from './types';
import { PharmacyDebitNotePrint } from './PharmacyDebitNotePrint';

// Same reasoning as PharmacyReceiptPrint.print.test.tsx: stub the signed-in clinic's branding store
// with a clinic distinct from the removed "LIMS HOSPITAL PHARMACY & DISPENSARY" / PAN 601234567
// default (and its DDA-KTM-0892/2080 license number) so a regression back to it is caught.
vi.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ status: 'ready', branding: clinic }),
}));

const clinic: Branding = {
  name: 'Himal Diagnostic Centre',
  logoDataUri: null,
  addressLine: 'Lazimpat',
  city: 'Kathmandu',
  phone: '01-4411223',
  email: null,
  panNumber: '301234567',
  accreditationNumber: null,
  reportFooter: null,
  printReportLetterhead: true,
  printInvoiceLetterhead: true,
};

const debitNote: SupplierReturn = {
  id: 1,
  debitNoteNumber: 'DN-2026-001',
  wholesalerId: 1,
  wholesalerName: 'Everest Pharma Distributors',
  subtotalRefund: 1000,
  taxableAmount: 0,
  nonTaxableAmount: 1000,
  vatAmount: 0,
  netRefundAmount: 1000,
  returnReason: 'Damaged on inward inspection',
  createdAt: '2026-12-03T10:00:00Z',
  items: [
    {
      id: 1,
      batchId: 1,
      itemId: 1,
      itemName: 'Amoxicillin 500mg',
      batchNumber: 'AX2910',
      expiryDate: '2027-02-01',
      returnPacks: 10,
      unitPurchasePrice: 100,
      totalRefund: 1000,
    },
  ],
};

describe('PharmacyDebitNotePrint', () => {
  it('prints the signed-in clinic branding, never the old hardcoded hospital identity', () => {
    const { container } = render(<PharmacyDebitNotePrint debitNote={debitNote} />);
    expect(container.textContent).toContain('Himal Diagnostic Centre');
    expect(container.textContent).toContain('301234567');
    expect(container.textContent).not.toContain('601234567');
    expect(container.textContent).not.toMatch(/LIMS HOSPITAL/i);
  });

  it('shows the claimed wholesaler and the returned batch', () => {
    const { getByText } = render(<PharmacyDebitNotePrint debitNote={debitNote} />);
    expect(getByText('Everest Pharma Distributors')).toBeInTheDocument();
    expect(getByText('AX2910')).toBeInTheDocument();
  });
});
