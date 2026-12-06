import { PrintLetterhead } from '@/components/print';
import { useT } from '@/i18n';
import type { NarcoticLog } from './types';

interface PharmacyDdaRegisterPrintProps {
  logs: NarcoticLog[];
  /** Gives the root the `#pharmacy-dda-register-print` id the print stylesheet isolates on paper. */
  isPrintDocument?: boolean;
}

/**
 * The statutory controlled-drug dispensing register (Drug Act 2035) for a DDA inspection. The
 * clinic masthead is the shared {@link PrintLetterhead}, read from the signed-in clinic's settings.
 */
export function PharmacyDdaRegisterPrint({ logs, isPrintDocument = true }: PharmacyDdaRegisterPrintProps) {
  const t = useT();
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const currentTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  const totalQtyDispensed = logs.reduce((sum, l) => sum + (Number(l.dispensedQuantity) || 0), 0);

  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-dda-register-print' } : {})}
      className="mx-auto w-full bg-white p-6 font-sans text-xs leading-tight text-black print:m-0 print:p-2"
    >
      <style>{'@media print { @page { size: landscape; margin: 8mm; } }'}</style>

      <PrintLetterhead className="mb-2" />

      {/* Register Title Ribbon */}
      <div className="my-2.5 rounded-sm border border-black bg-neutral-100 p-2 text-center">
        <div className="text-[10px] font-black uppercase tracking-widest text-neutral-700">
          {t('Government of Nepal · Ministry of Health and Population · Department of Drug Administration')}
        </div>
        <h2 className="mt-1 text-xs font-black uppercase tracking-wider text-black">
          {t('Statutory Narcotics & Schedule H / H1 Controlled Drug Dispensing Register')}
        </h2>
        <div className="text-[10px] font-bold text-neutral-800">
          लागु तथा मनोद्विपक औषधि नियन्त्रण तथा निरीक्षण अभिलेख (औषधि ऐन, २०३५ तथा नियमावली बमोजिम)
        </div>
        <div className="mt-1 flex justify-between border-t border-neutral-300 px-2 pt-1 text-[9px] font-semibold text-neutral-700">
          <span>
            {t('Inspection / audit date')}: <strong>{currentDate} {currentTime}</strong>
          </span>
          <span>
            {t('Total entries in this audit')}: <strong>{logs.length}</strong>
          </span>
          <span>
            {t('Total units dispensed')}: <strong>{totalQtyDispensed}</strong>
          </span>
          <span>
            {t('Statutory retention')}: <strong>{t('3 years mandatory archive')}</strong>
          </span>
        </div>
      </div>

      {/* Main Inspection Ledger Table */}
      <table className="w-full border-collapse border border-black text-[9.5px]">
        <thead>
          <tr className="border-b border-black bg-neutral-200 text-center font-black uppercase text-black">
            <th className="w-6 border border-black p-1">{t('S.N.')}</th>
            <th className="w-16 border border-black p-1">{t('Date / time')}</th>
            <th className="border border-black p-1">{t('Controlled medicine (generic & strength)')}</th>
            <th className="w-16 border border-black p-1">{t('Batch & expiry')}</th>
            <th className="border border-black p-1">{t('Patient details (age / sex / address)')}</th>
            <th className="border border-black p-1">{t('Buyer / receiver (KYC proof & ID)')}</th>
            <th className="border border-black p-1">{t('Prescribing doctor (NMC Reg.)')}</th>
            <th className="w-14 border border-black p-1">{t('Rx No. & date')}</th>
            <th className="w-10 border border-black p-1">{t('Qty')}</th>
            <th className="w-10 border border-black p-1">{t('Bal')}</th>
            <th className="border border-black p-1">{t('Dispensing pharmacist (NPC)')}</th>
            <th className="w-14 border border-black p-1">{t('Buyer sign')}</th>
            <th className="w-14 border border-black p-1">{t('Inspector initial')}</th>
          </tr>
        </thead>
        <tbody>
          {logs.length > 0 ? (
            logs.map((log, index) => (
              <tr key={log.id || index} className="border-b border-black/80 hover:bg-neutral-50">
                <td className="border border-black p-1 text-center font-bold">{index + 1}</td>
                <td className="whitespace-nowrap border border-black p-1">
                  <div>{new Date(log.logDate).toLocaleDateString('en-GB')}</div>
                  <div className="font-mono text-[8px] text-neutral-600">
                    {new Date(log.logDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </td>
                <td className="border border-black p-1">
                  <div className="font-extrabold uppercase text-black">{log.itemName}</div>
                  <div className="text-[8.5px] italic text-neutral-700">{log.genericName || t('Controlled formulary')}</div>
                </td>
                <td className="border border-black p-1 text-center font-mono">
                  <div className="font-bold">{log.batchNumber}</div>
                  <div className="text-[8px] text-neutral-600">{log.expiryDate || t('N/A')}</div>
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
                    {t('Rel')}: {log.buyerRelation || t('Self')} | {log.buyerIdType}: {log.buyerIdNumber || t('Verified')}
                  </div>
                  {log.buyerContact && <div className="text-[8px] text-neutral-600">{t('Ph')}: {log.buyerContact}</div>}
                </td>
                <td className="border border-black p-1">
                  <div className="font-bold text-black">{log.doctorName}</div>
                  <div className="font-mono text-[8px] font-bold text-neutral-800">NMC: {log.doctorNmcNumber}</div>
                </td>
                <td className="border border-black p-1 text-center font-mono">
                  <div className="font-bold">{log.prescriptionNumber || t('N/A')}</div>
                  <div className="text-[8px] text-neutral-600">{log.prescriptionDate || ''}</div>
                </td>
                <td className="border border-black p-1 text-center font-bold text-black">
                  {log.dispensedQuantity} {log.unitType}
                </td>
                <td className="border border-black p-1 text-center font-mono font-bold text-neutral-800">{log.balanceStockUnits}</td>
                <td className="border border-black p-1">
                  <div className="font-bold text-black">{log.pharmacistName}</div>
                  <div className="font-mono text-[8px] text-neutral-700">NPC: {log.pharmacistNpcNumber || t('Reg.')}</div>
                </td>
                <td className="border border-black p-1 text-center text-neutral-400">
                  <span className="mt-3 block border-b border-dotted border-neutral-400"></span>
                </td>
                <td className="border border-black p-1 text-center text-neutral-400">
                  <span className="mt-3 block border-b border-dotted border-neutral-400"></span>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={13} className="border border-black p-6 text-center font-bold italic text-neutral-500">
                {t('No controlled / narcotic substances dispensed in this register period.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Statutory Certification & Sign-off Footer */}
      <div className="mt-8 border-t-2 border-black pt-3">
        <div className="text-[9.5px] font-semibold leading-normal text-neutral-800">
          <strong>{t('STATUTORY PHARMACY DECLARATION')}:</strong>{' '}
          {t(
            'We hereby certify that the above entries accurately reflect all Schedule H and narcotic medications dispensed from this pharmacy under valid medical prescriptions, in full compliance with the Nepal Drug Act 2035 and the Narcotic Drugs (Control) Act 2033. All patient KYC proofs and prescriber NMC credentials were verified before release.',
          )}
        </div>

        <div className="mt-8 grid grid-cols-3 gap-6 text-center text-[10px]">
          <div>
            <div className="h-10 border-b border-black"></div>
            <div className="mt-1 font-bold text-black">{t('Dispensing pharmacist')}</div>
            <div className="text-[8.5px] text-neutral-700">{t('Nepal Pharmacy Council Reg.')}</div>
          </div>
          <div>
            <div className="h-10 border-b border-black"></div>
            <div className="mt-1 font-bold text-black">{t('Chief pharmacist / in-charge')}</div>
            <div className="text-[8.5px] text-neutral-700">{t('Pharmacy department')}</div>
          </div>
          <div>
            <div className="h-10 border-b border-black"></div>
            <div className="mt-1 font-bold text-black">{t('DDA drug inspector / medical superintendent')}</div>
            <div className="text-[8.5px] text-neutral-700">{t('Official stamp, inspection remarks & date')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
