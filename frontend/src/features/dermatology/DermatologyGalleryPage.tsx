import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, Layers, Search, Upload, Video, X } from 'lucide-react';
import { useBranding } from '@/hooks/useBranding';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dermatologyApi } from './api';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { DermatologyHeader } from './DermatologyHeader';
import { DermPhotoCard } from './DermPhotoCard';
import { buildSamePatientCompareGroups } from './dermPresets';

const PHASES = [
  { value: '', label: 'All Phases' },
  { value: 'BEFORE', label: 'Before Treatment' },
  { value: 'AFTER', label: 'After Treatment' },
  { value: 'DERMOSCOPY', label: 'Dermoscopy' },
  { value: 'FOLLOW_UP', label: 'Follow-Up' },
];

export function DermatologyGalleryPage() {
  const t = useT();
  usePageTitle(t('Dermatology Before / After Gallery'));
  const toast = useToast();
  const { branding } = useBranding();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_CLINICAL);

  // Live USB Dermatoscope / Webcam + Ghost Overlay state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [liveCameraOn, setLiveCameraOn] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [ghostOpacity, setGhostOpacity] = useState(35);
  const [ghostBlobUrl, setGhostBlobUrl] = useState<string | null>(null);
  const [exportingCompare, setExportingCompare] = useState(false);

  const [phaseFilter, setPhaseFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [bodyAreaFilter, setBodyAreaFilter] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  // Comparison state (strictly scoped to the SAME patient)
  const [comparePatientId, setComparePatientId] = useState<string>('');
  const [compareBeforeId, setCompareBeforeId] = useState<string>('');
  const [compareAfterId, setCompareAfterId] = useState<string>('');

  // Upload form
  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [phase, setPhase] = useState('BEFORE');
  const [bodyArea, setBodyArea] = useState('');
  const [caption, setCaption] = useState('');
  const [takenDate, setTakenDate] = useState(new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: photos, loading, error, refetch } = useQuery(
    () => dermatologyApi.photos.list({ phase: phaseFilter || undefined }),
    [phaseFilter],
  );

  // Always fetch unfiltered list once for accurate same-patient Before/After comparisons
  const { data: allPhotos, refetch: refetchAll } = useQuery(() => dermatologyApi.photos.list({}), []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setLiveCameraOn(false);
  };

  const startLiveCamera = async (deviceId?: string) => {
    try {
      stopLiveCamera();
      const constraints: MediaStreamConstraints = {
        video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 960 } } : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      setLiveCameraOn(true);
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      setCameras(vids);
      if (!deviceId && vids[0]?.deviceId) setSelectedCameraId(vids[0].deviceId);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      toast.error(t('Camera / USB dermatoscope permission denied or unavailable'));
    }
  };

  const snapLiveFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captured = new File([blob], `derm-capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setFile(captured);
        stopLiveCamera();
        toast.success(t('Frame captured from camera / dermatoscope'));
      },
      'image/jpeg',
      0.92,
    );
  };

  // Stop camera when modal closes
  useEffect(() => {
    if (!uploadOpen) stopLiveCamera();
    return () => stopLiveCamera();
  }, [uploadOpen]);

  // Ctrl+V clipboard paste support while upload modal is open
  useEffect(() => {
    if (!uploadOpen) return;
    const onPaste = (ev: ClipboardEvent) => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const pasted = item.getAsFile();
          if (pasted) {
            setFile(new File([pasted], `clipboard-${Date.now()}.png`, { type: pasted.type }));
            toast.success(t('Pasted clinical image from clipboard'));
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [uploadOpen, t, toast]);

  // Load patient's latest BEFORE photo as a Ghost Alignment Overlay when capturing AFTER / FOLLOW_UP
  const ghostSourcePhoto = useMemo(() => {
    if (!selectedPatient || (phase !== 'AFTER' && phase !== 'FOLLOW_UP')) return null;
    const list = (allPhotos ?? photos ?? []).filter((p) => p.patientId === selectedPatient.id);
    return list.find((p) => p.phase === 'BEFORE') ?? list[0] ?? null;
  }, [selectedPatient, phase, allPhotos, photos]);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    if (!uploadOpen || !liveCameraOn || !ghostSourcePhoto) {
      setGhostBlobUrl(null);
      return;
    }
    dermatologyApi.photos
      .getBlobUrl(ghostSourcePhoto.id)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objUrl = url;
        setGhostBlobUrl(url);
      })
      .catch(() => setGhostBlobUrl(null));
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [uploadOpen, liveCameraOn, ghostSourcePhoto]);

  const exportComparisonPng = async () => {
    if (!activeGroup || !activeBefore || !activeAfter) return;
    setExportingCompare(true);
    try {
      const [beforeUrl, afterUrl] = await Promise.all([
        dermatologyApi.photos.getBlobUrl(activeBefore.id),
        dermatologyApi.photos.getBlobUrl(activeAfter.id),
      ]);
      const loadImg = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
      const [imgB, imgA] = await Promise.all([loadImg(beforeUrl), loadImg(afterUrl)]);
      URL.revokeObjectURL(beforeUrl);
      URL.revokeObjectURL(afterUrl);

      const W = 1600;
      const H = 920;
      const headerH = 88;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(branding?.name || 'Dermatology & Laser Clinic', 36, 40);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(
        `Before & After Clinical Comparison · ${activeGroup.patientName}${activeGroup.patientMrn ? ` (${activeGroup.patientMrn})` : ''}`,
        36,
        70,
      );

      const drawCover = (img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) => {
        const ir = img.width / img.height;
        const dr = dw / dh;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (ir > dr) {
          sw = img.height * dr;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dr;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      };

      const pad = 20;
      const halfW = (W - pad * 3) / 2;
      const imgH = H - headerH - pad * 2;
      drawCover(imgB, pad, headerH, halfW, imgH);
      drawCover(imgA, pad * 2 + halfW, headerH, halfW, imgH);

      const drawTag = (text: string, x: number, y: number) => {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(x, y, 360, 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.fillText(text, x + 14, y + 27);
      };
      drawTag(`BEFORE · ${activeBefore.takenDate}`, pad + 16, headerH + 16);
      drawTag(`AFTER · ${activeAfter.takenDate}`, pad * 2 + halfW + 16, headerH + 16);

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `before-after-${activeGroup.patientName.replace(/\s+/g, '-').toLowerCase()}.png`;
      a.click();
      toast.success(t('Exported branded Before / After comparison PNG'));
    } catch {
      toast.error(t('Could not export comparison collage'));
    } finally {
      setExportingCompare(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient || !file) {
      toast.error(t('Select a patient and image file'));
      return;
    }
    setUploading(true);
    try {
      await dermatologyApi.photos.upload({
        patientId: selectedPatient.id,
        phase,
        bodyArea: bodyArea || undefined,
        caption: caption || undefined,
        takenDate,
        file,
      });
      toast.success(t('Clinical photo uploaded'));
      setUploadOpen(false);
      setFile(null);
      setCaption('');
      setBodyArea('');
      refetch();
      refetchAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Photo upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(t('Remove this clinical photo permanently?'))) return;
    try {
      await dermatologyApi.photos.remove(id);
      toast.success(t('Photo deleted'));
      refetch();
      refetchAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to delete photo'));
    }
  };

  // Unique body areas for filter dropdown
  const bodyAreas = useMemo(() => {
    const set = new Set<string>();
    for (const p of photos ?? []) {
      if (p.bodyArea?.trim()) set.add(p.bodyArea.trim());
    }
    return Array.from(set).sort();
  }, [photos]);

  // Client-side search & body-area filtering
  const filteredPhotos = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return (photos ?? []).filter((p) => {
      if (bodyAreaFilter && (p.bodyArea || '').trim() !== bodyAreaFilter) return false;
      if (!q) return true;
      return (
        p.patientName.toLowerCase().includes(q) ||
        (p.patientMrn && p.patientMrn.toLowerCase().includes(q)) ||
        (p.bodyArea && p.bodyArea.toLowerCase().includes(q)) ||
        (p.caption && p.caption.toLowerCase().includes(q))
      );
    });
  }, [photos, searchFilter, bodyAreaFilter]);

  // Same-patient comparison groups (never mixes two different patients)
  const compareGroups = useMemo(
    () => buildSamePatientCompareGroups(allPhotos ?? photos ?? []),
    [allPhotos, photos],
  );

  const activeGroup = useMemo(() => {
    if (compareGroups.length === 0) return null;
    return compareGroups.find((g) => String(g.patientId) === comparePatientId) ?? compareGroups[0];
  }, [compareGroups, comparePatientId]);

  const activeBefore = useMemo(() => {
    if (!activeGroup) return null;
    return activeGroup.photos.find((p) => String(p.id) === compareBeforeId) ?? activeGroup.defaultBefore;
  }, [activeGroup, compareBeforeId]);

  const activeAfter = useMemo(() => {
    if (!activeGroup) return null;
    const picked = activeGroup.photos.find((p) => String(p.id) === compareAfterId);
    if (picked && picked.id !== activeBefore?.id) return picked;
    if (activeGroup.defaultAfter.id !== activeBefore?.id) return activeGroup.defaultAfter;
    return activeGroup.photos.find((p) => p.id !== activeBefore?.id) ?? activeGroup.defaultAfter;
  }, [activeGroup, compareAfterId, activeBefore]);

  return (
    <>
      <DermatologyHeader
        title={t('Before / After Clinical Photo Gallery')}
        description={t('Patient-scoped interactive slider comparisons, dermoscopy records, and mobile camera capture')}
        actions={
          canWrite && (
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden />
              {t('Capture / Upload Photo')}
            </Button>
          )
        }
      />

      {/* Interactive Same-Patient Before / After Comparison Slider */}
      {activeGroup && activeBefore && activeAfter && activeBefore.id !== activeAfter.id && (
        <Card className="mb-5 p-4">
          <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="text-sm font-bold text-foreground">
                {t('Interactive Before & After Compare')} · {activeGroup.patientName}
                {activeGroup.patientMrn && (
                  <span className="ml-1.5 font-mono text-xs font-semibold text-primary">({activeGroup.patientMrn})</span>
                )}
              </div>
              <p className="text-xs text-muted">
                {t('Strictly compares photos from the same patient. Drag slider or switch dates to show laser/skincare results.')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {compareGroups.length > 1 && (
                <Select
                  value={String(activeGroup.patientId)}
                  onChange={(e) => {
                    setComparePatientId(e.target.value);
                    setCompareBeforeId('');
                    setCompareAfterId('');
                  }}
                  options={compareGroups.map((g) => ({
                    value: String(g.patientId),
                    label: `${g.patientName}${g.patientMrn ? ` (${g.patientMrn})` : ''} · ${g.photos.length}`,
                  }))}
                  className="w-56"
                />
              )}
              <Select
                value={String(activeBefore.id)}
                onChange={(e) => setCompareBeforeId(e.target.value)}
                options={activeGroup.photos.map((p) => ({
                  value: String(p.id),
                  label: `1st: ${p.phase} · ${p.takenDate}${p.bodyArea ? ` (${p.bodyArea})` : ''}`,
                }))}
                className="w-52"
              />
              <Select
                value={String(activeAfter.id)}
                onChange={(e) => setCompareAfterId(e.target.value)}
                options={activeGroup.photos.map((p) => ({
                  value: String(p.id),
                  label: `2nd: ${p.phase} · ${p.takenDate}${p.bodyArea ? ` (${p.bodyArea})` : ''}`,
                }))}
                className="w-52"
              />
              <Button size="sm" variant="secondary" onClick={exportComparisonPng} loading={exportingCompare}>
                <Download className="h-3.5 w-3.5" aria-hidden />
                {t('Export Collage PNG')}
              </Button>
            </div>
          </div>

          <BeforeAfterSlider before={activeBefore} after={activeAfter} heightClass="h-72 sm:h-96" />
        </Card>
      )}

      {/* Filter Bar */}
      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {PHASES.map((p) => (
              <button
                key={p.value || 'all'}
                type="button"
                onClick={() => setPhaseFilter(p.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  phaseFilter === p.value
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'border border-border bg-surface-muted/50 text-muted hover:text-foreground'
                }`}
              >
                {t(p.label)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bodyAreas.length > 0 && (
              <Select
                value={bodyAreaFilter}
                onChange={(e) => setBodyAreaFilter(e.target.value)}
                options={[{ value: '', label: t('All Body Areas') }, ...bodyAreas.map((a) => ({ value: a, label: a }))]}
                className="w-44"
              />
            )}
            <div className="relative flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <Input
                placeholder={t('Filter patient, MRN, or area…')}
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-9 sm:w-64"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="absolute right-2.5 top-2.5 text-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {loading && !photos ? (
        <LoadingState label={t('Loading clinical gallery…')} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : filteredPhotos.length === 0 ? (
        <Card>
          <EmptyState
            title={t('No clinical dermatology photos found')}
            message={t('Capture baseline pre-laser, dermoscopy, or post-session progress photos (or clear filters).')}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredPhotos.map((photo) => (
            <DermPhotoCard key={photo.id} photo={photo} canDelete={canWrite} onDelete={handleDelete} />
          ))}
        </div>
      )}

      {/* Upload / Camera Capture Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={t('Capture / Upload Clinical Photo')}
        description={t('Images are compressed automatically before upload for fast clinic performance.')}
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-2 rounded-xl border border-border bg-surface-muted/35 p-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('Patient')}</span>
            {selectedPatient ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-foreground">
                    {selectedPatient.fullName}{' '}
                    <span className="font-mono text-primary">({selectedPatient.mrn})</span>
                  </div>
                  {selectedPatient.phone && <div className="text-muted">{selectedPatient.phone}</div>}
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>
                  {t('Change')}
                </Button>
              </div>
            ) : (
              <PatientPicker autoFocus onSelect={(p) => setSelectedPatient(p)} />
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Capture Phase')}
              value={phase}
              onChange={(e) => setPhase(e.target.value)}
              options={tOpts(PHASES.filter((p) => p.value !== ''))}
            />
            <Input
              label={t('Date Taken')}
              type="date"
              value={takenDate}
              onChange={(e) => setTakenDate(e.target.value)}
              required
            />
          </div>

          <Input
            label={t('Anatomical / Body Area')}
            value={bodyArea}
            onChange={(e) => setBodyArea(e.target.value)}
            placeholder="Bilateral cheeks / Crown scalp / Forehead"
          />

          <Input
            label={t('Clinical Caption')}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Session 3 post-Q-Switch toning, significant melasma clearance"
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-foreground">{t('Photo Source (Webcam / USB Dermatoscope / Ctrl+V Paste)')}</label>
              <span className="text-[11px] text-muted">{t('Tip: Press Ctrl+V to paste')}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => (liveCameraOn ? stopLiveCamera() : startLiveCamera(selectedCameraId || undefined))}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 px-2.5 py-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
              >
                <Video className="h-4 w-4" aria-hidden />
                {liveCameraOn ? t('Stop Feed') : t('Live Scope')}
              </button>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted">
                <Camera className="h-4 w-4" aria-hidden />
                {t('Mobile Cam')}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted">
                <Upload className="h-4 w-4" aria-hidden />
                {t('Choose File')}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            {liveCameraOn && (
              <div className="space-y-2 rounded-xl border border-border bg-slate-950 p-2.5">
                {cameras.length > 1 && (
                  <select
                    value={selectedCameraId}
                    onChange={(e) => {
                      setSelectedCameraId(e.target.value);
                      startLiveCamera(e.target.value);
                    }}
                    className="h-8 w-full rounded-md border border-slate-700 bg-slate-900 px-2 text-xs text-white"
                  >
                    {cameras.map((cam, idx) => (
                      <option key={cam.deviceId} value={cam.deviceId}>
                        {cam.label || `Camera / USB Dermatoscope ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                )}
                <div className="relative overflow-hidden rounded-lg bg-black">
                  <video ref={videoRef} autoPlay playsInline muted className="h-56 w-full object-cover" />
                  {ghostBlobUrl && (
                    <img
                      src={ghostBlobUrl}
                      alt="Ghost alignment overlay"
                      style={{ opacity: ghostOpacity / 100 }}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                </div>
                {ghostBlobUrl && (
                  <div className="flex items-center gap-2 text-[11px] text-slate-300">
                    <Layers className="h-3.5 w-3.5 text-primary" aria-hidden />
                    <span>{t('Before Ghost Overlay')}:</span>
                    <input
                      type="range"
                      min={0}
                      max={70}
                      value={ghostOpacity}
                      onChange={(e) => setGhostOpacity(Number(e.target.value))}
                      className="flex-1"
                    />
                    <span className="font-mono">{ghostOpacity}%</span>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={stopLiveCamera}>
                    {t('Cancel')}
                  </Button>
                  <Button type="button" size="sm" onClick={snapLiveFrame}>
                    <Camera className="h-3.5 w-3.5" aria-hidden />
                    {t('Capture Snapshot')}
                  </Button>
                </div>
              </div>
            )}

            {previewUrl && (
              <div className="overflow-hidden rounded-xl border border-border bg-surface-muted">
                <img src={previewUrl} alt="Upload preview" className="h-48 w-full object-cover" />
                <div className="flex items-center justify-between px-3 py-1.5 text-xs text-muted">
                  <span className="truncate">
                    {file?.name} {file ? `· ${(file.size / 1024).toFixed(0)} KB` : ''}
                  </span>
                  <button type="button" onClick={() => setFile(null)} className="font-semibold text-rose-600 hover:underline">
                    {t('Remove')}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={uploading} disabled={!selectedPatient || !file}>
              {t('Upload Photo')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
