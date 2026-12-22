import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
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

export function PatientDentalTab({ patientId }: { patientId: number }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.DENTAL_READ);

  // `error` was dropped from both reads, so a failed fetch rendered "No dental visits recorded"
  // — a patient's whole dental history reading as never having existed.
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
      <Card>
        <CardHeader
          title={t('Dental & Oral Surgery Visits')}
          description={t('Odontogram charting, diagnoses, and treatment plans')}
          action={
            <Link to="/app/dental">
              <Button size="sm" variant="secondary">
                {t('Dental Desk')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </Link>
          }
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
        <CardHeader title={t('Treatments, Ortho & Implant Sessions')} />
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
              {treatmentsPage.content.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-foreground">{s.procedureName}</div>
                    <div className="text-muted">
                      {s.sessionNumber} · {s.scheduledDate} · #{s.sessionIndex}/{s.totalSessions}
                      {s.toothNumbers ? ` · Tooth ${s.toothNumbers}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{formatMoney(Math.max(0, s.feeAmount - s.discountAmount))}</span>
                    <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status}</Badge>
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
