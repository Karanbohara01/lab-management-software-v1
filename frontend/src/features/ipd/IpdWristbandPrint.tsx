import { useEffect, useRef, type RefObject } from 'react';
import JsBarcode from 'jsbarcode';
import { FaHeartPulse } from 'react-icons/fa6';
import { usePrintBranding } from '@/components/print';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useT } from '@/i18n';

export interface WristbandData {
  patientName: string;
  patientMrn: string;
  admissionNumber: string;
  ageGender: string;
  wardName: string;
  bedNumber: string;
  doctorName?: string;
  admittedAt: string;
  allergies?: string | null;
}

interface IpdWristbandPrintProps {
  data: WristbandData | null;
  onClose: () => void;
}

/**
 * The thermal bedhead wristband. The clinic name badge reads the same cached branding store the
 * sidebar and {@link PrintLetterhead} use, rather than its own fetch — `getLaboratory()` needs
 * `SETTINGS_READ`, which a nurse printing a wristband at the bedside does not have.
 */
export function IpdWristbandPrint({ data, onClose }: IpdWristbandPrintProps) {
  const t = useT();
  const previewBarcodeRef = useRef<SVGSVGElement | null>(null);
  const printBarcodeRef = useRef<SVGSVGElement | null>(null);
  const { branding } = usePrintBranding();
  const clinicName = branding?.name ? branding.name.toUpperCase() : t('INPATIENT WRISTBAND');

  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [data, onClose]);

  useEffect(() => {
    if (!data) return;
    const value = data.admissionNumber || data.patientMrn || 'IPD';
    for (const svg of [previewBarcodeRef.current, printBarcodeRef.current]) {
      if (!svg) continue;
      try {
        JsBarcode(svg, value, {
          format: 'CODE128',
          width: 1.4,
          height: 28,
          displayValue: false,
          margin: 0,
        });
      } catch {
        // Ignore invalid barcode characters
      }
    }
  }, [data]);

  if (!data) return null;

  const renderBand = (svgRef: RefObject<SVGSVGElement>) => (
    <div
      className="w-full max-w-[390px] bg-white border-2 border-neutral-800 p-4 rounded-xl shadow-md text-neutral-900 flex flex-col justify-between"
      style={{ minHeight: '170px' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b-2 border-neutral-800 pb-1.5 mb-2 gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <FaHeartPulse className="text-teal-600 text-sm shrink-0" />
          <span className="text-[10px] font-black tracking-wider uppercase truncate">{clinicName}</span>
        </div>
        <span className="text-[10px] font-bold px-1.5 py-0.5 bg-neutral-900 text-white rounded shrink-0 font-mono">
          {data.admissionNumber}
        </span>
      </div>

      {/* Patient Main Info */}
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950 truncate">
            {data.patientName}
          </h2>
          {data.allergies && (
            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 bg-rose-600 text-white rounded shrink-0">
              {t('ALLERGY ALERT')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-semibold text-neutral-700">
          <span>
            {t('MRN:')} <strong className="text-neutral-950">{data.patientMrn || t('N/A')}</strong>
          </span>
          <span>•</span>
          <span>
            {t('Age/Sex:')} <strong className="text-neutral-950">{data.ageGender || t('N/A')}</strong>
          </span>
        </div>
      </div>

      {/* Ward & Bed Allocation Callout */}
      <div className="my-2 p-2 bg-neutral-100 rounded-lg border border-neutral-300 flex items-center justify-between">
        <div>
          <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-bold block">
            {t('Assigned Ward')}
          </span>
          <span className="text-xs font-black text-neutral-900 uppercase">{data.wardName}</span>
        </div>
        <div className="text-right">
          <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-bold block">
            {t('Bed Number')}
          </span>
          <span className="text-xs font-black text-teal-800 uppercase px-2 py-0.5 bg-teal-100 rounded border border-teal-300">
            {data.bedNumber}
          </span>
        </div>
      </div>

      {/* Bottom Meta & Real Code128 Barcode */}
      <div className="flex items-center justify-between pt-1.5 border-t border-neutral-200 text-[9px] text-neutral-600 gap-2">
        <div className="min-w-0">
          <div className="truncate">{t('Admitted: {date}', { date: new Date(data.admittedAt).toLocaleDateString() })}</div>
          {data.doctorName && <div className="font-semibold truncate">{t('Dr: {name}', { name: data.doctorName })}</div>}
        </div>
        <svg ref={svgRef} className="shrink-0 max-w-[155px]" />
      </div>
    </div>
  );

  return (
    <>
      <div
        data-print-hide
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-surface text-foreground rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-foreground">{t('Patient Identification Wristband')}</h3>
              <p className="text-xs text-muted-foreground">{t('Thermal Bedhead & Scannable Code128 Wristband')}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => window.print()}
                className="px-3.5 sm:px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
              >
                {t('Print Wristband')}
              </button>
              <button
                onClick={onClose}
                className="px-3 py-2 bg-surface-muted hover:bg-surface-muted/80 text-foreground text-xs font-medium rounded-lg cursor-pointer"
              >
                {t('Close')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="py-6 px-3 flex justify-center bg-surface-muted rounded-xl overflow-x-auto">
              {renderBand(previewBarcodeRef)}
            </div>

            <p className="text-center text-xs text-muted-foreground mt-4">
              {t('Standard thermal adhesive label (3.5" × 1.5") with scannable Code128 barcode.')}
            </p>
          </div>
        </div>
      </div>

      <PrintPortal>
        <div id="ipd-wristband-print" className="p-4 flex justify-center">
          {renderBand(printBarcodeRef)}
        </div>
      </PrintPortal>
    </>
  );
}
