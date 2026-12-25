import { useCallback, useEffect, useRef, useState } from 'react';
import { Columns2, Maximize2, MoveHorizontal } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';
import type { DermPhoto } from './types';

function usePhotoBlobUrl(photoId: number | null) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!photoId) {
      setUrl(null);
      setLoading(false);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    setLoading(true);
    dermatologyApi.photos
      .getBlobUrl(photoId)
      .then((res) => {
        objectUrl = res;
        if (active) setUrl(res);
        else URL.revokeObjectURL(res);
      })
      .catch(() => {
        if (active) setUrl(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId]);

  return { url, loading };
}

interface BeforeAfterSliderProps {
  before: DermPhoto;
  after: DermPhoto;
  heightClass?: string;
}

/**
 * Interactive mouse + touch draggable Before/After split-curtain comparison viewer
 * with side-by-side mode toggle and full-screen lightbox inspection.
 */
export function BeforeAfterSlider({ before, after, heightClass = 'h-72 sm:h-80' }: BeforeAfterSliderProps) {
  const t = useT();
  const [position, setPosition] = useState(50);
  const [mode, setMode] = useState<'slider' | 'side-by-side'>('slider');
  const [fullscreen, setFullscreen] = useState(false);

  const beforeBlob = usePhotoBlobUrl(before.id);
  const afterBlob = usePhotoBlobUrl(after.id);

  const renderSliderStage = (stageHeight: string) => (
    <InteractiveCurtain
      before={before}
      after={after}
      beforeUrl={beforeBlob.url}
      afterUrl={afterBlob.url}
      loading={beforeBlob.loading || afterBlob.loading}
      position={position}
      onPositionChange={setPosition}
      heightClass={stageHeight}
    />
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Badge tone="warning">
            {before.phase.replace('_', ' ')} · {before.takenDate}
          </Badge>
          <span className="text-muted">vs</span>
          <Badge tone="success">
            {after.phase.replace('_', ' ')} · {after.takenDate}
          </Badge>
          {(before.bodyArea || after.bodyArea) && (
            <span className="text-muted">· {before.bodyArea || after.bodyArea}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-border bg-surface-muted/50 p-0.5">
            <button
              type="button"
              onClick={() => setMode('slider')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                mode === 'slider' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
              }`}
            >
              <MoveHorizontal className="h-3 w-3" aria-hidden />
              {t('Slider')}
            </button>
            <button
              type="button"
              onClick={() => setMode('side-by-side')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                mode === 'side-by-side' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
              }`}
            >
              <Columns2 className="h-3 w-3" aria-hidden />
              {t('Side-by-Side')}
            </button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setFullscreen(true)} title={t('Full-screen compare')}>
            <Maximize2 className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      </div>

      {mode === 'slider' ? (
        renderSliderStage(heightClass)
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-amber-500/35 bg-surface-muted">
            <div className="flex items-center justify-between bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <span>{before.phase.replace('_', ' ')} · {before.takenDate}</span>
              <span className="truncate font-normal">{before.bodyArea || before.caption || ''}</span>
            </div>
            {beforeBlob.loading ? (
              <div className={`flex items-center justify-center ${heightClass}`}>
                <Spinner className="h-5 w-5 text-rose-500" />
              </div>
            ) : beforeBlob.url ? (
              <img src={beforeBlob.url} alt="Before" className={`w-full object-cover ${heightClass}`} />
            ) : (
              <div className={`flex items-center justify-center text-xs text-muted ${heightClass}`}>{t('Unavailable')}</div>
            )}
          </div>
          <div className="overflow-hidden rounded-xl border border-emerald-500/35 bg-surface-muted">
            <div className="flex items-center justify-between bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <span>{after.phase.replace('_', ' ')} · {after.takenDate}</span>
              <span className="truncate font-normal">{after.bodyArea || after.caption || ''}</span>
            </div>
            {afterBlob.loading ? (
              <div className={`flex items-center justify-center ${heightClass}`}>
                <Spinner className="h-5 w-5 text-rose-500" />
              </div>
            ) : afterBlob.url ? (
              <img src={afterBlob.url} alt="After" className={`w-full object-cover ${heightClass}`} />
            ) : (
              <div className={`flex items-center justify-center text-xs text-muted ${heightClass}`}>{t('Unavailable')}</div>
            )}
          </div>
        </div>
      )}

      <Modal
        open={fullscreen}
        onClose={() => setFullscreen(false)}
        title={`${before.patientName} · ${t('Before & After Comparison')}`}
        size="xl"
      >
        <div className="space-y-3">
          {renderSliderStage('h-[65vh]')}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>{t('Drag handle left or right to compare clinical progress')}</span>
            <span>
              {before.phase} ({before.takenDate}) → {after.phase} ({after.takenDate})
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function InteractiveCurtain({
  before,
  after,
  beforeUrl,
  afterUrl,
  loading,
  position,
  onPositionChange,
  heightClass,
}: {
  before: DermPhoto;
  after: DermPhoto;
  beforeUrl: string | null;
  afterUrl: string | null;
  loading: boolean;
  position: number;
  onPositionChange: (next: number) => void;
  heightClass: string;
}) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      onPositionChange(Math.max(2, Math.min(98, Math.round(pct * 10) / 10)));
    },
    [onPositionChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  if (loading) {
    return (
      <div className={`flex items-center justify-center rounded-xl border border-border bg-surface-muted ${heightClass}`}>
        <Spinner className="h-6 w-6 text-rose-500" />
      </div>
    );
  }

  if (!beforeUrl || !afterUrl) {
    return (
      <div className={`flex items-center justify-center rounded-xl border border-border bg-surface-muted text-xs text-muted ${heightClass}`}>
        {t('Unable to load comparison photos')}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label={t('Before and after image comparison slider')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') onPositionChange(Math.max(2, position - 5));
        else if (e.key === 'ArrowRight') onPositionChange(Math.min(98, position + 5));
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full select-none overflow-hidden rounded-xl border border-border bg-slate-950 touch-none cursor-ew-resize ${heightClass}`}
    >
      {/* Underlying AFTER photo */}
      <img
        src={afterUrl}
        alt={`After ${after.takenDate}`}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain sm:object-cover"
      />

      {/* Clipped BEFORE photo */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <img
          src={beforeUrl}
          alt={`Before ${before.takenDate}`}
          draggable={false}
          className="h-full w-full object-contain sm:object-cover"
        />
      </div>

      {/* Corner phase pills */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-amber-600/90 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white shadow">
        {before.phase.replace('_', ' ')} · {before.takenDate}
      </div>
      <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-emerald-600/90 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white shadow">
        {after.phase.replace('_', ' ')} · {after.takenDate}
      </div>

      {/* Vertical divider line & draggable handle */}
      <div
        className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-900/85 text-white shadow-lg">
          <MoveHorizontal className="h-4 w-4" aria-hidden />
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
        {t('Drag to compare')}
      </div>
    </div>
  );
}
