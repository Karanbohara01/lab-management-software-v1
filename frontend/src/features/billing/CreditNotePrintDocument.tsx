import { TaxDocumentFrame, type TaxDocumentTotal } from '@/components/print';
import { useT } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { amountInWordsNpr } from '@/lib/numberToWords';
import { brandingFromInvoice } from './InvoicePrintDocument';
import type { InvoiceDetail } from './types';

function dt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';
}

/**
 * Printable Credit Note, issued against an original bill that was already filed with IRD and was
 * later cancelled (दफा ६(ठ) of the e-invoice procedure). It carries its own credit note number
 * and date (from the IRD submission's credit-note filing) plus a full reference back to the
 * original invoice it reverses — the original's line items and total, unchanged, so the reader
 * can see exactly what is being reversed.
 *
 * <p>Laid out on the shared {@link TaxDocumentFrame}: the clinic in the letterhead is the one
 * stamped on the original invoice when it was issued (falling back to the signed-in clinic's live
 * branding when the payload carries none), never a typed-in name.
 */
export function CreditNotePrintDocument({
  invoice,
  creditNoteNumber,
  creditNoteDate,
}: {
  invoice: InvoiceDetail;
  creditNoteNumber: string | null;
  creditNoteDate: string | null;
}) {
  const t = useT();

  const totals: TaxDocumentTotal[] = [];
  if (invoice.discountAmount > 0) {
    totals.push({ label: t('Discount'), value: `− ${formatMoney(invoice.discountAmount)}` });
  }
  totals.push({ label: t('Taxable Amount'), value: formatMoney(invoice.taxableAmount) });
  if (invoice.taxAmount > 0) {
    totals.push({ label: t('VAT ({rate}%)', { rate: invoice.taxRate }), value: formatMoney(invoice.taxAmount) });
  }
  totals.push({ label: t('Total Reversed'), value: formatMoney(invoice.totalAmount), emphasis: true });

  return (
    <TaxDocumentFrame
      title={t('Credit Note')}
      branding={brandingFromInvoice(invoice) ?? undefined}
      preprinted={!invoice.printLetterhead}
      meta={[
        { label: t('Credit Note No.'), value: creditNoteNumber ?? '—' },
        { label: t('Credit Note Date'), value: dt(creditNoteDate) },
        { label: t('Original Bill No.'), value: invoice.invoiceNumber ?? '—' },
        { label: t('Original Bill Date'), value: dt(invoice.issuedAt) },
      ]}
      buyer={{ name: invoice.patientName, pan: invoice.buyerPan, address: invoice.patientAddress, phone: invoice.patientPhone }}
      totals={totals}
      amountInWords={amountInWordsNpr(invoice.totalAmount)}
      signatures={[t('Authorized Signature')]}
    >
      <div className="mb-3 border border-black p-2 text-sm">
        <p>
          <span className="font-semibold">{t('Reason for cancellation')}: </span>
          {invoice.cancelReason ?? '—'}
        </p>
        <p>
          <span className="font-semibold">{t('Cancelled on')}: </span>
          {dt(invoice.cancelledAt)}
          {invoice.cancelledBy && (
            <>
              {' · '}
              <span className="font-semibold">{t('By')}: </span>
              {invoice.cancelledBy}
            </>
          )}
        </p>
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-black">
            <th className="py-1.5 text-left">{t('S.No.')}</th>
            <th className="py-1.5 text-left">{t('Details')}</th>
            <th className="py-1.5 text-center">{t('Qty')}</th>
            <th className="py-1.5 text-right">{t('Per Unit Amount')}</th>
            <th className="py-1.5 text-right">{t('Total Amount')}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={item.id}>
              <td className="py-1">{i + 1}</td>
              <td className="py-1">
                {item.testName} <span className="text-xs">({item.testCode})</span>
              </td>
              <td className="py-1 text-center">{item.quantity}</td>
              <td className="py-1 text-right">{formatMoney(item.unitPrice)}</td>
              <td className="py-1 text-right">{formatMoney(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TaxDocumentFrame>
  );
}
