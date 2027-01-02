import { useMemo, useState } from 'react';
import { CheckCircle2, Edit2, FileCheck2, Plus, Printer, Scissors } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useBranding } from '@/hooks/useBranding';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { doctorsApi } from '@/features/doctors/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';
import type { HairTransplantCase } from './types';

interface ScalpZoneAllocation {
  zone: string;
  grafts: number;
  areaCm2: number;
}

const DEFAULT_ZONES: ScalpZoneAllocation[] = [
  { zone: 'Frontal Hairline', grafts: 800, areaCm2: 18 },
  { zone: 'Left & Right Temples', grafts: 400, areaCm2: 12 },
  { zone: 'Mid-Scalp', grafts: 1000, areaCm2: 28 },
  { zone: 'Vertex / Crown', grafts: 600, areaCm2: 20 },
  { zone: 'Beard / Eyebrow', grafts: 0, areaCm2: 0 },
];

function parseZones(raw: string | null | undefined): ScalpZoneAllocation[] {
  if (!raw) return DEFAULT_ZONES.map((z) => ({ ...z }));
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore malformed json
  }
  return DEFAULT_ZONES.map((z) => ({ ...z }));
}

const STATUS_TONE: Record<string, 'warning' | 'info' | 'success' | 'neutral'> = {
  PLANNED: 'warning',
  IN_SURGERY: 'info',
  COMPLETED: 'success',
  FOLLOW_UP: 'info',
};

const DEFAULT_POST_OP_BILINGUAL =
  'EN: Sleep elevated at 45° for 5 nights; spray saline hourly for 48h; no scratching/helmets for 14 days; gentle baby-shampoo dab wash from Day 4; avoid gym/sauna/smoking for 2 weeks.\n' +
  'नेपाली: ५ रात ४५° उचो तकियामा सुत्नुहोस्; ४८ घण्टासम्म हरेक घण्टा सेलाइन स्प्रे गर्नुहोस्; १४ दिनसम्म कपाल नकन्याउनुहोस् र हेलमेट नलगाउनुहोस्; चौथो दिनबाट बेबी स्याम्पुले हल्का धुनुहोस्; २ हप्तासम्म जिम/चुरोट/मदिरा बन्द गर्नुहोस्।';

