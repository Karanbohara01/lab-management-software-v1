import { useEffect, useMemo, useState } from 'react';
import { Camera, Search, Upload, X } from 'lucide-react';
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
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_CLINICAL);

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
            <label className="block text-xs font-semibold text-foreground">{t('Photo Source')}</label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/5 px-3 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 dark:text-rose-300">
                <Camera className="h-4 w-4" aria-hidden />
                {t('Camera Capture')}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted">
                <Upload className="h-4 w-4" aria-hidden />
                {t('Choose Image')}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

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
