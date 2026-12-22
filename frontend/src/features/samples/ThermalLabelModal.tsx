import { useState } from 'react';
import { Printer, Copy } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { BarcodeLabel, THERMAL_LABEL_PRESETS, type LabelPreset } from './BarcodeLabel';
import { useT } from '@/i18n';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';

/**
 * Base keys; `userScopedStorage` appends the signed-in user's id.
 *
 * <p>Label stock is chosen per person, not per machine: phlebotomy and the reception desk print
 * to different printers from the same browser profile, and a global key meant whoever set a
 * custom 38x19 last decided what everyone else's next sheet came out as.
 */
const STORAGE_PRESET_KEY = 'lims_thermal_label_preset';
const STORAGE_CUSTOM_W_KEY = 'lims_thermal_label_custom_w';
const STORAGE_CUSTOM_H_KEY = 'lims_thermal_label_custom_h';

function readStoredPreset(): LabelPreset {
  const saved = readScoped(STORAGE_PRESET_KEY) as LabelPreset | null;
  if (saved && THERMAL_LABEL_PRESETS.some((p) => p.value === saved)) return saved;
  return '50x25';
}

function readStoredDim(key: string, fallback: string): string {
  return readScoped(key) || fallback;
}

export interface BatchLabelItem {
  barcodeValue: string;
  patientName: string;
  patientMrn: string;
  patientGender?: string | null;
  patientAge?: string | number | null;
  specimen: string;
  container?: string | null;
  tests?: string | null;
  collectedAt?: string | null;
}

interface ThermalLabelModalProps {
  open: boolean;
  onClose: () => void;
  barcodeValue: string;
  patientName: string;
  patientMrn: string;
  patientGender?: string | null;
  patientAge?: string | number | null;
  specimen: string;
  container?: string | null;
  tests?: string | null;
  collectedAt?: string | null;
  /** Optional list of labels to print together in one thermal print job (e.g. all tubes of an order). */
  batchLabels?: BatchLabelItem[];
}

