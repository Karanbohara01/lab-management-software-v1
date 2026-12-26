import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Calendar, Plus, Smile } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { dentalApi } from './api';
import { OdontogramChart, parseOdontogram } from './OdontogramChart';
import { groupActiveDentalPackages } from './dentalPresets';

export function PatientDentalTab({ patientId }: { patientId: number }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.DENTAL_READ);

  const { data: visits, loading, error, refetch } = useQuery(
    () => (canRead ? dentalApi.visits.byPatient(patientId) : Promise.resolve([])),
    [patientId, canRead],
  );

  const {
    data: treatmentsPage,
    error: treatmentsError,
    refetch: refetchTreatments,
  } = useQuery(
    () => (canRead ? dentalApi.treatments.list({ patientId, size: 50 }) : Promise.resolve(null)),
    [patientId, canRead],
  );

  const latestVisit = visits?.[0] ?? null;
  const latestOdontogram = useMemo(() => {
    for (const v of visits ?? []) {
      const parsed = parseOdontogram(v.odontogramJson);
      if (Object.keys(parsed).length > 0) return { map: parsed, visit: v };
    }
    return null;
  }, [visits]);

  const activePackages = useMemo(
    () => groupActiveDentalPackages(treatmentsPage?.content ?? []),
    [treatmentsPage?.content],
  );

  if (!canRead) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-muted">{t('You do not have permission to view Dental & Oral Surgery records.')}</p>
        </CardBody>
      </Card>
    );
  }

  if (loading) return <LoadingState label={t('Loading dental history…')} />;

  return (
    <div className="space-y-5">
      {/* Oral Health & Dental Summary Banner */}
      <Card className="border-sky-500/20 bg-sky-500/[0.03] p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <Smile className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-foreground">{t('Dental & Oral Health Profile')}</span>
                {latestVisit?.oralHygieneStatus && (
                  <Badge tone={latestVisit.oralHygieneStatus === 'POOR' ? 'warning' : 'success'}>
                    Hygiene: {latestVisit.oralHygieneStatus}
                  </Badge>
                )}
                {latestVisit?.occlusionType && <Badge tone="neutral">{latestVisit.occlusionType.replace('_', ' ')}</Badge>}
                {activePackages.length > 0 && (
                  <Badge tone="info">
                    {activePackages.length} {t('active ortho/implant plan(s)')}
                  </Badge>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                {latestVisit?.diagnosis && (
                  <span>
                    <strong className="text-foreground">{t('Latest Dx')}:</strong> {latestVisit.diagnosis}
                  </span>
                )}
                {latestVisit?.followUpDate && (
                  <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300">
                    <Calendar className="h-3.5 w-3.5" aria-hidden />
                    {t('Follow-Up')}: {latestVisit.followUpDate}
                  </span>
                )}
                {!latestVisit && <span>{t('No dental consultation recorded yet')}</span>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/app/dental?patientId=${patientId}`}>
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('New Dental Visit')}
              </Button>
            </Link>
            <Link to="/app/dental/treatments">
              <Button size="sm" variant="secondary">
                {t('Treatments Desk')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </Link>
          </div>
        </div>

        {latestVisit?.medicalAlerts && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden />
            <span>
              <strong>{t('Medical Alerts')}:</strong> {latestVisit.medicalAlerts}
            </span>
          </div>
        )}
      </Card>

      {/* Visual Latest FDI Odontogram directly in Patient 360° */}
      {latestOdontogram && (
        <Card>
          <CardHeader
            title={t('Latest FDI Odontogram Chart')}
            description={t('Recorded on {date} ({num})', {
              date: latestOdontogram.visit.visitDate,
              num: latestOdontogram.visit.visitNumber,
            })}
            action={
              <Link to={`/app/dental/visit/${latestOdontogram.visit.id}`}>
                <Button size="sm" variant="secondary">
                  {t('Edit Odontogram')}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </Link>
            }
          />
          <CardBody>
            <OdontogramChart value={latestOdontogram.map} readOnly />
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title={`${t('Dental & Oral Surgery Visits')} (${visits?.length ?? 0})`}
          description={t('Odontogram charting, diagnoses, and treatment plans')}
        />
        <CardBody>
          {error ? (
            <ErrorState title={t('Could not load dental visits')} message={error} onRetry={refetch} />
          ) : !visits || visits.length === 0 ? (
            <EmptyState title={t('No dental visits recorded')} message={t('Check in a dental consultation from the Dental Desk.')} />
          ) : (
            <div className="divide-y divide-border">
              {visits.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-foreground">{v.visitNumber}</span>
                      <Badge tone={v.status === 'COMPLETED' ? 'success' : 'info'}>{v.status.replace(/_/g, ' ')}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted">
                      {v.visitDate} · {v.doctorName} · {v.diagnosis || v.chiefComplaint || '—'}
                    </div>
                  </div>
                  <Link to={`/app/dental/visit/${v.id}`}>
                    <Button size="sm" variant="secondary">
                      {t('Open Odontogram')}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`${t('Treatments, Ortho & Implant Sessions')} (${treatmentsPage?.content.length ?? 0})`} />
        <CardBody>
          {treatmentsError ? (
            <ErrorState
              title={t('Could not load dental treatments')}
              message={treatmentsError}
              onRetry={refetchTreatments}
            />
          ) : !treatmentsPage || treatmentsPage.content.length === 0 ? (
            <p className="text-sm text-muted">{t('No dental procedures or ortho/implant packages recorded yet.')}</p>
          ) : (
            <div className="divide-y divide-border">
              {treatmentsPage.content.map((s) => {
                const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                return (
                  <div key={s.id} className="space-y-1.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-foreground">{s.procedureName}</div>
                        <div className="text-muted">
                          {s.sessionNumber} · {s.scheduledDate} · #{s.sessionIndex}/{s.totalSessions}
                          {s.toothNumbers ? ` · FDI #${s.toothNumbers}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{formatMoney(Math.max(0, s.feeAmount - s.discountAmount))}</span>
                        <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status.replace('_', ' ')}</Badge>
                      </div>
                    </div>
                    {s.totalSessions > 1 && (
                      <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-muted">
                        <div className="h-full rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