export function DermHairTransplantPanel({ canWrite }: { canWrite: boolean }) {
  const t = useT();
  const toast = useToast();
  const { branding } = useBranding();

  const { data: cases, loading, error, refetch } = useQuery(() => dermatologyApi.hairTransplants.list(), []);
  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true }).catch(() => null), []);
  const doctors = doctorsPage?.content ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HairTransplantCase | null>(null);
  const [printCase, setPrintCase] = useState<HairTransplantCase | null>(null);

  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [procedureDate, setProcedureDate] = useState(new Date().toISOString().slice(0, 10));
  const [technique, setTechnique] = useState('FUE');
  const [norwoodStage, setNorwoodStage] = useState('Norwood IV');
  const [leadSurgeon, setLeadSurgeon] = useState('');
  const [assistantTeam, setAssistantTeam] = useState('');
  const [donorArea, setDonorArea] = useState('OCCIPITAL_PARIETAL');
  const [punchSizeMm, setPunchSizeMm] = useState('0.80');
  const [anesthesiaType, setAnesthesiaType] = useState('LOCAL_TUMESCENT');
  const [graftsSingle, setGraftsSingle] = useState('700');
  const [graftsDouble, setGraftsDouble] = useState('1200');
  const [graftsTriple, setGraftsTriple] = useState('750');
  const [graftsQuad, setGraftsQuad] = useState('150');
  const [transectionRatePct, setTransectionRatePct] = useState('3.2');
  const [zones, setZones] = useState<ScalpZoneAllocation[]>(DEFAULT_ZONES.map((z) => ({ ...z })));
  const [extractionStartTime, setExtractionStartTime] = useState('09:30');
  const [extractionEndTime, setExtractionEndTime] = useState('12:00');
  const [implantationStartTime, setImplantationStartTime] = useState('13:00');
  const [implantationEndTime, setImplantationEndTime] = useState('16:30');
  const [prpAdjunct, setPrpAdjunct] = useState(true);
  const [graftPricePerUnit, setGraftPricePerUnit] = useState('55');
  const [packageFee, setPackageFee] = useState('150000');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [status, setStatus] = useState('PLANNED');
  const [operativeNotes, setOperativeNotes] = useState('');
  const [postOpInstructions, setPostOpInstructions] = useState(DEFAULT_POST_OP_BILINGUAL);
  const [saving, setSaving] = useState(false);
  const [issuingId, setIssuingId] = useState<number | null>(null);

  const handleIssueInvoice = async (c: HairTransplantCase) => {
    setIssuingId(c.id);
    try {
      const updated = await dermatologyApi.hairTransplants.issueInvoice(c.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
    } finally {
      setIssuingId(null);
    }
  };

  const openNew = () => {
    setEditing(null);
    setSelectedPatient(null);
    setPatientName('');
    setPatientPhone('');
    setProcedureDate(new Date().toISOString().slice(0, 10));
    setTechnique('FUE');
    setNorwoodStage('Norwood IV');
    setLeadSurgeon(doctors[0]?.fullName ?? '');
    setAssistantTeam('');
    setDonorArea('OCCIPITAL_PARIETAL');
    setPunchSizeMm('0.80');
    setAnesthesiaType('LOCAL_TUMESCENT');
    setGraftsSingle('700');
    setGraftsDouble('1200');
    setGraftsTriple('750');
    setGraftsQuad('150');
    setTransectionRatePct('3.2');
    setZones(DEFAULT_ZONES.map((z) => ({ ...z })));
    setExtractionStartTime('09:30');
    setExtractionEndTime('12:00');
    setImplantationStartTime('13:00');
    setImplantationEndTime('16:30');
    setPrpAdjunct(true);
    setGraftPricePerUnit('55');
    setPackageFee('154000');
    setPaidAmount('0');
    setPaymentMethod('CASH');
    setStatus('PLANNED');
    setOperativeNotes('');
    setPostOpInstructions(DEFAULT_POST_OP_BILINGUAL);
    setModalOpen(true);
  };

  const openEdit = (c: HairTransplantCase) => {
    setEditing(c);
    setSelectedPatient(null);
    setPatientName(c.patientName);
    setPatientPhone(c.patientPhone ?? '');
    setProcedureDate(c.procedureDate);
    setTechnique(c.technique);
    setNorwoodStage(c.norwoodStage ?? 'Norwood IV');
    setLeadSurgeon(c.leadSurgeon);
    setAssistantTeam(c.assistantTeam ?? '');
    setDonorArea(c.donorArea);
    setPunchSizeMm(c.punchSizeMm != null ? String(c.punchSizeMm) : '0.80');
    setAnesthesiaType(c.anesthesiaType ?? 'LOCAL_TUMESCENT');
    setGraftsSingle(String(c.graftsSingle));
    setGraftsDouble(String(c.graftsDouble));
    setGraftsTriple(String(c.graftsTriple));
    setGraftsQuad(String(c.graftsQuad));
    setTransectionRatePct(c.transectionRatePct != null ? String(c.transectionRatePct) : '');
    setZones(parseZones(c.zoneBreakdownJson));
    setExtractionStartTime(c.extractionStartTime ?? '');
    setExtractionEndTime(c.extractionEndTime ?? '');
    setImplantationStartTime(c.implantationStartTime ?? '');
    setImplantationEndTime(c.implantationEndTime ?? '');
    setPrpAdjunct(c.prpAdjunct);
    setGraftPricePerUnit(String(c.graftPricePerUnit ?? 0));
    setPackageFee(String(c.packageFee ?? 0));
    setPaidAmount(String(c.paidAmount ?? 0));
    setPaymentMethod(c.paymentMethod ?? 'CASH');
    setStatus(c.status);
    setOperativeNotes(c.operativeNotes ?? '');
    setPostOpInstructions(c.postOpInstructions ?? DEFAULT_POST_OP_BILINGUAL);
    setModalOpen(true);
  };

  const graftCalc = useMemo(() => {
    const g1 = Math.max(0, Number(graftsSingle) || 0);
    const g2 = Math.max(0, Number(graftsDouble) || 0);
    const g3 = Math.max(0, Number(graftsTriple) || 0);
    const g4 = Math.max(0, Number(graftsQuad) || 0);
    const totalGrafts = g1 + g2 + g3 + g4;
    const totalHairs = g1 + g2 * 2 + g3 * 3 + g4 * 4;
    const avgRatio = totalGrafts > 0 ? (totalHairs / totalGrafts).toFixed(2) : '0.00';
    const zoneTotal = zones.reduce((s, z) => s + (Number(z.grafts) || 0), 0);
    return { totalGrafts, totalHairs, avgRatio, zoneTotal };
  }, [graftsSingle, graftsDouble, graftsTriple, graftsQuad, zones]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = selectedPatient?.fullName || patientName.trim();
    if (!resolvedName || !leadSurgeon.trim()) {
      toast.error(t('Patient and Lead Surgeon are required'));
      return;
    }
    setSaving(true);
    const payload = {
      patientId: selectedPatient?.id ?? editing?.patientId ?? null,
      patientName: resolvedName,
      patientMrn: selectedPatient?.mrn ?? editing?.patientMrn ?? undefined,
      patientPhone: selectedPatient?.phone ?? (patientPhone.trim() || undefined),
      procedureDate,
      technique,
      norwoodStage,
      leadSurgeon: leadSurgeon.trim(),
      assistantTeam: assistantTeam.trim() || undefined,
      donorArea,
      punchSizeMm: punchSizeMm ? Number(punchSizeMm) : null,
      anesthesiaType,
      graftsSingle: Math.max(0, Number(graftsSingle) || 0),
      graftsDouble: Math.max(0, Number(graftsDouble) || 0),
      graftsTriple: Math.max(0, Number(graftsTriple) || 0),
      graftsQuad: Math.max(0, Number(graftsQuad) || 0),
      transectionRatePct: transectionRatePct ? Number(transectionRatePct) : null,
      zoneBreakdownJson: JSON.stringify(zones),
      extractionStartTime: extractionStartTime || undefined,
      extractionEndTime: extractionEndTime || undefined,
      implantationStartTime: implantationStartTime || undefined,
      implantationEndTime: implantationEndTime || undefined,
      prpAdjunct,
      graftPricePerUnit: Math.max(0, Number(graftPricePerUnit) || 0),
      packageFee: Math.max(0, Number(packageFee) || 0),
      paidAmount: Math.max(0, Number(paidAmount) || 0),
      paymentMethod,
      status,
      operativeNotes: operativeNotes.trim() || undefined,
      postOpInstructions: postOpInstructions.trim() || undefined,
    };
    try {
      if (editing) {
        await dermatologyApi.hairTransplants.update(editing.id, payload);
        toast.success(t('Hair transplant operative sheet updated'));
      } else {
        await dermatologyApi.hairTransplants.create(payload);
        toast.success(t('Hair transplant case registered'));
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save hair transplant case'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Scissors className="h-4 w-4 text-primary" aria-hidden />
            <div>
              <h2 className="text-sm font-bold text-foreground">{t('Hair Transplant (FUE / DHI) Operative Registry & Graft Planner')}</h2>
              <p className="text-xs text-muted">
                {t('Track follicular units (1/2/3/4-hair grafts), scalp-zone density per cm², punch size, surgical timing & printable A4 Operative Graft Reports.')}
              </p>
            </div>
          </div>
          {canWrite && (
            <Button size="sm" onClick={openNew}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {t('New Transplant Case')}
            </Button>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label={t('Loading hair transplant registry…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !cases || cases.length === 0 ? (
          <EmptyState
            title={t('No hair transplant cases recorded yet')}
            message={t('Log FUE, DHI, Beard, or Eyebrow transplant surgeries with exact follicular unit counts and scalp zone density.')}
          />
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-border md:hidden">
              {cases.map((c) => (
                <div key={c.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs text-muted">{c.caseNumber} · {c.procedureDate}</div>
                      <div className="text-sm font-bold text-foreground">{c.patientName}</div>
                      <div className="text-xs text-muted">{c.technique} · {c.norwoodStage || '—'} · {c.leadSurgeon}</div>
                    </div>
                    <Badge tone={STATUS_TONE[c.status] ?? 'neutral'}>{c.status.replace('_', ' ')}</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-muted/40 p-2.5 text-center text-xs">
                    <div>
                      <div className="text-[10px] text-muted">{t('Grafts')}</div>
                      <div className="font-mono font-bold text-foreground">{c.totalGrafts.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">{t('Hairs')}</div>
                      <div className="font-mono font-bold text-foreground">{c.totalHairs.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">{t('Fee / Paid')}</div>
                      <div className="font-mono font-semibold text-foreground">{formatMoney(c.paidAmount)}</div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" className="flex-1" onClick={() => setPrintCase(c)}>
                      <Printer className="h-3.5 w-3.5" aria-hidden />
                      {t('Graft Report')}
                    </Button>
                    {canWrite && (
                      <Button size="sm" className="flex-1" onClick={() => openEdit(c)}>
                        <Edit2 className="h-3.5 w-3.5" aria-hidden />
                        {t('Edit Sheet')}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Zero-Scroll Table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/40 text-left uppercase text-muted">
                    <th className="w-[14%] px-3 py-2.5">{t('Case # & Date')}</th>
                    <th className="w-[20%] px-3 py-2.5">{t('Patient & Stage')}</th>
                    <th className="w-[18%] px-3 py-2.5">{t('Technique & Surgeon')}</th>
                    <th className="w-[16%] px-3 py-2.5 text-right">{t('Grafts / Hairs')}</th>
                    <th className="w-[13%] px-3 py-2.5 text-right">{t('Package / Paid')}</th>
                    <th className="w-[9%] px-3 py-2.5">{t('Status')}</th>
                    <th className="w-[10%] px-3 py-2.5 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {cases.map((c) => {
                    const ratio = c.totalGrafts > 0 ? (c.totalHairs / c.totalGrafts).toFixed(2) : '0.00';
                    return (
                      <tr key={c.id} className="hover:bg-surface-muted/35">
                        <td className="px-3 py-2.5 font-mono">
                          <div className="truncate font-semibold text-foreground">{c.caseNumber}</div>
                          <div className="text-[11px] text-muted">{c.procedureDate}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="truncate font-semibold text-foreground" title={c.patientName}>{c.patientName}</div>
                          <div className="truncate text-[11px] text-muted">
                            {c.patientMrn || 'WALK-IN'} · {c.norwoodStage || '—'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="truncate font-semibold text-foreground">
                            {c.technique}{c.punchSizeMm ? ` · ${c.punchSizeMm}mm` : ''}
                          </div>
                          <div className="truncate text-[11px] text-muted" title={c.leadSurgeon}>{c.leadSurgeon}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          <div className="font-bold text-foreground">{c.totalGrafts.toLocaleString()} {t('grafts')}</div>
                          <div className="text-[11px] text-muted">
                            {c.totalHairs.toLocaleString()} {t('hairs')} ({ratio}/g)
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          <div className="font-semibold text-foreground">{formatMoney(c.packageFee)}</div>
                          <div className="text-[11px] text-emerald-600">{t('Paid')}: {formatMoney(c.paidAmount)}</div>
                          {c.invoiceNumber && (
                            <div className="text-[10px] font-semibold text-primary">{c.invoiceNumber}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={STATUS_TONE[c.status] ?? 'neutral'}>{c.status.replace('_', ' ')}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && c.patientId && !c.invoiceId && c.packageFee > 0 && c.status !== 'CANCELLED' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={issuingId === c.id}
                                onClick={() => handleIssueInvoice(c)}
                                title={t('Issue Official IRD Tax Invoice')}
                              >
                                <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                              </Button>
                            )}
                            <Button variant="ghost" size="sm" onClick={() => setPrintCase(c)} title={t('Print Operative Graft Report')}>
                              <Printer className="h-3.5 w-3.5" aria-hidden />
                            </Button>
                            {canWrite && (
                              <Button variant="ghost" size="sm" onClick={() => openEdit(c)} title={t('Edit operative sheet')}>
                                <Edit2 className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Operative Sheet Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `${t('Edit Operative Sheet')} · ${editing.caseNumber}` : t('New Hair Transplant (FUE / DHI) Operative Sheet')}
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {!editing ? (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">{t('Registered Patient (or type walk-in below)')}</label>
                {selectedPatient ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface-muted/35 px-3 py-2 text-xs">
                    <div className="min-w-0 truncate font-semibold text-foreground">
                      {selectedPatient.fullName} <span className="font-mono text-primary">({selectedPatient.mrn})</span>
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>
                      {t('Change')}
                    </Button>
                  </div>
                ) : (
                  <PatientPicker
                    onSelect={(p) => {
                      setSelectedPatient(p);
                      setPatientName(p.fullName);
                      setPatientPhone(p.phone ?? '');
                    }}
                  />
                )}
              </div>
            ) : (
              <div className="sm:col-span-2">
                <Input label={t('Patient Name')} value={patientName} onChange={(e) => setPatientName(e.target.value)} required />
              </div>
            )}
            <Input label={t('Procedure Date')} type="date" value={procedureDate} onChange={(e) => setProcedureDate(e.target.value)} required />
            {!selectedPatient && !editing && (
              <>
                <Input label={t('Walk-in Patient Name')} value={patientName} onChange={(e) => setPatientName(e.target.value)} required />
                <Input label={t('Phone')} value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} />
              </>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Technique')}</label>
              <select
                value={technique}
                onChange={(e) => setTechnique(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="FUE">FUE (Sapphire / Slit)</option>
                <option value="DHI">DHI (Choi Implanter Pen)</option>
                <option value="FUT">FUT (Strip)</option>
                <option value="COMBINED_FUE_FUT">Combined FUE + FUT (Mega Session)</option>
                <option value="BEARD_FUE">Beard Reconstruction FUE</option>
                <option value="EYEBROW_FUE">Eyebrow Transplant FUE</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Norwood / Ludwig Stage')}</label>
              <select
                value={norwoodStage}
                onChange={(e) => setNorwoodStage(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                {['Norwood II', 'Norwood III', 'Norwood III-V', 'Norwood IV', 'Norwood V', 'Norwood VI', 'Norwood VII', 'Ludwig I', 'Ludwig II', 'Ludwig III', 'Beard / Scar'].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Status')}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="PLANNED">{t('Planned')}</option>
                <option value="IN_SURGERY">{t('In Surgery')}</option>
                <option value="COMPLETED">{t('Completed')}</option>
                <option value="FOLLOW_UP">{t('Follow-Up')}</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <Input
              label={t('Lead Surgeon')}
              list="ht-surgeons"
              value={leadSurgeon}
              onChange={(e) => setLeadSurgeon(e.target.value)}
              required
            />
            <datalist id="ht-surgeons">
              {doctors.map((d) => (
                <option key={d.id} value={d.fullName} />
              ))}
            </datalist>
            <Input
              label={t('Assistant Technicians')}
              value={assistantTeam}
              onChange={(e) => setAssistantTeam(e.target.value)}
              placeholder="e.g. Rina, Suman"
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Donor Zone')}</label>
              <select
                value={donorArea}
                onChange={(e) => setDonorArea(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="OCCIPITAL_PARIETAL">Occipital + Parietal Safe Zone</option>
                <option value="OCCIPITAL_BEARD">Occipital + Beard BHT</option>
                <option value="OCCIPITAL_CHEST">Occipital + Chest BHT</option>
                <option value="BEARD_ONLY">Beard Only</option>
              </select>
            </div>
            <Input label={t('Punch Size (mm)')} type="number" step="0.05" value={punchSizeMm} onChange={(e) => setPunchSizeMm(e.target.value)} />
          </div>

          {/* Follicular Unit Counter */}
          <div className="rounded-xl border border-border bg-surface-muted/35 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-foreground">{t('Follicular Unit Graft Count')}</div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span>{t('Total Grafts')}: <strong className="font-mono text-sm text-foreground">{graftCalc.totalGrafts.toLocaleString()}</strong></span>
                <span>{t('Total Hairs')}: <strong className="font-mono text-sm text-foreground">{graftCalc.totalHairs.toLocaleString()}</strong></span>
                <span>{t('Hairs / Graft')}: <strong className="font-mono text-primary">{graftCalc.avgRatio}</strong></span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <Input label={t('1-Hair (Hairline)')} type="number" min="0" value={graftsSingle} onChange={(e) => setGraftsSingle(e.target.value)} />
              <Input label={t('2-Hair Grafts')} type="number" min="0" value={graftsDouble} onChange={(e) => setGraftsDouble(e.target.value)} />
              <Input label={t('3-Hair Grafts')} type="number" min="0" value={graftsTriple} onChange={(e) => setGraftsTriple(e.target.value)} />
              <Input label={t('4-Hair Grafts')} type="number" min="0" value={graftsQuad} onChange={(e) => setGraftsQuad(e.target.value)} />
              <Input label={t('Transection %')} type="number" step="0.1" min="0" max="50" value={transectionRatePct} onChange={(e) => setTransectionRatePct(e.target.value)} />
            </div>
          </div>

          {/* Scalp Zone Density Matrix */}
          <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wide text-foreground">{t('Recipient Scalp Zone Density Map')}</span>
              <span className="font-mono text-muted">{t('Zone Sum')}: {graftCalc.zoneTotal.toLocaleString()} {t('grafts')}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-5">
              {zones.map((z, idx) => {
                const density = z.areaCm2 > 0 ? Math.round(z.grafts / z.areaCm2) : 0;
                return (
                  <div key={z.zone} className="rounded-lg border border-border bg-surface-muted/30 p-2 space-y-1.5">
                    <div className="truncate text-[11px] font-semibold text-foreground" title={z.zone}>{z.zone}</div>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="number"
                        min={0}
                        value={z.grafts}
                        onChange={(e) =>
                          setZones((prev) => prev.map((row, i) => (i === idx ? { ...row, grafts: Number(e.target.value) || 0 } : row)))
                        }
                        aria-label={`${z.zone} grafts`}
                        className="h-7 w-full rounded border border-border bg-surface px-1.5 font-mono text-[11px]"
                        placeholder="Grafts"
                      />
                      <input
                        type="number"
                        min={0}
                        value={z.areaCm2}
                        onChange={(e) =>
                          setZones((prev) => prev.map((row, i) => (i === idx ? { ...row, areaCm2: Number(e.target.value) || 0 } : row)))
                        }
                        aria-label={`${z.zone} cm2`}
                        className="h-7 w-full rounded border border-border bg-surface px-1.5 font-mono text-[11px]"
                        placeholder="cm²"
                      />
                    </div>
                    <div className="text-[10px] font-mono text-muted">
                      {density > 0 ? `${density} g/cm²` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Timing & Billing */}
          <div className="grid gap-3 sm:grid-cols-4">
            <Input label={t('Extraction Start')} type="time" value={extractionStartTime} onChange={(e) => setExtractionStartTime(e.target.value)} />
            <Input label={t('Extraction End')} type="time" value={extractionEndTime} onChange={(e) => setExtractionEndTime(e.target.value)} />
            <Input label={t('Implant Start')} type="time" value={implantationStartTime} onChange={(e) => setImplantationStartTime(e.target.value)} />
            <Input label={t('Implant End')} type="time" value={implantationEndTime} onChange={(e) => setImplantationEndTime(e.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-5 items-end">
            <Input
              label={t('Rate / Graft (NPR)')}
              type="number"
              min="0"
              value={graftPricePerUnit}
              onChange={(e) => {
                setGraftPricePerUnit(e.target.value);
                const est = (Number(e.target.value) || 0) * graftCalc.totalGrafts;
                if (est > 0) setPackageFee(String(est));
              }}
            />
            <Input label={t('Total Package Fee (NPR)')} type="number" min="0" value={packageFee} onChange={(e) => setPackageFee(e.target.value)} />
            <Input label={t('Paid Amount (NPR)')} type="number" min="0" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Payment Mode')}</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="CASH">{t('Cash')}</option>
                <option value="DIGITAL_WALLET">{t('FonePay / QR')}</option>
                <option value="CARD">{t('Card')}</option>
                <option value="BANK_TRANSFER">{t('Bank Transfer')}</option>
              </select>
            </div>
            <label className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface-muted/30 px-3 text-xs font-medium text-foreground">
              <input type="checkbox" checked={prpAdjunct} onChange={(e) => setPrpAdjunct(e.target.checked)} />
              {t('Intra-Op PRP')}
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Textarea
              label={t('Operative Notes & Graft Holding Solution')}
              rows={2}
              value={operativeNotes}
              onChange={(e) => setOperativeNotes(e.target.value)}
              placeholder={t('e.g. Chilled Ringer Lactate / HypoThermosol holding solution, Sapphire 1.1mm & 1.3mm slits, hemostasis good.')}
            />
            <Textarea
              label={t('Post-Op Care (Bilingual EN / नेपाली)')}
              rows={2}
              value={postOpInstructions}
              onChange={(e) => setPostOpInstructions(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit" disabled={saving}>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              {saving ? t('Saving…') : editing ? t('Update Operative Sheet') : t('Save Transplant Case')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Printable A4 Hair Transplant Operative Graft Report */}
      <Modal
        open={Boolean(printCase)}
        onClose={() => setPrintCase(null)}
        title={printCase ? `${t('Operative Graft Report')} · ${printCase.caseNumber}` : t('Operative Graft Report')}
        size="lg"
      >
        {printCase && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-white p-6 text-slate-900 space-y-4 print:border-0 print:p-0">
              <div className="flex items-start justify-between border-b border-slate-300 pb-3">
                <div>
                  <div className="text-base font-bold uppercase tracking-tight">{branding?.name || 'Dermatology & Hair Transplant Hospital'}</div>
                  <div className="text-xs text-slate-600">{branding?.addressLine || ''} {branding?.phone ? `· ${branding.phone}` : ''}</div>
                </div>
                <div className="text-right">
                  <div className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-bold uppercase text-white">
                    HAIR TRANSPLANT GRAFT CERTIFICATE
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-600">{printCase.caseNumber} · {printCase.procedureDate}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div><span className="text-slate-500">Patient:</span> <strong className="block">{printCase.patientName}</strong></div>
                <div><span className="text-slate-500">MRN / Stage:</span> <strong className="block">{printCase.patientMrn || '—'} · {printCase.norwoodStage || '—'}</strong></div>
                <div><span className="text-slate-500">Technique:</span> <strong className="block">{printCase.technique} ({printCase.punchSizeMm ?? '0.8'}mm)</strong></div>
                <div><span className="text-slate-500">Lead Surgeon:</span> <strong className="block">{printCase.leadSurgeon}</strong></div>
              </div>

              <div id="graft-certificate-print" className="space-y-4">
              <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <div>
                  <div className="text-[10px] uppercase text-slate-500">1-Hair / 2-Hair</div>
                  <div className="font-mono text-sm font-bold">{printCase.graftsSingle} / {printCase.graftsDouble}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">3-Hair / 4-Hair</div>
                  <div className="font-mono text-sm font-bold">{printCase.graftsTriple} / {printCase.graftsQuad}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Total Grafts</div>
                  <div className="font-mono text-base font-bold text-slate-900">{printCase.totalGrafts.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-500">Total Hairs</div>
                  <div className="font-mono text-base font-bold text-slate-900">{printCase.totalHairs.toLocaleString()}</div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-bold uppercase text-slate-700">Recipient Scalp Zone Breakdown</div>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-left text-slate-600">
                      <th className="py-1.5">Scalp Zone</th>
                      <th className="py-1.5 text-right">Grafts Implanted</th>
                      <th className="py-1.5 text-right">Area (cm²)</th>
                      <th className="py-1.5 text-right">Density</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {parseZones(printCase.zoneBreakdownJson).filter((z) => z.grafts > 0).map((z) => (
                      <tr key={z.zone}>
                        <td className="py-1.5 font-medium">{z.zone}</td>
                        <td className="py-1.5 text-right font-mono font-semibold">{z.grafts.toLocaleString()}</td>
                        <td className="py-1.5 text-right font-mono">{z.areaCm2 || '—'}</td>
                        <td className="py-1.5 text-right font-mono">{z.areaCm2 > 0 ? `${Math.round(z.grafts / z.areaCm2)} g/cm²` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-slate-500">Donor Zone:</span> <strong>{printCase.donorArea.replace(/_/g, ' ')}</strong></div>
                <div><span className="text-slate-500">Intra-Op PRP Adjunct:</span> <strong>{printCase.prpAdjunct ? 'Yes' : 'No'}</strong></div>
                <div><span className="text-slate-500">Extraction Window:</span> <strong>{printCase.extractionStartTime || '—'} – {printCase.extractionEndTime || '—'}</strong></div>
                <div><span className="text-slate-500">Implantation Window:</span> <strong>{printCase.implantationStartTime || '—'} – {printCase.implantationEndTime || '—'}</strong></div>
              </div>

              {printCase.operativeNotes && (
                <div className="text-xs">
                  <div className="font-bold text-slate-700">Operative Summary:</div>
                  <p className="mt-0.5 whitespace-pre-line text-slate-700">{printCase.operativeNotes}</p>
                </div>
              )}

              {printCase.postOpInstructions && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="font-bold text-slate-800">Post-Transplant Care Instructions (EN / नेपाली)</div>
                  <p className="mt-1 whitespace-pre-line text-slate-700">{printCase.postOpInstructions}</p>
                </div>
              )}

              <div className="flex items-end justify-between border-t border-slate-300 pt-4 text-xs">
                <div>
                  <div className="font-semibold">{printCase.leadSurgeon}</div>
                  <div className="text-slate-500">Lead Hair Transplant Surgeon</div>
                </div>
                <div className="text-right text-slate-500">
                  Assistant Team: {printCase.assistantTeam || '—'}
                </div>
              </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <Button variant="secondary" onClick={() => setPrintCase(null)}>{t('Close')}</Button>
              <Button
                onClick={() => {
                  const el = document.getElementById('graft-certificate-print');
                  if (!el) return window.print();
                  const w = window.open('', '_blank', 'width=850,height=900');
                  if (!w) return window.print();
                  w.document.write(
                    `<!doctype html><html><head><meta charset="utf-8"><title>Hair Transplant Graft Certificate</title>` +
                      `<style>` +
                      `body{font-family:system-ui,-apple-system,sans-serif;color:#0f172a;background:#fff;margin:28px;line-height:1.45;font-size:12px;}` +
                      `table{width:100%;border-collapse:collapse;margin-top:6px;}` +
                      `th,td{padding:6px 4px;border-bottom:1px solid #cbd5e1;text-align:left;}` +
                      `th:last-child,td:last-child{text-align:right;}` +
                      `.grid{display:grid;gap:8px;}` +
                      `.grid-cols-4{grid-template-columns:repeat(4,1fr);}` +
                      `.grid-cols-2{grid-template-columns:repeat(2,1fr);}` +
                      `h2{margin:0 0 12px;font-size:18px;}` +
                      `@media print{body{margin:16mm;}}` +
                      `</style></head><body>` +
                      `<h2>Hair Transplant Graft Certificate — ${printCase.patientName || ''}</h2>` +
                      `<p style="color:#475569;margin:0 0 14px;">Technique: <strong>${printCase.technique} (${printCase.punchSizeMm ?? '0.8'}mm)</strong> &nbsp;·&nbsp; Lead Surgeon: <strong>${printCase.leadSurgeon || '—'}</strong></p>` +
                      el.innerHTML +
                      `</body></html>`,
                  );
                  w.document.close();
                  w.focus();
                  setTimeout(() => w.print(), 250);
                }}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden />
                {t('Print Graft Certificate')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
