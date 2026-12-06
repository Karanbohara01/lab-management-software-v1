import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, FlaskConical, Link2, Pill, Plus, Printer, Save } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { pharmacyApi } from '@/features/pharmacy/api';
import { patientsApi } from '@/features/patients/api';
import { testCatalogApi } from '@/features/catalog/api';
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
import { tOpts, useT } from '@/i18n';
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import { DentalReceiptModal, DentalSummaryPrintModal } from './DentalPrintModal';
import { OdontogramChart, parseOdontogram, type OdontogramMap } from './OdontogramChart';

type EmrTab = 'odontogram' | 'treatments' | 'rx';

export function DentalEmrPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const id = Number(visitId);
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canClinical = hasPermission(PERMISSIONS.DENTAL_CLINICAL);
  const canWrite = hasPermission(PERMISSIONS.DENTAL_WRITE) || canClinical;
  const canBill = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_BILLING);

  const [tab, setTab] = useState<EmrTab>('odontogram');
  const [printSummaryOpen, setPrintSummaryOpen] = useState(false);
  const [printReceiptOpen, setPrintReceiptOpen] = useState(false);
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  const { data: detail, loading, error, refetch } = useQuery(
    () => (id ? dentalApi.visits.detail(id) : Promise.reject('Invalid visit ID')),
    [id],
  );

  usePageTitle(detail ? `${detail.visit.patientName} · Dental Odontogram` : t('Dental Odontogram'));

  // Clinical & Odontogram fields
  const [medicalAlerts, setMedicalAlerts] = useState('');
  const [oralHygieneStatus, setOralHygieneStatus] = useState('GOOD');
  const [occlusionType, setOcclusionType] = useState('CLASS_I');
  const [periodontalNotes, setPeriodontalNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [odontogram, setOdontogram] = useState<OdontogramMap>({});
  const [homeCareAdvice, setHomeCareAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [savingEmr, setSavingEmr] = useState(false);

  // Quick treatment booking
  const { data: catalog } = useQuery(() => dentalApi.catalog.list({ activeOnly: true }), []);
  const [procId, setProcId] = useState('');
  const [toothNumbers, setToothNumbers] = useState('');
  const [procDate, setProcDate] = useState(new Date().toISOString().slice(0, 10));
  const [bookingProc, setBookingProc] = useState(false);

  // Walk-in MRN linking
  const [linkPatientQuery, setLinkPatientQuery] = useState('');
  const [linkPatientId, setLinkPatientId] = useState('');
  const [linkingPatient, setLinkingPatient] = useState(false);

  // Pharmacy Rx & Lab Orders
  const [rxQuery, setRxQuery] = useState('');
  const [rxCart, setRxCart] = useState<{ itemId: number; name: string; dosage: string; frequency: string; durationDays: number; quantityPrescribed: number }[]>([]);
  const [rxNotes, setRxNotes] = useState('');
  const [submittingRx, setSubmittingRx] = useState(false);

  const [labQuery, setLabQuery] = useState('');
  const [selectedTests, setSelectedTests] = useState<{ id: number; code: string; name: string }[]>([]);
  const [labNotes, setLabNotes] = useState('');
  const [orderingLab, setOrderingLab] = useState(false);

  const { data: linkCandidates } = useQuery(
    () => (!detail?.visit.patientId && canWrite ? patientsApi.list({ query: linkPatientQuery || undefined, activeOnly: true, size: 15 }) : Promise.resolve(null)),
    [detail?.visit.patientId, canWrite, linkPatientQuery],
  );

  const { data: medPage } = useQuery(
    () => (tab === 'rx' && canClinical ? pharmacyApi.items.list({ query: rxQuery || undefined, size: 15 }) : Promise.resolve(null)),
    [tab, canClinical, rxQuery],
  );

  const { data: labCatalogPage } = useQuery(
    () => (tab === 'rx' && canClinical ? testCatalogApi.list({ query: labQuery || undefined, activeOnly: true, size: 15 }) : Promise.resolve(null)),
    [tab, canClinical, labQuery],
  );

  useEffect(() => {
    if (!detail?.visit) return;
    const v = detail.visit;
    setMedicalAlerts(v.medicalAlerts || '');
    setOralHygieneStatus(v.oralHygieneStatus || 'GOOD');
    setOcclusionType(v.occlusionType || 'CLASS_I');
    setPeriodontalNotes(v.periodontalNotes || '');
    setDiagnosis(v.diagnosis || '');
    setTreatmentPlan(v.treatmentPlan || '');
    setOdontogram(parseOdontogram(v.odontogramJson));
    setHomeCareAdvice(v.homeCareAdvice || 'Brush twice daily with soft-bristled brush & fluoridated toothpaste; floss nightly.');
    setFollowUpDate(v.followUpDate || '');
  }, [detail]);

  if (loading && !detail) return <LoadingState label={t('Loading Dental EMR & Odontogram…')} />;
  if (error || !detail) return <ErrorState message={error || t('Visit not found')} onRetry={refetch} />;

  const { visit, treatments, prescriptions } = detail;

  const handleSaveEmr = async (markCompleted: boolean) => {
    setSavingEmr(true);
    try {
      await dentalApi.visits.saveEmr(visit.id, {
        medicalAlerts: medicalAlerts || undefined,
        oralHygieneStatus: oralHygieneStatus || undefined,
        occlusionType: occlusionType || undefined,
        periodontalNotes: periodontalNotes || undefined,
        diagnosis: diagnosis || undefined,
        treatmentPlan: treatmentPlan || undefined,
        odontogramJson: JSON.stringify(odontogram),
        homeCareAdvice: homeCareAdvice || undefined,
        followUpDate: followUpDate || null,
        status: markCompleted ? 'COMPLETED' : 'IN_CONSULTATION',
      });
      toast.success(markCompleted ? t('Dental consultation signed off') : t('Odontogram & Dental EMR saved'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save Dental EMR'));
    } finally {
      setSavingEmr(false);
    }
  };

  const handleBookTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procId || !visit.patientId) {
      toast.error(t('Registered patient MRN and procedure are required'));
      return;
    }
    setBookingProc(true);
    try {
      await dentalApi.treatments.create({
        visitId: visit.id,
        patientId: visit.patientId,
        procedureId: Number(procId),
        toothNumbers: toothNumbers || undefined,
        scheduledDate: procDate,
      });
      toast.success(t('Dental treatment added to visit'));
      setProcId('');
      setToothNumbers('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule treatment'));
    } finally {
      setBookingProc(false);
    }
  };

  const handleLinkPatient = async () => {
    if (!linkPatientId) return;
    setLinkingPatient(true);
    try {
      await dentalApi.visits.linkPatient(visit.id, Number(linkPatientId));
      toast.success(t('Walk-in visit linked to patient MRN'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to link patient'));
    } finally {
      setLinkingPatient(false);
    }
  };

  const handleSubmitRx = async () => {
    if (rxCart.length === 0) return;
    setSubmittingRx(true);
    try {
      const created = await dentalApi.visits.createPrescription(visit.id, {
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

  const handleOrderLab = async () => {
    if (selectedTests.length === 0) return;
    setOrderingLab(true);
    try {
      const created = await dentalApi.visits.orderLab(visit.id, {
        testIds: selectedTests.map((x) => x.id),
        priority: 'ROUTINE',
        clinicalNotes: labNotes || undefined,
        confirmOrder: true,
      });
      toast.success(t('Lab order {num} placed', { num: created.prescriptionNumber }));
      setSelectedTests([]);
      setLabNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not place lab order'));
    } finally {
      setOrderingLab(false);
    }
  };

  return (
    <>
      <DentalHeader
        title={`${visit.patientName} · ${visit.visitNumber}`}
        description={`${visit.doctorName} · ${visit.patientMrn || 'WALK-IN'}${visit.patientAgeGender ? ` · ${visit.patientAgeGender}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPrintReceiptOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Receipt')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPrintSummaryOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print Dental Summary')}
            </Button>
            <Link to="/app/dental">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t('Back to Queue')}
              </Button>
            </Link>
          </div>
        }
      />

      {!visit.patientId && canWrite && (
        <Card className="mb-4 border-amber-500/35 bg-amber-500/5 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-amber-800 dark:text-amber-300">
                <Link2 className="h-4 w-4" aria-hidden />
                {t('Walk-in Visit (No Linked MRN)')}
              </div>
              <p className="text-xs text-muted">{t('Link this visit to a Master Patient Record (MRN) to enable Treatments, Lab Orders & IRD Tax Invoicing.')}</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Input placeholder={t('Search patient…')} value={linkPatientQuery} onChange={(e) => setLinkPatientQuery(e.target.value)} className="w-44" />
              <Select
                value={linkPatientId}
                onChange={(e) => setLinkPatientId(e.target.value)}
                options={[
                  { value: '', label: t('Choose MRN…') },
                  ...(linkCandidates?.content ?? []).map((p) => ({ value: String(p.id), label: `${p.fullName} (${p.mrn})` })),
                ]}
                className="w-60"
              />
              <Button size="sm" onClick={handleLinkPatient} loading={linkingPatient} disabled={!linkPatientId}>
                {t('Link Patient')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Clinical Banner + Tabs */}
      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={visit.status === 'COMPLETED' ? 'success' : 'info'}>{visit.status.replace(/_/g, ' ')}</Badge>
            <Badge tone="neutral">{visit.visitType.replace(/_/g, ' ')}</Badge>
            <Badge tone={visit.paymentStatus === 'PAID' ? 'success' : 'danger'}>
              Fee {formatMoney(visit.consultationFee)} · {visit.paymentStatus}
            </Badge>
            {visit.invoiceId ? (
              <Link
                to={`/app/invoices/${visit.invoiceId}`}
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 hover:underline dark:bg-indigo-950/40 dark:text-indigo-300"
              >
                IRD {visit.invoiceNumber}
              </Link>
            ) : (
              canBill &&
              visit.patientId &&
              visit.consultationFee > 0 &&
              visit.status !== 'CANCELLED' && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={issuingInvoice}
                  onClick={async () => {
                    setIssuingInvoice(true);
                    try {
                      const updated = await dentalApi.visits.issueInvoice(visit.id);
                      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
                      refetch();
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
                    } finally {
                      setIssuingInvoice(false);
                    }
                  }}
                >
                  {t('Issue IRD Bill')}
                </Button>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'odontogram', label: t('FDI Odontogram & EMR'), icon: FileText },
                { id: 'treatments', label: `${t('Treatments & Ortho')} (${treatments.length})`, icon: Plus },
                { id: 'rx', label: `${t('Rx & Lab Orders')} (${prescriptions.length})`, icon: Pill },
              ] as const
            ).map((tItem) => {
              const Icon = tItem.icon;
              return (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setTab(tItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === tItem.id
                      ? 'bg-sky-600 text-white shadow-sm'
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

      {tab === 'odontogram' && (
        <div className="space-y-5">
          <Card>
            <CardHeader
              title={t('Interactive 32-Tooth Adult FDI Odontogram')}
              description={t('Click any tooth to mark caries, fillings, RCT, crowns, implants, extractions, or ortho brackets')}
            />
            <CardBody>
              <OdontogramChart value={odontogram} onChange={setOdontogram} readOnly={!canClinical} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Oral Examination & Treatment Plan')} />
            <CardBody className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input label={t('Medical Alerts')} value={medicalAlerts} onChange={(e) => setMedicalAlerts(e.target.value)} placeholder="Allergies, Warfarin, Diabetes" />
                <Select
                  label={t('Oral Hygiene Status')}
                  value={oralHygieneStatus}
                  onChange={(e) => setOralHygieneStatus(e.target.value)}
                  options={tOpts([
                    { value: 'GOOD', label: 'Good' },
                    { value: 'FAIR', label: 'Fair (Mild Calculus)' },
                    { value: 'POOR', label: 'Poor (Heavy Calculus / Plaque)' },
                  ])}
                />
                <Select
                  label={t('Occlusion Classification')}
                  value={occlusionType}
                  onChange={(e) => setOcclusionType(e.target.value)}
                  options={tOpts([
                    { value: 'CLASS_I', label: 'Angle Class I (Normal)' },
                    { value: 'CLASS_II', label: 'Angle Class II' },
                    { value: 'CLASS_III', label: 'Angle Class III' },
                    { value: 'CROSSBITE', label: 'Crossbite / Open Bite' },
                  ])}
                />
              </div>
              <Input label={t('Periodontal / Gingival Notes')} value={periodontalNotes} onChange={(e) => setPeriodontalNotes(e.target.value)} placeholder="Bleeding on probing, pocket depths, mobility..." />
              <Input label={t('Clinical Diagnosis')} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="e.g., Irreversible pulpitis #46, Generalized gingivitis" />
              <Textarea label={t('Planned Dental Procedures')} value={treatmentPlan} onChange={(e) => setTreatmentPlan(e.target.value)} rows={2} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label={t('Home Care & Oral Hygiene Advice')} value={homeCareAdvice} onChange={(e) => setHomeCareAdvice(e.target.value)} />
                <Input label={t('Next Follow-up Date (Auto SMS Reminder)')} type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
              </div>

              {canClinical && (
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button variant="secondary" loading={savingEmr} onClick={() => handleSaveEmr(false)}>
                    <Save className="h-4 w-4" aria-hidden />
                    {t('Save Odontogram & EMR')}
                  </Button>
                  <Button loading={savingEmr} onClick={() => handleSaveEmr(true)}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    {t('Complete & Sign Consultation')}
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'treatments' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title={t('Linked Treatments, Ortho & Implants')} />
            <CardBody>
              {treatments.length === 0 ? (
                <p className="text-sm text-muted">{t('No treatments linked to this visit yet.')}</p>
              ) : (
                <div className="space-y-3">
                  {treatments.map((s) => (
                    <div key={s.id} className="rounded-xl border border-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-foreground">{s.procedureName}</div>
                          <div className="text-xs text-muted">
                            {s.sessionNumber} · {s.scheduledDate} {s.toothNumbers ? `· FDI #${s.toothNumbers}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status}</Badge>
                          <span className="font-mono text-xs font-semibold">{formatMoney(s.feeAmount)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Schedule Treatment from Chair')} />
            <CardBody>
              {!visit.patientId ? (
                <p className="text-xs text-muted">{t('Link a registered patient MRN above first.')}</p>
              ) : (
                <form onSubmit={handleBookTreatment} className="space-y-3">
                  <Select
                    label={t('Dental Procedure')}
                    value={procId}
                    onChange={(e) => setProcId(e.target.value)}
                    options={[
                      { value: '', label: t('Choose…') },
                      ...(catalog ?? []).map((c) => ({ value: String(c.id), label: `${c.name} (${formatMoney(c.unitPrice)})` })),
                    ]}
                  />
                  <Input label={t('FDI Tooth #(s)')} value={toothNumbers} onChange={(e) => setToothNumbers(e.target.value)} placeholder="e.g., 16, 46" />
                  <Input label={t('Date')} type="date" value={procDate} onChange={(e) => setProcDate(e.target.value)} />
                  <Button type="submit" loading={bookingProc} className="w-full">
                    <Plus className="h-4 w-4" aria-hidden />
                    {t('Add Treatment')}
                  </Button>
                </form>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'rx' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title={t('Dental Antibiotics, Analgesics & Mouthwash Rx')} description={t('Sends directly to Pharmacy Doctor Rx Queue')} />
              <CardBody className="space-y-3">
                {prescriptions.filter((p) => p.linkType !== 'LAB_ORDER').map((rx) => (
                  <div key={rx.id} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                    <div className="font-mono font-semibold">{rx.prescriptionNumber}</div>
                    <div className="text-muted">{rx.summary}</div>
                  </div>
                ))}
                {canClinical && (
                  <>
                    <Input label={t('Search Pharmacy Stock')} placeholder="Amoxicillin, Ketorolac, Chlorhexidine…" value={rxQuery} onChange={(e) => setRxQuery(e.target.value)} />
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
                                { itemId: item.id, name: item.name, dosage: '1 tab TDS after meals', frequency: 'TDS', durationDays: 5, quantityPrescribed: 15 },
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
                  <p className="text-sm text-muted">{t('Select medicines from the left to build a dental prescription.')}</p>
                ) : (
                  <>
                    <div className="space-y-2">
                      {rxCart.map((c, idx) => (
                        <div key={`${c.itemId}-${idx}`} className="rounded-lg border border-border p-2.5 text-xs space-y-2">
                          <div className="flex items-center justify-between font-semibold">
                            <span>{c.name}</span>
                            <button type="button" className="text-rose-600" onClick={() => setRxCart((p) => p.filter((_, i) => i !== idx))}>{t('Remove')}</button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Input label={t('Dosage')} value={c.dosage} onChange={(e) => setRxCart((p) => p.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))} />
                            <Input label={t('Days')} type="number" min="1" value={String(c.durationDays)} onChange={(e) => setRxCart((p) => p.map((x, i) => (i === idx ? { ...x, durationDays: Number(e.target.value) || 1 } : x)))} />
                            <Input label={t('Qty')} type="number" min="1" value={String(c.quantityPrescribed)} onChange={(e) => setRxCart((p) => p.map((x, i) => (i === idx ? { ...x, quantityPrescribed: Number(e.target.value) || 1 } : x)))} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <Input label={t('Rx Notes')} value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
                    <Button onClick={handleSubmitRx} loading={submittingRx} className="w-full">{t('Send E-Prescription to Pharmacy')}</Button>
                  </>
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title={t('Pre-Op Blood & Coagulation Lab Orders')} description={t('Order CBC, PT/INR, RBS, HBsAg, or Biopsy directly to Pathology')} />
            <CardBody className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                {prescriptions.filter((p) => p.linkType === 'LAB_ORDER').map((ord) => (
                  <div key={ord.id} className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs">
                    <div className="flex items-center justify-between font-mono font-semibold">
                      <span>{ord.prescriptionNumber}</span>
                      <Link to={`/app/orders/${ord.prescriptionId}`} className="text-sky-600 hover:underline">{t('Open Order')}</Link>
                    </div>
                    <div className="text-muted">{ord.summary}</div>
                  </div>
                ))}
                {canClinical && visit.patientId && (
                  <>
                    <Input label={t('Search Lab Tests')} placeholder="CBC, PT/INR, HbA1c, Biopsy…" value={labQuery} onChange={(e) => setLabQuery(e.target.value)} />
                    <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                      {(labCatalogPage?.content ?? []).map((test) => {
                        const chosen = selectedTests.some((x) => x.id === test.id);
                        return (
                          <div key={test.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <div>
                              <div className="font-semibold text-foreground">{test.name}</div>
                              <div className="font-mono text-muted">{test.code}</div>
                            </div>
                            <Button
                              size="sm"
                              variant={chosen ? 'ghost' : 'secondary'}
                              disabled={chosen}
                              onClick={() => setSelectedTests((prev) => [...prev, { id: test.id, code: test.code, name: test.name }])}
                            >
                              {chosen ? t('Added') : t('Add')}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-3">
                {selectedTests.length > 0 && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedTests.map((tst) => (
                        <Badge key={tst.id} tone="info">
                          {tst.name}
                          <button type="button" className="ml-1.5 font-bold" onClick={() => setSelectedTests((p) => p.filter((x) => x.id !== tst.id))}>×</button>
                        </Badge>
                      ))}
                    </div>
                    <Input label={t('Clinical Notes')} value={labNotes} onChange={(e) => setLabNotes(e.target.value)} />
                    <Button onClick={handleOrderLab} loading={orderingLab} className="w-full">
                      <FlaskConical className="h-4 w-4" aria-hidden />
                      {t('Confirm & Send Lab Order')}
                    </Button>
                  </>
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      <DentalSummaryPrintModal open={printSummaryOpen} onClose={() => setPrintSummaryOpen(false)} detail={detail} />
      <DentalReceiptModal
        open={printReceiptOpen}
        onClose={() => setPrintReceiptOpen(false)}
        refNumber={visit.visitNumber}
        date={visit.visitDate}
        patientName={visit.patientName}
        patientMrn={visit.patientMrn}
        providerName={visit.doctorName}
        itemTitle={`Dental Consultation (${visit.visitType.replace(/_/g, ' ')})`}
        itemSubtitle={visit.diagnosis || visit.chiefComplaint}
        feeAmount={visit.consultationFee}
        paidAmount={visit.paidAmount}
        paymentStatus={visit.paymentStatus}
        paymentMethod={visit.paymentMethod}
      />
    </>
  );
}
