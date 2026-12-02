import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import { FlatCheckInIcon, FlatHeartPulseIcon, FlatTriageVitalsIcon } from './OpdFlatIcons';
import {
  OpdEmptyState,
  OpdFilterPill,
  OpdPageMotion,
  OpdPriorityBadge,
  OpdPulseLoader,
  OpdStatusBadge,
  isVitalAbnormal,
} from './OpdUi';
import type { OpdTriagePriority, OpdVisit } from './types';

export function OpdTriagePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialVisitId = searchParams.get('visitId');

  const { data: queue = [], loading, refetch } = useQuery(() => opdApi.visits.queue(), []);
  const [filterMode, setFilterMode] = useState<'AWAITING' | 'ALL'>('AWAITING');
  const [selectedId, setSelectedId] = useState<number | null>(initialVisitId ? Number(initialVisitId) : null);

  // Vitals form fields
  const [bpSystolic, setBpSystolic] = useState('');
  const [bpDiastolic, setBpDiastolic] = useState('');
  const [pulseBpm, setPulseBpm] = useState('');
  const [temperatureC, setTemperatureC] = useState('');
  const [spo2Percent, setSpo2Percent] = useState('');
  const [respiratoryRate, setRespiratoryRate] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [bloodSugarMgdl, setBloodSugarMgdl] = useState('');
  const [painScore, setPainScore] = useState('0');
  const [allergies, setAllergies] = useState('');
  const [triagePriority, setTriagePriority] = useState<OpdTriagePriority>('ROUTINE');
  const [triageNotes, setTriageNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredQueue = useMemo(() => {
    if (filterMode === 'ALL') return queue;
    return queue.filter((v) => v.status === 'WAITING' || v.status === 'VITALS_DONE');
  }, [queue, filterMode]);

  useEffect(() => {
    if (!selectedId && filteredQueue.length > 0) {
      const first = filteredQueue[0];
      if (first) setSelectedId(first.id);
    }
  }, [filteredQueue, selectedId]);

  const selectedVisit: OpdVisit | null = useMemo(
    () => queue.find((v) => v.id === selectedId) ?? null,
    [queue, selectedId],
  );

  // Populate form when switching selected patient
  useEffect(() => {
    if (!selectedVisit) return;
    const v = selectedVisit.latestVital;
    setBpSystolic(v?.bpSystolic != null ? String(v.bpSystolic) : '');
    setBpDiastolic(v?.bpDiastolic != null ? String(v.bpDiastolic) : '');
    setPulseBpm(v?.pulseBpm != null ? String(v.pulseBpm) : '');
    setTemperatureC(v?.temperatureC != null ? String(v.temperatureC) : '');
    setSpo2Percent(v?.spo2Percent != null ? String(v.spo2Percent) : '');
    setRespiratoryRate(v?.respiratoryRate != null ? String(v.respiratoryRate) : '');
    setWeightKg(v?.weightKg != null ? String(v.weightKg) : '');
    setHeightCm(v?.heightCm != null ? String(v.heightCm) : '');
    setBloodSugarMgdl(v?.bloodSugarMgdl != null ? String(v.bloodSugarMgdl) : '');
    setPainScore(v?.painScore != null ? String(v.painScore) : '0');
    setAllergies(v?.allergies ?? '');
    setTriagePriority(selectedVisit.triagePriority);
    setTriageNotes(v?.triageNotes ?? '');
  }, [selectedVisit]);

  const computedBmi = useMemo(() => {
    const w = Number(weightKg);
    const h = Number(heightCm);
    if (w > 0 && h > 0) {
      const hm = h / 100;
      return (w / (hm * hm)).toFixed(1);
    }
    return null;
  }, [weightKg, heightCm]);

  const liveAbnormal = useMemo(() => {
    const sys = bpSystolic ? Number(bpSystolic) : null;
    const dia = bpDiastolic ? Number(bpDiastolic) : null;
    const hr = pulseBpm ? Number(pulseBpm) : null;
    const temp = temperatureC ? Number(temperatureC) : null;
    const spo2 = spo2Percent ? Number(spo2Percent) : null;
    const rr = respiratoryRate ? Number(respiratoryRate) : null;
    return isVitalAbnormal({
      id: 0,
      visitId: 0,
      bpSystolic: sys,
      bpDiastolic: dia,
      pulseBpm: hr,
      temperatureC: temp,
      spo2Percent: spo2,
      respiratoryRate: rr,
      weightKg: null,
      heightCm: null,
      bmi: null,
      bloodSugarMgdl: null,
      painScore: null,
      allergies: null,
      triageNotes: null,
      recordedBy: null,
      recordedAt: '',
    });
  }, [bpSystolic, bpDiastolic, pulseBpm, temperatureC, spo2Percent, respiratoryRate]);

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVisit) return;
    setSaving(true);
    try {
      await opdApi.vitals.record(selectedVisit.id, {
        bpSystolic: bpSystolic ? Number(bpSystolic) : null,
        bpDiastolic: bpDiastolic ? Number(bpDiastolic) : null,
        pulseBpm: pulseBpm ? Number(pulseBpm) : null,
        temperatureC: temperatureC ? Number(temperatureC) : null,
        spo2Percent: spo2Percent ? Number(spo2Percent) : null,
        respiratoryRate: respiratoryRate ? Number(respiratoryRate) : null,
        weightKg: weightKg ? Number(weightKg) : null,
        heightCm: heightCm ? Number(heightCm) : null,
        bloodSugarMgdl: bloodSugarMgdl ? Number(bloodSugarMgdl) : null,
        painScore: painScore ? Number(painScore) : null,
        allergies: allergies.trim() || undefined,
        triagePriority,
        triageNotes: triageNotes.trim() || undefined,
      });
      toast.success(`Vitals saved for ${selectedVisit.tokenDisplay} — ready for consultation`);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record vitals');
    } finally {
      setSaving(false);
    }
  };

  return (
    <OpdPageMotion>
      <OpdHeader />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Triage Queue List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 shadow-card">
            <div className="flex items-center gap-2">
              <FlatHeartPulseIcon className="h-5 w-5" />
              <span className="text-sm font-bold text-foreground">Triage Queue ({filteredQueue.length})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <OpdFilterPill active={filterMode === 'AWAITING'} onClick={() => setFilterMode('AWAITING')}>
                Waiting / Triaged
              </OpdFilterPill>
              <OpdFilterPill active={filterMode === 'ALL'} onClick={() => setFilterMode('ALL')}>
                All Active
              </OpdFilterPill>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface shadow-card overflow-hidden">
            {loading && queue.length === 0 ? (
              <OpdPulseLoader label="Loading OPD triage queue..." />
            ) : filteredQueue.length === 0 ? (
              <OpdEmptyState
                icon={<FlatTriageVitalsIcon className="h-7 w-7" />}
                title="No patients awaiting triage"
                description="All checked-in OPD patients have completed triage vitals."
              />
            ) : (
              <ul className="divide-y divide-border/70 max-h-[640px] overflow-y-auto">
                {filteredQueue.map((v) => {
                  const active = v.id === selectedId;
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(v.id)}
                        className={`w-full px-4 py-3 text-left transition-colors ${
                          active
                            ? 'bg-primary/8 border-l-4 border-l-primary'
                            : 'hover:bg-surface-muted/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-primary px-2 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                              {v.tokenDisplay}
                            </span>
                            <span className="text-sm font-bold text-foreground">{v.patientName}</span>
                          </div>
                          <OpdPriorityBadge priority={v.triagePriority} />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                          <span>
                            {v.patientAgeGender || 'Walk-in'} · {v.doctorName}
                          </span>
                          <OpdStatusBadge status={v.status} />
                        </div>
                        {v.chiefComplaint && (
                          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{v.chiefComplaint}</p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Nursing Vitals Entry Form */}
        <div className="lg:col-span-7">
          {!selectedVisit ? (
            <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
              <OpdEmptyState
                icon={<FlatTriageVitalsIcon className="h-7 w-7" />}
                title="Select a patient from the queue"
                description="Choose any waiting patient on the left to record baseline vitals, BMI, allergies, and triage priority."
              />
            </div>
          ) : (
            <form
              onSubmit={handleSaveVitals}
              className="rounded-xl border border-border bg-surface p-5 shadow-card space-y-5"
            >
              {/* Patient Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-sm font-black text-primary-foreground">
                    {selectedVisit.tokenDisplay}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-foreground">{selectedVisit.patientName}</h2>
                      <OpdStatusBadge status={selectedVisit.status} />
                    </div>
                    <p className="text-xs text-muted">
                      {selectedVisit.patientMrn || 'WALK-IN'} · {selectedVisit.patientAgeGender || ''} ·{' '}
                      {selectedVisit.doctorName} ({selectedVisit.roomNumber || 'OPD'})
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate(`/app/opd/consult/${selectedVisit.id}`)}
                  className="gap-1.5 text-xs"
                >
                  Open Consult EMR
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </div>

              {selectedVisit.chiefComplaint && (
                <div className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs">
                  <span className="font-bold uppercase tracking-wider text-muted">Chief Complaint: </span>
                  <span className="font-medium text-foreground">{selectedVisit.chiefComplaint}</span>
                </div>
              )}

              {liveAbnormal && (
                <div className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-semibold text-danger">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    Abnormal vital sign detected (BP/SpO₂/Temp/HR out of normal range). Consider escalating triage priority.
                  </span>
                </div>
              )}

              {/* Primary Vitals Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Input
                  label="BP Systolic (mmHg)"
                  type="number"
                  placeholder="120"
                  value={bpSystolic}
                  onChange={(e) => setBpSystolic(e.target.value)}
                />
                <Input
                  label="BP Diastolic (mmHg)"
                  type="number"
                  placeholder="80"
                  value={bpDiastolic}
                  onChange={(e) => setBpDiastolic(e.target.value)}
                />
                <Input
                  label="Pulse / Heart Rate (bpm)"
                  type="number"
                  placeholder="76"
                  value={pulseBpm}
                  onChange={(e) => setPulseBpm(e.target.value)}
                />
                <Input
                  label="Temperature (°C)"
                  type="number"
                  step="0.1"
                  placeholder="37.0"
                  value={temperatureC}
                  onChange={(e) => setTemperatureC(e.target.value)}
                />
                <Input
                  label="SpO₂ (%)"
                  type="number"
                  min="50"
                  max="100"
                  placeholder="98"
                  value={spo2Percent}
                  onChange={(e) => setSpo2Percent(e.target.value)}
                />
                <Input
                  label="Resp. Rate (/min)"
                  type="number"
                  placeholder="18"
                  value={respiratoryRate}
                  onChange={(e) => setRespiratoryRate(e.target.value)}
                />
              </div>

              {/* Anthropometry & Sugar/Pain */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 items-end">
                <Input
                  label="Weight (kg)"
                  type="number"
                  step="0.1"
                  placeholder="65.0"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
                <Input
                  label="Height (cm)"
                  type="number"
                  step="0.5"
                  placeholder="170"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                />
                <div className="rounded-lg border border-border bg-surface-muted/50 px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase text-muted">Auto BMI</span>
                  <span className="text-sm font-bold text-foreground tabular-nums">
                    {computedBmi ? `${computedBmi} kg/m²` : '—'}
                  </span>
                </div>
                <Input
                  label="RBS / Sugar (mg/dL)"
                  type="number"
                  placeholder="105"
                  value={bloodSugarMgdl}
                  onChange={(e) => setBloodSugarMgdl(e.target.value)}
                />
              </div>

              {/* Priority, Pain Score & Allergies */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">Triage Acuity</label>
                  <select
                    value={triagePriority}
                    onChange={(e) => setTriagePriority(e.target.value as OpdTriagePriority)}
                    className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground"
                  >
                    <option value="ROUTINE">Routine</option>
                    <option value="URGENT">Urgent</option>
                    <option value="EMERGENCY">Emergency (Immediate)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">Pain Score (0–10)</label>
                  <select
                    value={painScore}
                    onChange={(e) => setPainScore(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground"
                  >
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 0 ? '(No Pain)' : n >= 7 ? '(Severe)' : n >= 4 ? '(Moderate)' : '(Mild)'}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Known Allergies"
                  placeholder="e.g., NKDA, Penicillin, Sulfa..."
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">Nursing Triage Observations</label>
                <textarea
                  rows={2}
                  value={triageNotes}
                  onChange={(e) => setTriageNotes(e.target.value)}
                  placeholder="Airway, breathing, consciousness, acute distress notes..."
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                <Button type="submit" disabled={saving} className="gap-1.5">
                  {selectedVisit.status === 'WAITING' ? (
                    <FlatCheckInIcon className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                  )}
                  {saving
                    ? 'Saving Vitals…'
                    : selectedVisit.status === 'WAITING'
                      ? 'Save Vitals & Mark Ready for Doctor'
                      : 'Update Vitals'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </OpdPageMotion>
  );
}
