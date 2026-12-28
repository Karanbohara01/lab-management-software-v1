import { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  FaPills,
  FaPrescription,
  FaUserCheck,
  FaSun,
  FaMoon,
  FaClock,
  FaUtensils,
  FaEye,
  FaFlask,
  FaSnowflake,
  FaTriangleExclamation,
  FaQrcode,
  FaBarcode,
  FaPrint,
  FaShieldHalved,
  FaHashtag,
  FaBoxesStacked,
  FaCalendarDays,
  FaSuitcaseMedical,
  FaNotesMedical,
  FaLanguage,
} from 'react-icons/fa6';
import {
  Tag,
  Layers,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import {
  PharmacyThermalLabel,
  type PharmacyThermalLabelData,
  type ThermalLabelSize,
  type LabelCodeType,
  THERMAL_LABEL_PRESETS,
  DOSAGE_INSTRUCTION_PRESETS,
  ADVISORY_WARNING_PRESETS,
} from './PharmacyThermalLabel';
import {
  inferVisualSchedule,
  renderVisualDosagePrintHtml,
  scheduleToInstructions,
  type DoseAmount,
  type MealTiming,
  type VisualDosageSchedule,
  type VisualForm,
} from './thermalPictograms';
import { useT } from '@/i18n';
import { usePrintBranding } from '@/components/print';

/** The printed label is assembled as an HTML string; clinic text from settings is escaped before it goes in. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface PharmacyThermalLabelModalProps {
  open: boolean;
  onClose: () => void;
  initialItems?: PharmacyThermalLabelData[];
  defaultSize?: ThermalLabelSize;
}

// Preset Icon Map for Vibrant Flaticon Aesthetic
const PRESET_ICONS: Record<
  string,
  { icon: typeof FaSun; color: string; badge: string; border: string }
> = {
  'OD (Once Daily)': {
    icon: FaSun,
    color: 'text-amber-500',
    badge: 'bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200',
    border: 'border-amber-200 dark:border-amber-800/50 hover:border-amber-400',
  },
  'BD (Twice Daily)': {
    icon: FaClock,
    color: 'text-sky-500',
    badge: 'bg-sky-50 text-sky-950 dark:bg-sky-950/40 dark:text-sky-200',
    border: 'border-sky-200 dark:border-sky-800/50 hover:border-sky-400',
  },
  'TDS (3 Times Daily)': {
    icon: FaNotesMedical,
    color: 'text-indigo-500',
    badge: 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-200',
    border: 'border-indigo-200 dark:border-indigo-800/50 hover:border-indigo-400',
  },
  'QID (4 Times Daily)': {
    icon: FaBoxesStacked,
    color: 'text-purple-500',
    badge: 'bg-purple-50 text-purple-950 dark:bg-purple-950/40 dark:text-purple-200',
    border: 'border-purple-200 dark:border-purple-800/50 hover:border-purple-400',
  },
  'HS (Bedtime)': {
    icon: FaMoon,
    color: 'text-violet-500',
    badge: 'bg-violet-50 text-violet-950 dark:bg-violet-950/40 dark:text-violet-200',
    border: 'border-violet-200 dark:border-violet-800/50 hover:border-violet-400',
  },
  'SOS (As Needed)': {
    icon: FaSuitcaseMedical,
    color: 'text-rose-500',
    badge: 'bg-rose-50 text-rose-950 dark:bg-rose-950/40 dark:text-rose-200',
    border: 'border-rose-200 dark:border-rose-800/50 hover:border-rose-400',
  },
  'Empty Stomach (AC)': {
    icon: FaUtensils,
    color: 'text-emerald-500',
    badge: 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200',
    border: 'border-emerald-200 dark:border-emerald-800/50 hover:border-emerald-400',
  },
  'Syrup (5ml TDS)': {
    icon: FaFlask,
    color: 'text-orange-500',
    badge: 'bg-orange-50 text-orange-950 dark:bg-orange-950/40 dark:text-orange-200',
    border: 'border-orange-200 dark:border-orange-800/50 hover:border-orange-400',
  },
  'Eye Drops (1 Drop TDS)': {
    icon: FaEye,
    color: 'text-cyan-500',
    badge: 'bg-cyan-50 text-cyan-950 dark:bg-cyan-950/40 dark:text-cyan-200',
    border: 'border-cyan-200 dark:border-cyan-800/50 hover:border-cyan-400',
  },
};

export function PharmacyThermalLabelModal({
  open,
  onClose,
  initialItems = [],
  defaultSize = '100x50',
}: PharmacyThermalLabelModalProps) {
  const t = useT();
  // The clinic printed at the top of every label: the signed-in clinic, never a name typed here.
  const { branding } = usePrintBranding();

  const [items, setItems] = useState<PharmacyThermalLabelData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<ThermalLabelSize>(defaultSize);
  const [selectedCodeType, setSelectedCodeType] = useState<LabelCodeType>('QR');
  const [copies, setCopies] = useState('1');

  // Optimal zoom level matching physical width to avoid clipping or overflow
  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    return defaultSize === '100x50' ? 0.95 : defaultSize === '75x50' ? 1.15 : defaultSize === '50x35' ? 1.4 : 1.6;
  });

  // Measure preview container width so the physical sticker always scales cleanly to fit on any viewport
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const [previewContainerW, setPreviewContainerW] = useState<number>(420);

  useEffect(() => {
    if (!open) return;
    const el = previewBoxRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setPreviewContainerW(el.clientWidth);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open, selectedSize]);

  useEffect(() => {
    if (selectedSize === '100x50') {
      setZoomLevel(0.95);
    } else if (selectedSize === '75x50') {
      setZoomLevel(1.15);
    } else if (selectedSize === '50x35') {
      setZoomLevel(1.4);
    } else {
      setZoomLevel(1.6);
    }
  }, [selectedSize]);

  useEffect(() => {
    if (initialItems && initialItems.length > 0) {
      setItems(
        initialItems.map((item) => ({
          ...item,
          size: item.size || defaultSize,
          codeType: item.codeType || 'QR',
          instructionsEn: item.instructionsEn || '1 Tablet Twice Daily After Meals',
          instructionsNp: item.instructionsNp || 'बिहान-बेलुका १-१ चक्की खानापछि',
          dispensedQty: item.dispensedQty || 1,
        }))
      );
      setCurrentIndex(0);
    } else {
      setItems([
        {
          id: 1,
          patientName: 'Ram Bahadur Thapa',
          patientMrn: 'MRN-2026-089',
          patientAgeGender: '42M',
          drugName: 'Amoxicillin + Clav 625mg',
          genericName: 'Augmentin 625mg Tab',
          dosageForm: 'Tablet',
          dispensedQty: 10,
          batchNumber: 'AX2910',
          expiryDate: '10/2026',
          instructionsEn: '1 Tablet Twice Daily After Meals',
          instructionsNp: 'बिहान-बेलुका १-१ चक्की खानापछि',
          advisoryNote: 'Complete Full Course (औषधि पूरा खानुहोस्)',
          size: defaultSize,
          codeType: 'QR',
        },
      ]);
      setCurrentIndex(0);
    }
  }, [initialItems, defaultSize, open]);

  const currentItem: PharmacyThermalLabelData | undefined = items[currentIndex];

  const updateCurrentItem = (updates: Partial<PharmacyThermalLabelData>) => {
    setItems((prev) =>
      prev.map((item, idx) => (idx === currentIndex ? { ...item, ...updates } : item))
    );
  };

  const handleApplyPreset = (preset: { en: string; np: string }) => {
    const inferred = inferVisualSchedule({
      drugName: currentItem?.drugName,
      dosageForm: currentItem?.dosageForm,
      instructionsEn: preset.en,
      instructionsNp: preset.np,
    });
    updateCurrentItem({
      instructionsEn: preset.en,
      instructionsNp: preset.np,
      visualSchedule: inferred,
    });
  };

  const activeSchedule: VisualDosageSchedule = currentItem
    ? inferVisualSchedule(currentItem)
    : { morning: '1', noon: '0', night: '1', form: 'tablet', meal: 'after' };

  const updateVisualSchedule = (patch: Partial<VisualDosageSchedule>) => {
    const next: VisualDosageSchedule = { ...activeSchedule, ...patch };
    // Keep slot amounts compatible when switching form
    if (patch.form) {
      const normalize = (v: DoseAmount): DoseAmount => {
        if (v === '0') return '0';
        if (patch.form === 'topical') return 'apply';
        if (patch.form === 'syrup') return v === '10ml' ? '10ml' : '5ml';
        if (patch.form === 'drops') return v === '2' ? '2' : '1';
        return v === '0.5' || v === '2' ? v : '1';
      };
      next.morning = normalize(next.morning);
      next.noon = normalize(next.noon);
      next.night = normalize(next.night);
      if (patch.form === 'topical') next.meal = 'external';
      else if (next.meal === 'external') next.meal = 'after';
    }
    const text = scheduleToInstructions(next);
    updateCurrentItem({
      visualSchedule: next,
      instructionsEn: text.en,
      instructionsNp: text.np,
    });
  };

  const currentPreset =
    THERMAL_LABEL_PRESETS.find((p) => p.id === selectedSize) ?? THERMAL_LABEL_PRESETS[0]!;
  const widthMm = currentPreset.widthMm;
  const heightMm = currentPreset.heightMm;
  // 1mm ≈ 3.7795px at 96dpi; clamp scale so the sticker never clips horizontally on phones/tablets/laptops
  const stickerPxW = widthMm * 3.7795;
  const maxFitScale = Math.max(0.45, (previewContainerW - 24) / stickerPxW);
  const effectiveScale = Math.min(zoomLevel, maxFitScale);

  // Direct thermal roll printing with real QR image generation
  const handlePrint = async (printAll: boolean = false) => {
    const numCopies = Math.max(1, parseInt(copies, 10) || 1);
    const targetItems = printAll ? items : [currentItem].filter(Boolean) as PharmacyThermalLabelData[];
    if (targetItems.length === 0) return;

    const printWindow = window.open('', '_blank', 'width=700,height=700');
    if (!printWindow) {
      alert(t('Popup blocker prevented thermal print. Please allow popups for this site.'));
      return;
    }

    const hospital = escapeHtml(branding?.name ?? '');
    const unitLine = escapeHtml(
      [t('Bedside & inpatient dispense unit'), branding?.phone ? `${t('Tel')}: ${branding.phone}` : null]
        .filter(Boolean)
        .join(' · '),
    );

    let labelsHtml = '';
    for (const item of targetItems) {
      const qrPayload = `RX|PT:${item.patientMrn || 'WALKIN'}|${item.patientName || 'PATIENT'}|${item.drugName}|QTY:${item.dispensedQty}|B:${item.batchNumber}|EXP:${item.expiryDate}`;
      const qrDataUri = await QRCode.toDataURL(qrPayload, {
        margin: 0,
        width: 300,
        errorCorrectionLevel: 'M',
      });

      const today = item.dispenseDate || new Date().toISOString().split('T')[0];
      const visualSched = inferVisualSchedule(item);
      const visualDosageHtml = renderVisualDosagePrintHtml(visualSched);

      let singleLabelInnerHtml = '';
      if (widthMm >= 75) {
        // 100x50mm or 75x50mm Wide Format with Visual Pictographic Dosage Grid
        singleLabelInnerHtml = `
          <div style="width: 100%; height: 100%; box-sizing: border-box; padding: 2.2mm 3.2mm; display: flex; flex-direction: column; justify-content: space-between; font-family: system-ui, -apple-system, sans-serif; color: #000; background: #fff;">
            <!-- Header -->
            <div style="border-bottom: 0.4mm solid #000; padding-bottom: 0.6mm; display: flex; justify-content: space-between; align-items: flex-start;">
              <div>
                <div style="font-size: 3.1mm; font-weight: 900; text-transform: uppercase; letter-spacing: -0.2px;">${hospital}</div>
                <div style="font-size: 2.0mm; font-weight: 600; color: #333;">${unitLine}</div>
              </div>
              <div style="text-align: right; font-family: monospace; font-size: 2.1mm;">
                <div>${t('Date')}: ${today}</div>
                <div style="font-weight: 900; font-size: 2.4mm;">${t('MRN')}: ${escapeHtml(item.patientMrn || 'NA')}</div>
              </div>
            </div>

            <!-- Patient Row -->
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 0.25mm solid #666; padding: 0.5mm 0; font-size: 2.4mm;">
              <div>
                <span style="color: #444; font-weight: 600;">${t('Patient')}: </span>
                <strong style="font-size: 2.8mm; font-weight: 900;">${escapeHtml(item.patientName || t('Walk-in Patient'))}</strong>
                ${item.patientAgeGender ? `<span style="font-weight: bold; margin-left: 1mm;">(${escapeHtml(item.patientAgeGender)})</span>` : ''}
              </div>
              ${item.doctorName ? `<div style="font-size: 2.2mm;"><span style="color: #444;">${t('Prescriber')}: </span><strong>${escapeHtml(item.doctorName)}</strong></div>` : ''}
            </div>

            <!-- Middle: Drug & Visual Pictograms + QR Code -->
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 3mm; margin: auto 0; padding: 0.6mm 0;">
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: baseline;">
                  <span style="font-size: 3.6mm; font-weight: 900; letter-spacing: -0.2px;">${escapeHtml(item.drugName)}</span>
                  <span style="font-size: 2.4mm; font-weight: 900; background: #000; color: #fff; padding: 0.25mm 1mm; border-radius: 0.4mm; margin-left: 2mm; white-space: nowrap;">
                    ${t('Qty')}: ${escapeHtml(String(item.dispensedQty))} ${escapeHtml(item.dosageForm || t('Units'))}
                  </span>
                </div>
                ${item.genericName ? `<div style="font-size: 2.1mm; font-style: italic; color: #444;">${escapeHtml(item.genericName)}</div>` : ''}

                ${visualDosageHtml}
                ${item.instructionsNp ? `<div style="font-size: 2.1mm; font-weight: 800; color: #111; margin-top: 0.5mm; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(item.instructionsNp)}</div>` : ''}
              </div>

              <!-- 5-Rights QR Code -->
              <div style="flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; border: 0.3mm solid #000; border-radius: 0.6mm; padding: 1mm; background: #fff;">
                <img src="${qrDataUri}" style="width: 18.5mm; height: 18.5mm; object-fit: contain; display: block;" alt="QR" />
                <span style="font-size: 1.6mm; font-weight: 900; text-transform: uppercase; margin-top: 0.4mm; letter-spacing: 0.2px;">${t('5-Rights Scan')}</span>
              </div>
            </div>

            <!-- Footer -->
            <div style="border-top: 0.35mm solid #000; padding-top: 0.5mm; display: flex; justify-content: space-between; align-items: center; font-size: 2.2mm;">
              <div style="font-family: monospace; font-weight: bold; display: flex; gap: 4mm;">
                <span>${t('Batch')}: ${escapeHtml(item.batchNumber || 'NA')}</span>
                <span>${t('Exp')}: ${escapeHtml(item.expiryDate || 'NA')}</span>
              </div>
              ${item.advisoryNote ? `<div style="font-weight: 900; font-size: 2.1mm;">⚠️ ${escapeHtml(item.advisoryNote)}</div>` : ''}
            </div>
          </div>
        `;
      } else {
        // 50x25mm and 50x35mm Compact Layout
        singleLabelInnerHtml = `
          <div style="width: 100%; height: 100%; box-sizing: border-box; padding: 1mm 1.3mm; display: flex; flex-direction: column; justify-content: space-between; font-family: system-ui, -apple-system, sans-serif; color: #000; background: #fff;">
            <!-- Header -->
            <div style="font-size: 1.9mm; font-weight: 900; border-bottom: 0.25mm solid #000; padding-bottom: 0.3mm; display: flex; justify-content: space-between; text-transform: uppercase;">
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 34mm;">${hospital}</span>
              <span style="font-family: monospace; font-size: 1.7mm; font-weight: normal;">${today}</span>
            </div>

            <!-- Middle: Content + QR Code side by side -->
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 1mm; margin: auto 0;">
              <div style="flex: 1; max-width: ${widthMm - 14}mm; overflow: hidden; line-height: 1.1;">
                <div style="display: flex; align-items: baseline; gap: 1mm; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  <strong style="font-size: 2.3mm; font-weight: 900;">${item.patientName || t('Walk-in')}</strong>
                  <span style="font-family: monospace; font-size: 1.8mm; color: #333;">#${item.patientMrn || 'NA'}</span>
                </div>

                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-top: 0.3mm;">
                  <strong style="font-size: 2.5mm; font-weight: 900; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 25mm;">
                    ${item.drugName}
                  </strong>
                  <span style="font-size: 2.0mm; font-weight: 900; background: #000; color: #fff; padding: 0.1mm 0.6mm; border-radius: 0.3mm;">
                    ${t('Qty')}: ${item.dispensedQty}
                  </span>
                </div>

                <div style="margin-top: 0.4mm; font-size: 1.9mm; font-weight: 700; color: #111; line-height: 1.1;">
                  <div>${item.instructionsEn}</div>
                  ${item.instructionsNp ? `<div style="font-size: 1.8mm; color: #222;">${item.instructionsNp}</div>` : ''}
                </div>
              </div>

              <!-- QR Code (11.5mm x 11.5mm) -->
              <div style="flex-shrink: 0; display: flex; align-items: center; justify-content: center;">
                <img src="${qrDataUri}" style="width: 11.5mm; height: 11.5mm; object-fit: contain; display: block;" alt="QR" />
              </div>
            </div>

            <!-- Footer -->
            <div style="font-size: 1.7mm; font-family: monospace; border-top: 0.25mm solid #000; padding-top: 0.3mm; display: flex; justify-content: space-between; align-items: center;">
              <span>B:${item.batchNumber || 'NA'}</span>
              <span>EXP:${item.expiryDate || 'NA'}</span>
              ${item.advisoryNote ? `<span style="font-family: sans-serif; font-weight: 900; font-size: 1.6mm;">* ${(item.advisoryNote.split('(')[0] || '').trim()}</span>` : ''}
            </div>
          </div>
        `;
      }

      for (let c = 0; c < numCopies; c++) {
        labelsHtml += `
          <div class="label-page" style="width: ${widthMm}mm; height: ${heightMm}mm;">
            ${singleLabelInnerHtml}
          </div>
        `;
      }
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${t('Thermal Label')} - ${currentItem?.patientMrn || t('Pharmacy')}</title>
          <style>
            @page {
              size: ${widthMm}mm ${heightMm}mm;
              margin: 0mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            html, body {
              margin: 0;
              padding: 0;
              width: ${widthMm}mm;
              height: ${heightMm}mm;
              background: #fff;
              font-family: system-ui, -apple-system, sans-serif;
            }
            .label-page {
              width: ${widthMm}mm;
              height: ${heightMm}mm;
              page-break-after: always;
              page-break-inside: avoid;
              overflow: hidden;
              display: block;
            }
            @media screen {
              body { background: #eee; padding: 10px; display: flex; flex-direction: column; gap: 10px; align-items: center; }
              .label-page { border: 1px solid #ccc; background: #fff; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-bottom: 10px; }
            }
          </style>
        </head>
        <body>
          ${labelsHtml}
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 700);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (!open || !currentItem) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Bedside & POS Thermal Medication Label Maker')}
      size="2xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">{t('Copies')}:</span>
            <Input
              type="number"
              min="1"
              max="50"
              value={copies}
              onChange={(e) => setCopies(e.target.value)}
              className="h-8 w-14 text-center text-xs font-bold"
            />
            <div className="hidden items-center gap-1 sm:flex">
              {['1', '2', '3'].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setCopies(num)}
                  className={`cursor-pointer rounded-md border px-2 py-1 text-xs font-semibold transition ${
                    copies === num
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t('Close')}
            </Button>

            {items.length > 1 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handlePrint(true)}
                className="gap-1.5"
              >
                <Layers className="h-3.5 w-3.5" />
                {t('Print All {count} Labels', { count: items.length })}
              </Button>
            )}

            <Button
              size="sm"
              onClick={() => handlePrint(false)}
              className="gap-2"
            >
              <FaPrint className="h-3.5 w-3.5" />
              {t('Print Sticker (Thermal Roll)')}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {/* Top Ribbon: Roll Stock & Code Engine */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-muted/40 px-3 py-2">
          {/* Label Stock Selector */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <FaPrint className="h-3 w-3 text-primary" />
              {t('Label Roll')}:
            </span>
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-0.5">
              {THERMAL_LABEL_PRESETS.map((preset) => {
                const isSelected = selectedSize === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedSize(preset.id)}
                    className={`flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                    }`}
                  >
                    <span className="font-mono">{preset.name}</span>
                    <span className="hidden text-[10px] opacity-75 xl:inline">
                      ({preset.id === '100x50' ? t('4" Roll') : preset.id === '50x25' ? t('Vial/Strip') : preset.id === '50x35' ? t('Bottle') : t('IV/Bag')})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Toolbar: Multi-item navigation + Code Type */}
          <div className="flex items-center gap-2">
            {/* Multiple Items Navigator */}
            {items.length > 1 && (
              <div className="flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-0.5 shadow-sm">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="text-[11px] font-bold text-foreground">
                  {currentIndex + 1} / {items.length}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0"
                  disabled={currentIndex === items.length - 1}
                  onClick={() => setCurrentIndex((prev) => Math.min(items.length - 1, prev + 1))}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            {/* Code Selector */}
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => setSelectedCodeType('QR')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  selectedCodeType === 'QR'
                    ? 'bg-primary text-primary-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FaQrcode className="h-3 w-3 text-sky-400" />
                {t('QR 5-Rights')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedCodeType('BARCODE')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  selectedCodeType === 'BARCODE'
                    ? 'bg-primary text-primary-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FaBarcode className="h-3 w-3" />
                Code128
              </button>
            </div>
          </div>
        </div>

        {/* Main Workstation: 2-Column Split */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          {/* Left Column: Clean Medical Thermal Sticker Canvas */}
          <div className="flex flex-col rounded-xl border border-border/80 bg-surface-muted/30 p-3 shadow-sm lg:col-span-5">
            {/* Canvas Header & Zoom Controls */}
            <div className="flex items-center justify-between border-b border-border/70 pb-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold tracking-tight text-foreground">
                <Tag className="h-3.5 w-3.5 text-primary" />
                <span>{t('Physical Sticker')}</span>
                <span className="font-mono text-[11px] text-muted font-normal">
                  ({widthMm} × {heightMm} mm)
                </span>
              </div>

              {/* Interactive Zoom Bar */}
              <div className="flex items-center gap-1 bg-surface border border-border/80 rounded-md p-0.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))}
                  className="rounded p-0.5 hover:bg-surface-muted text-muted hover:text-foreground transition"
                  title={t('Zoom Out')}
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-[10px] px-1.5 text-foreground font-semibold">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.min(1.8, +(z + 0.1).toFixed(2)))}
                  className="rounded p-0.5 hover:bg-surface-muted text-muted hover:text-foreground transition"
                  title={t('Zoom In')}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Sticker Preview Mount: Auto-fitting responsive canvas with zero horizontal clipping */}
            <div
              ref={previewBoxRef}
              className="mt-2 flex min-h-[160px] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-border/80 bg-surface/70 p-3"
            >
              <div
                style={{
                  width: `${widthMm * effectiveScale}mm`,
                  height: `${heightMm * effectiveScale}mm`,
                }}
                className="relative shrink-0 rounded-sm border border-gray-300 bg-white text-black shadow-md transition-all duration-150"
              >
                <div
                  style={{
                    width: `${widthMm}mm`,
                    height: `${heightMm}mm`,
                    transform: `scale(${effectiveScale})`,
                    transformOrigin: 'top left',
                  }}
                  className="overflow-hidden"
                >
                  <PharmacyThermalLabel
                    data={{
                      ...currentItem,
                      size: selectedSize,
                      codeType: selectedCodeType,
                    }}
                    scale={1}
                  />
                </div>
              </div>
            </div>

            {/* 5-Rights Bedside Verification Strip */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <FaShieldHalved className="h-3.5 w-3.5 shrink-0" />
                <span>{t('Clinical 5-Rights Ready')}</span>
              </div>
              <span className="text-[10px] font-semibold">{t('Patient · Drug · Dose · Route · Time')}</span>
            </div>
          </div>

          {/* Right Column: Visual Pictogram Builder + Structured Form */}
          <div className="flex flex-col gap-2.5 lg:col-span-7">
            {/* Group 0: Visual Pictogram Builder (Form + Morning/Noon/Night + Meal Timing) */}
            <div className="space-y-2.5 rounded-xl border border-border/80 bg-surface p-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <FaSun className="h-3.5 w-3.5 text-amber-500" />
                  {t('Visual Dosage Pictograms (चित्रमा प्रयोग विधि)')}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['tablet', t('Tablet / Cap')],
                      ['syrup', t('Syrup')],
                      ['drops', t('Drops')],
                      ['topical', t('Gel / Cream')],
                    ] as Array<[VisualForm, string]>
                  ).map(([formKey, label]) => (
                    <button
                      key={formKey}
                      type="button"
                      onClick={() => updateVisualSchedule({ form: formKey })}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        activeSchedule.form === formKey
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border/80 bg-surface-muted/40 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Interactive Time-of-Day Slot Pickers */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    ['morning', t('Morning'), 'बिहान'],
                    ['noon', t('Noon'), 'दिउँसो'],
                    ['night', t('Night'), 'बेलुका'],
                  ] as const
                ).map(([slotKey, labelEn, labelNp]) => {
                  const val = activeSchedule[slotKey];
                  const options: Array<[DoseAmount, string]> =
                    activeSchedule.form === 'topical'
                      ? [
                          ['0', t('Off')],
                          ['apply', t('Apply')],
                        ]
                      : activeSchedule.form === 'syrup'
                        ? [
                            ['0', t('Off')],
                            ['5ml', '5ml'],
                            ['10ml', '10ml'],
                          ]
                        : activeSchedule.form === 'drops'
                          ? [
                              ['0', '0'],
                              ['1', '1'],
                              ['2', '2'],
                            ]
                          : [
                              ['0', '0'],
                              ['0.5', '½'],
                              ['1', '1'],
                              ['2', '2'],
                            ];
                  return (
                    <div
                      key={slotKey}
                      className="rounded-lg border border-border/80 bg-surface-muted/30 p-2"
                    >
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-foreground">
                        <span>{labelEn}</span>
                        <span className="text-muted-foreground">{labelNp}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {options.map(([amt, text]) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => updateVisualSchedule({ [slotKey]: amt })}
                            className={`flex-1 cursor-pointer rounded-md border px-1.5 py-1 text-[11px] font-semibold transition ${
                              val === amt
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border/70 bg-surface text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {text}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Meal / Usage Timing Toggle */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">{t('Timing')}:</span>
                {(
                  [
                    ['after', t('After Food (खानापछि)')],
                    ['before', t('Before Food (खाली पेट)')],
                    ['external', t('External Use (बाहिरी प्रयोग)')],
                    ['none', t('None')],
                  ] as Array<[MealTiming, string]>
                ).map(([mealKey, label]) => (
                  <button
                    key={mealKey}
                    type="button"
                    onClick={() => updateVisualSchedule({ meal: mealKey })}
                    className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                      activeSchedule.meal === mealKey
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border/70 bg-surface text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Group 1: Bilingual Quick Dosage Presets with Flat Medical Icons */}
            <div className="rounded-xl border border-border/80 bg-surface p-2.5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <FaPrescription className="h-3.5 w-3.5 text-primary" />
                  {t('Quick Dosage Directions (द्रुत प्रयोग विधि)')}
                </span>
                <span className="text-[10px] font-semibold text-muted">{t('1-Click Apply')}</span>
              </div>

              {/* Flaticon Preset Chips Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {DOSAGE_INSTRUCTION_PRESETS.map((preset) => {
                  const conf = PRESET_ICONS[preset.label] || {
                    icon: FaClock,
                    color: 'text-primary',
                    badge: 'bg-surface-muted/60 text-foreground',
                    border: 'border-border/80 hover:border-primary',
                  };
                  const Icon = conf.icon;
                  const isMatching = currentItem.instructionsEn === preset.en;

                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className={`flex items-center gap-2 rounded-lg border p-1.5 text-left transition active:scale-98 ${conf.border} ${conf.badge} ${
                        isMatching ? 'ring-2 ring-primary shadow-card font-bold' : ''
                      }`}
                    >
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white shadow-sm dark:bg-black/30">
                        <Icon className={`h-3.5 w-3.5 ${conf.color}`} />
                      </div>
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="font-extrabold text-[10px] truncate text-foreground">
                          {preset.label.split('(')[0]?.trim() || preset.label}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate font-medium">
                          {preset.np}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Group 2: Patient & Medication Input 3-Column Grid with Flaticons */}
            <div className="rounded-xl border border-border/80 bg-surface p-2.5 shadow-sm space-y-2">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <FaPills className="h-3.5 w-3.5 text-primary" />
                {t('Medicine & Patient Identifiers')}
              </span>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaUserCheck className="h-2.5 w-2.5 text-muted-foreground" />
                    {t('Patient Name')}
                  </label>
                  <Input
                    value={currentItem.patientName || ''}
                    onChange={(e) => updateCurrentItem({ patientName: e.target.value })}
                    placeholder={t('Patient Full Name')}
                    className="h-7 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaPills className="h-2.5 w-2.5 text-indigo-500" />
                    {t('Medicine Name')}
                  </label>
                  <Input
                    value={currentItem.drugName || ''}
                    onChange={(e) => updateCurrentItem({ drugName: e.target.value })}
                    placeholder={t('Drug & Strength')}
                    className="h-7 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaBarcode className="h-2.5 w-2.5 text-muted-foreground" />
                    {t('Batch Number')}
                  </label>
                  <Input
                    value={currentItem.batchNumber || ''}
                    onChange={(e) => updateCurrentItem({ batchNumber: e.target.value })}
                    placeholder={t('Lot / Batch')}
                    className="h-7 text-xs font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaHashtag className="h-2.5 w-2.5 text-muted-foreground" />
                    {t('MRN / Hospital ID')}
                  </label>
                  <Input
                    value={currentItem.patientMrn || ''}
                    onChange={(e) => updateCurrentItem({ patientMrn: e.target.value })}
                    placeholder="MRN-001"
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaBoxesStacked className="h-2.5 w-2.5 text-muted-foreground" />
                    {t('Dispensed Quantity')}
                  </label>
                  <Input
                    value={currentItem.dispensedQty}
                    onChange={(e) => updateCurrentItem({ dispensedQty: e.target.value })}
                    placeholder={t('10 Tabs')}
                    className="h-7 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaCalendarDays className="h-2.5 w-2.5 text-muted-foreground" />
                    {t('Expiry Date')}
                  </label>
                  <Input
                    value={currentItem.expiryDate || ''}
                    onChange={(e) => updateCurrentItem({ expiryDate: e.target.value })}
                    placeholder="MM/YYYY"
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Group 3: Direction Fields & Advisory */}
            <div className="rounded-xl border border-border/80 bg-surface p-2.5 shadow-sm space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaPrescription className="h-2.5 w-2.5 text-primary" />
                    {t('Directions (English)')}
                  </label>
                  <Input
                    value={currentItem.instructionsEn || ''}
                    onChange={(e) => updateCurrentItem({ instructionsEn: e.target.value })}
                    placeholder={t('e.g. 1 Tablet Twice Daily After Meals')}
                    className="h-7 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted flex items-center gap-1 mb-0.5">
                    <FaLanguage className="h-2.5 w-2.5 text-primary" />
                    {t('Directions (नेपाली / Nepali)')}
                  </label>
                  <Input
                    value={currentItem.instructionsNp || ''}
                    onChange={(e) => updateCurrentItem({ instructionsNp: e.target.value })}
                    placeholder="e.g. बिहान-बेलुका १-१ चक्की खानापछि"
                    className="h-7 text-xs font-medium"
                  />
                </div>
              </div>

              {/* Advisory Caution with 1-Click Chips */}
              <div className="space-y-1.5 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                    <FaTriangleExclamation className="h-2.5 w-2.5 text-amber-500" />
                    {t('Clinical Caution & Advisory Warning')}
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateCurrentItem({ advisoryNote: 'Keep in Refrigerator 2-8°C (फ्रिजमा राख्नुहोस्)' })}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
                    >
                      <FaSnowflake className="h-2.5 w-2.5" /> {t('Fridge 2-8°C')}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCurrentItem({ advisoryNote: 'Complete Full Course (औषधि पूरा खानुहोस्)' })}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <FaPills className="h-2.5 w-2.5" /> {t('Full Course')}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCurrentItem({ advisoryNote: 'May Cause Drowsiness (झुम्म बनाउन सक्छ)' })}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      <FaMoon className="h-2.5 w-2.5" /> {t('Drowsiness')}
                    </button>
                  </div>
                </div>

                <Select
                  value={currentItem.advisoryNote || ''}
                  onChange={(e) => updateCurrentItem({ advisoryNote: e.target.value })}
                  className="h-8 text-xs"
                  options={[
                    { value: '', label: t('-- No warning note --') },
                    ...ADVISORY_WARNING_PRESETS.map((w) => ({ value: w, label: w })),
                  ]}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default PharmacyThermalLabelModal;
