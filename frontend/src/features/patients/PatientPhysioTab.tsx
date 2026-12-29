import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CalendarCheck, CheckCircle2, ClipboardCheck, ExternalLink } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { formatMoney } from '@/lib/money';
import {
  physioApi,
  type PhysioSession,
  type PhysioTreatmentPlan,
  type PhysioVisit,
} from '@/features/physiotherapy/api';
import { PhysioProgressChart } from '@/features/physiotherapy/PhysioProgressChart';

export function PatientPhysioTab({ patientId }: { patientId: number }) {
  const [loading, setLoading] = useState(true);
  const [visits, setVisits] = useState<PhysioVisit[]>([]);
  const [plans, setPlans] = useState<PhysioTreatmentPlan[]>([]);
  const [sessions, setSessions] = useState<PhysioSession[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      physioApi.listVisits().then((r) => r.filter((x) => x.patientId === patientId)).catch(() => []),
      physioApi.listPlans().then((r) => r.filter((x) => x.patientId === patientId)).catch(() => []),
      physioApi.listSessions().then((r) => r.filter((x) => x.patientId === patientId)).catch(() => []),
    ])
      .then(([v, p, s]) => {
        if (!cancelled) {
          setVisits(v);
          setPlans(p);
          setSessions(s);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted">Loading physiotherapy records...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link
          to="/app/physiotherapy"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-primary hover:bg-surface-muted"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open Physiotherapy Workspace
        </Link>
      </div>

      {/* Visual VAS Pain & Functional Recovery Graph */}
      {(sessions.length > 0 || plans.some((p) => p.baselineVasPain != null)) && (
        <PhysioProgressChart
          sessions={sessions}
          baselineVas={plans[0]?.baselineVasPain ?? visits[0]?.vasPainScore ?? null}
          startDate={plans[0]?.startDate ?? visits[0]?.visitDate ?? null}
          title="Patient VAS Pain Recovery Trend"
        />
      )}

      {/* Rehab Plans */}
      <Card>
        <CardHeader title={`Rehab Plans (${plans.length})`} icon={<CalendarCheck className="h-4 w-4" />} />
        <CardBody>
          {plans.length === 0 ? (
            <p className="text-xs text-muted">No physiotherapy rehab plans recorded.</p>
          ) : (
            <div className="space-y-3">
              {plans.map((p) => (
                <div key={p.id} className="rounded-lg border border-border/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      <span className="font-mono text-primary mr-2">{p.planNumber}</span>
                      {p.diagnosis}
                    </span>
                    <span className="font-mono text-muted">
                      {p.completedSessions} / {p.plannedSessions} sessions · {p.status}
                    </span>
                  </div>
                  {p.recommendedModalities && <div className="text-muted">Protocol: {p.recommendedModalities}</div>}
                  {p.baselineVasPain != null && (
                    <div className="text-muted">
                      VAS Pain: <strong>{p.baselineVasPain}</strong> → <strong className="text-success">{p.latestVasPain ?? p.baselineVasPain}</strong>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Assessments */}
      <Card>
        <CardHeader title={`Physio Assessments & Home Exercise (${visits.length})`} />
        <CardBody>
          {visits.length === 0 ? (
            <p className="text-xs text-muted">No physiotherapy visits recorded.</p>
          ) : (
            <div className="divide-y divide-border/60 text-xs">
              {visits.map((v) => (
                <div key={v.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">
                      <span className="font-mono text-primary mr-2">{v.visitNumber}</span>
                      {v.bodyRegion || 'OPD Assessment'} — {v.diagnosis || v.chiefComplaint || 'Pending'}
                    </span>
                    <span className="font-mono text-muted">{v.visitDate} · {formatMoney(v.netFee)} ({v.paymentStatus})</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-muted">
                    <span>VAS: {v.vasPainScore != null ? `${v.vasPainScore}/10` : '—'} · MMT: {v.mmtGrade || '—'} · ROM: {v.romNotes || '—'}</span>
                    {v.outcomeScale && v.outcomeScore != null && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        <ClipboardCheck className="h-3 w-3" />
                        {v.outcomeScale} {v.outcomeScore}%
                      </span>
                    )}
                    {v.consentSigned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                        <CheckCircle2 className="h-3 w-3" />
                        Consent Signed
                      </span>
                    )}
                  </div>
                  {v.homeExercisePlan && <div className="text-foreground">Home Exercise: {v.homeExercisePlan}</div>}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Sessions */}
      <Card>
        <CardHeader title={`Therapy Sessions (${sessions.length})`} icon={<Activity className="h-4 w-4" />} />
        <CardBody>
          {sessions.length === 0 ? (
            <p className="text-xs text-muted">No therapy sessions recorded.</p>
          ) : (
            <div className="divide-y divide-border/60 text-xs">
              {sessions.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-mono font-semibold text-foreground mr-2">{s.sessionNumber}</span>
                    <span className="text-muted">{s.sessionDate} · </span>
                    <span className="font-medium text-foreground">
                      {s.items.map((i) => `${i.modalityCode} (${i.tierCode})`).join(', ')}
                    </span>
                  </div>
                  <div className="font-mono font-semibold">
                    {formatMoney(s.netAmount)} · <span className="text-muted">{s.paymentStatus}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
