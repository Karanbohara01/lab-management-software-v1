import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CompactReceiptPrintDocument } from './CompactReceiptPrintDocument';
import type { InvoiceDetail } from './types';

// The letterhead falls back to the signed-in clinic's store; these receipts carry their own.
vi.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ status: 'loading', branding: null }),
}));

// Both draw into the DOM via side effects and need neither to be real here.
vi.mock('jsbarcode', () => ({ default: () => undefined }));
// Left pending on purpose: resolving it sets state after render and trips an act() warning, and
// the QR image is irrelevant to what these tests assert.
vi.mock('qrcode', () => ({ default: { toDataURL: () => new Promise<string>(() => undefined) } }));

function invoice(over: Partial<InvoiceDetail> = {}): InvoiceDetail {
  return {
    id: 1,
    invoiceNumber: 'GMD-2083/84-000012',
    fiscalYear: '2083/84',
    orderId: null,
    orderNumber: null,
    patientId: 7,
    patientName: 'Sunita Devi',
    patientMrn: 'P000013',
    patientGender: 'FEMALE',
    patientAgeYears: 26,
    patientPhone: null,
    patientAddress: null,
    referringDoctorId: null,
    referringDoctorName: null,
    referringDoctorCommissionRate: null,
    commissionEarned: null,
    transactionDate: '2026-12-12T10:00:00Z',
    transactionDateBs: null,
    status: 'ISSUED',
    paymentStatus: 'PAID',
    subtotal: 900,
    discountType: 'NONE',
    discountValue: 0,
    discountAmount: 0,
    taxableAmount: 0,
    taxRate: 0,
    taxAmount: 0,
    totalAmount: 900,
    amountPaid: 900,
    amountRefunded: 0,
    balance: 0,
    notes: null,
    buyerPan: null,
    cancelReason: null,
    cancelledAt: null,
    cancelledBy: null,
    billToClientId: null,
    billToClientName: null,
    issuedAt: '2026-12-12T10:00:00Z',
    issuedAtBs: null,
    issuedBy: 'reception',
    printCount: 1,
    lastPrintedAt: null,
    lastPrintedBy: null,
    labName: 'GM Diagnostic Lab',
    labAddress: null,
    labPhone: null,
    labEmail: null,
    labPan: null,
    labLogoDataUri: null,
    printLetterhead: true,
    items: [],
    payments: [],
    refunds: [],
    ...over,
  };
}

describe('CompactReceiptPrintDocument acknowledgement', () => {
  afterEach(cleanup);

  it('acknowledges money actually received', () => {
    render(<CompactReceiptPrintDocument invoice={invoice()} branding={null} />);
    expect(screen.getByText(/Received with thanks/)).toBeInTheDocument();
    expect(screen.getByText(/Nine Hundred/i)).toBeInTheDocument();
  });

  // The regression. A fully refunded bill used to fall back to the invoice total and reprint as a
  // signed "Received with thanks … Nine Hundred" above an Authorised Signatory line, with the
  // Paid Amount box beside it reading 0.00.
  it('does not claim receipt on a fully refunded bill', () => {
    render(<CompactReceiptPrintDocument invoice={invoice({ amountRefunded: 900 })} branding={null} />);
    expect(screen.queryByText(/Received with thanks/)).not.toBeInTheDocument();
    expect(screen.getByText(/Refunded in full/)).toBeInTheDocument();
    expect(screen.getByText('Refunded')).toBeInTheDocument();
  });

  it('does not claim receipt on a bill nobody has paid', () => {
    render(
      <CompactReceiptPrintDocument
        invoice={invoice({ amountPaid: 0, balance: 900, paymentStatus: 'UNPAID' })}
        branding={null}
      />,
    );
    expect(screen.queryByText(/Received with thanks/)).not.toBeInTheDocument();
    expect(screen.getByText(/No payment has been received/)).toBeInTheDocument();
  });

  it('shows the refunded amount alongside the net paid figure on a partial refund', () => {
    render(
      <CompactReceiptPrintDocument
        invoice={invoice({ amountPaid: 900, amountRefunded: 200 })}
        branding={null}
      />,
    );
    // Still a genuine receipt for the 700 retained, but the 200 returned is on the face of it.
    expect(screen.getByText(/Received with thanks/)).toBeInTheDocument();
    expect(screen.getByText('Refunded')).toBeInTheDocument();
  });

  it('shows contract price and hides B2B discount on patient copy for client-billed invoices', () => {
    render(
      <CompactReceiptPrintDocument
        invoice={invoice({
          billToClientId: 42,
          billToClientName: 'Better Health Clinic',
          subtotal: 600,
          discountAmount: 0,
          totalAmount: 600,
          b2bDiscountAmount: 100,
          netLedgerAmount: 500,
          amountPaid: 0,
          balance: 500,
          paymentStatus: 'UNPAID',
          items: [
            {
              id: 10,
              testCode: 'CBC',
              testName: 'Complete Blood Count',
              unitPrice: 600,
              quantity: 1,
              lineDiscount: 0,
              lineTotal: 600,
            },
          ],
        })}
        branding={null}
        patientCopy
      />,
    );
    expect(screen.getByText(/Billed through/)).toBeInTheDocument();
    expect(screen.getByText(/Six Hundred/i)).toBeInTheDocument();
    expect(screen.queryByText(/500\.00/)).not.toBeInTheDocument();
    expect(screen.queryByText(/B2B Discount/)).not.toBeInTheDocument();
  });

  it('shows billed contract total and B2B client ledger net on internal copy', () => {
    render(
      <CompactReceiptPrintDocument
        invoice={invoice({
          billToClientId: 42,
          billToClientName: 'Namita Polyclinic Pvt. Ltd.',
          subtotal: 700,
          discountAmount: 0,
          totalAmount: 700,
          b2bDiscountAmount: 140,
          netLedgerAmount: 560,
          amountPaid: 0,
          balance: 560,
          paymentStatus: 'UNPAID',
          items: [
            {
              id: 11,
              testCode: 'APTT',
              testName: 'APTT',
              unitPrice: 700,
              quantity: 1,
              lineDiscount: 0,
              lineTotal: 700,
            },
          ],
        })}
        branding={null}
        patientCopy={false}
      />,
    );
    expect(screen.getAllByText(/700\.00/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/140\.00/)).toBeInTheDocument();
    expect(screen.getAllByText(/560\.00/).length).toBeGreaterThanOrEqual(2);
  });
});
