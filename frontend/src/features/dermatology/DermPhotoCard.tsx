import { useEffect, useState } from 'react';
import { Download, Eye, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';
import type { DermPhoto } from './types';

export const PHASE_TONES: Record<string, 'info' | 'success' | 'warning' | 'neutral'> = {
  BEFORE: 'warning',
  AFTER: 'success',
  DERMOSCOPY: 'info',
  FOLLOW_UP: 'neutral',
};

export function DermBlobImage({ photoId, alt, className }: { photoId: number; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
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

  if (loading) {
    return (
      <div className={`flex items-center justify-center bg-surface-muted ${className ?? 'h-48 w-full'}`}>
        <Spinner className="h-5 w-5 text-rose-500" />
      </div>
    );
  }
  if (!url) {
    return (
      <div className={`flex items-center justify-center bg-surface-muted text-xs text-muted ${className ?? 'h-48 w-full'}`}>
        Unavailable
      </div>
    );
  }
  return <img src={url} alt={alt} className={className} />;
}

export function DermPhotoCard({
  photo,
  canDelete,
  onDelete,
}: {
  photo: DermPhoto;
  canDelete?: boolean;
  onDelete?: (id: number) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = await dermatologyApi.photos.getBlobUrl(photo.id);
      const a = document.createElement('a');
      a.href = url;
      const safeName = `${photo.patientName.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${photo.phase}_${photo.takenDate}.jpg`;
      a.download = safeName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div className="group overflow-hidden rounded-xl border border-border bg-surface shadow-sm transition-shadow hover:shadow-md">
        <div
          onClick={() => {
            setZoom(1);
            setOpen(true);
          }}
          className="relative h-48 cursor-pointer overflow-hidden bg-surface-muted"
        >
          <DermBlobImage
            photoId={photo.id}
            alt={photo.caption || photo.fileName}
            className="h-48 w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
          <div className="absolute left-2.5 top-2.5">
            <Badge tone={PHASE_TONES[photo.phase] ?? 'neutral'}>{photo.phase.replace('_', ' ')}</Badge>
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-900 shadow">
              <Eye className="h-3.5 w-3.5" />
              {t('Inspect & Zoom')}
            </span>
          </div>
        </div>
        <div className="flex items-start justify-between gap-2 p-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">
              {photo.bodyArea || t('Clinical capture')}
            </div>
            <div className="truncate text-xs text-muted">
              {photo.patientName} {photo.patientMrn ? `· ${photo.patientMrn}` : ''}
            </div>
            <div className="mt-1 text-[11px] text-muted">{photo.takenDate}</div>
            {photo.caption && <p className="mt-1 line-clamp-2 text-xs text-foreground/80">{photo.caption}</p>}
          </div>
          {canDelete && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(photo.id)}
              className="rounded-md p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-600"
              title={t('Delete photo')}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${photo.phase.replace('_', ' ')} · ${photo.bodyArea || photo.patientName}`}
        size="xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted/50 p-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.5) * 10) / 10))}
                title={t('Zoom out')}
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden />
              </Button>
              {[1, 1.5, 2, 3].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setZoom(level)}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                    zoom === level ? 'bg-rose-600 text-white' : 'text-muted hover:text-foreground'
                  }`}
                >
                  {level}×
                </button>
              ))}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={zoom >= 3}
                onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.5) * 10) / 10))}
                title={t('Zoom in')}
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </div>

            <Button type="button" size="sm" variant="secondary" loading={downloading} onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" aria-hidden />
              {t('Download Image')}
            </Button>
          </div>

          <div className="max-h-[70vh] overflow-auto rounded-xl border border-border bg-black/95">
            <div
              className="flex min-h-[320px] items-center justify-center transition-transform duration-150 origin-top-left"
              style={{
                width: `${zoom * 100}%`,
              }}
            >
              <DermBlobImage
                photoId={photo.id}
                alt={photo.caption || photo.fileName}
                className="max-h-[68vh] w-full object-contain"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {photo.patientName} ({photo.patientMrn || 'WALK-IN'}) · {photo.takenDate}
            </span>
            <span>{photo.caption || photo.fileName}</span>
          </div>
        </div>
      </Modal>
    </>
  );
}
