import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';

interface BarcodeProps {
  value: string;
  label?: string;
  height?: number;
}

/** Crisp 1D Code-128 SVG barcode for A4 clinical reports (Report #, Accession #, Case #). */
export function Code128Barcode({ value, label, height = 34 }: BarcodeProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width: 1.15,
        height,
        displayValue: true,
        fontSize: 10,
        font: 'monospace',
        margin: 2,
        background: 'transparent',
        lineColor: '#111827',
      });
    } catch {
      // ignore invalid barcode characters
    }
  }, [value, height]);

  if (!value) return null;

  return (
    <div className="inline-flex flex-col items-center max-w-full">
      <svg ref={svgRef} className="w-full max-w-[180px] h-auto" aria-label={`Barcode ${value}`} />
      {label && <span className="mt-0.5 text-[9px] font-mono text-gray-500 text-center">{label}</span>}
    </div>
  );
}

interface QrProps {
  value: string;
  caption?: string;
  size?: number;
}

/** Crisp 2D QR code for online report verification / quick case lookup. */
export function CompactQrCode({ value, caption, size = 68 }: QrProps) {
  const [dataUri, setDataUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!value) return;
    QRCode.toDataURL(value, { margin: 0, width: size * 2, errorCorrectionLevel: 'M' })
      .then((uri) => {
        if (!cancelled) setDataUri(uri);
      })
      .catch(() => {
        if (!cancelled) setDataUri(null);
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUri) return null;

  return (
    <div className="inline-flex flex-col items-center">
      <img src={dataUri} alt={caption || 'QR Code'} style={{ width: size, height: size }} />
      {caption && <span className="mt-0.5 text-[9px] font-medium text-gray-600">{caption}</span>}
    </div>
  );
}
