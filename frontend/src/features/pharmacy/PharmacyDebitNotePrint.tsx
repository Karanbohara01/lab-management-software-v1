import { TaxDocumentFrame, type TaxDocumentMeta } from '@/components/print';
import { useT } from '@/i18n';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { SupplierReturn } from './types';

interface PharmacyDebitNotePrintProps {
  debitNote: SupplierReturn;
  /** Gives the root the `#pharmacy-debit-note-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

const money = (amount: number) => `Rs. ${amount.toFixed(2)}`;

/**
 * The debit note (फिर्ता भौचर) raised against a wholesaler for stock sent back. The clinic
 * letterhead and PAN come from the shared {@link TaxDocumentFrame}; the supplier is named in the
 * body because the frame's purchaser block means the buyer, which here is the clinic itself.
 */
export function PharmacyDebitNotePrint({ debitNote, isPrintDocument = true }: PharmacyDebitNotePrintProps) {
  const t = useT();
  const items = debitNote.items || [];
  const totalAmount = debitNote.netRefundAmount || 0;

  const meta: TaxDocumentMeta[] = [
    {
      label: t('Date'),
      value: debitNote.createdAt
        ? new Date(debitNote.createdAt).toLocaleDateString('en-GB')
        : new Date().toISOString().split('T')[0],
    },
    { label: t('Status'), value: <span className="font-bold uppercase">{t('Submitted & recorded')}</span> },
    { label: t('Reason for return'), value: debitNote.returnReason },
    { label: t('Adjustment mode'), value: t('Credit against the next purchase invoice') },
  ];
  if (debitNote.originalBillNumber) meta.push({ label: t('Ref inward bill'), value: debitNote.originalBillNumber });
  if (debitNote.notes) meta.push({ label: t('Remarks'), value: debitNote.notes });

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-debit-note-print' } : {})}
      className="mx-auto w-full max-w-4xl text-xs print:m-0 print:max-w-none"
    >
      <TaxDocumentFrame
        title={t('SUPPLIER DEBIT NOTE')}
        subtitle={debitNote.debitNoteNumber}
        meta={meta}
        totals={[{ label: t('Total debit claim'), value: money(totalAmount), emphasis: true }]}
        amountInWords={amountInWordsNpr(totalAmount)}
        signatures={[t('Storekeeper / Return officer'), t('Registered pharmacist'), t('Wholesaler acknowledgement')]}
      >
        <div className="mb-3 rounded-sm border border-neutral-400 bg-neutral-50 p-2.5 text-[11px]">
          <div className="text-[10px] font-bold uppercase text-neutral-500">{t('Claim issued to (distributor)')}</div>
          <div className="text-xs font-black uppercase text-black">{debitNote.wholesalerName}</div>
        </div>

        <table className="w-full border-collapse border border-black text-[10.5px]">
          <thead>
            <tr className="border-b border-black bg-neutral-200 text-center font-black uppercase text-black">
              <th className="w-8 border border-black p-1.5">#</th>
              <th className="border border-black p-1.5 text-left">{t('Medicine / formulation')}</th>
              <th className="w-24 border border-black p-1.5">{t('Batch number')}</th>
              <th className="w-24 border border-black p-1.5">{t('Expiry')}</th>
              <th className="w-20 border border-black p-1.5 text-center">{t('Returned packs')}</th>
              <th className="w-24 border border-black p-1.5 text-right">{t('Rate / pack')}</th>
              <th className="w-28 border border-black p-1.5 text-right">{t('Debit claim')}</th>
            </tr>
          </thead>
          <tbody>
            {items.length > 0 ? (
              items.map((item, index) => {
                const rate = Number(item.unitPurchasePrice) || 0;
                const lineTotal = Number(item.totalRefund) || item.returnPacks * rate;
                return (
                  <tr key={item.id || index} className="border-b border-neutral-400">
                    <td className="border border-black p-1.5 text-center font-bold">{index + 1}</td>
                    <td className="border border-black p-1.5">
                      <div className="font-black uppercase text-black">
                        {item.itemName || t('Item #{id}', { id: item.batchId })}
                      </div>
                    </td>
                    <td className="border border-black p-1.5 text-center font-mono font-bold">{item.batchNumber}</td>
                    <td className="border border-black p-1.5 text-center font-mono">{item.expiryDate}</td>
                    <td className="border border-black p-1.5 text-center font-black">{item.returnPacks}</td>
                    <td className="border border-black p-1.5 text-right font-mono">{money(rate)}</td>
                    <td className="border border-black p-1.5 text-right font-mono font-black text-black">{money(lineTotal)}</td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="border border-black p-4 text-center italic text-neutral-500">
                  {t('No items recorded under this debit note.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TaxDocumentFrame>
    </div>
  );
}
