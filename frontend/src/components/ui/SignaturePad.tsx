import { useEffect, useRef, useState } from 'react';
import { Eraser, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/i18n';

export interface SignaturePadProps {
  onChange: (dataUrl: string | null) => void;
  height?: number;
  /** Optional header label (renders compact top bar with label + Clear button when provided). */
  label?: string;
}

interface Pt {
  x: number;
  y: number;
  t: number;
}

function FountainPenSvg({ drawing }: { drawing: boolean }) {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="drop-shadow-[0_3px_4px_rgba(15,23,42,0.28)]"
    >
      {/* Nib tip sits at (2, 34) — anchor point */}
      <path d="M2 34L6.2 25.4L10.6 29.8L2 34Z" fill="#0f172a" />
      <path d="M6.2 25.4L10.6 29.8L13.5 26.9L9.1 22.5L6.2 25.4Z" fill="#94a3b8" />
      {/* Gold collar ring */}
      <path d="M9.1 22.5L13.5 26.9L15.1 25.3L10.7 20.9L9.1 22.5Z" fill="#f59e0b" />
      {/* Pen barrel */}
      <path
        d="M10.7 20.9L15.1 25.3L31.4 9C32.7 7.7 32.7 5.6 31.4 4.3L31.7 4.6C30.4 3.3 28.3 3.3 27 4.6L10.7 20.9Z"
        fill={drawing ? '#0f766e' : '#1e293b'}
      />
      {/* Specular highlight on barrel */}
      <path d="M13.2 20.2L27.8 5.6" stroke="rgba(255,255,255,0.45)" strokeWidth="1.3" strokeLinecap="round" />
      {/* Pocket clip */}
      <path d="M22.5 8.5L28.5 2.5" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * HTML5 Canvas signature capture with animated fountain pen cursor, idle signing cue,
 * quadratic bezier ink smoothing, and velocity-sensitive stroke width.
 */
export function SignaturePad({ onChange, height = 144, label }: SignaturePadProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const lastPtRef = useRef<Pt | null>(null);
  const lastMidRef = useRef<{ x: number; y: number } | null>(null);
  const lastWidthRef = useRef(2.2);

  const [hasStroke, setHasStroke] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [penPos, setPenPos] = useState<{ x: number; y: number } | null>(null);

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

  const pointOf = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: performance.now() };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pointOf(e);
    setPenPos({ x: pt.x, y: pt.y });
    setIsDrawing(true);

    // Draw initial ink dot
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.25, 0, Math.PI * 2);
    ctx.fill();

    lastPtRef.current = pt;
    lastMidRef.current = { x: pt.x, y: pt.y };
    lastWidthRef.current = 2.4;
    drawingRef.current = true;
    hasStrokeRef.current = true;
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = pointOf(e);
    setPenPos({ x: pt.x, y: pt.y });

    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    const prev = lastPtRef.current;
    const prevMid = lastMidRef.current;
    if (!ctx || !prev || !prevMid) return;

    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.8) return;

    const dt = Math.max(1, pt.t - prev.t);
    const velocity = dist / dt; // px per ms
    // Faster strokes = slightly finer ink line; slower = fuller fountain ink
    const targetWidth = Math.max(1.5, Math.min(3.0, 2.85 - velocity * 0.75));
    const width = lastWidthRef.current * 0.65 + targetWidth * 0.35;
    lastWidthRef.current = width;

    const mid = { x: (prev.x + pt.x) / 2, y: (prev.y + pt.y) / 2 };
    ctx.strokeStyle = '#0f172a';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(prevMid.x, prevMid.y);
    ctx.quadraticCurveTo(prev.x, prev.y, mid.x, mid.y);
    ctx.stroke();

    lastPtRef.current = pt;
    lastMidRef.current = mid;
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setIsDrawing(false);
    lastPtRef.current = null;
    lastMidRef.current = null;
    if (hasStrokeRef.current && canvasRef.current) {
      onChange(canvasRef.current.toDataURL('image/png'));
    }
  };

  const handlePointerLeave = () => {
    if (drawingRef.current) {
      finishStroke();
    }
    setPenPos(null);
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
    setIsDrawing(false);
    onChange(null);
  };

  const showIdlePen = !hasStroke && !penPos;

  return (
    <div className="space-y-2">
      <style>{`
        @keyframes sigPenGlide {
          0%   { transform: translate(0px, 0px) rotate(-4deg); opacity: 0; }
          12%  { transform: translate(8px, -3px) rotate(-7deg); opacity: 1; }
          35%  { transform: translate(34px, -11px) rotate(-10deg); opacity: 1; }
          58%  { transform: translate(62px, 1px) rotate(-5deg); opacity: 1; }
          80%  { transform: translate(92px, -8px) rotate(-9deg); opacity: 1; }
          92%  { transform: translate(106px, -4px) rotate(-6deg); opacity: 0.9; }
          100% { transform: translate(112px, -10px) rotate(0deg); opacity: 0; }
        }
        @keyframes sigInkTrace {
          0%   { stroke-dashoffset: 130; opacity: 0; }
          12%  { opacity: 0.55; }
          84%  { stroke-dashoffset: 0; opacity: 0.55; }
          100% { stroke-dashoffset: 0; opacity: 0; }
        }
        @keyframes sigInkRipple {
          0%   { transform: translate(-50%, -50%) scale(0.5); opacity: 0.7; }
          100% { transform: translate(-50%, -50%) scale(2.1); opacity: 0; }
        }
      `}</style>

      {label && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-foreground">{label}</span>
          <button
            type="button"
            onClick={clear}
            disabled={!hasStroke}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
          >
            <Eraser className="h-3 w-3" aria-hidden />
            {t('Clear')}
          </button>
        </div>
      )}

      <div
        className={`relative overflow-hidden rounded-xl border border-dashed bg-white shadow-inner transition-colors ${
          isDrawing
            ? 'border-teal-500 ring-2 ring-teal-500/15'
            : hasStroke
              ? 'border-emerald-500/50'
              : 'border-slate-300 dark:border-slate-600'
        }`}
      >
        <canvas
          ref={canvasRef}
          style={{ height }}
          className="relative z-10 block w-full cursor-none touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={handlePointerLeave}
        />

        {/* Signature baseline */}
        <div className="pointer-events-none absolute inset-x-5 bottom-6 flex items-end gap-2 border-b border-slate-200 pb-1">
          <span className="select-none font-serif text-sm leading-none text-slate-300">×</span>
        </div>

        {/* Idle animated pen & flourish cue before signing */}
        {showIdlePen && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4">
            <div className="relative h-12 w-36">
              <svg
                className="absolute bottom-1 left-2 h-8 w-32 overflow-visible"
                viewBox="0 0 120 32"
                fill="none"
              >
                <path
                  d="M2 24 C 14 6, 26 6, 36 18 C 46 29, 58 6, 72 16 C 84 24, 96 10, 112 14"
                  stroke="#0f766e"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="130"
                  style={{ animation: 'sigInkTrace 2.8s ease-in-out infinite' }}
                />
              </svg>
              <div
                className="absolute bottom-2 left-0"
                style={{ animation: 'sigPenGlide 2.8s ease-in-out infinite' }}
              >
                <FountainPenSvg drawing />
              </div>
            </div>
            <span className="mt-0.5 text-xs text-slate-400">
              {t('Sign here with mouse, finger, or stylus')}
            </span>
          </div>
        )}

        {/* Live tracking animated fountain pen cursor */}
        {penPos && (
          <div
            className="pointer-events-none absolute left-0 top-0 z-20 will-change-transform"
            style={{
              transform: `translate3d(${penPos.x - 2}px, ${penPos.y - 34}px, 0) ${
                isDrawing ? 'rotate(-8deg) scale(0.95)' : 'translateY(-4px) rotate(4deg)'
              }`,
              transformOrigin: '2px 34px',
              transition: 'transform 75ms ease-out',
            }}
          >
            {isDrawing && (
              <span
                className="absolute left-[2px] top-[34px] h-3.5 w-3.5 rounded-full bg-teal-500/40"
                style={{ animation: 'sigInkRipple 550ms ease-out infinite' }}
              />
            )}
            <FountainPenSvg drawing={isDrawing} />
          </div>
        )}
      </div>

      {!label && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            {hasStroke ? t('Signature captured') : t('Draw inside the box above')}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={!hasStroke}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            {t('Clear')}
          </Button>
        </div>
      )}
    </div>
  );
}
