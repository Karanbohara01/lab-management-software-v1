import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Contrast,
  Image as ImageIcon,
  ScanLine,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { dentalApi } from './api';
import type { DentalClinicalPhoto, DentalPhotoModality } from './types';

const MODALITIES: { value: DentalPhotoModality; label: string; badge: string }[] = [
  { value: 'IOPA_XRAY', label: 'IOPA / RVG X-Ray', badge: 'bg-slate-800 text-white' },
  { value: 'OPG', label: 'OPG Panoramic', badge: 'bg-indigo-600 text-white' },
  { value: 'CBCT', label: 'CBCT 3D Slice', badge: 'bg-violet-600 text-white' },
  { value: 'BITEWING', label: 'Bitewing', badge: 'bg-slate-700 text-white' },
  { value: 'INTRAORAL_PHOTO', label: 'Intraoral Photo', badge: 'bg-sky-600 text-white' },
  { value: 'SMILE_BEFORE', label: 'Smile Before', badge: 'bg-amber-600 text-white' },
  { value: 'SMILE_AFTER', label: 'Smile After', badge: 'bg-emerald-600 text-white' },
];

function DentalPhotoThumb({
  photo,
  onOpen,
  onDelete,
  canDelete,
}: {
  photo: DentalClinicalPhoto;
  onOpen: (url: string) => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    dentalApi.photos
      .fetchBlob(photo.id)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [photo.id]);

  const modMeta = MODALITIES.find((m) => m.value === photo.modality);

  return (
    <div className="group overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-all hover:border-foreground/25">
      <div className="relative aspect-[4/3] bg-slate-950/90 overflow-hidden">
        {url ? (
          <img
            src={url}
            alt={photo.caption || photo.fileName}
            onClick={() => onOpen(url)}
            className="h-full w-full object-cover cursor-pointer transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : failed ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">Preview unavailable</div>
        ) : (
          <div className="h-full w-full animate-pulse bg-surface-muted" />
        )}

        <div className="absolute left-2 top-2 flex items-center gap-1">
          <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide', modMeta?.badge ?? 'bg-slate-800 text-white')}>
            {modMeta?.label ?? photo.modality}
          </span>
          {photo.toothNumber && (
            <span className="rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
              #{photo.toothNumber}
            </span>
          )}
        </div>

        <div className="absolute right-2 top-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          {url && (
            <button
              type="button"
              onClick={() => onOpen(url)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/70 text-white hover:bg-black cursor-pointer"
              title="Open fullscreen"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/70 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
              title="Delete image"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-2.5 space-y-0.5">
        <p className="text-xs font-semibold text-foreground truncate">{photo.caption || photo.fileName}</p>
        <p className="text-[11px] text-muted-foreground tabular-nums">
          {photo.takenDate} · {(photo.fileSizeBytes / 1024).toFixed(0)} KB
        </p>
      </div>
    </div>
  );
}

export function DentalPhotoGalleryPanel({
  visitId,
  patientId,
  photos,
  canEdit,
  onUploaded,
}: {
  visitId: number;
  patientId: number | null;
  photos: DentalClinicalPhoto[];
  canEdit: boolean;
  onUploaded: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [modality, setModality] = useState<DentalPhotoModality>('IOPA_XRAY');
  const [toothNumber, setToothNumber] = useState('');
  const [caption, setCaption] = useState('');
  const [filterMod, setFilterMod] = useState<string>('ALL');
  const [uploading, setUploading] = useState(false);

  const [lightbox, setLightbox] = useState<{ photo: DentalClinicalPhoto; url: string } | null>(null);
  const [invertXray, setInvertXray] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('visitId', String(visitId));
      if (patientId) fd.append('patientId', String(patientId));
      fd.append('modality', modality);
      if (toothNumber.trim()) fd.append('toothNumber', toothNumber.trim());
      if (caption.trim()) fd.append('caption', caption.trim());
      fd.append('file', file);
      await dentalApi.photos.upload(fd);
      toast.success(t('Dental image uploaded'));
      setToothNumber('');
      setCaption('');
      if (fileRef.current) fileRef.current.value = '';
      onUploaded();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to upload image'));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await dentalApi.photos.remove(id);
      toast.success(t('Image deleted'));
      onUploaded();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to delete image'));
    }
  };

  const visiblePhotos = filterMod === 'ALL' ? photos : photos.filter((p) => p.modality === filterMod);

  return (
    <div className="space-y-4">
      {/* Upload Bar */}
      {canEdit && (
        <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
                <ScanLine className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-foreground">{t('Upload Dental X-Ray / Intraoral Photo')}</h3>
                <p className="text-[11px] text-muted-foreground">
                  {t('Attach RVG/IOPA, OPG, CBCT slices, or before/after smile photos (JPEG, PNG, WebP · max 10 MB)')}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-foreground">{t('Modality')}</label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as DentalPhotoModality)}
                className="w-full h-9 rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                {MODALITIES.map((m) => (
                  <option key={m.value} value={m.value}>{t(m.label)}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Input
                label={t('Tooth #')}
                placeholder="e.g. 36"
                value={toothNumber}
                onChange={(e) => setToothNumber(e.target.value)}
              />
            </div>
            <div className="sm:col-span-4">
              <Input
                label={t('Clinical Caption')}
                placeholder={t('e.g. Pre-op working length / Periapical lesion')}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button
                type="button"
                variant="primary"
                loading={uploading}
                onClick={() => fileRef.current?.click()}
                className="w-full h-9 gap-1.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                {t('Choose & Upload')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilterMod('ALL')}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors',
            filterMod === 'ALL'
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-border bg-surface text-muted-foreground hover:text-foreground',
          )}
        >
          {t('All Images')} ({photos.length})
        </button>
        {MODALITIES.map((m) => {
          const count = photos.filter((p) => p.modality === m.value).length;
          if (count === 0) return null;
          return (
            <button
              key={m.value}
              type="button"
              onClick={() => setFilterMod(m.value)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors',
                filterMod === m.value
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface text-muted-foreground hover:text-foreground',
              )}
            >
              {t(m.label)} ({count})
            </button>
          );
        })}
      </div>

      {/* Gallery Grid */}
      {visiblePhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted text-muted-foreground">
            <Camera className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">{t('No X-rays or clinical photos yet')}</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {t('Upload RVG/IOPA periapicals, OPG panoramics, or before/after smile photos directly to this patient chart.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visiblePhotos.map((photo) => (
            <DentalPhotoThumb
              key={photo.id}
              photo={photo}
              canDelete={canEdit}
              onOpen={(url) => {
                setInvertXray(false);
                setLightbox({ photo, url });
              }}
              onDelete={() => handleDelete(photo.id)}
            />
          ))}
        </div>
      )}

      {/* Fullscreen Clinical X-Ray Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-xs p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="flex items-center justify-between gap-3 text-white pb-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 min-w-0">
              <ImageIcon className="h-4 w-4 text-slate-400 shrink-0" />
              <span className="text-sm font-semibold truncate">
                {lightbox.photo.caption || lightbox.photo.fileName}
              </span>
              {lightbox.photo.toothNumber && (
                <span className="rounded bg-white/15 px-2 py-0.5 font-mono text-xs font-bold">
                  #{lightbox.photo.toothNumber}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setInvertXray((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors',
                  invertXray
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20',
                )}
              >
                <Contrast className="h-3.5 w-3.5" />
                {t('Invert X-Ray')}
              </button>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                aria-label={t('Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-auto" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightbox.url}
              alt={lightbox.photo.caption || lightbox.photo.fileName}
              className={cn(
                'max-h-[82vh] max-w-full rounded-lg object-contain transition-all',
                invertXray && 'invert contrast-125',
              )}
            />
          </div>
        </div>
      )}
    </div>
  );
}
