import type { SupplierReturn } from './types';
import { amountInWordsNpr } from '@/lib/numberToWords';

interface PharmacyDebitNotePrintProps {
  debitNote: SupplierReturn;
  hospitalName?: string;
  panNumber?: string;
  ddaLicenseNo?: string;
  address?: string;
  phone?: string;
  isPrintDocument?: boolean;
}

export function PharmacyDebitNotePrint({
  debitNote,
  hospitalName = 'LIMS HOSPITAL PHARMACY & DISPENSARY',
  panNumber = '601234567',
  ddaLicenseNo = 'DDA-KTM-0892/2080',
  address = 'Hospital Road, Kathmandu, Nepal',
  phone = '01-4455660 / 9801234567',
  isPrintDocument = true,
}: PharmacyDebitNotePrintProps) {
  const items = debitNote.items || [];
  const totalAmount = debitNote.netRefundAmount || 0;
  const words = amountInWordsNpr(totalAmount);

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-debit-note-print' } : {})}
      className="mx-auto w-full max-w-4xl bg-white p-6 font-sans text-xs leading-relaxed text-black print:m-0 print:max-w-none print:p-2"
    >
      {/* Letterhead Header */}
      <div className="border-b-2 border-black pb-3">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-neutral-600">
              Hospital Pharmacy & Supply Chain Reconciliation
            </div>
            <h1 className="text-lg font-black uppercase tracking-tight text-black sm:text-xl">
              {hospitalName}
            </h1>
            <p className="text-xs font-semibold text-neutral-700">{address}</p>
            <p className="text-[11px] text-neutral-600">Tel: {phone}</p>
            <div className="mt-1 flex gap-3 text-[10px] font-bold text-neutral-800">
              <span>Hospital PAN/VAT: <strong className="font-mono">{panNumber}</strong></span>
              <span>•</span>
              <span>DDA License: <strong className="font-mono">{ddaLicenseNo}</strong></span>
            </div>
          </div>

          <div className="text-right">
            <div className="inline-block rounded-xs border-2 border-black bg-neutral-100 px-3 py-1 text-center">
              <span className="block text-[10px] font-black uppercase tracking-wider text-neutral-800">
                SUPPLIER DEBIT NOTE (फिर्ता भौचर)
              </span>
              <span className="font-mono text-sm font-black text-black">
                {debitNote.debitNoteNumber}
              </span>
            </div>
            <div className="mt-2 space-y-0.5 text-[11px] text-neutral-700">
              <p>
                <strong>Date:</strong> {debitNote.createdAt ? new Date(debitNote.createdAt).toLocaleDateString('en-GB') : new Date().toISOString().split('T')[0]}
              </p>
              <p>
                <strong>Status:</strong> <span className="font-black text-blue-800 uppercase">SUBMITTED & RECORDED</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Supplier & Claim Details */}
      <div className="my-3 grid grid-cols-2 gap-4 rounded-sm border border-neutral-400 bg-neutral-50 p-2.5 text-[11px]">
        <div>
          <div className="text-[10px] font-bold uppercase text-neutral-500">Claim Issued To (Distributor):</div>
          <div className="text-xs font-black text-black uppercase">{debitNote.wholesalerName}</div>
          <div className="text-neutral-700 text-[10px]">Licensed DDA Pharmaceutical Wholesaler</div>
          {debitNote.originalBillNumber && (
            <div className="text-neutral-700 text-[10px] mt-0.5">
              Ref Inward Bill #: <span className="font-mono font-bold">{debitNote.originalBillNumber}</span>
            </div>
          )}
        </div>

        <div className="border-l border-neutral-300 pl-4 space-y-0.5">
          <div className="flex justify-between">
            <span className="text-neutral-600">Reason for Drug Return:</span>
            <span className="font-bold text-black">{debitNote.returnReason}</span>
          </div>
          {debitNote.notes && (
            <div className="flex justify-between">
              <span className="text-neutral-600">Audit Remarks:</span>
              <span className="text-neutral-800 font-medium">{debitNote.notes}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-neutral-600">Adjustment Mode:</span>
            <span className="font-bold">Next Purchase Invoice Credit Deduction</span>
          </div>
        </div>
      </div>

      {/* Returned Drug Batches Table */}
      <table className="w-full border-collapse border border-black text-[10.5px]">
        <thead>
          <tr className="bg-neutral-200 text-black uppercase font-black text-center border-b border-black">
            <th className="border border-black p-1.5 w-8">#</th>
            <th className="border border-black p-1.5 text-left">Medicine / Formulation</th>
            <th className="border border-black p-1.5 w-24">Batch Number</th>
            <th className="border border-black p-1.5 w-24">Physical Expiry</th>
            <th className="border border-black p-1.5 text-center w-20">Returned Packs</th>
            <th className="border border-black p-1.5 text-right w-24">Rate / Pack</th>
            <th className="border border-black p-1.5 text-right w-28">Debit Claim</th>
          </tr>
        </thead>
        <tbody>
          {items && items.length > 0 ? (
            items.map((item, index) => {
              const rate = Number(item.unitPurchasePrice) || 0;
              const lineTotal = Number(item.totalRefund) || (item.returnPacks * rate);
              return (
                <tr key={item.id || index} className="border-b border-neutral-400">
                  <td className="border border-black p-1.5 text-center font-bold">{index + 1}</td>
                  <td className="border border-black p-1.5">
                    <div className="font-black text-black uppercase">{item.itemName || `Item #${item.batchId}`}</div>
                  </td>
                  <td className="border border-black p-1.5 font-mono text-center font-bold">{item.batchNumber}</td>
                  <td className="border border-black p-1.5 font-mono text-center">{item.expiryDate}</td>
                  <td className="border border-black p-1.5 text-center font-black">{item.returnPacks}</td>
                  <td className="border border-black p-1.5 text-right font-mono">Rs. {rate.toFixed(2)}</td>
                  <td className="border border-black p-1.5 text-right font-mono font-black text-black">
                    Rs. {lineTotal.toFixed(2)}
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={7} className="border border-black p-4 text-center text-neutral-500 italic">
                Items recorded under this debit note voucher.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Totals Box */}
      <div className="mt-3 flex justify-between items-start gap-4">
        <div className="flex-1 rounded border border-neutral-300 p-2 text-[10.5px] text-neutral-700">
          <strong>Debit Claim in Words:</strong> {words}
        </div>

        <div className="w-64 border border-black text-xs font-black bg-neutral-100 p-2.5 flex justify-between">
          <span>Total Debit Claim:</span>
          <span className="font-mono text-sm text-black">Rs. {totalAmount.toFixed(2)}</span>
        </div>
      </div>

      {/* Sign-offs */}
      <div className="mt-12 grid grid-cols-3 gap-6 text-center text-[10.5px]">
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">Storekeeper / Return Officer</div>
          <div className="text-[9px] text-neutral-600">Hospital Pharmacy Store</div>
        </div>
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">Registered Pharmacist</div>
          <div className="text-[9px] text-neutral-600">Nepal Pharmacy Council (NPC Reg.)</div>
        </div>
        <div>
          <div className="h-10 border-b border-black"></div>
          <div className="mt-1 font-bold text-black">Wholesaler Acknowledgement</div>
          <div className="text-[9px] text-neutral-600">Receiver's Signature & Date</div>
        </div>
      </div>
    </div>
  );
}
