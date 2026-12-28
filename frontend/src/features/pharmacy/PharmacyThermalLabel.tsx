import { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { useT } from '@/i18n';
import {
  inferVisualSchedule,
  type DoseAmount,
  type VisualDosageSchedule,
  type VisualForm,
} from './thermalPictograms';

export type ThermalLabelSize = '100x50' | '50x25' | '50x35' | '75x50';
export type LabelCodeType = 'QR' | 'BARCODE';

/**
 * What one medication label says. The clinic's own name and phone are not here: the label reads
 * them from the signed-in clinic's branding, so a caller cannot print another clinic's name.
 */
export interface PharmacyThermalLabelData {
  id?: string | number;
  patientName: string;
  patientMrn: string;
  patientAgeGender?: string;
  doctorName?: string;
  drugName: string;
  genericName?: string;
  dosageForm?: string;
  dispensedQty: number | string;
  batchNumber: string;
  expiryDate: string;
  dispenseDate?: string;
  instructionsEn: string;
  instructionsNp?: string;
  advisoryNote?: string;
  visualSchedule?: VisualDosageSchedule;
  size?: ThermalLabelSize;
  codeType?: LabelCodeType;
}

export const THERMAL_LABEL_PRESETS: {
  id: ThermalLabelSize;
  name: string;
  widthMm: number;
  heightMm: number;
  description: string;
}[] = [
  {
    id: '100x50',
    name: '100 × 50 mm (4"×2")',
    widthMm: 100,
    heightMm: 50,
    description: 'Standard 4-Inch Thermal Roll (EML-400L / Zebra 4" / TSC)',
  },
  {
    id: '50x25',
    name: '50 × 25 mm',
    widthMm: 50,
    heightMm: 25,
    description: 'Compact Strip / Ampoule / Oral Syringe (Standard Hospital)',
  },
  {
    id: '50x35',
    name: '50 × 35 mm',
    widthMm: 50,
    heightMm: 35,
    description: 'Standard Pill Bottle / Suspension Bottle',
  },
  {
    id: '75x50',
    name: '75 × 50 mm',
    widthMm: 75,
    heightMm: 50,
    description: 'Large IV Infusion / Multi-Dose Pack',
  },
];

export const DOSAGE_INSTRUCTION_PRESETS = [
  {
    label: 'OD (Once Daily)',
    en: '1 Tablet Once Daily in the Morning',
    np: 'बिहान १ चक्की',
  },
  {
    label: 'BD (Twice Daily)',
    en: '1 Tablet Twice Daily After Meals',
    np: 'बिहान-बेलुका १-१ चक्की खानापछि',
  },
  {
    label: 'TDS (3 Times Daily)',
    en: '1 Tablet 3 Times Daily After Meals',
    np: 'दिनको ३ पटक १-१ चक्की खानापछि',
  },
  {
    label: 'QID (4 Times Daily)',
    en: '1 Tablet 4 Times Daily',
    np: 'दिनको ४ पटक १-१ चक्की',
  },
  {
    label: 'HS (Bedtime)',
    en: '1 Tablet Once Daily at Bedtime',
    np: 'राती सुत्ने बेलामा १ चक्की',
  },
  {
    label: 'SOS (As Needed)',
    en: '1 Tablet as Needed for Severe Pain',
    np: 'दुख्दा मात्र १ चक्की',
  },
  {
    label: 'Empty Stomach (AC)',
    en: 'Take on Empty Stomach 30 mins before food',
    np: 'बिहान खाली पेटमा खाना खानुभन्दा अगाडी',
  },
  {
    label: 'Syrup (5ml TDS)',
    en: '5 ml (1 teaspoonful) 3 Times Daily',
    np: '५ मि.लि. (१ चम्चा) दिनको ३ पटक',
  },
  {
    label: 'Eye Drops (1 Drop TDS)',
    en: '1 Drop into Affected Eye 3 Times Daily',
    np: 'आँखामा १ थोपा दिनको ३ पटक',
  },
];

export const ADVISORY_WARNING_PRESETS = [
  'Complete Full Course (औषधि पूरा खानुहोस्)',
  'Take with Plenty of Water (प्रशस्त पानी पिउनुहोस्)',
  'Keep in Refrigerator 2-8°C (फ्रिजमा राख्नुहोस्)',
  'May Cause Drowsiness (झुम्म बनाउन सक्छ)',
  'Shake Well Before Use (हल्लाएर मात्र प्रयोग गर्नुहोस्)',
  'For External Use Only (बाहिरी प्रयोगको लागि मात्र)',
  'Avoid Alcohol (मदिरा सेवन नगर्नुहोस्)',
];

function ThermalDoseGlyph({ amount, form }: { amount: DoseAmount; form: VisualForm }) {
  if (amount === '0') {
    return <span className="text-[3mm] font-black leading-none text-gray-400">—</span>;
  }
  if (form === 'topical' || amount === 'apply') {
    return (
      <span className="inline-flex items-center gap-[0.6mm] text-[2mm] font-black text-black">
        <svg viewBox="0 0 24 24" className="h-[3mm] w-[3mm]" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4l6 6-9 9-6-6 9-9z" />
          <path d="M5 13l-2 6 6-2" />
        </svg>
        APPLY
      </span>
    );
  }
  if (form === 'syrup' || amount === '5ml' || amount === '10ml') {
    return (
      <span className="inline-flex items-center gap-[0.6mm] text-[2.2mm] font-black text-black">
        <svg viewBox="0 0 24 24" className="h-[3mm] w-[3mm]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M6 12c0-2.5 2.5-4.5 5-4.5s5 2 5 4.5-2.5 4.5-5 4.5S6 14.5 6 12z" fill="currentColor" />
          <path d="M16 12h6" />
        </svg>
        {amount === '10ml' ? '10ml' : '5ml'}
      </span>
    );
  }
  if (form === 'drops') {
    const count = amount === '2' ? 2 : 1;
    return (
      <span className="inline-flex items-center gap-[0.5mm]">
        {Array.from({ length: count }).map((_, i) => (
          <svg key={i} viewBox="0 0 16 16" className="h-[2.6mm] w-[2.6mm] fill-black">
            <path d="M8 1.5C8 1.5 3 7.2 3 10.5a5 5 0 0 0 10 0C13 7.2 8 1.5 8 1.5z" />
          </svg>
        ))}
      </span>
    );
  }
  if (amount === '0.5') {
    return (
      <span className="inline-flex items-center gap-[0.6mm] text-[2.1mm] font-black text-black">
        <svg viewBox="0 0 18 18" className="h-[2.8mm] w-[2.8mm]">
          <circle cx="9" cy="9" r="7.5" fill="#fff" stroke="#000" strokeWidth="2" />
          <path d="M9 1.5a7.5 7.5 0 0 0 0 15z" fill="#000" />
        </svg>
        ½
      </span>
    );
  }
  const count = amount === '2' ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-[0.5mm]">
      {Array.from({ length: count }).map((_, i) => (
        <svg key={i} viewBox="0 0 22 14" className="h-[2.3mm] w-[3.5mm]">
          <rect x="1" y="1" width="20" height="12" rx="6" fill="#000" />
          <line x1="11" y1="1.5" x2="11" y2="12.5" stroke="#fff" strokeWidth="1.6" />
        </svg>
      ))}
    </span>
  );
}

