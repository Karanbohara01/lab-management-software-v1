import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/i18n';

export interface SignaturePadProps {
  onChange: (dataUrl: string | null) => void;
  height?: number;
}

/**
 * Lightweight HTML5 Canvas signature capture supporting touch, stylus, and mouse via Pointer Events.
 * Shared by every consent form that is signed on a tablet (dermatology, dental); the caller receives
 * a PNG data URL after each completed stroke and `null` when the pad is cleared.
 */
export function SignaturePad({ onChange, height = 140 }: SignaturePadProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 480;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#0f172a';
    }
  }, [height]);

  const pointOf = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pointOf(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
    drawingRef.current = true;
    hasStrokeRef.current = true;
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = pointOf(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (hasStrokeRef.current && canvasRef.current) {
      onChange(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    hasStrokeRef.current = false;
    setHasStroke(false);
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white shadow-inner transition-colors focus-within:border-primary/60 dark:border-slate-600">
        <canvas
          ref={canvasRef}
          style={{ height }}
          className="relative z-10 block w-full cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        <div className="pointer-events-none absolute inset-x-5 bottom-6 flex items-end gap-2 border-b border-slate-200 pb-1">
          <span className="select-none font-serif text-sm leading-none text-slate-300">×</span>
        </div>
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-slate-400">
            {t('Sign here with mouse, finger, or stylus')}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          {hasStroke ? t('Signature captured') : t('Draw inside the box above')}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={!hasStroke}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          {t('Clear')}
        </Button>
      </div>
    </div>
  );
}
