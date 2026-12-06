import { TaxDocumentFrame, type TaxDocumentMeta, type TaxDocumentTotal } from '@/components/print';
import { useT } from '@/i18n';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { SaleReceipt } from './types';

interface PharmacyReceiptPrintProps {
  receipt: SaleReceipt;
  /** Gives the root the `#pharmacy-receipt-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

const money = (amount: number | undefined) => `Rs. ${(amount || 0).toFixed(2)}`;

/**
 * The pharmacy sale receipt — a TAX INVOICE when VAT was charged, otherwise an ABBREVIATED TAX
 * INVOICE — on the shared {@link TaxDocumentFrame}, so the clinic name, address and PAN come from
 * the signed-in clinic's settings and never from a default typed into this file.
 */
export function PharmacyReceiptPrint({ receipt, isPrintDocument = false }: PharmacyReceiptPrintProps) {
  const t = useT();
  const isTaxInvoice = (receipt.vatAmount || 0) > 0;
  const invoiceTitle = isTaxInvoice ? t('TAX INVOICE') : t('ABBREVIATED TAX INVOICE / CASH RECEIPT');
  const hasTaxable = (receipt.taxableAmount || 0) > 0;
  const items = receipt.items || [];

  const meta: TaxDocumentMeta[] = [
    { label: t('Invoice No'), value: receipt.invoiceNumber },
    { label: t('Date'), value: new Date(receipt.createdAt).toLocaleString() },
    { label: t('Payment method'), value: receipt.paymentMethod },
  ];
  if (receipt.doctorName) meta.push({ label: t('Doctor'), value: receipt.doctorName });

  const totals: TaxDocumentTotal[] = [{ label: t('Subtotal'), value: money(receipt.subtotal) }];
  if ((receipt.discountAmount || 0) > 0) totals.push({ label: t('Discount'), value: `- ${money(receipt.discountAmount)}` });
  totals.push({ label: t('Non-taxable (0% VAT)'), value: money(receipt.nonTaxableAmount) });
  if (hasTaxable) totals.push({ label: t('Taxable amount (13% VAT items)'), value: money(receipt.taxableAmount) });
  if (isTaxInvoice) totals.push({ label: t('VAT (13%)'), value: money(receipt.vatAmount) });
  totals.push({ label: t('Grand total'), value: money(receipt.netTotal), emphasis: true });
  if ((receipt.paidAmount || 0) > 0) {
    totals.push({ label: t('Paid'), value: money(receipt.paidAmount) });
    // A distinct key from the shared "Change" (used elsewhere for the verb "modify"): this one is
    // the cash change returned to the customer.
    totals.push({ label: t('Change due'), value: money(receipt.changeAmount) });
  }

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-receipt-print' } : {})}
      className="mx-auto w-full max-w-[480px] text-[11px] leading-tight print:m-0 print:max-w-none"
    >
      <TaxDocumentFrame
        title={invoiceTitle}
        meta={meta}
        buyer={{ name: receipt.customerName, phone: receipt.customerPhone }}
        totals={totals}
        amountInWords={amountInWordsNpr(Math.round(receipt.netTotal))}
        footerNote={
          <div className="space-y-0.5 text-center text-[9px] text-gray-700">
            {receipt.refillReminderDays && receipt.refillReminderDays > 0 ? (
              <p className="mb-1 rounded border border-gray-400 bg-gray-50 p-1 text-left">
                <strong>{t('Notice')}:</strong> {t('Refill scheduled in {days} days.', { days: receipt.refillReminderDays })}
              </p>
            ) : null}
            {hasTaxable && <p className="text-[8px]">{t('* Indicates a 13% taxable item (cosmetics / surgical)')}</p>}
            <p>{t('Medicines once sold cannot be returned without the original bill.')}</p>
            <p>{t('Please check expiry and quantity before leaving the counter.')}</p>
            <p className="mt-1 font-bold text-black">*** {t('GET WELL SOON')} ***</p>
            <p className="mt-1 text-[8px] text-gray-400">{t('Computer generated invoice')}</p>
          </div>
        }
      >
        <table className="w-full border-collapse text-left text-[10px]">
          <thead>
            <tr className="border-b border-black text-[9px] uppercase">
              <th className="py-1">{t('SN')} {t('Particulars')}</th>
              <th className="text-center">{t('Qty')}</th>
              <th className="text-right">{t('Rate')}</th>
              <th className="text-right">{t('Amount')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={idx} className="border-b border-dotted border-gray-300">
                <td className="py-1 pr-1">
                  <div className="font-bold">
                    {idx + 1}. {item.itemName} {item.isVatApplicable ? '*' : ''}
                  </div>
                  <div className="text-[9px] text-gray-600">
                    {t('Batch')}: {item.batchNumber} | {t('Exp')}: {item.expiryDate}
                  </div>
                  {item.dosageInstruction && (
                    <div className="text-[9px] italic text-gray-800">
                      {t('Dosage')}: {item.dosageInstruction}
                    </div>
                  )}
                </td>
                <td className="whitespace-nowrap py-1 text-center align-top">
                  {item.quantity} {item.unitType === 'PACK' ? t('Pack') : t('Tab/Pcs')}
                </td>
                <td className="whitespace-nowrap py-1 text-right align-top">{(item.unitPrice || 0).toFixed(2)}</td>
                <td className="whitespace-nowrap py-1 text-right align-top font-bold">{(item.totalPrice || 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TaxDocumentFrame>
    </div>
  );
}
