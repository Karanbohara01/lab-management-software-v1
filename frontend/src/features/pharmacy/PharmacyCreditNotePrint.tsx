import { TaxDocumentFrame, type TaxDocumentMeta, type TaxDocumentTotal } from '@/components/print';
import { useT } from '@/i18n';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { SaleReturn } from './types';

interface PharmacyCreditNotePrintProps {
  creditNote: SaleReturn;
  /** Gives the root the `#pharmacy-receipt-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

const money = (amount: number | undefined) => `Rs. ${(amount || 0).toFixed(2)}`;

/**
 * IRD Nepal Anusuchi-7 credit note (फिर्ता बिल) for a sale return: the original invoice
 * cross-reference, the returned batches, the VAT reversal, the reason and the refund mode. The
 * clinic letterhead and PAN come from the shared {@link TaxDocumentFrame}, never from a default
 * typed here.
 */
export function PharmacyCreditNotePrint({ creditNote, isPrintDocument = false }: PharmacyCreditNotePrintProps) {
  const t = useT();
  const netRefund = creditNote.netRefundAmount || 0;
  const items = creditNote.items || [];

  const meta: TaxDocumentMeta[] = [
    { label: t('Credit Note No'), value: <span className="font-bold">{creditNote.creditNoteNumber}</span> },
    { label: t('Ref Invoice'), value: creditNote.originalInvoiceNumber },
    { label: t('Date'), value: creditNote.createdAt ? new Date(creditNote.createdAt).toLocaleDateString() : t('N/A') },
    { label: t('Refund mode'), value: creditNote.refundMethod },
    { label: t('Return reason'), value: creditNote.returnReason },
  ];

  const totals: TaxDocumentTotal[] = [{ label: t('Subtotal refund'), value: money(creditNote.subtotalRefund) }];
  if ((creditNote.nonTaxableAmount || 0) > 0) totals.push({ label: t('Non-taxable amount'), value: money(creditNote.nonTaxableAmount) });
  if ((creditNote.taxableAmount || 0) > 0) totals.push({ label: t('Taxable amount'), value: money(creditNote.taxableAmount) });
  if ((creditNote.vatAmount || 0) > 0) totals.push({ label: t('VAT reversal (13%)'), value: money(creditNote.vatAmount) });
  totals.push({ label: t('Total refund paid'), value: money(netRefund), emphasis: true });

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-receipt-print' } : {})}
      className="mx-auto w-full max-w-[560px] text-[12px] print:m-0 print:max-w-none"
    >
      <TaxDocumentFrame
        title={t('CREDIT NOTE')}
        subtitle={t('Sales return bill (Anusuchi-7)')}
        meta={meta}
        buyer={{ name: creditNote.customerName, phone: creditNote.customerPhone }}
        totals={totals}
        amountInWords={amountInWordsNpr(netRefund)}
        footerNote={<p className="text-center font-semibold">{t('Returned stock has been restored to its original batch records.')}</p>}
        signatures={[t('Customer signature'), t('Pharmacist signature')]}
      >
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-b-2 border-gray-800 bg-gray-50 text-left">
              <th className="px-1 py-1.5 font-bold">{t('Item & batch')}</th>
              <th className="px-1 py-1.5 text-center font-bold">{t('Qty')}</th>
              <th className="px-1 py-1.5 text-right font-bold">{t('Rate')}</th>
              <th className="px-1 py-1.5 text-right font-bold">{t('Refund')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dotted divide-gray-300">
            {items.map((i, idx) => (
              <tr key={idx}>
                <td className="px-1 py-2">
                  <div className="font-extrabold text-gray-900">{i.itemName}</div>
                  <div className="text-[10px] text-gray-600">
                    {t('Batch')}: <span className="font-mono">{i.batchNumber}</span>
                    {i.expiryDate ? ` · ${t('Exp')}: ${i.expiryDate}` : ''}
                  </div>
                </td>
                <td className="whitespace-nowrap px-1 py-2 text-center font-bold">
                  {i.returnQuantity} {i.unitType}
                </td>
                <td className="px-1 py-2 text-right font-mono">{money(i.unitPrice)}</td>
                <td className="px-1 py-2 text-right font-mono font-black text-red-700">{money(i.totalRefund)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TaxDocumentFrame>
    </div>
  );
}
