import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Columns2,
  Contrast,
  Image as ImageIcon,
  ScanLine,
  Trash2,
  Upload,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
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
  compareMode,
  compareSelected,
  onToggleCompare,
}: {
  photo: DentalClinicalPhoto;
  onOpen: (url: string) => void;
  onDelete: () => void;
  canDelete: boolean;
  compareMode: boolean;
  compareSelected: boolean;
  onToggleCompare: (url: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    dentalApi.photos
      .fetchBlob(photo.id)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo.id]);

  const modMeta = MODALITIES.find((m) => m.value === photo.modality);

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border bg-surface transition-all',
        compareSelected
          ? 'border-primary ring-2 ring-primary/30'
          : 'border-border hover:border-primary/40',
      )}
    >
      <div
        className="relative aspect-[4/3] w-full bg-slate-950/90 flex items-center justify-center overflow-hidden cursor-pointer"
        onClick={() => {
          if (!url) return;
          if (compareMode) {
            onToggleCompare(url);
          } else {
            onOpen(url);
          }
        }}
      >
        {url ? (
          <img
            src={url}
            alt={photo.caption || photo.fileName}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : failed ? (
          <div className="flex flex-col items-center gap-1 text-slate-500 text-xs">
            <ImageIcon className="h-5 w-5" />
            <span>Preview unavailable</span>
          </div>
        ) : (
          <div className="h-full w-full animate-pulse bg-slate-800/60" />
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

        {compareMode ? (
          <div
            className={cn(
              'absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 text-white transition-colors',
              compareSelected
                ? 'border-primary bg-primary'
                : 'border-white/80 bg-black/50',
            )}
          >
            {compareSelected && <Check className="h-3.5 w-3.5" />}
          </div>
        ) : (
          <div className="absolute right-2 top-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            {url && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen(url);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/70 text-white hover:bg-black cursor-pointer"
                title="Open fullscreen"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/70 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
                title="Delete image"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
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
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [modality, setModality] = useState<DentalPhotoModality>('IOPA_XRAY');
  const [toothNumber, setToothNumber] = useState('');
  const [caption, setCaption] = useState('');
  const [filterMod, setFilterMod] = useState<string>('ALL');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // Fullscreen lightbox
  const [lightbox, setLightbox] = useState<{ photo: DentalClinicalPhoto; url: string } | null>(null);
  const [invertXray, setInvertXray] = useState(false);

  // Side-by-side clinical comparison (e.g. Pre-Op vs Post-RCT or Before vs After Smile)
  const [compareMode, setCompareMode] = useState(false);
  const [compareItems, setCompareItems] = useState<{ photo: DentalClinicalPhoto; url: string }[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareInvert, setCompareInvert] = useState(false);

  // Live USB Intraoral / Chair Camera Capture
  const [cameraOpen, setCameraOpen] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const uploadFile = useCallback(
    async (file: File) => {
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
        toast.error(t('Only JPEG, PNG, or WebP images are supported'));
        return;
      }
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
        toast.success(t('Dental image uploaded to chart'));
        setToothNumber('');
        setCaption('');
        if (fileRef.current) fileRef.current.value = '';
        onUploaded();
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : t('Failed to upload image'));
      } finally {
        setUploading(false);
      }
    },
    [visitId, patientId, modality, toothNumber, caption, onUploaded, toast, t],
  );

  // Global Ctrl+V clipboard paste for instant RVG X-Ray viewer import (Vatech / Carestream / Woodpecker)
  useEffect(() => {
    if (!canEdit) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const ext = blob.type.includes('png') ? 'png' : 'jpg';
            const file = new File([blob], `rvg-paste-${Date.now()}.${ext}`, { type: blob.type });
            void uploadFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [canEdit, uploadFile]);

  // Manage live USB intraoral / webcam stream
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }
    let cancelled = false;
    setCameraError(null);

    const startStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(t('Camera capture requires HTTPS and browser camera permissions.'));
        return;
      }
      try {
        stopCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 960 } }
            : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const allDevs = await navigator.mediaDevices.enumerateDevices();
        const cams = allDevs.filter((d) => d.kind === 'videoinput');
        if (!cancelled) {
          setDevices(cams);
          if (!selectedDeviceId && cams[0]?.deviceId) {
            setSelectedDeviceId(cams[0].deviceId);
          }
        }
      } catch {
        if (!cancelled) {
          setCameraError(t('Could not access camera. Connect your USB intraoral camera or allow browser camera permission.'));
        }
      }
    };
    void startStream();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraOpen, selectedDeviceId, stopCamera, t]);

  const handleCaptureSnapshot = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], `intraoral-capture-${Date.now()}.png`, { type: 'image/png' });
        setCameraOpen(false);
        await uploadFile(file);
      },
      'image/png',
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFile(file);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (!canEdit) return;
    const file = e.dataTransfer.files?.[0];
    if (file) await uploadFile(file);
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

  const toggleCompareItem = (photo: DentalClinicalPhoto, url: string) => {
    setCompareItems((prev) => {
      if (prev.some((x) => x.photo.id === photo.id)) {
        return prev.filter((x) => x.photo.id !== photo.id);
      }
      if (prev.length >= 2) {
        return [prev[1]!, { photo, url }];
      }
      return [...prev, { photo, url }];
    });
  };

  const visiblePhotos = filterMod === 'ALL' ? photos : photos.filter((p) => p.modality === filterMod);

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Upload & Direct USB Camera / RVG Drop Bar */}
      {canEdit && (
        <div
          className={cn(
            'rounded-xl border bg-surface p-4 space-y-3 transition-colors',
            dragOver ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-border',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
                <ScanLine className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-foreground">{t('Dental Imaging & Live Intraoral Capture')}</h3>
                <p className="text-[11px] text-muted-foreground">
                  {t('Drop RVG X-rays here, press Ctrl+V from Vatech/Carestream/Woodpecker, or capture live from a USB intraoral camera')}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setModality('INTRAORAL_PHOTO');
                setCameraOpen(true);
              }}
              className="gap-1.5 text-xs"
            >
              <Video className="h-3.5 w-3.5 text-primary" />
              {t('Live USB Camera')}
            </Button>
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

      {/* Filter Pills & Side-by-Side Compare Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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

        {photos.length >= 2 && (
          <div className="flex items-center gap-2">
            {compareMode && compareItems.length === 2 && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setCompareInvert(false);
                  setCompareOpen(true);
                }}
                className="gap-1.5 text-xs"
              >
                <Columns2 className="h-3.5 w-3.5" />
                {t('Compare Selected (2)')}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={compareMode ? 'primary' : 'secondary'}
              onClick={() => {
                setCompareMode((v) => !v);
                setCompareItems([]);
              }}
              className="gap-1.5 text-xs"
            >
              <Columns2 className="h-3.5 w-3.5" />
              {compareMode ? t('Cancel Compare') : t('Compare 2 Images')}
            </Button>
          </div>
        )}
      </div>

      {compareMode && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
          {t('Select any 2 images below (e.g., Pre-Op vs Post-RCT X-Ray or Smile Before vs After) to inspect side-by-side.')}{' '}
          <strong className="font-mono">({compareItems.length}/2)</strong>
        </div>
      )}

      {/* Gallery Grid */}
      {visiblePhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted text-muted-foreground">
            <Camera className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">{t('No X-rays or clinical photos yet')}</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {t('Upload, drag-and-drop, Ctrl+V paste from RVG software, or capture live with a USB intraoral camera.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visiblePhotos.map((photo) => (
            <DentalPhotoThumb
              key={photo.id}
              photo={photo}
              canDelete={canEdit}
              compareMode={compareMode}
              compareSelected={compareItems.some((x) => x.photo.id === photo.id)}
              onToggleCompare={(url) => toggleCompareItem(photo, url)}
              onOpen={(url) => {
                setInvertXray(false);
                setLightbox({ photo, url });
              }}
              onDelete={() => handleDelete(photo.id)}
            />
          ))}
        </div>
      )}

      {/* Live USB Intraoral Camera Modal */}
      <Modal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        title={t('Live USB Intraoral / Chair Camera Capture')}
        size="lg"
      >
        <div className="space-y-3 text-xs">
          {devices.length > 1 && (
            <div>
              <label className="mb-1 block font-semibold text-foreground">{t('Select Camera / USB Intraoral Device')}</label>
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
              >
                {devices.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {cameraError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-6 text-center text-rose-600 dark:text-rose-400">
              {cameraError}
            </div>
          ) : (
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-black">
              <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-contain" />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="secondary" size="sm" onClick={() => setCameraOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={Boolean(cameraError) || uploading}
              onClick={handleCaptureSnapshot}
              className="gap-1.5"
            >
              <Camera className="h-3.5 w-3.5" />
              {t('Capture & Save to Chart')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Side-by-Side Clinical Comparison Modal */}
      {compareOpen && compareItems.length === 2 && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/94 backdrop-blur-xs p-4"
          onClick={() => setCompareOpen(false)}
        >
          <div className="flex items-center justify-between gap-3 text-white pb-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2">
              <Columns2 className="h-4 w-4 text-sky-400" />
              <span className="text-sm font-semibold">{t('Side-by-Side Clinical Comparison')}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompareInvert((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors',
                  compareInvert
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20',
                )}
              >
                <Contrast className="h-3.5 w-3.5" />
                {t('Invert Both X-Rays')}
              </button>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-auto items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {compareItems.map((item, idx) => (
              <div key={item.photo.id} className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-black/60 p-3">
                <div className="flex w-full items-center justify-between text-xs text-slate-300">
                  <span className="font-semibold text-white truncate">
                    {idx === 0 ? 'A · ' : 'B · '}
                    {item.photo.caption || item.photo.fileName}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">{item.photo.takenDate}</span>
                </div>
                <img
                  src={item.url}
                  alt={item.photo.caption || item.photo.fileName}
                  className={cn(
                    'max-h-[72vh] w-full rounded-lg object-contain transition-all',
                    compareInvert && 'invert contrast-125',
                  )}
                />
              </div>
            ))}
          </div>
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
