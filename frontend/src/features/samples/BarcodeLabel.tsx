import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { adToBs } from '@/lib/nepaliDate';
import { useT } from '@/i18n';

export type LabelPreset =
  | '38x25'
  | '40x20'
  | '40x25'
  | '50x25'
  | '50x30'
  | '50x38'
  | '50x50'
  | '50x70'
  | '60x40'
  | '75x50'
  | '100x50'
  | '100x75'
  | 'custom';

export interface LabelPresetOption {
  value: LabelPreset;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const THERMAL_LABEL_PRESETS: LabelPresetOption[] = [
  { value: '38x25', label: '38 × 25 mm (1.5" × 1" — Compact Tube)', widthMm: 38, heightMm: 25 },
  { value: '40x20', label: '40 × 20 mm (Slim Tube / Slide)', widthMm: 40, heightMm: 20 },
  { value: '40x25', label: '40 × 25 mm (Small Vacutainer)', widthMm: 40, heightMm: 25 },
  { value: '50x25', label: '50 × 25 mm (Vacutainer Tube)', widthMm: 50, heightMm: 25 },
  { value: '50x30', label: '50 × 30 mm (Standard Blood Tube)', widthMm: 50, heightMm: 30 },
  { value: '50x38', label: '50 × 38 mm (2" × 1.5" — Medium Container)', widthMm: 50, heightMm: 38 },
  { value: '50x50', label: '50 × 50 mm (2" × 2" — Urine / Stool Cup)', widthMm: 50, heightMm: 50 },
  { value: '50x70', label: '50 × 70 mm (Large Requisition / Bottle)', widthMm: 50, heightMm: 70 },
  { value: '60x40', label: '60 × 40 mm (Hospital / Specimen Pouch)', widthMm: 60, heightMm: 40 },
  { value: '75x50', label: '75 × 50 mm (3" × 2" — Biopsy / Histopath Jar)', widthMm: 75, heightMm: 50 },
  { value: '100x50', label: '100 × 50 mm (4" × 2" — Wide Dispatch / B2B)', widthMm: 100, heightMm: 50 },
  { value: '100x75', label: '100 × 75 mm (4" × 3" — Large Parcel / Bag)', widthMm: 100, heightMm: 75 },
  { value: 'custom', label: 'Custom Size (mm)', widthMm: 50, heightMm: 25 },
];

export interface BarcodeLabelProps {
  value: string;
  patientName: string;
  patientMrn: string;
  patientGender?: string | null;
  patientAge?: string | number | null;
  specimen: string;
  container?: string | null;
  tests?: string | null;
  collectedAt?: string | null;
  size?: LabelPreset;
  /** Physical label width in mm (overrides preset default when provided, e.g. custom size). */
  widthMm?: number;
  /** Physical label height in mm (overrides preset default when provided, e.g. custom size). */
  heightMm?: number;
}

export function formatDemographics(gender?: string | null, age?: string | number | null): string {
  const g = gender
    ? gender.toUpperCase().startsWith('M')
      ? 'M'
      : gender.toUpperCase().startsWith('F')
        ? 'F'
        : gender.slice(0, 1).toUpperCase()
    : '';
  const a = age != null && age !== '' ? `${age}${typeof age === 'number' ? 'y' : ''}` : '';
  if (g && a) return `${g} · ${a}`;
  return g || a;
}

function formatLabelDate(collectedAt?: string | null): string {
  const iso = collectedAt ? collectedAt.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const bs = adToBs(iso);
  return bs ? bs.formatted : iso;
}

function compactSpecimen(specimen: string, container?: string | null): string {
  const shortSpec = specimen
    .replace(/^Blood\s*[—–-]\s*/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();
  const shortCont = container
    ? container.replace(/\s*\([^)]*\)\s*/g, ' ').split('/')[0]?.trim() ?? ''
    : '';
  if (shortCont && !shortSpec.toLowerCase().includes(shortCont.toLowerCase())) {
    return `${shortSpec} (${shortCont})`;
  }
  return shortSpec || specimen.trim();
}

function formatBottomLine(specimen: string, container?: string | null, tests?: string | null, mrn?: string): string {
  const spec = compactSpecimen(specimen, container);
  if (tests && tests.trim()) {
    return `${tests.trim()} · ${spec}`;
  }
  return mrn ? `${spec} · ${mrn}` : spec;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * A print-ready specimen label sized to physical direct-thermal label stocks.
 * Uses pure inline CSS (mm physical units) so it renders identically both in the
 * on-screen preview and in the standalone thermal print popup (which has no Tailwind).
 * Scales cleanly across all standard laboratory thermal roll sizes (38x25 up to 100x75 mm)
 * as well as custom user-entered dimensions.
 */
export function BarcodeLabel({
  value,
  patientName,
  patientMrn,
  patientGender,
  patientAge,
  specimen,
  container,
  tests,
  collectedAt,
  size = '50x25',
  widthMm: widthOverride,
  heightMm: heightOverride,
}: BarcodeLabelProps) {
  const t = useT();
  const svgRef = useRef<SVGSVGElement>(null);

  const presetInfo = THERMAL_LABEL_PRESETS.find((p) => p.value === size) ?? THERMAL_LABEL_PRESETS[3]!;
  const wMm = clamp(widthOverride ?? presetInfo.widthMm, 25, 110);
  const hMm = clamp(heightOverride ?? presetInfo.heightMm, 15, 150);

  const demoTag = formatDemographics(patientGender, patientAge);
  const dateLabel = formatLabelDate(collectedAt);
  const isLarge = hMm >= 45;
  const bottomLine = formatBottomLine(specimen, container, tests, isLarge ? undefined : patientMrn);

  // Proportional physical metrics in mm based on label size
  const padY = clamp(hMm * 0.05, 0.9, 3.2);
  const padX = clamp(wMm * 0.036, 1.4, 4.0);
  const barcodeHeightMm = clamp(hMm * 0.32, 6.2, 22);
  const barcodeMaxWidthMm = Math.max(20, wMm - padX * 2 - 2.4);
  const nameFontMm = clamp(Math.min(wMm * 0.049, hMm * 0.1), 2.1, 4.2);
  const codeFontMm = clamp(Math.min(wMm * 0.045, hMm * 0.092), 1.95, 3.6);
  const bodyFontMm = clamp(Math.min(wMm * 0.042, hMm * 0.085), 1.85, 3.4);
  const nameMaxWidthMm = Math.max(18, wMm - padX * 2 - (demoTag ? 11 : 0));

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const pxHeight = Math.round(barcodeHeightMm * 3.2);
      JsBarcode(svg, value, {
        format: 'CODE128',
        displayValue: false,
        margin: 0,
        height: pxHeight,
        width: wMm >= 70 ? 1.8 : 1.4,
      });

      const w = parseFloat(svg.getAttribute('width') ?? '');
      const h = parseFloat(svg.getAttribute('height') ?? '');
      if (w > 0 && h > 0) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    } catch {
      /* invalid value — leave the SVG empty */
    }
  }, [value, barcodeHeightMm, wMm]);

  // Keep container 0.4mm shorter than physical page height to prevent blank trailing label feeds
  const safeHeightMm = Number(Math.max(14, hMm - 0.4).toFixed(1));

  return (
    <div
      style={{
        width: `${wMm}mm`,
        height: `${safeHeightMm}mm`,
        padding: `${padY.toFixed(1)}mm ${padX.toFixed(1)}mm`,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        overflow: 'hidden',
        background: '#ffffff',
        color: '#000000',
        fontFamily: 'Arial, Helvetica, sans-serif',
      }}
    >
      {/* Top Line: Patient Name & Age/Sex centered */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.2mm',
          fontSize: `${nameFontMm.toFixed(2)}mm`,
          lineHeight: 1.15,
          fontWeight: 700,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: `${nameMaxWidthMm.toFixed(1)}mm` }}>
          {patientName}
        </span>
        {demoTag && <span style={{ flexShrink: 0, fontWeight: 700 }}>{demoTag}</span>}
      </div>

      {/* Center: Crisp Code-128 Barcode with clean left/right quiet zones */}
      <div
        style={{
          width: '100%',
          padding: '0.2mm 1.2mm',
          boxSizing: 'border-box',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <svg
          ref={svgRef}
          style={{
            height: `${barcodeHeightMm.toFixed(1)}mm`,
            width: '100%',
            maxWidth: `${barcodeMaxWidthMm.toFixed(1)}mm`,
            display: 'block',
          }}
          role="img"
          aria-label={t('Barcode {value}', { value })}
        />
      </div>

      {/* Below Barcode: Sample/Accession ID (left) + Nepali BS Date (right) */}
      <div
        style={{
          width: '100%',
          padding: '0 0.6mm',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: `${codeFontMm.toFixed(2)}mm`,
          lineHeight: 1.1,
          fontWeight: 700,
          fontFamily: 'Consolas, "Courier New", monospace',
        }}
      >
        <span>{value}</span>
        <span>{dateLabel}</span>
      </div>

      {/* Bottom: Full Test / Specimen info (wraps cleanly, never cut off) */}
      {isLarge ? (
        <div
          style={{
            width: '100%',
            textAlign: 'center',
            fontSize: `${bodyFontMm.toFixed(2)}mm`,
            lineHeight: 1.25,
            wordBreak: 'break-word',
          }}
        >
          <div style={{ fontWeight: 700 }}>{bottomLine}</div>
          {container && !bottomLine.toLowerCase().includes(container.toLowerCase()) && (
            <div style={{ fontSize: `${(bodyFontMm * 0.9).toFixed(2)}mm` }}>{container}</div>
          )}
          <div
            style={{
              fontFamily: 'Consolas, "Courier New", monospace',
              fontSize: `${(bodyFontMm * 0.88).toFixed(2)}mm`,
              marginTop: '0.6mm',
            }}
          >
            MRN: {patientMrn}
          </div>
        </div>
      ) : (
        <div
          style={{
            width: '100%',
            textAlign: 'center',
            fontSize: `${bodyFontMm.toFixed(2)}mm`,
            lineHeight: 1.15,
            fontWeight: 600,
            wordBreak: 'break-word',
          }}
        >
          {bottomLine}
        </div>
      )}
    </div>
  );
}
