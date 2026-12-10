import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { adToBs } from '@/lib/nepaliDate';
import { useT } from '@/i18n';

export type LabelPreset = '50x25' | '50x30' | '50x70';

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
  // Shorten verbose labels like "Blood — Serum (gel/red)" + "SST / Plain (Red / Yellow)"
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

/**
 * A print-ready specimen label sized to physical direct-thermal label stocks.
 * Uses pure inline CSS (mm physical units) so it renders identically both in the
 * on-screen preview and in the standalone thermal print popup (which has no Tailwind).
 *
 * Supports:
 * - 50x25mm: Compact vacutainer blood collection tube standard (2" x 1")
 * - 50x30mm: Standard blood & aliquot tube
 * - 50x70mm: Large bottle / specimen requisition container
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
}: BarcodeLabelProps) {
  const t = useT();
  const svgRef = useRef<SVGSVGElement>(null);
  const demoTag = formatDemographics(patientGender, patientAge);
  const dateLabel = formatLabelDate(collectedAt);
  const specimenLine = formatBottomLine(specimen, container, tests, patientMrn);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const barcodeHeight = size === '50x25' ? 26 : size === '50x30' ? 32 : 44;
      JsBarcode(svg, value, {
        format: 'CODE128',
        displayValue: false,
        margin: 0,
        height: barcodeHeight,
        width: 1.4,
      });

      const w = parseFloat(svg.getAttribute('width') ?? '');
      const h = parseFloat(svg.getAttribute('height') ?? '');
      if (w > 0 && h > 0) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    } catch {
      /* invalid value — leave the SVG empty */
    }
  }, [value, size]);

  if (size === '50x25') {
    return (
      <div
        style={{
          width: '50mm',
          height: '24.6mm',
          padding: '1.2mm 1.8mm 1mm 1.8mm',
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
            fontSize: '2.45mm',
            lineHeight: 1.15,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '35mm' }}>{patientName}</span>
          {demoTag && <span style={{ flexShrink: 0, fontWeight: 700 }}>{demoTag}</span>}
        </div>

        {/* Center: Crisp Code-128 Barcode with clean left/right quiet zones */}
        <div style={{ width: '100%', padding: '0.2mm 1.8mm', boxSizing: 'border-box', display: 'flex', justifyContent: 'center' }}>
          <svg
            ref={svgRef}
            style={{ height: '7.8mm', width: '100%', maxWidth: '42mm', display: 'block' }}
            role="img"
            aria-label={t('Barcode {value}', { value })}
          />
        </div>

        {/* Below Barcode: Sample/Accession ID (left) + Nepali BS Date (right) */}
        <div
          style={{
            width: '100%',
            padding: '0 0.8mm',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '2.3mm',
            lineHeight: 1.1,
            fontWeight: 700,
            fontFamily: 'Consolas, "Courier New", monospace',
          }}
        >
          <span>{value}</span>
          <span>{dateLabel}</span>
        </div>

        {/* Bottom Line: Full Test / Specimen info (wraps cleanly up to 2 lines, never cut off) */}
        <div
          style={{
            width: '100%',
            textAlign: 'center',
            fontSize: '2.1mm',
            lineHeight: 1.15,
            fontWeight: 600,
            wordBreak: 'break-word',
          }}
        >
          {specimenLine}
        </div>
      </div>
    );
  }

  if (size === '50x30') {
    return (
      <div
        style={{
          width: '50mm',
          height: '29.6mm',
          padding: '2mm 2.5mm',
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
        <div
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1.5mm',
            fontSize: '2.7mm',
            lineHeight: 1.15,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '34mm' }}>{patientName}</span>
          {demoTag && <span style={{ flexShrink: 0 }}>{demoTag}</span>}
        </div>

        <div style={{ width: '100%', padding: '0.4mm 2mm', boxSizing: 'border-box', display: 'flex', justifyContent: 'center' }}>
          <svg
            ref={svgRef}
            style={{ height: '11mm', width: '100%', maxWidth: '41mm', display: 'block' }}
            role="img"
            aria-label={t('Barcode {value}', { value })}
          />
        </div>

        <div
          style={{
            width: '100%',
            padding: '0 1mm',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '2.5mm',
            lineHeight: 1.1,
            fontWeight: 700,
            fontFamily: 'Consolas, "Courier New", monospace',
          }}
        >
          <span>{value}</span>
          <span>{dateLabel}</span>
        </div>

        <div
          style={{
            width: '100%',
            textAlign: 'center',
            fontSize: '2.3mm',
            lineHeight: 1.15,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {specimenLine}
        </div>
      </div>
    );
  }

  // Default: 50x70mm
  return (
    <div
      style={{
        width: '50mm',
        height: '69.4mm',
        padding: '3mm',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: '2.2mm',
        overflow: 'hidden',
        background: '#ffffff',
        color: '#000000',
        fontFamily: 'Arial, Helvetica, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5mm',
          fontSize: '3.2mm',
          fontWeight: 700,
          textAlign: 'center',
        }}
      >
        <span>{patientName}</span>
        {demoTag && <span>{demoTag}</span>}
      </div>

      <svg
        ref={svgRef}
        style={{ height: '19mm', width: '100%', maxWidth: '42mm', display: 'block' }}
        role="img"
        aria-label={t('Barcode {value}', { value })}
      />

      <div
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '3mm',
          fontWeight: 700,
          fontFamily: 'Consolas, "Courier New", monospace',
        }}
      >
        <span>{value}</span>
        <span>{dateLabel}</span>
      </div>

      <div style={{ width: '100%', textAlign: 'center', fontSize: '2.8mm', lineHeight: 1.3 }}>
        <div style={{ fontWeight: 600 }}>{specimen}</div>
        {container && <div>{container}</div>}
        <div style={{ fontFamily: 'Consolas, "Courier New", monospace', marginTop: '1mm' }}>MRN: {patientMrn}</div>
      </div>
    </div>
  );
}
