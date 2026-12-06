import { PrintLetterhead } from '@/components/print';
import { useT } from '@/i18n';
import type { NarcoticLog } from './types';

interface PharmacyDdaSlipPrintProps {
  log: NarcoticLog;
  /** Gives the root the `#pharmacy-dda-slip-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

/**
 * The controlled-drug dispense certificate handed over with a Schedule H / narcotic item. The
 * clinic masthead is the shared {@link PrintLetterhead} in its compact form.
 */
export function PharmacyDdaSlipPrint({ log, isPrintDocument = true }: PharmacyDdaSlipPrintProps) {
  const t = useT();
  const currentDate = new Date(log.logDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const currentTime = new Date(log.logDate).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-dda-slip-print' } : {})}
      className="mx-auto w-full max-w-lg border border-black bg-white p-6 font-mono text-xs leading-relaxed text-black shadow-xs print:m-0 print:max-w-none print:border-none print:p-2"
    >
      <PrintLetterhead variant="compact" className="mb-2" />

      {/* Official Header */}
      <div className="border-b-2 border-black pb-3 text-center">
        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">
          {t('Government of Nepal · Department of Drug Administration')}
        </div>
        <div className="mt-2 inline-block rounded-xs border-2 border-black bg-neutral-100 px-3 py-0.5 text-[11px] font-black uppercase">
          {t('CONTROLLED DRUG DISPENSE CERTIFICATE (SCHEDULE H)')}
        </div>
      </div>

      {/* Slip Meta */}
      <div className="flex justify-between border-b border-dashed border-neutral-400 py-2 text-[10px]">
        <div>
          <span>
            {t('Log ID')}: <strong>#NAR-{log.id}</strong>
          </span>
        </div>
        <div>
          <span>
            {t('Date')}: <strong>{currentDate} {currentTime}</strong>
          </span>
        </div>
      </div>

      {/* Patient & KYC Particulars */}
      <div className="space-y-1 border-b border-dashed border-neutral-400 py-2 text-[11px]">
        <div className="flex justify-between">
          <span className="text-neutral-600">{t('Patient full name')}:</span>
          <span className="font-bold">{log.patientName}</span>
        </div>
        {log.patientAgeGender && (
          <div className="flex justify-between">
            <span className="text-neutral-600">{t('Age / gender')}:</span>
            <span>{log.patientAgeGender}</span>
          </div>
        )}
        {log.patientAddress && (
          <div className="flex justify-between">
            <span className="text-neutral-600">{t('Patient address')}:</span>
            <span>{log.patientAddress}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-neutral-600">{t('Receiver / buyer')}:</span>
          <span className="font-bold">
            {log.buyerName} ({log.buyerRelation || t('Self')})
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">{t('Buyer KYC ID proof')}:</span>
          <span className="font-mono">
            {log.buyerIdType}: {log.buyerIdNumber || t('Verified')}
          </span>
        </div>
        {log.buyerContact && (
          <div className="flex justify-between">
            <span className="text-neutral-600">{t('Buyer contact')}:</span>
            <span>{log.buyerContact}</span>
          </div>
        )}
      </div>

      {/* Prescription & Medical Details */}
      <div className="space-y-1 border-b border-dashed border-neutral-400 py-2 text-[11px]">
        <div className="flex justify-between">
          <span className="text-neutral-600">{t('Prescribing doctor')}:</span>
          <span className="font-bold">{log.doctorName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">{t('Doctor NMC registration')}:</span>
          <span className="font-mono font-bold">{log.doctorNmcNumber}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-neutral-600">{t('Prescription No. & date')}:</span>
          <span className="font-mono">
            {log.prescriptionNumber || t('N/A')} {log.prescriptionDate ? `(${log.prescriptionDate})` : ''}
          </span>
        </div>
      </div>

      {/* Dispensed Drug Details */}
      <div className="space-y-1.5 border-b-2 border-black py-2.5 text-xs">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-sm font-black uppercase">{log.itemName}</div>
            <div className="text-[10px] italic text-neutral-600">{log.genericName || t('Controlled substance')}</div>
          </div>
          <div className="text-right">
            <div className="text-sm font-black">
              {log.dispensedQuantity} {log.unitType}
            </div>
            <div className="text-[10px] text-neutral-600">{t('Dispensed')}</div>
          </div>
        </div>
        <div className="flex justify-between pt-1 text-[10px] text-neutral-700">
          <span>
            {t('Batch')}: <strong className="font-mono">{log.batchNumber}</strong>
          </span>
          <span>
            {t('Exp')}: <strong className="font-mono">{log.expiryDate || t('N/A')}</strong>
          </span>
          <span>
            {t('Ledger bal')}:{' '}
            <strong className="font-mono">
              {log.balanceStockUnits} {log.unitType}
            </strong>
          </span>
        </div>
      </div>

      {/* Statutory Advisory Warning */}
      <div className="my-2 rounded border border-neutral-400 bg-neutral-50 p-2 text-[9.5px] leading-tight text-neutral-800">
        <strong>{t('DDA WARNING')}:</strong>{' '}
        {t(
          'This medicine is classified under the Schedule H / narcotic regulations of Nepal. Possession or redistribution without a valid registered medical prescription is punishable under the Drug Act 2035. Store under double lock.',
        )}
      </div>

      {/* Dispensing Pharmacist & Buyer Signatures */}
      <div className="mt-6 grid grid-cols-2 gap-4 pt-2 text-center text-[10px]">
        <div>
          <div className="h-8 border-b border-black"></div>
          <div className="mt-1 font-bold">{t("Buyer's signature")}</div>
          <div className="text-[8.5px] text-neutral-600">{log.buyerName}</div>
        </div>
        <div>
          <div className="h-8 border-b border-black"></div>
          <div className="mt-1 font-bold">{t('Registered pharmacist')}</div>
          <div className="text-[8.5px] text-neutral-600">
            {log.pharmacistName} (NPC: {log.pharmacistNpcNumber || t('Reg.')})
          </div>
        </div>
      </div>
    </div>
  );
}
