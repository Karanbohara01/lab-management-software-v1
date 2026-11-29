import type { NarcoticLog } from './types';

interface PharmacyDdaSlipPrintProps {
  log: NarcoticLog;
  hospitalName?: string;
  panNumber?: string;
  ddaLicenseNo?: string;
  address?: string;
  phone?: string;
  isPrintDocument?: boolean;
}

export function PharmacyDdaSlipPrint({
  log,
  hospitalName = 'LIMS HOSPITAL PHARMACY & DISPENSARY',
  panNumber = '601234567',
  ddaLicenseNo = 'DDA-KTM-0892/2080',
  address = 'Hospital Road, Kathmandu, Nepal',
  phone = '01-4455660 / 9801234567',
  isPrintDocument = true,
}: PharmacyDdaSlipPrintProps) {
  const currentDate = new Date(log.logDate).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const currentTime = new Date(log.logDate).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-dda-slip-print' } : {})}
      className="mx-auto w-full max-w-lg bg-white p-6 font-mono text-xs leading-relaxed text-black border border-black shadow-xs print:m-0 print:max-w-none print:border-none print:p-2"
    >
      {/* Official Header */}
      <div className="border-b-2 border-black pb-3 text-center">
        <div className="text-[10px] font-bold tracking-wider uppercase text-neutral-600">
          Government of Nepal · Department of Drug Administration
        </div>
        <h2 className="text-sm font-black uppercase tracking-tight">{hospitalName}</h2>
        <p className="text-[10px] text-neutral-700">{address} · Tel: {phone}</p>
        <p className="text-[10px] font-bold">
          PAN: {panNumber} · DDA Lic: {ddaLicenseNo}
        </p>
        <div className="mt-2 inline-block rounded-xs border-2 border-black bg-neutral-100 px-3 py-0.5 text-[11px] font-black uppercase">
          CONTROLLED DRUG DISPENSE CERTIFICATE (SCHEDULE H)
        </div>
      </div>

      {/* Slip Meta */}
      <div className="flex justify-between border-b border-dashed border-neutral-400 py-2 text-[10px]">
        <div>
          <span>Log ID: <strong>#NAR-{log.id}</strong></span>
        </div>
        <div>
          <span>Date: <strong>{currentDate} {currentTime}</strong></span>
        </div>
      </div>

      {/* Patient & KYC Particulars */}
      <div className="border-b border-dashed border-neutral-400 py-2 space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span className="text-neutral-600">Patient Full Name:</span>
          <span className="font-bold">{log.patientName}</span>
        </div>
        {log.patientAgeGender && (
          <div className="flex justify-between">
            <span className="text-neutral-600">Age / Gender:</span>
            <span>{log.patientAgeGender}</span>
          </div>
        )}
        {log.patientAddress && (
          <div className="flex justify-between">
            <span className="text-neutral-600">Patient Address:</span>
            <span>{log.patientAddress}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-neutral-600">Receiver / Buyer:</span>
          <span className="font-bold">{log.buyerName} ({log.buyerRelation || 'Self'})</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">Buyer KYC ID Proof:</span>
          <span className="font-mono">{log.buyerIdType}: {log.buyerIdNumber || 'Verified'}</span>
        </div>
        {log.buyerContact && (
          <div className="flex justify-between">
            <span className="text-neutral-600">Buyer Contact:</span>
            <span>{log.buyerContact}</span>
          </div>
        )}
      </div>

      {/* Prescription & Medical Details */}
      <div className="border-b border-dashed border-neutral-400 py-2 space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span className="text-neutral-600">Prescribing Doctor:</span>
          <span className="font-bold">{log.doctorName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">Doctor NMC Registration:</span>
          <span className="font-mono font-bold">{log.doctorNmcNumber}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">Prescription No. & Date:</span>
          <span className="font-mono">{log.prescriptionNumber || 'N/A'} {log.prescriptionDate ? `(${log.prescriptionDate})` : ''}</span>
        </div>
      </div>

      {/* Dispensed Drug Details */}
      <div className="border-b-2 border-black py-2.5 space-y-1.5 text-xs">
        <div className="flex justify-between items-start">
          <div>
            <div className="font-black text-sm uppercase">{log.itemName}</div>
            <div className="text-[10px] text-neutral-600 italic">{log.genericName || 'Controlled Substance'}</div>
          </div>
          <div className="text-right">
            <div className="text-sm font-black">{log.dispensedQuantity} {log.unitType}</div>
            <div className="text-[10px] text-neutral-600">Dispensed</div>
          </div>
        </div>
        <div className="flex justify-between text-[10px] text-neutral-700 pt-1">
          <span>Batch: <strong className="font-mono">{log.batchNumber}</strong></span>
          <span>Exp: <strong className="font-mono">{log.expiryDate || 'N/A'}</strong></span>
          <span>Ledger Bal: <strong className="font-mono">{log.balanceStockUnits} {log.unitType}</strong></span>
        </div>
      </div>

      {/* Statutory Advisory Warning */}
      <div className="my-2 rounded border border-neutral-400 bg-neutral-50 p-2 text-[9.5px] leading-tight text-neutral-800">
        <strong>DDA WARNING:</strong> This medicine is classified under Schedule H / Narcotic Regulations of Nepal. Possession or redistribution without a valid registered medical prescription is punishable under the Drug Act 2035. Store under double lock.
      </div>

      {/* Dispensing Pharmacist & Buyer Signatures */}
      <div className="mt-6 grid grid-cols-2 gap-4 text-center text-[10px] pt-2">
        <div>
          <div className="h-8 border-b border-black"></div>
          <div className="mt-1 font-bold">Buyer's Signature</div>
          <div className="text-[8.5px] text-neutral-600">{log.buyerName}</div>
        </div>
        <div>
          <div className="h-8 border-b border-black"></div>
          <div className="mt-1 font-bold">Registered Pharmacist</div>
          <div className="text-[8.5px] text-neutral-600">{log.pharmacistName} (NPC: {log.pharmacistNpcNumber || 'Reg'})</div>
        </div>
      </div>
    </div>
  );
}
