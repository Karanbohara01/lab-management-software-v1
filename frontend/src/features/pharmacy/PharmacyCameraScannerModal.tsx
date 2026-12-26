import { useEffect, useRef, useState } from 'react';
import { Camera, Flashlight, FlashlightOff, Keyboard, ScanLine, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useT } from '@/i18n';
import { playScanSuccessSound } from './posAudio';

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorCtor;
  }
}

export interface PharmacyCameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
  subtitle?: string;
}

/**
 * Mobile-native slide-up camera barcode scanner sheet.
 * Uses the phone's rear camera + built-in BarcodeDetector (Chrome/Edge/Android) with live
 * torch toggle, animated scan reticle, and an always-available manual code entry fallback
 * for browsers without BarcodeDetector (e.g. iOS Safari / desktop).
 */
export function PharmacyCameraScannerModal({
  open,
  onClose,
  onDetected,
  title,
  subtitle,
}: PharmacyCameraScannerModalProps) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectRef = useRef<number>(0);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectorSupported, setDetectorSupported] = useState<boolean>(true);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCameraError(null);
    setTorchOn(false);
    setTorchSupported(false);

    const hasDetector = typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function';
    setDetectorSupported(hasDetector);

    const stopCamera = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(t('Camera access is unavailable on this browser. Enter barcode manually below.'));
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;

        // Detect flashlight / torch capability on rear camera
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          if (caps.torch) setTorchSupported(true);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        if (hasDetector && window.BarcodeDetector) {
          const detector = new window.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code', 'data_matrix'],
          });

          const scanLoop = async () => {
            if (cancelled) return;
            const now = Date.now();
            if (now - lastDetectRef.current > 180 && videoRef.current && videoRef.current.readyState >= 2) {
              lastDetectRef.current = now;
              try {
                const hits = await detector.detect(videoRef.current);
                const raw = hits[0]?.rawValue?.trim();
                if (raw) {
                  playScanSuccessSound();
                  stopCamera();
                  onDetected(raw);
                  onClose();
                  return;
                }
              } catch {
                // Ignore transient frame decode errors
              }
            }
            rafRef.current = requestAnimationFrame(() => {
              void scanLoop();
            });
          };

          rafRef.current = requestAnimationFrame(() => {
            void scanLoop();
          });
        }
      } catch {
        if (!cancelled) {
          setCameraError(t('Could not open rear camera. Allow camera permission or type the barcode below.'));
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, onClose, onDetected, t]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // Torch unsupported on this camera
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    playScanSuccessSound();
    setManualCode('');
    onDetected(cleaned);
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title ?? t('Scan Medicine Barcode')}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl sm:rounded-2xl"
      >
        {/* Native Bottom Sheet Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ScanLine className="h-5 w-5" aria-hidden />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-foreground truncate">
                {title ?? t('Scan Medicine Barcode')}
              </h3>
              <p className="text-[11px] text-muted truncate">
                {subtitle ?? t('Point camera at strip/box barcode or QR code')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                  torchOn
                    ? 'border-warning bg-warning/15 text-warning'
                    : 'border-border bg-surface-muted text-muted-foreground'
                }`}
                aria-label={t('Toggle flashlight')}
              >
                {torchOn ? <Flashlight className="h-4 w-4" /> : <FlashlightOff className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-muted text-muted-foreground hover:text-foreground"
              aria-label={t('Close scanner')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Camera Preview Viewport */}
        <div className="p-4 space-y-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-950">
            {cameraError ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-300">
                <Camera className="h-8 w-8 text-slate-500" aria-hidden />
                <p className="max-w-xs leading-relaxed">{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-full w-full object-cover"
                />
                {/* Crisp Corner Reticle */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-40 w-64 rounded-2xl border border-white/25 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
                    <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] border-sky-400" />
                    <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] border-sky-400" />
                    <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-sky-400" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-sky-400" />
                    <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
                  </div>
                </div>
                {!detectorSupported && (
                  <div className="absolute inset-x-3 bottom-3 rounded-xl bg-slate-900/85 px-3 py-2 text-center text-[11px] text-slate-200 backdrop-blur-sm">
                    {t('Auto-barcode decode is not supported in this browser — type the code below.')}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Instant Manual Code Entry Fallback */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <Keyboard className="h-3.5 w-3.5" aria-hidden />
              {t('Or enter barcode / medicine name')}
            </label>
            <div className="flex items-center gap-2">
              <Input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t('e.g. 8901234567890 or Paracetamol')}
                className="h-11 flex-1 rounded-xl text-sm"
              />
              <Button type="submit" size="sm" className="h-11 rounded-xl px-4 font-bold">
                {t('Find')}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
