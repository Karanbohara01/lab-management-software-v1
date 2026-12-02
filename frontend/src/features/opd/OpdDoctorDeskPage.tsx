import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Stethoscope } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { doctorsApi } from '@/features/doctors/api';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/toast';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import {
  FlatCheckInIcon,
  FlatDoctorDeskIcon,
  FlatHeartPulseIcon,
  FlatTriageVitalsIcon,
} from './OpdFlatIcons';
import {
  OpdCardGridSkeleton,
  OpdEmptyState,
  OpdFilterPill,
  OpdKpiCard,
  OpdKpiGrid,
  OpdPageMotion,
  OpdPriorityBadge,
  OpdStatusBadge,
  isVitalAbnormal,
} from './OpdUi';
import type { OpdVisit } from './types';

export function OpdDoctorDeskPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const { data: queue = [], loading, refetch } = useQuery(() => opdApi.visits.queue(), []);
  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true, size: 100 }), []);
  const doctors = doctorsPage?.content ?? [];

  const [doctorIdFilter, setDoctorIdFilter] = useState<string>('');
  const [stageFilter, setStageFilter] = useState<'READY' | 'IN_CONSULTATION' | 'COMPLETED' | 'ALL'>('READY');
  const [callingId, setCallingId] = useState<number | null>(null);

  const scopedQueue = useMemo(() => {
    if (!doctorIdFilter) return queue;
    return queue.filter((v) => String(v.doctorId) === doctorIdFilter);
  }, [queue, doctorIdFilter]);

  const counts = useMemo(() => {
    const waiting = scopedQueue.filter((v) => v.status === 'WAITING').length;
    const ready = scopedQueue.filter((v) => v.status === 'VITALS_DONE').length;
    const active = scopedQueue.filter((v) => v.status === 'IN_CONSULTATION').length;
    const done = scopedQueue.filter((v) => v.status === 'COMPLETED' || v.status === 'ADMITTED_TO_IPD').length;
    return { waiting, ready, active, done };
  }, [scopedQueue]);

  const displayed = useMemo(() => {
    return scopedQueue.filter((v) => {
      if (stageFilter === 'READY') return v.status === 'VITALS_DONE' || v.status === 'WAITING' || v.status === 'IN_CONSULTATION';
      if (stageFilter === 'IN_CONSULTATION') return v.status === 'IN_CONSULTATION';
      if (stageFilter === 'COMPLETED') return v.status === 'COMPLETED' || v.status === 'ADMITTED_TO_IPD';
      return true;
    });
  }, [scopedQueue, stageFilter]);

  const handleCallAndConsult = async (visit: OpdVisit) => {
    if (visit.status === 'WAITING' || visit.status === 'VITALS_DONE') {
      setCallingId(visit.id);
      try {
        await opdApi.visits.updateStatus(visit.id, { status: 'IN_CONSULTATION' });
        toast.success(`Calling Token ${visit.tokenDisplay} (${visit.patientName})`);
      } catch {
        // Proceed into consultation page regardless
      } finally {
        setCallingId(null);
      }
    }
    navigate(`/app/opd/consult/${visit.id}`);
  };

  return (
    <OpdPageMotion>
      <OpdHeader />

      <OpdKpiGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OpdKpiCard
          label="Triaged & Ready"
          numericValue={counts.ready}
          subtitle="Vitals captured"
          icon={<FlatTriageVitalsIcon className="h-5 w-5" />}
          tone="primary"
          highlight={counts.ready > 0}
          loading={loading && queue.length === 0}
        />
        <OpdKpiCard
          label="Awaiting Triage"
          numericValue={counts.waiting}
          subtitle="In waiting lounge"
          icon={<FlatHeartPulseIcon className="h-5 w-5" />}
          tone="warning"
          loading={loading && queue.length === 0}
        />
        <OpdKpiCard
          label="In Consultation"
          numericValue={counts.active}
          subtitle="Currently with doctor"
          icon={<FlatDoctorDeskIcon className="h-5 w-5" />}
          tone="success"
          highlight
          loading={loading && queue.length === 0}
        />
        <OpdKpiCard
          label="Completed Today"
          numericValue={counts.done}
          subtitle="Signed consultations"
          icon={<FlatCheckInIcon className="h-5 w-5" />}
          tone="success"
          loading={loading && queue.length === 0}
        />
      </OpdKpiGrid>

      {/* Doctor & Stage Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <OpdFilterPill active={stageFilter === 'READY'} onClick={() => setStageFilter('READY')}>
            Active Queue ({counts.waiting + counts.ready + counts.active})
          </OpdFilterPill>
          <OpdFilterPill active={stageFilter === 'IN_CONSULTATION'} onClick={() => setStageFilter('IN_CONSULTATION')}>
            In Consult ({counts.active})
          </OpdFilterPill>
          <OpdFilterPill active={stageFilter === 'COMPLETED'} onClick={() => setStageFilter('COMPLETED')}>
            Completed ({counts.done})
          </OpdFilterPill>
          <OpdFilterPill active={stageFilter === 'ALL'} onClick={() => setStageFilter('ALL')}>
            All Today ({scopedQueue.length})
          </OpdFilterPill>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={doctorIdFilter}
            onChange={(e) => setDoctorIdFilter(e.target.value)}
            className="h-9 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground"
          >
            <option value="">All Consulting Doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.fullName}
              </option>
            ))}
          </select>
          <Button size="sm" variant="secondary" onClick={refetch} className="h-9 text-xs">
            Refresh
          </Button>
        </div>
      </div>

      {loading && queue.length === 0 ? (
        <OpdCardGridSkeleton count={6} />
      ) : displayed.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 shadow-card">
          <OpdEmptyState
            icon={<FlatDoctorDeskIcon className="h-7 w-7" />}
            title="No patients in this doctor queue"
            description="Switch doctor filter or register a new OPD patient at the reception desk."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {displayed.map((v) => {
            const vital = v.latestVital;
            const abnormal = isVitalAbnormal(vital);
            return (
              <div
                key={v.id}
                className={`flex flex-col justify-between rounded-xl border bg-surface p-4 shadow-card transition-shadow hover:shadow-md ${
                  v.triagePriority === 'EMERGENCY'
                    ? 'border-danger/60 ring-1 ring-danger/20'
                    : v.status === 'IN_CONSULTATION'
                      ? 'border-success/50'
                      : 'border-border'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 rounded-lg bg-primary px-2.5 py-1 font-mono text-sm font-black text-primary-foreground tabular-nums">
                        {v.tokenDisplay}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-foreground">{v.patientName}</h3>
                        <p className="text-[11px] text-muted truncate">
                          {v.patientMrn || 'WALK-IN'} {v.patientAgeGender ? `· ${v.patientAgeGender}` : ''}
                        </p>
                      </div>
                    </div>
                    <OpdPriorityBadge priority={v.triagePriority} />
                  </div>

                  {v.chiefComplaint && (
                    <p className="rounded-lg bg-surface-muted/50 px-2.5 py-2 text-xs text-foreground line-clamp-2">
                      {v.chiefComplaint}
                    </p>
                  )}

                  {/* Vitals & Allergy strip */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {vital ? (
                      <>
                        {vital.bpSystolic != null && (
                          <span className="rounded bg-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                            BP {vital.bpSystolic}/{vital.bpDiastolic ?? '--'}
                          </span>
                        )}
                        {vital.pulseBpm != null && (
                          <span className="rounded bg-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                            HR {vital.pulseBpm}
                          </span>
                        )}
                        {vital.temperatureC != null && (
                          <span className="rounded bg-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                            {vital.temperatureC}°C
                          </span>
                        )}
                        {vital.spo2Percent != null && (
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                              vital.spo2Percent < 94
                                ? 'bg-danger/15 text-danger'
                                : 'bg-surface-muted text-foreground'
                            }`}
                          >
                            SpO₂ {vital.spo2Percent}%
                          </span>
                        )}
                        {abnormal && (
                          <span className="inline-flex items-center gap-1 rounded bg-danger/10 px-1.5 py-0.5 text-[10px] font-bold text-danger">
                            <AlertTriangle className="h-3 w-3" /> Abnormal
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] italic text-muted">Pre-consult vitals pending</span>
                    )}
                  </div>

                  {vital?.allergies && vital.allergies.toUpperCase() !== 'NKDA' && (
                    <div className="text-[11px] font-semibold text-danger">
                      Allergy Alert: {vital.allergies}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <div>
                    <OpdStatusBadge status={v.status} />
                    <p className="mt-1 text-[10px] text-muted">{v.doctorName} · {v.roomNumber || 'OPD'}</p>
                  </div>

                  <Button
                    size="sm"
                    disabled={callingId === v.id}
                    onClick={() => handleCallAndConsult(v)}
                    className="gap-1.5 text-xs"
                  >
                    <Stethoscope className="h-3.5 w-3.5" aria-hidden />
                    {v.status === 'IN_CONSULTATION'
                      ? 'Resume Consult'
                      : v.status === 'COMPLETED' || v.status === 'ADMITTED_TO_IPD'
                        ? 'View EMR'
                        : 'Call & Consult'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </OpdPageMotion>
  );
}
