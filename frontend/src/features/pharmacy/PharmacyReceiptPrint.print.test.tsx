import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Branding } from '@/features/settings/api';
import type { SaleReceipt } from './types';
import { PharmacyReceiptPrint } from './PharmacyReceiptPrint';

// The receipt is a TaxDocumentFrame -> PrintLetterhead, which falls back to the signed-in clinic's
// store when no `branding` prop is given. Stub it with a clinic distinct from the old hardcoded
// "LIMS HOSPITAL PHARMACY" / PAN 601234567 default so a regression back to that default is caught.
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

const receipt: SaleReceipt = {
  id: 1,
  invoiceNumber: 'PH-2026-001',
  saleType: 'OTC',
  customerName: 'Ram Bahadur Thapa',
  customerPhone: '9800000000',
  subtotal: 500,
  discountAmount: 0,
  taxableAmount: 0,
  nonTaxableAmount: 500,
  vatAmount: 0,
  netTotal: 500,
  paidAmount: 500,
  changeAmount: 0,
  paymentMethod: 'CASH',
  status: 'COMPLETED',
  createdAt: '2026-12-01T10:00:00Z',
  items: [
    {
      itemId: 1,
      itemName: 'Paracetamol 500mg',
      batchNumber: 'B123',
      expiryDate: '2027-01-01',
      unitType: 'PACK',
      quantity: 2,
      unitsDeducted: 2,
      unitPrice: 250,
      isVatApplicable: false,
      vatAmount: 0,
      totalPrice: 500,
    },
  ],
};

describe('PharmacyReceiptPrint', () => {
  it('prints the signed-in clinic branding, never the old hardcoded hospital identity', () => {
    const { container } = render(<PharmacyReceiptPrint receipt={receipt} />);
    expect(container.textContent).toContain('Himal Diagnostic Centre');
    expect(container.textContent).toContain('301234567');
    expect(container.textContent).not.toContain('601234567');
    expect(container.textContent).not.toMatch(/LIMS HOSPITAL/i);
  });

  it('titles a VAT sale a TAX INVOICE and a non-VAT sale an ABBREVIATED TAX INVOICE', () => {
    const { getByText, rerender } = render(<PharmacyReceiptPrint receipt={receipt} />);
    expect(getByText(/ABBREVIATED TAX INVOICE/)).toBeInTheDocument();

    rerender(<PharmacyReceiptPrint receipt={{ ...receipt, vatAmount: 65, taxableAmount: 500 }} />);
    expect(getByText('TAX INVOICE')).toBeInTheDocument();
  });
});
