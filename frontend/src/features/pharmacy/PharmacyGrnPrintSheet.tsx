import { PrintLetterhead } from '@/components/print';
import { useT } from '@/i18n';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { PurchaseWithItems } from './types';

/**
 * A purchase as the GRN prints it: the real `PurchaseWithItems` the purchases page holds (a
 * summary row, plus its lines when the caller fetched them — the list endpoint returns summaries
 * only, so a record with no `items` is the normal case), with a few extra display fields some
 * flows attach on top.
 */
export type PharmacyGrnPurchase = PurchaseWithItems & {
  grossTotal?: number;
  wholesalerPanVat?: string;
  otherCharges?: number;
};

interface PharmacyGrnPrintSheetProps {
  purchase: PharmacyGrnPurchase;
  /** Gives the root the `#pharmacy-grn-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

const money = (amount: number) => `Rs. ${amount.toFixed(2)}`;

/**
 * The goods received note for a wholesaler purchase. The clinic masthead is the shared
 * {@link PrintLetterhead}, read from the signed-in clinic's settings.
 */
export function PharmacyGrnPrintSheet({ purchase, isPrintDocument = true }: PharmacyGrnPrintSheetProps) {
  const t = useT();
  const items = purchase.items || [];
  const words = amountInWordsNpr(purchase.netTotal || 0);
  const receivedDate = purchase.receivedDate || purchase.invoiceDate || new Date().toISOString().split('T')[0];

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-grn-print' } : {})}
      className="mx-auto w-full max-w-4xl bg-white p-6 font-sans text-xs leading-relaxed text-black print:m-0 print:max-w-none print:p-2"
    >
      <PrintLetterhead documentTitle={t('GOODS RECEIVED NOTE (GRN)')} documentSubtitle={purchase.purchaseNumber} className="mb-2" />

      <div className="flex justify-end text-right text-[11px] text-neutral-700">
        <div className="space-y-0.5">
          <p>
            <strong>{t('GRN Date')}:</strong> {receivedDate}
          </p>
          <p>
            <strong>{t('Inward status')}:</strong>{' '}
            <span className="font-black uppercase text-emerald-800">{t('Accepted & in stock')}</span>
          </p>
        </div>
      </div>

      {/* Supplier & Invoice Particulars Box */}
      <div className="my-3 grid grid-cols-2 gap-4 rounded-sm border border-neutral-400 bg-neutral-50 p-2.5 text-[11px]">
        <div>
          <div className="text-[10px] font-bold uppercase text-neutral-500">{t('Supplier / wholesaler')}:</div>
          <div className="text-xs font-black uppercase text-black">{purchase.wholesalerName}</div>
          {purchase.wholesalerPanVat && (
            <div className="text-[10px] text-neutral-700">
              {t('Supplier PAN / VAT')}: <span className="font-mono font-bold">{purchase.wholesalerPanVat}</span>
            </div>
          )}
        </div>

        <div className="space-y-0.5 border-l border-neutral-300 pl-4">
          <div className="flex justify-between">
            <span className="text-neutral-600">{t('Distributor invoice no.')}:</span>
            <span className="font-mono font-black text-black">{purchase.wholesalerInvoiceNo}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">{t('Distributor invoice date')}:</span>
            <span className="font-mono font-bold">{purchase.invoiceDate}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">{t('Receiving store')}:</span>
            <span className="font-bold">{t('Central pharmacy store')}</span>
          </div>
        </div>
      </div>

      {/* Line Items & Batches Table */}
      <table className="w-full border-collapse border border-black text-[10px]">
        <thead>
          <tr className="border-b border-black bg-neutral-200 text-center font-black uppercase text-black">
            <th className="w-6 border border-black p-1.5">#</th>
            <th className="border border-black p-1.5 text-left">{t('Medicine & description')}</th>
            <th className="w-16 border border-black p-1.5">{t('Batch')}</th>
            <th className="w-16 border border-black p-1.5">{t('Expiry')}</th>
            <th className="w-12 border border-black p-1.5">{t('Billed')}</th>
            <th className="w-10 border border-black p-1.5">{t('Free')}</th>
            <th className="w-16 border border-black p-1.5 text-right">{t('Rate / pack')}</th>
            <th className="w-12 border border-black p-1.5 text-center">{t('Disc %')}</th>
            <th className="w-16 border border-black p-1.5 text-right">{t('MRP')}</th>
            <th className="w-20 border border-black p-1.5 text-right">{t('Net total')}</th>
          </tr>
        </thead>
        <tbody>
          {items.length > 0 ? (
            items.map((item, index) => {
              const billed = Number(item.billedPackQty) || 0;
              const free = Number(item.freePackQty) || 0;
              const rate = Number(item.purchaseRatePerPack) || 0;
              // The echoed line summary carries no per-item discount; the inward value below is
              // computed from the purchase's own totals, not summed from these rows.
              const lineCost = billed * rate;

              return (
                <tr key={item.itemId ?? index} className="border-b border-neutral-400">
                  <td className="border border-black p-1.5 text-center font-bold">{index + 1}</td>
                  <td className="border border-black p-1.5">
                    <div className="font-black uppercase text-black">{item.itemName || t('Item #{id}', { id: item.itemId ?? index })}</div>
                    {item.genericName && <div className="text-[9px] italic text-neutral-600">{item.genericName}</div>}
                  </td>
                  <td className="border border-black p-1.5 text-center font-mono font-bold">{item.batchNumber}</td>
                  <td className="border border-black p-1.5 text-center font-mono">{item.expiryDate}</td>
                  <td className="border border-black p-1.5 text-center font-bold">{billed}</td>
                  <td className="border border-black p-1.5 text-center font-mono">{free > 0 ? `+${free}` : '0'}</td>
                  <td className="border border-black p-1.5 text-right font-mono">{money(rate)}</td>
                  <td className="border border-black p-1.5 text-center font-mono">—</td>
                  <td className="border border-black p-1.5 text-right font-mono text-neutral-700">{money(Number(item.mrpPerPack) || 0)}</td>
                  <td className="border border-black p-1.5 text-right font-mono font-black text-black">{money(lineCost)}</td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={10} className="border border-black p-4 text-center italic text-neutral-500">
                {t('{count} items received under this GRN voucher.', { count: purchase.itemCount })}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Totals & Financial Box */}
      <div className="mt-3 flex items-start justify-between gap-4">
        <div className="flex-1 space-y-2">
          <div className="rounded border border-neutral-300 p-2 text-[10px] text-neutral-700">
            <strong>{t('Amount in words')}:</strong> {words}
          </div>

          {/* Quality Control Checklist */}
          <div className="space-y-1 rounded border border-neutral-300 bg-neutral-50/60 p-2 text-[9.5px]">
            <div className="font-bold uppercase text-black">{t('Inward inspection checklist')}:</div>
            <div className="grid grid-cols-2 gap-1 text-neutral-700">
              <div>☑ {t('Original seals & packaging intact')}</div>
              <div>☑ {t('Cold-chain log verified (2°C – 8°C)')}</div>
              <div>☑ {t('Batch numbers & physical expiry verified')}</div>
              <div>☑ {t('FEFO inward ledger & stock card updated')}</div>
            </div>
          </div>
        </div>

        <div className="w-64 border border-black text-[11px]">
          <div className="flex justify-between border-b border-neutral-300 px-3 py-1">
            <span className="text-neutral-600">{t('Goods subtotal')}:</span>
            <span className="font-mono font-bold">{money(purchase.grossTotal || purchase.netTotal)}</span>
          </div>
          {purchase.carrierCharges > 0 && (
            <div className="flex justify-between border-b border-neutral-300 px-3 py-1">
              <span className="text-neutral-600">{t('Freight / carriage')}:</span>
              <span className="font-mono">{money(purchase.carrierCharges)}</span>
            </div>
          )}
          {(purchase.otherCharges ?? 0) > 0 && (
            <div className="flex justify-between border-b border-neutral-300 px-3 py-1">
              <span className="text-neutral-600">{t('Handling charges')}:</span>
              <span className="font-mono">{money(purchase.otherCharges || 0)}</span>
            </div>
          )}
          <div className="flex justify-between bg-neutral-200 px-3 py-1.5 text-xs font-black text-black">
            <span>{t('Net inward value')}:</span>
            <span className="font-mono text-sm">{money(purchase.netTotal)}</span>
          </div>
        </div>
      </div>

      {/* Sign-off Blocks */}
      <div className="mt-10 grid grid-cols-3 gap-6 text-center text-[10.5px]">
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">{t('Storekeeper / receiver')}</div>
          <div className="text-[9px] text-neutral-600">{t('Central drug store')}</div>
        </div>
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">{t('Quality pharmacist')}</div>
          <div className="text-[9px] text-neutral-600">{t('Nepal Pharmacy Council Reg.')}</div>
        </div>
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">{t('Procurement in-charge')}</div>
          <div className="text-[9px] text-neutral-600">{t('Authorized official stamp')}</div>
        </div>
      </div>
    </div>
  );
}
