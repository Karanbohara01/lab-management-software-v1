import { useState } from 'react';
import { Printer, Copy } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { BarcodeLabel, type LabelPreset } from './BarcodeLabel';
import { useT } from '@/i18n';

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

const PRESETS: { value: LabelPreset; label: string; widthMm: number; heightMm: number }[] = [
  { value: '50x25', label: '50 × 25 mm (Vacutainer Tube)', widthMm: 50, heightMm: 25 },
  { value: '50x30', label: '50 × 30 mm (Standard Blood Tube)', widthMm: 50, heightMm: 30 },
  { value: '50x70', label: '50 × 70 mm (Large Requisition / Bottle)', widthMm: 50, heightMm: 70 },
];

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
  const [preset, setPreset] = useState<LabelPreset>('50x25');
  const [copies, setCopies] = useState('1');

  const selectedPreset = PRESETS.find((p) => p.value === preset) ?? PRESETS[0]!;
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
        <div style="width: ${selectedPreset.widthMm}mm; height: ${selectedPreset.heightMm}mm; overflow: hidden; box-sizing: border-box; display: flex; align-items: center; justify-content: center; page-break-inside: avoid; break-inside: avoid; ${isLast ? '' : 'page-break-after: always; break-after: page;'}">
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
              size: ${selectedPreset.widthMm}mm ${selectedPreset.heightMm}mm;
              margin: 0mm;
            }
            html, body {
              margin: 0;
              padding: 0;
              width: ${selectedPreset.widthMm}mm;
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
            onChange={(e) => setPreset(e.target.value as LabelPreset)}
            options={PRESETS.map((p) => ({ value: p.value, label: t(p.label) }))}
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

        {/* Live Visual Preview */}
        <div className="rounded-lg border border-border bg-surface-muted/50 p-5 flex flex-col items-center justify-center gap-3 max-h-[55vh] overflow-y-auto">
          <span className="text-xs text-muted font-mono">
            {t(selectedPreset.label)} · {t('1:1 Thermal Preview')}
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
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