export function ThermalLabelModal({
  open,
  onClose,
  barcodeValue,
  patientName,
  patientMrn,
  patientGender,
  patientAge,
  specimen,
  container,
  tests,
  collectedAt,
  batchLabels,
}: ThermalLabelModalProps) {
  const t = useT();
  const [preset, setPreset] = useState<LabelPreset>(readStoredPreset);
  const [customWidth, setCustomWidth] = useState<string>(() => readStoredDim(STORAGE_CUSTOM_W_KEY, '50'));
  const [customHeight, setCustomHeight] = useState<string>(() => readStoredDim(STORAGE_CUSTOM_H_KEY, '25'));
  const [copies, setCopies] = useState('1');

  const selectedPreset = THERMAL_LABEL_PRESETS.find((p) => p.value === preset) ?? THERMAL_LABEL_PRESETS[3]!;
  const activeWidthMm =
    preset === 'custom'
      ? Math.max(25, Math.min(110, Number(customWidth) || 50))
      : selectedPreset.widthMm;
  const activeHeightMm =
    preset === 'custom'
      ? Math.max(15, Math.min(150, Number(customHeight) || 25))
      : selectedPreset.heightMm;

  const handlePresetChange = (next: LabelPreset) => {
    setPreset(next);
    writeScoped(STORAGE_PRESET_KEY, next);
  };

  const handleCustomWidthChange = (val: string) => {
    setCustomWidth(val);
    writeScoped(STORAGE_CUSTOM_W_KEY, val);
  };

  const handleCustomHeightChange = (val: string) => {
    setCustomHeight(val);
    writeScoped(STORAGE_CUSTOM_H_KEY, val);
  };
  const items: BatchLabelItem[] =
    batchLabels && batchLabels.length > 0
      ? batchLabels
      : [
          {
            barcodeValue,
            patientName,
            patientMrn,
            patientGender,
            patientAge,
            specimen,
            container,
            tests,
            collectedAt,
          },
        ];

  const isBatch = items.length > 1;
  const numCopies = Math.max(1, parseInt(copies, 10) || 1);
  const totalToPrint = items.length * numCopies;

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const rawInners: string[] = [];
    items.forEach((_, idx) => {
      const targetId = isBatch ? `thermal-label-preview-${idx}` : 'thermal-label-preview-target';
      const inner = document.getElementById(targetId)?.innerHTML || '';
      for (let c = 0; c < numCopies; c++) {
        rawInners.push(inner);
      }
    });

    const labelBlocks = rawInners.map((inner, i) => {
      const isLast = i === rawInners.length - 1;
      return `
        <div style="width: ${activeWidthMm}mm; height: ${activeHeightMm}mm; overflow: hidden; box-sizing: border-box; display: flex; align-items: center; justify-content: center; page-break-inside: avoid; break-inside: avoid; ${isLast ? '' : 'page-break-after: always; break-after: page;'}">
          ${inner}
        </div>
      `;
    });

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${isBatch ? `${items.length} Barcode Labels` : barcodeValue}</title>
          <style>
            @page {
              size: ${activeWidthMm}mm ${activeHeightMm}mm;
              margin: 0mm;
            }
            html, body {
              margin: 0;
              padding: 0;
              width: ${activeWidthMm}mm;
              background: #ffffff;
              font-family: Arial, Helvetica, sans-serif;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
          </style>
        </head>
        <body>
          ${labelBlocks.join('\n')}
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isBatch ? t('Print All Barcode Labels ({count})', { count: items.length }) : t('Print Barcode Label')}
      description={
        isBatch
          ? t('Batch thermal print for {patient} ({count} tubes)', { patient: items[0]!.patientName, count: items.length })
          : t('Print thermal label for accession {acc}', { acc: barcodeValue })
      }
      size={isBatch ? 'lg' : 'md'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="h-4 w-4" aria-hidden />
            {t('Print {count} Label(s)', { count: totalToPrint })}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label={t('Label Size')}
            value={preset}
            onChange={(e) => handlePresetChange(e.target.value as LabelPreset)}
            options={THERMAL_LABEL_PRESETS.map((p) => ({ value: p.value, label: t(p.label) }))}
          />
          <Input
            label={isBatch ? t('Copies per tube') : t('Copies')}
            type="number"
            min={1}
            max={10}
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            leadingIcon={<Copy className="h-4 w-4 text-muted" aria-hidden />}
          />
        </div>

        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-muted/40 p-3">
            <Input
              label={t('Width (mm)')}
              type="number"
              min={25}
              max={110}
              value={customWidth}
              onChange={(e) => handleCustomWidthChange(e.target.value)}
            />
            <Input
              label={t('Height (mm)')}
              type="number"
              min={15}
              max={150}
              value={customHeight}
              onChange={(e) => handleCustomHeightChange(e.target.value)}
            />
          </div>
        )}

        {/* Live Visual Preview */}
        <div className="rounded-lg border border-border bg-surface-muted/50 p-5 flex flex-col items-center justify-center gap-3 max-h-[55vh] overflow-y-auto">
          <span className="text-xs text-muted font-mono">
            {preset === 'custom'
              ? `${activeWidthMm} × ${activeHeightMm} mm (${t('Custom')})`
              : t(selectedPreset.label)}{' '}
            · {t('1:1 Thermal Preview')}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {items.map((item, idx) => (
              <div
                key={item.barcodeValue}
                id={isBatch ? `thermal-label-preview-${idx}` : 'thermal-label-preview-target'}
                className="shadow-md rounded-sm border border-neutral-300 overflow-hidden bg-white"
              >
                <BarcodeLabel
                  value={item.barcodeValue}
                  patientName={item.patientName}
                  patientMrn={item.patientMrn}
                  patientGender={item.patientGender}
                  patientAge={item.patientAge}
                  specimen={item.specimen}
                  container={item.container}
                  tests={item.tests}
                  collectedAt={item.collectedAt}
                  size={preset}
                  widthMm={activeWidthMm}
                  heightMm={activeHeightMm}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
