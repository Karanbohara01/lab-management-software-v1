import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, Pill, Plus, Save, Sparkles, Upload } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { pharmacyApi } from '@/features/pharmacy/api';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';
import { DermatologyHeader } from './DermatologyHeader';
import { DermBlobImage, DermPhotoCard } from './DermPhotoCard';

type EmrTab = 'emr' | 'procedures' | 'photos' | 'rx';

export function DermatologyEmrPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const id = Number(visitId);
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canClinical = hasPermission(PERMISSIONS.DERMATOLOGY_CLINICAL);
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || canClinical;

  const [tab, setTab] = useState<EmrTab>('emr');

  const { data: detail, loading, error, refetch } = useQuery(
    () => (id ? dermatologyApi.visits.detail(id) : Promise.reject('Invalid visit ID')),
    [id],
  );

  usePageTitle(detail ? `${detail.visit.patientName} · Dermatology EMR` : t('Dermatology EMR'));

  // EMR fields
  const [fitzpatrickType, setFitzpatrickType] = useState('TYPE_IV');
  const [skinType, setSkinType] = useState('');
  const [hairScalpType, setHairScalpType] = useState('');
  const [lesionLocation, setLesionLocation] = useState('');
  const [lesionMorphology, setLesionMorphology] = useState('');
  const [dermoscopyFindings, setDermoscopyFindings] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [homeCareRegimen, setHomeCareRegimen] = useState('');
  const [sunscreenAdvice, setSunscreenAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [savingEmr, setSavingEmr] = useState(false);

  // Quick laser booking state
  const { data: catalog } = useQuery(() => dermatologyApi.catalog.list({ activeOnly: true }), []);
  const [procId, setProcId] = useState('');
  const [procArea, setProcArea] = useState('');
  const [procDate, setProcDate] = useState(new Date().toISOString().slice(0, 10));
  const [bookingProc, setBookingProc] = useState(false);

  // Photo upload state
  const [photoPhase, setPhotoPhase] = useState('BEFORE');
  const [photoArea, setPhotoArea] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Rx state
  const [rxQuery, setRxQuery] = useState('');
  const [rxCart, setRxCart] = useState<{ itemId: number; name: string; dosage: string; frequency: string; durationDays: number; quantityPrescribed: number }[]>([]);
  const [rxNotes, setRxNotes] = useState('');
  const [submittingRx, setSubmittingRx] = useState(false);
  const { data: medPage } = useQuery(
    () => (tab === 'rx' ? pharmacyApi.items.list({ query: rxQuery || undefined, size: 15 }) : Promise.resolve(null)),
    [tab, rxQuery],
  );

  useEffect(() => {
    if (!detail) return;
    const v = detail.visit;
    setFitzpatrickType(v.fitzpatrickType || 'TYPE_IV');
    setSkinType(v.skinType || 'COMBINATION');
    setHairScalpType(v.hairScalpType || '');
    setLesionLocation(v.lesionLocation || '');
    setLesionMorphology(v.lesionMorphology || '');
    setDermoscopyFindings(v.dermoscopyFindings || '');
    setDiagnosis(v.diagnosis || '');
    setTreatmentPlan(v.treatmentPlan || '');
    setHomeCareRegimen(v.homeCareRegimen || '');
    setSunscreenAdvice(v.sunscreenAdvice || 'Broad-spectrum SPF 50+ PA++++ every 3 hours indoors & outdoors');
    setFollowUpDate(v.followUpDate || '');
  }, [detail]);

  if (loading && !detail) return <LoadingState label={t('Loading Dermatology EMR…')} />;
  if (error || !detail) return <ErrorState message={error || t('Visit not found')} onRetry={refetch} />;

  const { visit, sessions, photos, prescriptions } = detail;

  const handleSaveEmr = async (markCompleted: boolean) => {
    setSavingEmr(true);
    try {
      await dermatologyApi.visits.saveEmr(visit.id, {
        fitzpatrickType: fitzpatrickType || undefined,
        skinType: skinType || undefined,
        hairScalpType: hairScalpType || undefined,
        lesionLocation: lesionLocation || undefined,
        lesionMorphology: lesionMorphology || undefined,
        dermoscopyFindings: dermoscopyFindings || undefined,
        diagnosis: diagnosis || undefined,
        treatmentPlan: treatmentPlan || undefined,
        homeCareRegimen: homeCareRegimen || undefined,
        sunscreenAdvice: sunscreenAdvice || undefined,
        followUpDate: followUpDate || null,
        status: markCompleted ? 'COMPLETED' : 'IN_CONSULTATION',
      });
      toast.success(markCompleted ? t('Dermatology consultation signed off') : t('Skin & Hair EMR saved'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save EMR'));
    } finally {
      setSavingEmr(false);
    }
  };

  const handleBookProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procId || !visit.patientId) {
      toast.error(t('Registered patient and procedure are required'));
      return;
    }
    setBookingProc(true);
    try {
      await dermatologyApi.sessions.create({
        visitId: visit.id,
        patientId: visit.patientId,
        procedureId: Number(procId),
        bodyArea: procArea || undefined,
        scheduledDate: procDate,
      });
      toast.success(t('Laser / aesthetic session added to visit'));
      setProcId('');
      setProcArea('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule procedure'));
    } finally {
      setBookingProc(false);
    }
  };

  const handleUploadPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit.patientId || !photoFile) {
      toast.error(t('Patient record and image file required'));
      return;
    }
    setUploadingPhoto(true);
    try {
      await dermatologyApi.photos.upload({
        patientId: visit.patientId,
        visitId: visit.id,
        phase: photoPhase,
        bodyArea: photoArea || undefined,
        caption: photoCaption || undefined,
        file: photoFile,
      });
      toast.success(t('Clinical photo saved'));
      setPhotoFile(null);
      setPhotoCaption('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Upload failed'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmitRx = async () => {
    if (rxCart.length === 0) return;
    setSubmittingRx(true);
    try {
      const created = await dermatologyApi.visits.createPrescription(visit.id, {
        diagnosis: diagnosis || visit.chiefComplaint || undefined,
        notes: rxNotes || undefined,
        items: rxCart.map((c) => ({
          itemId: c.itemId,
          dosage: c.dosage,
          frequency: c.frequency,
          durationDays: c.durationDays,
          quantityPrescribed: c.quantityPrescribed,
          unitType: 'UNIT',
        })),
      });
      toast.success(t('E-Prescription {num} sent to Pharmacy Queue', { num: created.prescriptionNumber }));
      setRxCart([]);
      setRxNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to send prescription'));
    } finally {
      setSubmittingRx(false);
    }
  };

  const beforePhoto = photos.find((p) => p.phase === 'BEFORE');
  const afterPhoto = photos.find((p) => p.phase === 'AFTER');

  return (
    <>
      <DermatologyHeader
        title={`${visit.patientName} · ${visit.visitNumber}`}
        description={`${visit.doctorName} · ${visit.patientMrn || 'WALK-IN'}${visit.patientAgeGender ? ` · ${visit.patientAgeGender}` : ''}`}
        actions={
          <Link to="/app/dermatology">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t('Back to Queue')}
            </Button>
          </Link>
        }
      />

      {/* Patient Clinical Banner + Tab Bar */}
      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={visit.status === 'COMPLETED' ? 'success' : 'info'}>{visit.status.replace(/_/g, ' ')}</Badge>
            <Badge tone="neutral">{visit.visitType.replace('_', ' ')}</Badge>
            {visit.fitzpatrickType && <Badge tone="warning">Fitzpatrick {visit.fitzpatrickType.replace('_', ' ')}</Badge>}
            <Badge tone={visit.paymentStatus === 'PAID' ? 'success' : 'danger'}>
              Fee {formatMoney(visit.consultationFee)} · {visit.paymentStatus}
            </Badge>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'emr', label: t('Skin & Hair EMR'), icon: FileText },
                { id: 'procedures', label: `${t('Laser & Procedures')} (${sessions.length})`, icon: Sparkles },
                { id: 'photos', label: `${t('Before / After Photos')} (${photos.length})`, icon: Upload },
                { id: 'rx', label: `${t('Topical & Oral Rx')} (${prescriptions.length})`, icon: Pill },
              ] as const
            ).map((tItem) => {
              const Icon = tItem.icon;
              return (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setTab(tItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    tab === tItem.id
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'border border-border bg-surface-muted/50 text-muted hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {tItem.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {tab === 'emr' && (
        <Card>
          <CardHeader
            title={t('Clinical Dermatology Examination & Skincare Plan')}
            description={t('Document Fitzpatrick skin typing, lesion morphology, dermoscopy findings, and home-care regimen.')}
          />
          <CardBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Select
                label={t('Fitzpatrick Phototype')}
                value={fitzpatrickType}
                onChange={(e) => setFitzpatrickType(e.target.value)}
                options={[
                  { value: 'TYPE_I', label: 'Type I' },
                  { value: 'TYPE_II', label: 'Type II' },
                  { value: 'TYPE_III', label: 'Type III' },
                  { value: 'TYPE_IV', label: 'Type IV' },
                  { value: 'TYPE_V', label: 'Type V' },
                  { value: 'TYPE_VI', label: 'Type VI' },
                ]}
              />
              <Select
                label={t('Skin Type')}
                value={skinType}
                onChange={(e) => setSkinType(e.target.value)}
                options={[
                  { value: 'NORMAL', label: 'Normal' },
                  { value: 'DRY', label: 'Dry / Barrier-compromised' },
                  { value: 'OILY', label: 'Oily / Seborrheic' },
                  { value: 'COMBINATION', label: 'Combination' },
                  { value: 'SENSITIVE', label: 'Sensitive / Rosacea-prone' },
                  { value: 'ACNE_PRONE', label: 'Acne-prone' },
                ]}
              />
              <Input
                label={t('Hair & Scalp Assessment')}
                value={hairScalpType}
                onChange={(e) => setHairScalpType(e.target.value)}
                placeholder="Norwood III / Ludwig II / Seborrheic scalp"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={t('Anatomical Location / Distribution')}
                value={lesionLocation}
                onChange={(e) => setLesionLocation(e.target.value)}
                placeholder="Bilateral malar cheeks, forehead, chin / frontal scalp"
              />
              <Input
                label={t('Primary & Secondary Lesion Morphology')}
                value={lesionMorphology}
                onChange={(e) => setLesionMorphology(e.target.value)}
                placeholder="Symmetric hyperpigmented macules / closed comedones & papules"
              />
            </div>

            <Textarea
              label={t('Dermoscopy / Wood’s Lamp / Trichoscopy Findings')}
              value={dermoscopyFindings}
              onChange={(e) => setDermoscopyFindings(e.target.value)}
              rows={2}
              placeholder="Accentuation under Wood's lamp indicating epidermal melasma; follicular miniaturization >20%..."
            />

            <Input
              label={t('Clinical Diagnosis')}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Epidermal Melasma + Post-Inflammatory Hyperpigmentation"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <Textarea
                label={t('In-Clinic Procedure & Laser Treatment Plan')}
                value={treatmentPlan}
                onChange={(e) => setTreatmentPlan(e.target.value)}
                rows={3}
                placeholder="4 sessions Q-Switched Nd:YAG 1064nm toning at 3-week intervals + Glycolic 35% peel"
              />
              <Textarea
                label={t('AM / PM Home-Care Skincare Regimen')}
                value={homeCareRegimen}
                onChange={(e) => setHomeCareRegimen(e.target.value)}
                rows={3}
                placeholder="AM: Gentle cleanser + Vitamin C 15% + SPF 50+. PM: Azelaic acid 20% / Adapalene 0.1%..."
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={t('Sun Protection Advice')}
                value={sunscreenAdvice}
                onChange={(e) => setSunscreenAdvice(e.target.value)}
              />
              <Input
                label={t('Next Follow-up Date')}
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>

            {canClinical && (
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="secondary" loading={savingEmr} onClick={() => handleSaveEmr(false)}>
                  <Save className="h-4 w-4" aria-hidden />
                  {t('Save Draft EMR')}
                </Button>
                <Button loading={savingEmr} onClick={() => handleSaveEmr(true)}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {t('Complete & Sign Consultation')}
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === 'procedures' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title={t('Booked Laser & Aesthetic Sessions')} />
            <CardBody>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted">{t('No procedures linked to this visit yet.')}</p>
              ) : (
                <div className="space-y-3">
                  {sessions.map((s) => (
                    <div key={s.id} className="rounded-xl border border-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-foreground">{s.procedureName}</div>
                          <div className="text-xs text-muted">
                            {s.sessionNumber} · {s.scheduledDate} {s.bodyArea ? `· ${s.bodyArea}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status}</Badge>
                          <span className="font-mono text-xs font-semibold">{formatMoney(s.feeAmount)}</span>
                        </div>
                      </div>
                      {(s.fluenceJCm2 || s.spotSizeMm || s.wavelengthNm) && (
                        <div className="mt-2 text-xs text-muted">
                          {t('Params')}: {[s.deviceUsed, s.wavelengthNm, s.fluenceJCm2 && `${s.fluenceJCm2} J/cm²`, s.spotSizeMm && `${s.spotSizeMm} mm`].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          {canWrite && (
            <Card>
              <CardHeader title={t('Order Laser / Procedure')} />
              <CardBody>
                <form onSubmit={handleBookProcedure} className="space-y-3">
                  <Select
                    label={t('Select Protocol')}
                    value={procId}
                    onChange={(e) => setProcId(e.target.value)}
                    options={[
                      { value: '', label: t('Choose procedure…') },
                      ...(catalog ?? []).map((c) => ({
                        value: String(c.id),
                        label: `${c.name} (${formatMoney(c.unitPrice)})`,
                      })),
                    ]}
                    required
                  />
                  <Input label={t('Body / Facial Area')} value={procArea} onChange={(e) => setProcArea(e.target.value)} placeholder="Full face / Scalp" />
                  <Input label={t('Scheduled Date')} type="date" value={procDate} onChange={(e) => setProcDate(e.target.value)} required />
                  <Button type="submit" loading={bookingProc} className="w-full">
                    <Plus className="h-4 w-4" aria-hidden />
                    {t('Add Session to Visit')}
                  </Button>
                </form>
              </CardBody>
            </Card>
          )}
        </div>
      )}

      {tab === 'photos' && (
        <div className="space-y-5">
          {beforePhoto && afterPhoto && (
            <Card className="p-4">
              <div className="mb-3 text-sm font-bold text-foreground">{t('Side-by-Side Before & After Comparison')}</div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="overflow-hidden rounded-xl border border-amber-500/30">
                  <div className="bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    BEFORE · {beforePhoto.takenDate}
                  </div>
                  <DermBlobImage photoId={beforePhoto.id} alt="Before" className="h-60 w-full object-cover" />
                </div>
                <div className="overflow-hidden rounded-xl border border-emerald-500/30">
                  <div className="bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    AFTER · {afterPhoto.takenDate}
                  </div>
                  <DermBlobImage photoId={afterPhoto.id} alt="After" className="h-60 w-full object-cover" />
                </div>
              </div>
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
              {photos.length === 0 ? (
                <Card className="col-span-2 p-6 text-center text-sm text-muted">
                  {t('No clinical photos attached to this visit yet.')}
                </Card>
              ) : (
                photos.map((p) => <DermPhotoCard key={p.id} photo={p} />)
              )}
            </div>

            {canWrite && (
              <Card>
                <CardHeader title={t('Capture / Upload Photo')} />
                <CardBody>
                  <form onSubmit={handleUploadPhoto} className="space-y-3">
                    <Select
                      label={t('Phase')}
                      value={photoPhase}
                      onChange={(e) => setPhotoPhase(e.target.value)}
                      options={[
                        { value: 'BEFORE', label: 'BEFORE' },
                        { value: 'AFTER', label: 'AFTER' },
                        { value: 'DERMOSCOPY', label: 'DERMOSCOPY' },
                        { value: 'FOLLOW_UP', label: 'FOLLOW_UP' },
                      ]}
                    />
                    <Input label={t('Area')} value={photoArea} onChange={(e) => setPhotoArea(e.target.value)} placeholder="Malar cheek / Scalp" />
                    <Input label={t('Caption')} value={photoCaption} onChange={(e) => setPhotoCaption(e.target.value)} placeholder="Baseline pre-laser" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                      required
                      className="w-full rounded-md border border-input bg-surface px-3 py-2 text-xs"
                    />
                    <Button type="submit" loading={uploadingPhoto} className="w-full">
                      <Upload className="h-4 w-4" aria-hidden />
                      {t('Upload Photo')}
                    </Button>
                  </form>
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'rx' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('Topical Skincare, Medicated & Oral Rx')} description={t('Sends directly to Pharmacy Doctor Rx Queue')} />
            <CardBody className="space-y-3">
              {prescriptions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase text-muted">{t('Issued Prescriptions')}</div>
                  {prescriptions.map((rx) => (
                    <div key={rx.id} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                      <div className="font-mono font-semibold text-foreground">{rx.prescriptionNumber}</div>
                      <div className="mt-0.5 text-muted">{rx.summary}</div>
                    </div>
                  ))}
                </div>
              )}

              {canClinical && (
                <>
                  <Input
                    label={t('Search Pharmacy Stock / Topicals / Sunscreen')}
                    placeholder={t('e.g., Sunscreen, Adapalene, Minoxidil, Cetirizine…')}
                    value={rxQuery}
                    onChange={(e) => setRxQuery(e.target.value)}
                  />
                  <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                    {(medPage?.content ?? []).map((item) => (
                      <div key={item.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <div className="font-semibold text-foreground">{item.name}</div>
                          <div className="text-muted">{item.genericName} · {item.dosageForm}</div>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setRxCart((prev) => [
                              ...prev,
                              {
                                itemId: item.id,
                                name: item.name,
                                dosage: 'Apply pea-sized nightly / 1 tab OD',
                                frequency: 'Once Daily',
                                durationDays: 14,
                                quantityPrescribed: 1,
                              },
                            ])
                          }
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden />
                          {t('Add')}
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Rx Cart')} />
            <CardBody className="space-y-3">
              {rxCart.length === 0 ? (
                <p className="text-sm text-muted">{t('Select skincare / dermatology medications from the left to build an e-prescription.')}</p>
              ) : (
                <>
                  {rxCart.map((c, idx) => (
                    <div key={`${c.itemId}-${idx}`} className="space-y-2 rounded-lg border border-border p-3 text-xs">
                      <div className="flex items-center justify-between font-semibold text-foreground">
                        <span>{c.name}</span>
                        <button
                          type="button"
                          onClick={() => setRxCart((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:underline"
                        >
                          {t('Remove')}
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Input
                          label={t('Dosage / Application')}
                          value={c.dosage}
                          onChange={(e) =>
                            setRxCart((prev) => prev.map((row, i) => (i === idx ? { ...row, dosage: e.target.value } : row)))
                          }
                        />
                        <Input
                          label={t('Days')}
                          type="number"
                          min="1"
                          value={String(c.durationDays)}
                          onChange={(e) =>
                            setRxCart((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, durationDays: Number(e.target.value) || 7 } : row)),
                            )
                          }
                        />
                        <Input
                          label={t('Qty')}
                          type="number"
                          min="1"
                          value={String(c.quantityPrescribed)}
                          onChange={(e) =>
                            setRxCart((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, quantityPrescribed: Number(e.target.value) || 1 } : row)),
                            )
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <Input label={t('Pharmacist / Patient Notes')} value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
                  <Button loading={submittingRx} onClick={handleSubmitRx} className="w-full">
                    <Pill className="h-4 w-4" aria-hidden />
                    {t('Send E-Prescription to Pharmacy')}
                  </Button>
                </>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
