import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Branding } from '@/features/settings/api';
import type { SaleReturn } from './types';
import { PharmacyCreditNotePrint } from './PharmacyCreditNotePrint';

// Same reasoning as PharmacyReceiptPrint.print.test.tsx: stub the signed-in clinic's branding store
// with a clinic distinct from the removed "LIMS HOSPITAL PHARMACY" / PAN 601234567 default.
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

const creditNote: SaleReturn = {
  id: 1,
  creditNoteNumber: 'CN-2026-001',
  saleId: 1,
  originalInvoiceNumber: 'PH-2026-001',
  customerName: 'Ram Bahadur Thapa',
  customerPhone: '9800000000',
  subtotalRefund: 250,
  taxableAmount: 0,
  nonTaxableAmount: 250,
  vatAmount: 0,
  netRefundAmount: 250,
  refundMethod: 'CASH',
  returnReason: 'Wrong item dispensed',
  createdAt: '2026-12-02T10:00:00Z',
  items: [
    {
      id: 1,
      saleItemId: 1,
      itemId: 1,
      itemName: 'Paracetamol 500mg',
      batchNumber: 'B123',
      expiryDate: '2027-01-01',
      unitType: 'PACK',
      returnQuantity: 1,
      unitPrice: 250,
      taxableRefund: 0,
      vatRefund: 0,
      totalRefund: 250,
    },
  ],
};

describe('PharmacyCreditNotePrint', () => {
  it('prints the signed-in clinic branding, never the old hardcoded hospital identity', () => {
    const { container } = render(<PharmacyCreditNotePrint creditNote={creditNote} />);
    expect(container.textContent).toContain('Himal Diagnostic Centre');
    expect(container.textContent).toContain('301234567');
    expect(container.textContent).not.toContain('601234567');
    expect(container.textContent).not.toMatch(/LIMS HOSPITAL/i);
  });

  it('shows the return reference and the refunded line item', () => {
    const { getByText } = render(<PharmacyCreditNotePrint creditNote={creditNote} />);
    expect(getByText('PH-2026-001')).toBeInTheDocument();
    expect(getByText('Paracetamol 500mg')).toBeInTheDocument();
  });
});
