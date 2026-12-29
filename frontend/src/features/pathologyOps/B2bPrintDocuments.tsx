import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { PrintLetterhead } from '@/components/print';
import type { Branding } from '@/features/settings/api';
import { formatMoney } from '@/lib/money';
import { adToBs } from '@/lib/nepaliDate';
import type {
  B2bStatementResponse,
  LabB2bPartner,
  LabOutsourceOrder,
  PartnerPortalHostLab,
} from './types';

function hostLabToBranding(hostLab: PartnerPortalHostLab): Branding {
  return {
    name: hostLab.name,
    logoDataUri: hostLab.logoDataUri,
    addressLine: hostLab.addressLine,
    city: hostLab.city,
    phone: hostLab.phone,
    email: hostLab.email,
    panNumber: null,
    accreditationNumber: null,
    reportFooter: null,
    printReportLetterhead: true,
    printInvoiceLetterhead: true,
  };
}

function Code128Barcode({ value, height = 28 }: { value: string; height?: number }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !value) return;
    try {
      JsBarcode(svg, value, {
        format: 'CODE128',
        width: 1.35,
        height,
        displayValue: true,
        fontSize: 9,
        margin: 0,
        background: 'transparent',
        lineColor: '#000000',
      });
    } catch {
      // Fallback if barcode contains non-ASCII characters
    }
  }, [value, height]);

  return <svg ref={svgRef} className="max-w-full" aria-label={`Barcode ${value}`} />;
}

/**
 * Printable 50x30mm Specimen Tube Barcode Stickers for B2B Client Clinics & Collection Centers.
 * Render inside <PrintPortal> with id="report-print".
 */
