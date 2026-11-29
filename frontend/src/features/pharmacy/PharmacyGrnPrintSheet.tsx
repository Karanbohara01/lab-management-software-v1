import type { PurchaseSummary } from './types';
import { amountInWordsNpr } from '@/lib/numberToWords';

interface PharmacyGrnPrintSheetProps {
  purchase: PurchaseSummary & {
    items?: any[];
    grossTotal?: number;
    wholesalerPanVat?: string;
    otherCharges?: number;
  };
  hospitalName?: string;
  panNumber?: string;
  ddaLicenseNo?: string;
  address?: string;
  phone?: string;
  isPrintDocument?: boolean;
}

export function PharmacyGrnPrintSheet({
  purchase,
  hospitalName = 'LIMS HOSPITAL PHARMACY & CENTRAL WAREHOUSE',
  panNumber = '601234567',
  ddaLicenseNo = 'DDA-KTM-0892/2080',
  address = 'Hospital Road, Kathmandu, Nepal',
  phone = '01-4455660 / 9801234567',
  isPrintDocument = true,
}: PharmacyGrnPrintSheetProps) {
  const items = purchase.items || [];
  const words = amountInWordsNpr(purchase.netTotal || 0);

  const receivedDate = purchase.receivedDate || purchase.invoiceDate || new Date().toISOString().split('T')[0];

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-grn-print' } : {})}
      className="mx-auto w-full max-w-4xl bg-white p-6 font-sans text-xs leading-relaxed text-black print:m-0 print:max-w-none print:p-2"
    >
      {/* Letterhead Header */}
      <div className="border-b-2 border-black pb-3">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-neutral-600">
              Hospital Supply Chain & Procurement Division
            </div>
            <h1 className="text-lg font-black uppercase tracking-tight text-black sm:text-xl">
              {hospitalName}
            </h1>
            <p className="text-xs font-semibold text-neutral-700">{address}</p>
            <p className="text-[11px] text-neutral-600">
              Tel: {phone} · Email: warehouse@hospital.edu.np
            </p>
            <div className="mt-1 flex gap-3 text-[10px] font-bold text-neutral-800">
              <span>Hospital PAN/VAT: <strong className="font-mono">{panNumber}</strong></span>
              <span>•</span>
              <span>DDA License: <strong className="font-mono">{ddaLicenseNo}</strong></span>
            </div>
          </div>

          <div className="text-right">
            <div className="inline-block rounded-xs border-2 border-black bg-neutral-100 px-3 py-1 text-center">
              <span className="block text-[10px] font-black uppercase tracking-wider text-neutral-800">
                GOODS RECEIVED NOTE (GRN)
              </span>
              <span className="font-mono text-sm font-black text-black">
                {purchase.purchaseNumber}
              </span>
            </div>
            <div className="mt-2 space-y-0.5 text-[11px] text-neutral-700">
              <p>
                <strong>GRN Date:</strong> {receivedDate}
              </p>
              <p>
                <strong>Inward Status:</strong> <span className="font-black text-emerald-800 uppercase">ACCEPTED & IN STOCK</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Supplier & Invoice Particulars Box */}
      <div className="my-3 grid grid-cols-2 gap-4 rounded-sm border border-neutral-400 bg-neutral-50 p-2.5 text-[11px]">
        <div>
          <div className="text-[10px] font-bold uppercase text-neutral-500">Supplier / Wholesaler:</div>
          <div className="text-xs font-black text-black uppercase">{purchase.wholesalerName}</div>
          <div className="text-neutral-700 text-[10px]">Licensed DDA Pharmaceutical Distributor</div>
          {purchase.wholesalerPanVat && (
            <div className="text-neutral-700 text-[10px]">Supplier PAN/VAT: <span className="font-mono font-bold">{purchase.wholesalerPanVat}</span></div>
          )}
        </div>

        <div className="border-l border-neutral-300 pl-4 space-y-0.5">
          <div className="flex justify-between">
            <span className="text-neutral-600">Distributor Invoice No.:</span>
            <span className="font-mono font-black text-black">{purchase.wholesalerInvoiceNo}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">Distributor Invoice Date:</span>
            <span className="font-mono font-bold">{purchase.invoiceDate}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">Receiving Store:</span>
            <span className="font-bold">Central Pharmacy Warehouse (Rack Allocated)</span>
          </div>
        </div>
      </div>

      {/* Line Items & Batches Table */}
      <table className="w-full border-collapse border border-black text-[10px]">
        <thead>
          <tr className="bg-neutral-200 text-black uppercase font-black text-center border-b border-black">
            <th className="border border-black p-1.5 w-6">#</th>
            <th className="border border-black p-1.5 text-left">Medicine & Description</th>
            <th className="border border-black p-1.5 w-16">Batch</th>
            <th className="border border-black p-1.5 w-16">Expiry</th>
            <th className="border border-black p-1.5 w-12">Billed</th>
            <th className="border border-black p-1.5 w-10">Free</th>
            <th className="border border-black p-1.5 text-right w-16">Rate/Pack</th>
            <th className="border border-black p-1.5 text-center w-12">Disc%</th>
            <th className="border border-black p-1.5 text-right w-16">MRP</th>
            <th className="border border-black p-1.5 text-right w-20">Net Total</th>
          </tr>
        </thead>
        <tbody>
          {items && items.length > 0 ? (
            items.map((item: any, index: number) => {
              const billed = Number(item.billedPackQty) || 0;
              const free = Number(item.freePackQty) || 0;
              const rate = Number(item.purchaseRatePerPack) || 0;
              const disc = Number(item.discountPercentage) || 0;
              const lineCost = billed * rate * (1 - disc / 100);

              return (
                <tr key={item.id || index} className="border-b border-neutral-400">
                  <td className="border border-black p-1.5 text-center font-bold">{index + 1}</td>
                  <td className="border border-black p-1.5">
                    <div className="font-black text-black uppercase">{item.itemName || `Item #${item.itemId}`}</div>
                    <div className="text-[9px] text-neutral-600 italic">{item.genericName || 'Pharmaceutical Standard'}</div>
                  </td>
                  <td className="border border-black p-1.5 font-mono text-center font-bold">{item.batchNumber}</td>
                  <td className="border border-black p-1.5 font-mono text-center">{item.expiryDate}</td>
                  <td className="border border-black p-1.5 text-center font-bold">{billed}</td>
                  <td className="border border-black p-1.5 text-center font-mono">{free > 0 ? `+${free}` : '0'}</td>
                  <td className="border border-black p-1.5 text-right font-mono">Rs. {rate.toFixed(2)}</td>
                  <td className="border border-black p-1.5 text-center font-mono">{disc > 0 ? `${disc}%` : '—'}</td>
                  <td className="border border-black p-1.5 text-right font-mono text-neutral-700">Rs. {(Number(item.mrpPerPack) || 0).toFixed(2)}</td>
                  <td className="border border-black p-1.5 text-right font-mono font-black text-black">
                    Rs. {lineCost.toFixed(2)}
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={10} className="border border-black p-4 text-center text-neutral-500 italic">
                {purchase.itemCount} items received under this GRN voucher.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Totals & Financial Box */}
      <div className="mt-3 flex justify-between items-start gap-4">
        <div className="flex-1 space-y-2">
          <div className="rounded border border-neutral-300 p-2 text-[10px] text-neutral-700">
            <strong>Amount in Words:</strong> {words}
          </div>

          {/* Quality Control Checklist */}
          <div className="rounded border border-neutral-300 bg-neutral-50/60 p-2 text-[9.5px] space-y-1">
            <div className="font-bold text-black uppercase">Warehouse Inward Inspection Checklist:</div>
            <div className="grid grid-cols-2 gap-1 text-neutral-700">
              <div>☑ Original Seals & Packaging Intact</div>
              <div>☑ Cold-chain Log Verified (2°C – 8°C)</div>
              <div>☑ Batch Numbers & Physical Expiry Verified</div>
              <div>☑ FEFO Inward Ledger & Stock Card Updated</div>
            </div>
          </div>
        </div>

        <div className="w-64 border border-black text-[11px]">
          <div className="flex justify-between border-b border-neutral-300 px-3 py-1">
            <span className="text-neutral-600">Goods Subtotal:</span>
            <span className="font-mono font-bold">Rs. {(purchase.grossTotal || purchase.netTotal).toFixed(2)}</span>
          </div>
          {purchase.carrierCharges > 0 && (
            <div className="flex justify-between border-b border-neutral-300 px-3 py-1">
              <span className="text-neutral-600">Freight / Carriage:</span>
              <span className="font-mono">Rs. {purchase.carrierCharges.toFixed(2)}</span>
            </div>
          )}
          {(purchase.otherCharges ?? 0) > 0 && (
            <div className="flex justify-between border-b border-neutral-300 px-3 py-1">
              <span className="text-neutral-600">Handling Charges:</span>
              <span className="font-mono">Rs. {(purchase.otherCharges || 0).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between bg-neutral-200 px-3 py-1.5 text-xs font-black text-black">
            <span>Net Inward Value:</span>
            <span className="font-mono text-sm">Rs. {purchase.netTotal.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Sign-off Blocks */}
      <div className="mt-10 grid grid-cols-3 gap-6 text-center text-[10.5px]">
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">Storekeeper / Receiver</div>
          <div className="text-[9px] text-neutral-600">Central Drug Store</div>
        </div>
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">Quality Pharmacist</div>
          <div className="text-[9px] text-neutral-600">Nepal Pharmacy Council Reg.</div>
        </div>
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">Procurement In-Charge</div>
          <div className="text-[9px] text-neutral-600">Authorized Official Stamp</div>
        </div>
      </div>
    </div>
  );
}
