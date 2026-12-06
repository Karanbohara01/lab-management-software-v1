import { useMemo, useState } from 'react';
import { Columns2, Upload } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState, EmptyState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dermatologyApi } from './api';
import { DermatologyHeader } from './DermatologyHeader';
import { DermBlobImage, DermPhotoCard } from './DermPhotoCard';

export function DermatologyGalleryPage() {
  const t = useT();
  usePageTitle(t('Dermatology Before / After Gallery'));
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_CLINICAL);

  const [phaseFilter, setPhaseFilter] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientId, setPatientId] = useState('');
  const [phase, setPhase] = useState('BEFORE');
  const [bodyArea, setBodyArea] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: photos, loading, error, refetch } = useQuery(
    () => dermatologyApi.photos.list({ phase: phaseFilter || undefined }),
    [phaseFilter],
  );

  const { data: patients } = useQuery(
    () => (uploadOpen ? patientsApi.list({ query: patientQuery || undefined, activeOnly: true, size: 20 }) : Promise.resolve(null)),
    [uploadOpen, patientQuery],
  );

  const comparePair = useMemo(() => {
    if (!photos || photos.length === 0) return null;
    const before = photos.find((p) => p.phase === 'BEFORE');
    const after = photos.find((p) => p.phase === 'AFTER' && (!before || p.patientId === before.patientId)) ?? photos.find((p) => p.phase === 'AFTER');
    if (!before || !after) return null;
    return { before, after };
  }, [photos]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !file) {
      toast.error(t('Select a patient and image file'));
      return;
    }
    setUploading(true);
    try {
      await dermatologyApi.photos.upload({
        patientId: Number(patientId),
        phase,
        bodyArea: bodyArea || undefined,
        caption: caption || undefined,
        file,
      });
      toast.success(t('Clinical photo uploaded'));
      setUploadOpen(false);
      setFile(null);
      setBodyArea('');
      setCaption('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await dermatologyApi.photos.remove(id);
      toast.success(t('Photo deleted'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not delete photo'));
    }
  };

  return (
    <>
      <DermatologyHeader
        title={t('Before / After & Dermoscopy Gallery')}
        description={t('Track aesthetic treatment progression, skin lesions & scalp density visually across visits')}
        actions={
          canWrite && (
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden />
              {t('Upload Clinical Photo')}
            </Button>
          )
        }
      />

      {comparePair && (
        <Card className="mb-5 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground">
            <Columns2 className="h-4 w-4 text-rose-500" />
            {t('Latest Before vs After Comparison')} · {comparePair.before.patientName}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-amber-500/30 bg-surface-muted">
              <div className="border-b border-border bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                BEFORE · {comparePair.before.takenDate} · {comparePair.before.bodyArea || t('Capture')}
              </div>
              <DermBlobImage photoId={comparePair.before.id} alt="Before" className="h-64 w-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-xl border border-emerald-500/30 bg-surface-muted">
              <div className="border-b border-border bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                AFTER · {comparePair.after.takenDate} · {comparePair.after.bodyArea || t('Capture')}
              </div>
              <DermBlobImage photoId={comparePair.after.id} alt="After" className="h-64 w-full object-cover" />
            </div>
          </div>
        </Card>
      )}

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { value: '', label: t('All Captures') },
            { value: 'BEFORE', label: t('Before') },
            { value: 'AFTER', label: t('After') },
            { value: 'DERMOSCOPY', label: t('Dermoscopy') },
            { value: 'FOLLOW_UP', label: t('Follow-up') },
          ].map((pill) => (
            <button
              key={pill.value || 'all'}
              type="button"
              onClick={() => setPhaseFilter(pill.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                phaseFilter === pill.value
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'border border-border bg-surface-muted/50 text-muted hover:text-foreground'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </Card>

      {loading && !photos ? (
        <LoadingState label={t('Loading clinical photography…')} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !photos || photos.length === 0 ? (
        <Card>
          <EmptyState
            title={t('No clinical photos uploaded yet')}
            message={t('Upload baseline Before, After, or Dermoscopy captures from here or directly inside any patient consultation.')}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {photos.map((photo) => (
            <DermPhotoCard key={photo.id} photo={photo} canDelete={canWrite} onDelete={handleDelete} />
          ))}
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title={t('Upload Clinical Photo')}>
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <Input
              label={t('Find Patient')}
              placeholder={t('Search patient…')}
              value={patientQuery}
              onChange={(e) => setPatientQuery(e.target.value)}
              className="mb-2"
            />
            <Select
              label={t('Patient')}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              options={[
                { value: '', label: t('Select patient…') },
                ...(patients?.content ?? []).map((p) => ({
                  value: String(p.id),
                  label: `${p.fullName} (${p.mrn})`,
                })),
              ]}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Photo Phase')}
              value={phase}
              onChange={(e) => setPhase(e.target.value)}
              options={tOpts([
                { value: 'BEFORE', label: 'BEFORE Treatment' },
                { value: 'AFTER', label: 'AFTER Treatment' },
                { value: 'DERMOSCOPY', label: 'DERMOSCOPY' },
                { value: 'FOLLOW_UP', label: 'FOLLOW-UP' },
              ])}
            />
            <Input
              label={t('Body / Facial Area')}
              value={bodyArea}
              onChange={(e) => setBodyArea(e.target.value)}
              placeholder="Right Cheek / Crown Scalp"
            />
          </div>
          <Input
            label={t('Clinical Caption / Notes')}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Pre-session baseline before Session 1 Nd:YAG"
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-foreground">{t('Image File (JPG / PNG / WebP, max 15 MB)')}</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              required
              className="w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={uploading}>
              {t('Upload Photo')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
