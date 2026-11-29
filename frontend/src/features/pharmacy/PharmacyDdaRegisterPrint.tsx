import type { NarcoticLog } from './types';

interface PharmacyDdaRegisterPrintProps {
  logs: NarcoticLog[];
  hospitalName?: string;
  panNumber?: string;
  ddaLicenseNo?: string;
  address?: string;
  phone?: string;
  isPrintDocument?: boolean;
}

export function PharmacyDdaRegisterPrint({
  logs,
  hospitalName = 'LIMS HOSPITAL PHARMACY & DISPENSARY',
  panNumber = '601234567',
  ddaLicenseNo = 'DDA-KTM-0892/2080',
  address = 'Hospital Road, Kathmandu, Nepal',
  phone = '01-4455660 / 9801234567',
  isPrintDocument = true,
}: PharmacyDdaRegisterPrintProps) {
  const currentDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const currentTime = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalQtyDispensed = logs.reduce((sum, l) => sum + (Number(l.dispensedQuantity) || 0), 0);

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-dda-register-print' } : {})}
      className="mx-auto w-full bg-white p-6 font-sans text-xs leading-tight text-black print:m-0 print:p-2"
    >
      <style>{'@media print { @page { size: landscape; margin: 8mm; } }'}</style>
      {/* Official Government & Hospital Letterhead */}
      <div className="border-b-2 border-black pb-3 text-center">
        <div className="text-[10px] font-black uppercase tracking-widest text-neutral-700">
          Government of Nepal · Ministry of Health and Population
        </div>
        <div className="text-xs font-black uppercase tracking-wider text-neutral-900">
          Department of Drug Administration (DDA Nepal)
        </div>
        <h1 className="mt-1 text-base font-black tracking-tight text-black uppercase sm:text-lg">
          {hospitalName}
        </h1>
        <p className="text-[11px] font-semibold text-neutral-700">
          {address} · Phone: {phone}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-4 text-[10px] font-bold text-neutral-800">
          <span>Hospital PAN/VAT: <strong className="font-mono">{panNumber}</strong></span>
          <span>•</span>
          <span>DDA Pharmacy License: <strong className="font-mono">{ddaLicenseNo}</strong></span>
          <span>•</span>
          <span>Classification: <strong>Hospital Inpatient & Outpatient Dispensary</strong></span>
        </div>
      </div>

      {/* Register Title Ribbon */}
      <div className="my-2.5 rounded-sm border border-black bg-neutral-100 p-2 text-center">
        <h2 className="text-xs font-black uppercase tracking-wider text-black">
          Statutory Narcotics & Schedule H / H1 Controlled Drug Dispensing Register
        </h2>
        <div className="text-[10px] font-bold text-neutral-800">
          लागु तथा मनोद्विपक औषधि नियन्त्रण तथा निरीक्षण अभिलेख (औषधि ऐन, २०३५ तथा नियमावली बमोजिम)
        </div>
        <div className="mt-1 flex justify-between text-[9px] font-semibold text-neutral-700 px-2 border-t border-neutral-300 pt-1">
          <span>Inspection / Audit Date: <strong>{currentDate} {currentTime}</strong></span>
          <span>Total Entries in this Audit: <strong>{logs.length}</strong></span>
          <span>Total Units Dispensed: <strong>{totalQtyDispensed}</strong></span>
          <span>Statutory Retention: <strong>3 Years Mandatory Archive</strong></span>
        </div>
      </div>

      {/* Main Inspection Ledger Table */}
      <table className="w-full border-collapse border border-black text-[9.5px]">
        <thead>
          <tr className="bg-neutral-200 text-black uppercase font-black text-center border-b border-black">
            <th className="border border-black p-1 w-6">S.N.</th>
            <th className="border border-black p-1 w-16">Date / Time</th>
            <th className="border border-black p-1">Controlled Medicine (Generic & Strength)</th>
            <th className="border border-black p-1 w-16">Batch & Expiry</th>
            <th className="border border-black p-1">Patient Details (Age/Sex/Address)</th>
            <th className="border border-black p-1">Buyer / Receiver (KYC Proof & ID)</th>
            <th className="border border-black p-1">Prescribing Doctor (NMC Reg.)</th>
            <th className="border border-black p-1 w-14">Rx No. & Date</th>
            <th className="border border-black p-1 w-10">Qty</th>
            <th className="border border-black p-1 w-10">Bal</th>
            <th className="border border-black p-1">Dispensing Pharmacist (NPC)</th>
            <th className="border border-black p-1 w-14">Buyer Sign</th>
            <th className="border border-black p-1 w-14">Inspector Initial</th>
          </tr>
        </thead>
        <tbody>
          {logs && logs.length > 0 ? (
            logs.map((log, index) => (
              <tr key={log.id || index} className="border-b border-black/80 hover:bg-neutral-50">
                <td className="border border-black p-1 text-center font-bold">{index + 1}</td>
                <td className="border border-black p-1 whitespace-nowrap">
                  <div>{new Date(log.logDate).toLocaleDateString('en-GB')}</div>
                  <div className="text-[8px] text-neutral-600 font-mono">
                    {new Date(log.logDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </td>
                <td className="border border-black p-1">
                  <div className="font-extrabold text-black uppercase">{log.itemName}</div>
                  <div className="text-[8.5px] italic text-neutral-700">{log.genericName || 'Controlled Formulary'}</div>
                </td>
                <td className="border border-black p-1 font-mono text-center">
                  <div className="font-bold">{log.batchNumber}</div>
                  <div className="text-[8px] text-neutral-600">{log.expiryDate || 'N/A'}</div>
                </td>
                <td className="border border-black p-1">
                  <div className="font-bold text-black">{log.patientName}</div>
                  <div className="text-[8px] text-neutral-700">
                    {log.patientAgeGender || ''} {log.patientAddress ? `· ${log.patientAddress}` : ''}
                  </div>
                </td>
                <td className="border border-black p-1">
                  <div className="font-bold text-black">{log.buyerName}</div>
                  <div className="text-[8px] text-neutral-700">
                    Rel: {log.buyerRelation || 'Self'} | {log.buyerIdType}: {log.buyerIdNumber || 'Verified'}
                  </div>
                  {log.buyerContact && (
                    <div className="text-[8px] text-neutral-600">Ph: {log.buyerContact}</div>
                  )}
                </td>
                <td className="border border-black p-1">
                  <div className="font-bold text-black">{log.doctorName}</div>
                  <div className="font-mono text-[8px] font-bold text-neutral-800">
                    NMC: {log.doctorNmcNumber}
                  </div>
                </td>
                <td className="border border-black p-1 text-center font-mono">
                  <div className="font-bold">{log.prescriptionNumber || 'N/A'}</div>
                  <div className="text-[8px] text-neutral-600">{log.prescriptionDate || ''}</div>
                </td>
                <td className="border border-black p-1 text-center font-bold text-black">
                  {log.dispensedQuantity} {log.unitType}
                </td>
                <td className="border border-black p-1 text-center font-mono font-bold text-neutral-800">
                  {log.balanceStockUnits}
                </td>
                <td className="border border-black p-1">
                  <div className="font-bold text-black">{log.pharmacistName}</div>
                  <div className="font-mono text-[8px] text-neutral-700">NPC: {log.pharmacistNpcNumber || 'Reg.'}</div>
                </td>
                <td className="border border-black p-1 text-center text-neutral-400">
                  <span className="block border-b border-dotted border-neutral-400 mt-3"></span>
                </td>
                <td className="border border-black p-1 text-center text-neutral-400">
                  <span className="block border-b border-dotted border-neutral-400 mt-3"></span>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={13} className="border border-black p-6 text-center text-neutral-500 font-bold italic">
                No controlled / narcotic substances dispensed in this register period.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Statutory Certification & Sign-off Footer */}
      <div className="mt-8 border-t-2 border-black pt-3">
        <div className="text-[9.5px] font-semibold text-neutral-800 leading-normal">
          <strong>STATUTORY PHARMACY DECLARATION:</strong> We hereby certify that the above entries accurately reflect all Schedule H and Narcotic medications dispensed from this pharmacy under valid medical prescriptions in full compliance with the <em>Nepal Drug Act 2035</em> and <em>Narcotic Drugs (Control) Act 2033</em>. All patient KYC proofs and prescriber NMC credentials have been verified prior to release.
        </div>

        <div className="mt-8 grid grid-cols-3 gap-6 text-center text-[10px]">
          <div>
            <div className="h-10 border-b border-black"></div>
            <div className="mt-1 font-bold text-black">Dispensing Pharmacist</div>
            <div className="text-[8.5px] text-neutral-700">Nepal Pharmacy Council (NPC Reg.)</div>
          </div>
          <div>
            <div className="h-10 border-b border-black"></div>
            <div className="mt-1 font-bold text-black">Chief Pharmacist / In-Charge</div>
            <div className="text-[8.5px] text-neutral-700">Hospital Pharmacy Department</div>
          </div>
          <div>
            <div className="h-10 border-b border-black"></div>
            <div className="mt-1 font-bold text-black">DDA Drug Inspector / Medical Sup.</div>
            <div className="text-[8.5px] text-neutral-700">Official Stamp, Inspection Remarks & Date</div>
          </div>
        </div>
      </div>
    </div>
  );
}