export function B2bTubeLabelsPrintDocument({
  samples,
  partner,
  hostLabName,
}: {
  samples: LabOutsourceOrder[];
  partner: LabB2bPartner;
  hostLabName: string;
}) {
  return (
    <div id="report-print" className="bg-white text-black p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {samples.map((s) => (
          <div
            key={s.id}
            className="border border-slate-800 rounded p-2 break-inside-avoid"
            style={{ width: '58mm', minHeight: '34mm' }}
          >
            <div className="flex items-center justify-between text-[8.5px] font-bold border-b border-slate-300 pb-0.5 mb-1">
              <span className="truncate">{partner.code} → {hostLabName}</span>
              {s.priority === 'STAT' && <span className="px-1 bg-black text-white rounded text-[7.5px]">STAT</span>}
            </div>
            <div className="text-[10px] font-bold leading-tight truncate">
              {s.patientName} {s.patientAgeSex ? `(${s.patientAgeSex})` : ''}
            </div>
            {s.referringDoctorName && (
              <div className="text-[8px] text-slate-700 truncate">Ref: {s.referringDoctorName}</div>
            )}
            <div className="text-[8.5px] text-slate-700 truncate">
              {s.specimenType?.replace(/_/g, ' ') || 'Specimen'} · {s.outsourceNumber}
            </div>
            <div className="my-1 flex justify-center">
              <Code128Barcode value={s.sampleBarcode} height={24} />
            </div>
            <div className="text-[8px] leading-tight line-clamp-2 font-medium border-t border-slate-200 pt-0.5">
              Tests: {s.testName}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Printable Courier Handover Manifest / Dispatch Challan for handing tubes over to a rider.
 * Render inside <PrintPortal> with id="report-print".
 */
export function B2bCourierManifestPrintDocument({
  samples,
  partner,
  hostLab,
  courierName,
  staffName,
}: {
  samples: LabOutsourceOrder[];
  partner: LabB2bPartner;
  hostLab: PartnerPortalHostLab;
  courierName?: string;
  staffName?: string;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayBs = adToBs(todayIso)?.formatted ?? '';
  const totalNet = samples.reduce((sum, s) => sum + Number(s.sendOutCost || 0), 0);

  return (
    <div id="report-print" className="bg-white text-black p-6 text-xs leading-relaxed">
      <PrintLetterhead branding={hostLabToBranding(hostLab)} variant="full" documentTitle="COURIER DISPATCH MANIFEST" />

      <div className="mt-3 mb-4 text-center border-y border-slate-800 py-1.5">
        <div className="text-sm font-bold uppercase tracking-wider">
          B2B Specimen Courier Handover Manifest / Dispatch Challan
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4 text-[11px] border border-slate-300 rounded p-3">
        <div className="space-y-0.5">
          <div><strong>Sending Partner:</strong> {partner.name} ({partner.code})</div>
          <div><strong>Partner Type:</strong> {partner.partnerType.replace(/_/g, ' ')}</div>
          <div><strong>City / Phone:</strong> {[partner.city, partner.phone].filter(Boolean).join(' · ') || '—'}</div>
        </div>
        <div className="space-y-0.5 text-right">
          <div><strong>Dispatch Date:</strong> {todayIso}{todayBs ? ` (${todayBs} BS)` : ''}</div>
          <div><strong>Total Specimens:</strong> {samples.length}</div>
          <div><strong>Courier / Rider:</strong> {courierName || samples.find((s) => s.courierName)?.courierName || '____________________'}</div>
          {staffName && <div><strong>Dispatched By:</strong> {staffName}</div>}
        </div>
      </div>

      <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-2 py-1.5 text-left w-8">#</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Ref # / Tube Barcode</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Patient Name &amp; Age/Sex</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Requested Investigations</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Specimen</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right">B2B Fee</th>
            <th className="border border-slate-400 px-2 py-1.5 text-center w-16">Recv OK</th>
          </tr>
        </thead>
        <tbody>
          {samples.map((s, idx) => (
            <tr key={s.id}>
              <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
              <td className="border border-slate-300 px-2 py-1.5 font-mono">
                <div className="font-semibold">{s.outsourceNumber}</div>
                <div className="text-[9.5px] text-slate-600">{s.sampleBarcode}</div>
              </td>
              <td className="border border-slate-300 px-2 py-1.5">
                <div className="font-semibold">{s.patientName}</div>
                <div className="text-[9.5px] text-slate-600">
                  {s.patientAgeSex || '—'}{s.referringDoctorName ? ` · Ref: ${s.referringDoctorName}` : ''}
                </div>
              </td>
              <td className="border border-slate-300 px-2 py-1.5">
                {s.testName} {s.priority === 'STAT' ? ' [STAT]' : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1.5">{s.specimenType?.replace(/_/g, ' ') || '—'}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatMoney(s.sendOutCost)}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-center">☐</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-50 font-bold">
            <td colSpan={5} className="border border-slate-400 px-2 py-1.5 text-right">
              Total Estimated B2B Value ({samples.length} sample{samples.length === 1 ? '' : 's'}):
            </td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(totalNet)}</td>
            <td className="border border-slate-400 px-2 py-1.5" />
          </tr>
        </tfoot>
      </table>

      <div className="mt-10 grid grid-cols-3 gap-6 text-[10.5px]">
        <div className="border-t border-slate-600 pt-1.5 text-center">
          <div className="font-semibold">Handed Over By (Client Lab)</div>
          <div className="text-slate-500">{staffName || 'Name / Signature / Time'}</div>
        </div>
        <div className="border-t border-slate-600 pt-1.5 text-center">
          <div className="font-semibold">Courier / Runner Signature</div>
          <div className="text-slate-500">Cold-Chain Temp: _____ °C</div>
        </div>
        <div className="border-t border-slate-600 pt-1.5 text-center">
          <div className="font-semibold">Received By ({hostLab.name})</div>
          <div className="text-slate-500">Signature / Accession Stamp</div>
        </div>
      </div>
    </div>
  );
}

/**
 * Printable Consolidated Monthly B2B Account Statement (used in BOTH Main Hospital & Partner Portal).
 * Render inside <PrintPortal> with id="report-print".
 */
export function B2bStatementPrintDocument({ statement }: { statement: B2bStatementResponse }) {
  const { partner, hostLab, fromDate, toDate, openingBalance, totalCharges, totalPayments, closingBalance, entries } =
    statement;

  const fromBs = adToBs(fromDate)?.formatted;
  const toBs = adToBs(toDate)?.formatted;

  return (
    <div id="report-print" className="bg-white text-black p-6 text-xs leading-relaxed">
      <PrintLetterhead branding={hostLabToBranding(hostLab)} variant="full" documentTitle="B2B ACCOUNT STATEMENT" />

      <div className="mt-3 mb-4 text-center border-y border-slate-800 py-1.5">
        <div className="text-sm font-bold uppercase tracking-wider">B2B Monthly Consolidated Account Statement</div>
        <div className="text-[10.5px] text-slate-700">
          Statement Period: {fromDate}{fromBs ? ` (${fromBs} BS)` : ''} to {toDate}{toBs ? ` (${toBs} BS)` : ''}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4 border border-slate-300 rounded p-3 text-[11px]">
        <div className="space-y-0.5">
          <div className="text-[10px] font-bold uppercase text-slate-500">B2B Partner Account</div>
          <div className="text-sm font-bold">{partner.name}</div>
          <div>Code: <span className="font-mono">{partner.code}</span> · Type: {partner.partnerType.replace(/_/g, ' ')}</div>
          {partner.panNumber && <div>PAN / VAT No.: {partner.panNumber}</div>}
          <div>{[partner.contactPerson, partner.phone, partner.city].filter(Boolean).join(' · ') || '—'}</div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-right">
          <div className="rounded bg-slate-50 p-2 border border-slate-200">
            <div className="text-[9.5px] uppercase text-slate-500">Opening Bal</div>
            <div className="font-mono font-bold">{formatMoney(openingBalance)}</div>
          </div>
          <div className="rounded bg-slate-50 p-2 border border-slate-200">
            <div className="text-[9.5px] uppercase text-slate-500">Net Charges (Dr)</div>
            <div className="font-mono font-bold">{formatMoney(totalCharges)}</div>
          </div>
          <div className="rounded bg-slate-50 p-2 border border-slate-200">
            <div className="text-[9.5px] uppercase text-slate-500">Payments / Credits</div>
            <div className="font-mono font-bold text-emerald-700">-{formatMoney(totalPayments)}</div>
          </div>
          <div className="rounded bg-slate-100 p-2 border border-slate-400">
            <div className="text-[9.5px] uppercase font-bold text-slate-700">Closing Due</div>
            <div className="font-mono font-extrabold text-sm">{formatMoney(closingBalance)}</div>
          </div>
        </div>
      </div>

      <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-2 py-1.5 text-left">Date</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Type</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Ref #</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Particulars / Patient &amp; Tests</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right">Debit (Charge)</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right">Credit (Paid)</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr className="bg-slate-50/70 italic">
            <td className="border border-slate-300 px-2 py-1">{fromDate}</td>
            <td className="border border-slate-300 px-2 py-1" colSpan={3}>Opening Balance Brought Forward</td>
            <td className="border border-slate-300 px-2 py-1 text-right">—</td>
            <td className="border border-slate-300 px-2 py-1 text-right">—</td>
            <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">{formatMoney(openingBalance)}</td>
          </tr>
          {entries.length === 0 ? (
            <tr>
              <td colSpan={7} className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                No ledger transactions in this date range.
              </td>
            </tr>
          ) : (
            entries.map((e) => {
              const isCharge = e.entryType === 'CHARGE' || (e.entryType === 'ADJUSTMENT' && e.amount > 0);
              return (
                <tr key={e.id}>
                  <td className="border border-slate-300 px-2 py-1 whitespace-nowrap">{e.entryDate}</td>
                  <td className="border border-slate-300 px-2 py-1 font-semibold">{e.entryType}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{e.referenceNo || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1">
                    {e.description}
                    {e.paymentMethod ? ` (${e.paymentMethod})` : ''}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                    {isCharge ? formatMoney(e.amount) : '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono text-emerald-700">
                    {!isCharge ? formatMoney(e.amount) : '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">
                    {formatMoney(e.runningBalance)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold">
            <td colSpan={4} className="border border-slate-400 px-2 py-1.5 text-right">Period Totals / Closing Balance Due:</td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(totalCharges)}</td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono text-emerald-700">{formatMoney(totalPayments)}</td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(closingBalance)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-8 flex items-end justify-between text-[10.5px]">
        <div className="text-slate-600">
          <div>Credit Limit: {formatMoney(partner.creditLimit)} · Standard Discount: {partner.discountPercent}%</div>
          <div>Generated on {new Date().toLocaleString()}</div>
        </div>
        <div className="w-56 border-t border-slate-600 pt-1 text-center">
          <div className="font-semibold">Authorized Accounts Signatory</div>
          <div className="text-slate-500">{hostLab.name}</div>
        </div>
      </div>
    </div>
  );
}
