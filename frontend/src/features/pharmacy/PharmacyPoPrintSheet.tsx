import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { useT } from '@/i18n';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { PurchaseOrder } from './types';

interface PharmacyPoPrintSheetProps {
  po: PurchaseOrder;
  /** Gives the root the `#pharmacy-po-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

/**
 * The purchase order sent to a wholesaler. The clinic masthead is the shared
 * {@link PrintLetterhead}; the "deliver to" block repeats the same clinic from the branding store
 * so the supplier ships to whoever is signed in, never to a default typed here.
 */
export function PharmacyPoPrintSheet({ po, isPrintDocument = false }: PharmacyPoPrintSheetProps) {
  const t = useT();
  const { branding } = usePrintBranding();
  const items = po.items || [];
  const words = amountInWordsNpr(po.totalEstimatedAmount || 0);
  const deliveryAddress = branding ? [branding.addressLine, branding.city].filter(Boolean).join(', ') : '';

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-po-print' } : {})}
      className="mx-auto w-full max-w-4xl bg-white p-6 font-sans text-xs leading-relaxed text-gray-900 print:m-0 print:max-w-none print:p-0 print:text-black"
    >
      <PrintLetterhead documentTitle={t('PURCHASE ORDER')} documentSubtitle={po.poNumber} className="mb-3" />

      <div className="flex justify-end text-right text-[11px] text-gray-700">
        <div className="space-y-0.5">
          <p>
            <strong>{t('PO Date')}:</strong> {po.orderDate}
          </p>
          <p>
            <strong>{t('Expected by')}:</strong> {po.expectedDeliveryDate || t('Immediate')}
          </p>
          <p>
            <strong>{t('Status')}:</strong> <span className="font-bold uppercase">{po.status}</span>
          </p>
        </div>
      </div>

      {/* Distributor and Delivery Meta Grid */}
      <div className="my-4 grid grid-cols-2 gap-4 text-xs">
        <div className="rounded-lg border border-gray-300 bg-gray-50/70 p-3 print:border-gray-400 print:bg-transparent">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">{t('Vendor / distributor')}:</span>
          <div className="mt-1 text-sm font-bold text-gray-950 print:text-black">{po.wholesalerName}</div>
          {po.wholesalerPhone && (
            <p className="text-gray-700">
              <strong>{t('Phone')}:</strong> {po.wholesalerPhone}
            </p>
          )}
          {po.wholesalerPan && (
            <p className="text-gray-700">
              <strong>{t('PAN / VAT No')}:</strong> {po.wholesalerPan}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-gray-300 bg-gray-50/70 p-3 print:border-gray-400 print:bg-transparent">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">{t('Deliver & bill to')}:</span>
          {/* The signed-in clinic again; blank rather than a stand-in while nothing is known. */}
          <div className="mt-1 min-h-[1.25rem] text-sm font-bold text-gray-950 print:text-black">{branding?.name}</div>
          {deliveryAddress && <p className="text-gray-700">{deliveryAddress}</p>}
          {branding?.phone && (
            <p className="text-gray-700">
              <strong>{t('Phone')}:</strong> {branding.phone}
            </p>
          )}
          <p className="text-gray-700">
            <strong>{t('Attention')}:</strong> {t('Chief store pharmacist')}
          </p>
          <p className="text-gray-700">
            <strong>{t('Authorized by')}:</strong> {po.createdBy || t('Authorized pharmacist')}
          </p>
        </div>
      </div>

      {/* Order Line Items Table */}
      <div className="overflow-hidden rounded-lg border border-gray-300 print:border-gray-400">
        <table className="w-full text-left text-xs">
          <thead className="border-b-2 border-gray-900 bg-gray-100 font-bold text-gray-800 print:bg-gray-200 print:text-black">
            <tr>
              <th className="w-10 px-3 py-2.5 text-center">{t('S.N.')}</th>
              <th className="px-3 py-2.5">{t('Medicine name & formulation')}</th>
              <th className="px-3 py-2.5 text-center">{t('Packaging')}</th>
              <th className="px-3 py-2.5 text-center">{t('Ordered pack qty')}</th>
              <th className="px-3 py-2.5 text-right">{t('Est. rate / pack')}</th>
              <th className="px-3 py-2.5 text-right">{t('Est. total amount')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 print:divide-gray-400">
            {items.map((item, idx) => (
              <tr key={item.id || idx} className="hover:bg-gray-50/50">
                <td className="px-3 py-2 text-center font-medium text-gray-600">{idx + 1}</td>
                <td className="px-3 py-2">
                  <div className="font-bold text-gray-950 print:text-black">{item.itemName}</div>
                  {item.genericName && <div className="text-[11px] text-gray-600 print:text-gray-700">{item.genericName}</div>}
                  {item.remarks && <div className="text-[10px] italic text-gray-500">{item.remarks}</div>}
                </td>
                <td className="px-3 py-2 text-center text-gray-700">
                  1 {item.packUnit} ({t('{count} tabs', { count: item.packSize })})
                </td>
                <td className="px-3 py-2 text-center text-sm font-black text-gray-950 print:text-black">
                  {item.orderedPackQty} {item.packUnit}
                </td>
                <td className="px-3 py-2 text-right text-gray-700">Rs. {item.estimatedRatePerPack.toFixed(2)}</td>
                <td className="px-3 py-2 text-right font-bold text-gray-950 print:text-black">
                  Rs. {item.estimatedTotalAmount.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-gray-900 bg-gray-50 font-bold text-gray-900 print:bg-transparent">
            <tr>
              <td colSpan={5} className="px-3 py-2.5 text-right uppercase tracking-wide text-gray-800">
                {t('Total estimated procurement value')}:
              </td>
              <td className="px-3 py-2.5 text-right text-sm font-black text-gray-950">Rs. {po.totalEstimatedAmount.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Amount In Words */}
      <div className="mt-3 rounded-md bg-gray-50 p-2.5 text-[11px] font-medium text-gray-800 print:border print:border-gray-300 print:bg-transparent">
        <strong>{t('In words')}:</strong> {words}
      </div>

      {/* Terms & Notes */}
      <div className="mt-4 space-y-1 text-[11px] text-gray-600">
        <p className="font-bold text-gray-800">{t('Procurement & acceptance terms')}:</p>
        <p>1. {t('Supplies must have a minimum of 18 months expiry remaining from the delivery date.')}</p>
        <p>2. {t('Inward delivery must include the manufacturer batch analysis report and the original VAT tax invoice.')}</p>
        <p>3. {t('Damaged, unsealed or temperature-deviated cold chain items will be returned at supplier cost.')}</p>
        {po.notes && (
          <p className="mt-1 font-semibold text-blue-900 print:text-black">
            <strong>{t('Distributor instructions')}:</strong> {po.notes}
          </p>
        )}
      </div>

      {/* Signatures */}
      <div className="mt-10 flex justify-between pt-4 text-xs text-gray-800 print:mt-16">
        <div className="w-48 border-t-2 border-gray-800 pt-1 text-center">
          <p className="font-bold">{t('Pharmacist')}</p>
          <p className="text-[10px] text-gray-600">{t('Prepared & verified')}</p>
        </div>
        <div className="w-48 border-t-2 border-gray-800 pt-1 text-center">
          <p className="font-bold">{t('Medical director / admin')}</p>
          <p className="text-[10px] text-gray-600">{t('Authorized signatory')}</p>
        </div>
        <div className="w-48 border-t-2 border-gray-800 pt-1 text-center">
          <p className="font-bold">{t('Distributor receipt')}</p>
          <p className="text-[10px] text-gray-600">{t('Sign & stamp')}</p>
        </div>
      </div>
    </div>
  );
}
export default PharmacyPoPrintSheet;