function ThermalVisualDosageGrid({
  schedule,
  instructionsNp,
}: {
  schedule: VisualDosageSchedule;
  instructionsNp?: string;
}) {
  const slots: Array<{ key: string; labelNp: string; amt: DoseAmount; icon: 'morn' | 'noon' | 'night' }> = [
    { key: 'morn', labelNp: 'बिहान', amt: schedule.morning, icon: 'morn' },
    { key: 'noon', labelNp: 'दिउँसो', amt: schedule.noon, icon: 'noon' },
    { key: 'night', labelNp: 'बेलुका', amt: schedule.night, icon: 'night' },
  ];

  return (
    <div className="mt-[0.8mm]">
      <div className="mb-[0.6mm] flex items-center justify-between gap-1">
        <span className="text-[1.7mm] font-black uppercase tracking-wider text-gray-700">
          HOW TO USE (प्रयोग विधि)
        </span>
        {schedule.meal === 'before' && (
          <span className="inline-flex items-center gap-[0.7mm] rounded-[0.5mm] border border-black bg-white px-[1.2mm] py-[0.2mm] text-[1.8mm] font-black text-black">
            BEFORE FOOD · खाली पेट
          </span>
        )}
        {schedule.meal === 'after' && (
          <span className="inline-flex items-center gap-[0.7mm] rounded-[0.5mm] bg-black px-[1.2mm] py-[0.2mm] text-[1.8mm] font-black text-white">
            AFTER FOOD · खानापछि
          </span>
        )}
        {schedule.meal === 'external' && (
          <span className="inline-flex items-center gap-[0.7mm] rounded-[0.5mm] bg-black px-[1.2mm] py-[0.2mm] text-[1.8mm] font-black text-white">
            EXTERNAL USE · बाहिरी प्रयोग
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-[1.1mm]">
        {slots.map((slot) => {
          const active = slot.amt !== '0';
          return (
            <div
              key={slot.key}
              className={`flex flex-col items-center justify-center rounded-[0.7mm] px-[0.8mm] py-[0.6mm] text-center ${
                active
                  ? 'border-[0.4mm] border-black bg-white'
                  : 'border-[0.25mm] border-dashed border-gray-400 bg-gray-50 opacity-55'
              }`}
            >
              <div className="flex items-center justify-center gap-[0.6mm] text-[1.8mm] font-black leading-none text-black">
                {slot.icon === 'morn' && (
                  <svg viewBox="0 0 24 24" className="h-[2.6mm] w-[2.6mm]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v3" />
                    <path d="M5.6 6.6l2.1 2.1" />
                    <path d="M18.4 6.6l-2.1 2.1" />
                    <path d="M3 16h18" />
                    <path d="M7 16a5 5 0 0 1 10 0" />
                  </svg>
                )}
                {slot.icon === 'noon' && (
                  <svg viewBox="0 0 24 24" className="h-[2.6mm] w-[2.6mm]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <circle cx="12" cy="12" r="4" fill="currentColor" />
                    <path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
                  </svg>
                )}
                {slot.icon === 'night' && (
                  <svg viewBox="0 0 24 24" className="h-[2.6mm] w-[2.6mm] fill-black stroke-black" strokeWidth="1.8">
                    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
                  </svg>
                )}
                <span>{slot.labelNp}</span>
              </div>
              <div className="mt-[0.5mm] flex min-h-[3.2mm] items-center justify-center">
                <ThermalDoseGlyph amount={slot.amt} form={schedule.form} />
              </div>
            </div>
          );
        })}
      </div>

      {instructionsNp && (
        <p className="mt-[0.5mm] truncate text-[2.1mm] font-bold text-gray-900">{instructionsNp}</p>
      )}
    </div>
  );
}

export function PharmacyThermalLabel({
  data,
  scale = 1,
  isPrintDocument = false,
}: {
  data: PharmacyThermalLabelData;
  scale?: number;
  isPrintDocument?: boolean;
}) {
  const t = useT();
  const { branding } = usePrintBranding();
  const [qrUri, setQrUri] = useState<string | null>(null);
  const barcodeRef = useRef<SVGSVGElement>(null);

  const size = data.size || '50x25';
  const codeType = data.codeType || 'QR';
  const visualSchedule = inferVisualSchedule(data);
  const today = data.dispenseDate || new Date().toISOString().split('T')[0];
  // The line under the clinic name on the wide formats: the unit, then the clinic's own phone if it has one.
  const unitLine = [t('Bedside & inpatient dispense unit'), branding?.phone ? `${t('Tel')}: ${branding.phone}` : null]
    .filter(Boolean)
    .join(' · ');

  // Verification Payload for Bedside Scanner
  const qrPayload = `RX|PT:${data.patientMrn || 'WALKIN'}|${data.patientName || 'PATIENT'}|${data.drugName}|QTY:${data.dispensedQty}|B:${data.batchNumber}|EXP:${data.expiryDate}`;

  useEffect(() => {
    let cancelled = false;
    if (codeType === 'QR') {
      QRCode.toDataURL(qrPayload, {
        margin: 0,
        width: 250,
        errorCorrectionLevel: 'M',
      })
        .then((uri) => {
          if (!cancelled) setQrUri(uri);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [qrPayload, codeType]);

  useEffect(() => {
    if (codeType === 'BARCODE' && barcodeRef.current) {
      try {
        const barcodeVal = data.batchNumber || data.patientMrn || 'MED123';
        JsBarcode(barcodeRef.current, barcodeVal, {
          format: 'CODE128',
          displayValue: false,
          margin: 0,
          height: size === '50x25' ? 20 : 28,
          width: 1.3,
        });
      } catch {
        // Fallback gracefully
      }
    }
  }, [data.batchNumber, data.patientMrn, codeType, size]);

  // Sizing definitions
  if (size === '50x25') {
    return (
      <div
        {...(isPrintDocument ? { id: 'pharmacy-label-print' } : {})}
        style={{
          width: '50mm',
          height: '25mm',
          padding: '1mm 1.2mm',
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
        className="box-border flex flex-col justify-between overflow-hidden border border-gray-300 bg-white text-black font-sans select-none print:border-0 print:m-0"
      >
        {/* Row 1: Clinic Name & Date */}
        <div className="flex items-center justify-between border-b border-black/40 pb-[0.4mm] text-[1.8mm] font-bold uppercase tracking-tight">
          <PrintLetterhead variant="label" className="max-w-[34mm] text-[1.8mm] font-bold tracking-tight" />
          <span className="font-mono text-[1.7mm] font-normal">{today}</span>
        </div>

        {/* Middle Main Content Grid: Text on Left (37mm), QR/Barcode on Right (11mm) */}
        <div className="flex items-center justify-between gap-[1mm] my-auto">
          <div className="flex flex-col justify-center max-w-[36.5mm] overflow-hidden leading-tight">
            {/* Patient Name & MRN */}
            <div className="flex items-baseline gap-1 truncate">
              <span className="font-extrabold text-[2.2mm] truncate">{data.patientName || t('Walk-in Patient')}</span>
              <span className="font-mono text-[1.8mm] text-gray-700 shrink-0">#{data.patientMrn || 'NA'}</span>
            </div>

            {/* Drug Name & Quantity */}
            <div className="flex items-baseline justify-between mt-[0.3mm]">
              <span className="font-black text-[2.4mm] tracking-tight truncate max-w-[28mm]">
                {data.drugName}
              </span>
              <span className="font-bold text-[2.0mm] bg-black text-white px-[0.6mm] py-[0.1mm] rounded-[0.3mm] shrink-0">
                {t('Qty')}: {data.dispensedQty}
              </span>
            </div>

            {/* Directions / Sig (English + Nepali) */}
            <div className="mt-[0.4mm] text-[1.9mm] font-semibold text-gray-900 leading-[1.1] truncate">
              {data.instructionsEn}
              {data.instructionsNp && <span className="block text-[1.8mm] text-gray-800 truncate">{data.instructionsNp}</span>}
            </div>
          </div>

          {/* QR Code / Barcode (11mm x 11mm) */}
          <div className="shrink-0 flex flex-col items-center justify-center">
            {codeType === 'QR' && qrUri ? (
              <img src={qrUri} alt="QR" className="w-[11.5mm] h-[11.5mm] object-contain" />
            ) : codeType === 'BARCODE' ? (
              <svg ref={barcodeRef} className="w-[11.5mm] h-[11.5mm]" />
            ) : (
              <div className="w-[11.5mm] h-[11.5mm] border border-dashed border-gray-400" />
            )}
          </div>
        </div>

        {/* Row 3: Batch, Expiry & Advisory */}
        <div className="flex items-center justify-between border-t border-black/30 pt-[0.3mm] text-[1.7mm] font-mono leading-none">
          <span>B:{data.batchNumber || 'NA'}</span>
          <span>EXP:{data.expiryDate || 'NA'}</span>
          {data.advisoryNote && (
            <span className="font-sans font-bold text-[1.6mm] text-black truncate max-w-[18mm]">
              * {(data.advisoryNote.split('(')[0] || '').trim()}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (size === '50x35') {
    return (
      <div
        {...(isPrintDocument ? { id: 'pharmacy-label-print' } : {})}
        style={{
          width: '50mm',
          height: '35mm',
          padding: '1.4mm 1.6mm',
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
        className="box-border flex flex-col justify-between overflow-hidden border border-gray-300 bg-white text-black font-sans select-none print:border-0 print:m-0"
      >
        {/* Header */}
        <div className="border-b border-black/60 pb-[0.6mm]">
          <div className="flex items-center justify-between text-[2.1mm] font-black uppercase tracking-tight">
            <PrintLetterhead variant="label" className="max-w-[35mm] text-[2.1mm] font-black tracking-tight" />
            <span className="font-mono text-[1.8mm] font-normal">{today}</span>
          </div>
          <div className="flex items-center justify-between text-[1.9mm] text-gray-800 font-bold mt-[0.2mm]">
            <span className="truncate">{t('Pt')}: {data.patientName}</span>
            <span className="font-mono text-[1.8mm]">{t('MRN')}: {data.patientMrn}</span>
          </div>
        </div>

        {/* Drug Box */}
        <div className="my-auto py-[0.5mm]">
          <div className="flex items-baseline justify-between">
            <span className="font-black text-[2.7mm] tracking-tight truncate max-w-[32mm]">
              {data.drugName}
            </span>
            <span className="font-bold text-[2.2mm] bg-black text-white px-[0.8mm] py-[0.2mm] rounded-[0.4mm]">
              {t('Qty')}: {data.dispensedQty} {data.dosageForm || t('Tabs')}
            </span>
          </div>
          {data.genericName && (
            <div className="text-[1.8mm] text-gray-600 truncate italic">{data.genericName}</div>
          )}

          {/* Directions / Sig with Nepali support */}
          <div className="mt-[0.8mm] rounded-[0.5mm] border border-gray-300 p-[0.6mm] bg-gray-50/50">
            <div className="text-[2.1mm] font-bold text-gray-950 leading-tight">
              {data.instructionsEn}
            </div>
            {data.instructionsNp && (
              <div className="text-[2.0mm] font-semibold text-gray-800 leading-tight mt-[0.2mm]">
                {data.instructionsNp}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Section: QR + Advisory + Batch/Exp */}
        <div className="border-t border-black/40 pt-[0.5mm] flex items-center justify-between gap-1">
          <div className="flex flex-col text-[1.8mm] font-mono leading-tight">
            <span>{t('B.No')}: {data.batchNumber}</span>
            <span>{t('Exp')}: {data.expiryDate}</span>
            {data.advisoryNote && (
              <span className="font-sans font-bold text-[1.7mm] text-black mt-[0.2mm] truncate max-w-[34mm]">
                ⚠️ {data.advisoryNote}
              </span>
            )}
          </div>

          <div className="shrink-0">
            {codeType === 'QR' && qrUri ? (
              <img src={qrUri} alt="QR" className="w-[10mm] h-[10mm] object-contain" />
            ) : (
              <svg ref={barcodeRef} className="w-[10mm] h-[10mm]" />
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4-Inch Wide Format: 100x50mm (Standard for EML-400L / Zebra 4")
  if (size === '100x50') {
    return (
      <div
        {...(isPrintDocument ? { id: 'pharmacy-label-print' } : {})}
        style={{
          width: '100mm',
          height: '50mm',
          padding: '2mm 3.5mm',
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
        className="box-border flex flex-col justify-between overflow-hidden border border-gray-300 bg-white text-black font-sans select-none print:border-0 print:m-0"
      >
        {/* Letterhead Header */}
        <div className="border-b-2 border-black pb-[0.8mm] flex justify-between items-start">
          <div className="min-w-0">
            <PrintLetterhead variant="label" className="text-[3.2mm] font-black tracking-tight" />
            <p className="text-[2.1mm] text-gray-700 font-semibold">{unitLine}</p>
          </div>
          <div className="text-right text-[2.2mm] font-mono">
            <div>{t('Date')}: {today}</div>
            <div className="font-bold text-[2.5mm]">{t('MRN')}: {data.patientMrn}</div>
          </div>
        </div>

        {/* Patient & Doctor */}
        <div className="flex justify-between items-center text-[2.5mm] border-b border-gray-300 py-[0.8mm]">
          <div>
            <span className="font-semibold text-gray-600">{t('Patient')}: </span>
            <span className="font-black text-[2.9mm]">{data.patientName}</span>
            {data.patientAgeGender && <span className="text-gray-600 font-bold ml-1">({data.patientAgeGender})</span>}
          </div>
          {data.doctorName && (
            <div className="text-right text-[2.4mm]">
              <span className="text-gray-600">{t('Prescriber')}: </span>
              <span className="font-bold">{data.doctorName}</span>
            </div>
          )}
        </div>

        {/* Main Drug Details & Sig */}
        <div className="my-auto py-[1mm] flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between">
              <span className="text-[3.8mm] font-black tracking-tight truncate">{data.drugName}</span>
              <span className="text-[2.6mm] font-black bg-black text-white px-[1.2mm] py-[0.3mm] rounded-[0.4mm] shrink-0 ml-2">
                {t('Qty')}: {data.dispensedQty} {data.dosageForm || t('Units')}
              </span>
            </div>
            {data.genericName && (
              <div className="text-[2.2mm] italic text-gray-700 truncate">{data.genericName}</div>
            )}

            {/* Visual Pictographic Dosage Grid */}
            <ThermalVisualDosageGrid schedule={visualSchedule} instructionsNp={data.instructionsNp} />
          </div>

          {/* Verification QR Code */}
          <div className="shrink-0 flex flex-col items-center justify-center p-1.5 border border-black/30 rounded bg-white">
            {codeType === 'QR' && qrUri ? (
              <img src={qrUri} alt="QR" className="w-[19mm] h-[19mm] object-contain" />
            ) : (
              <svg ref={barcodeRef} className="w-[20mm] h-[14mm]" />
            )}
            <span className="text-[1.8mm] font-bold text-gray-700 uppercase mt-0.5">{t('5-Rights Scan')}</span>
          </div>
        </div>

        {/* Footer Info */}
        <div className="border-t border-black/60 pt-[0.8mm] flex justify-between items-center text-[2.3mm]">
          <div className="flex gap-4 font-mono font-bold">
            <span>{t('Batch')}: {data.batchNumber}</span>
            <span>{t('Exp')}: {data.expiryDate}</span>
          </div>
          {data.advisoryNote && (
            <div className="font-bold text-black text-[2.2mm]">
              ⚠️ {data.advisoryNote}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Large Format: 75x50mm
  return (
    <div
      {...(isPrintDocument ? { id: 'pharmacy-label-print' } : {})}
      style={{
        width: '75mm',
        height: '50mm',
        padding: '2.5mm',
        transform: scale !== 1 ? `scale(${scale})` : undefined,
        transformOrigin: 'top left',
      }}
      className="box-border flex flex-col justify-between overflow-hidden border border-gray-300 bg-white text-black font-sans select-none print:border-0 print:m-0"
    >
      {/* Letterhead Header */}
      <div className="border-b-2 border-black pb-[1mm] flex justify-between items-start">
        <div className="min-w-0">
          <PrintLetterhead variant="label" className="text-[3mm] font-black tracking-tight" />
          <p className="text-[2.2mm] text-gray-700 font-semibold">{unitLine}</p>
        </div>
        <div className="text-right text-[2.2mm] font-mono">
          <div>{t('Date')}: {today}</div>
          <div className="font-bold text-[2.4mm]">{t('MRN')}: {data.patientMrn}</div>
        </div>
      </div>

      {/* Patient & Doctor */}
      <div className="flex justify-between items-center text-[2.5mm] border-b border-gray-300 py-[0.8mm]">
        <div>
          <span className="font-semibold text-gray-600">{t('Patient')}: </span>
          <span className="font-black text-[2.8mm]">{data.patientName}</span>
          {data.patientAgeGender && <span className="text-gray-600 font-bold ml-1">({data.patientAgeGender})</span>}
        </div>
        {data.doctorName && (
          <div className="text-right text-[2.3mm]">
            <span className="text-gray-600">{t('Prescriber')}: </span>
            <span className="font-bold">{data.doctorName}</span>
          </div>
        )}
      </div>

      {/* Main Drug Details */}
      <div className="my-auto py-[1mm] flex items-center justify-between">
        <div className="max-w-[52mm]">
          <div className="text-[3.6mm] font-black tracking-tight">{data.drugName}</div>
          {data.genericName && (
            <div className="text-[2.2mm] italic text-gray-700">{data.genericName}</div>
          )}

          {/* Visual Pictographic Dosage Grid */}
          <ThermalVisualDosageGrid schedule={visualSchedule} instructionsNp={data.instructionsNp} />
        </div>

        {/* Verification QR Code */}
        <div className="shrink-0 flex flex-col items-center justify-center p-1 border border-black/20 rounded">
          {codeType === 'QR' && qrUri ? (
            <img src={qrUri} alt="QR" className="w-[18mm] h-[18mm] object-contain" />
          ) : (
            <svg ref={barcodeRef} className="w-[18mm] h-[14mm]" />
          )}
          <span className="text-[1.8mm] font-bold text-gray-700 uppercase mt-0.5">{t('5-Rights Scan')}</span>
        </div>
      </div>

      {/* Footer Info */}
      <div className="border-t border-black/60 pt-[1mm] flex justify-between items-center text-[2.2mm]">
        <div className="flex gap-3 font-mono font-bold">
          <span>{t('Dispensed')}: {data.dispensedQty} {data.dosageForm || t('Units')}</span>
          <span>{t('Batch')}: {data.batchNumber}</span>
          <span>{t('Exp')}: {data.expiryDate}</span>
        </div>
        {data.advisoryNote && (
          <div className="font-bold text-black text-[2.1mm]">
            ⚠️ {data.advisoryNote}
          </div>
        )}
      </div>
    </div>
  );
}

export default PharmacyThermalLabel;
