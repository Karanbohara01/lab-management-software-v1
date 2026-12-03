import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { dermatologyApi } from '@/features/dermatology/api';
import { DermPhotoCard } from '@/features/dermatology/DermPhotoCard';

export function PatientDermatologyTab({ patientId }: { patientId: number }) {
  const t = useT();

  const { data, loading, error, refetch } = useQuery(
    async () => {
      const [visits, sessionsPage, photos] = await Promise.all([
        dermatologyApi.visits.byPatient(patientId),
        dermatologyApi.sessions.list({ patientId, size: 50 }),
        dermatologyApi.photos.list({ patientId }),
      ]);
      return { visits, sessions: sessionsPage.content, photos };
    },
    [patientId],
  );

  if (loading && !data) return <LoadingState label={t('Loading Dermatology history…')} />;
  if (error || !data) return <ErrorState message={error || t('Failed to load dermatology records')} onRetry={refetch} />;

  const { visits, sessions, photos } = data;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title={`${t('Dermatology & Aesthetics Consultations')} (${visits.length})`}
          action={
            <Link to="/app/dermatology">
              <Button variant="secondary" size="sm">
                {t('Open Dermatology Desk')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </Link>
          }
        />
        <CardBody>
          {visits.length === 0 ? (
            <p className="text-sm text-muted">{t('No skin, hair, or aesthetic consultations recorded for this patient yet.')}</p>
          ) : (
            <div className="divide-y divide-border">
              {visits.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-foreground">{v.visitNumber}</span>
                      <Badge tone={v.status === 'COMPLETED' ? 'success' : 'info'}>{v.status.replace(/_/g, ' ')}</Badge>
                      {v.fitzpatrickType && <Badge tone="warning">{v.fitzpatrickType.replace('_', ' ')}</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-muted">
                      {v.visitDate} · {v.doctorName} · {v.diagnosis || v.chiefComplaint || t('General Skin Assessment')}
                    </div>
                  </div>
                  <Link to={`/app/dermatology/visit/${v.id}`}>
                    <Button size="sm" variant="secondary">
                      {t('View Skin EMR')}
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
        <CardHeader title={`${t('Laser & Procedure Sessions')} (${sessions.length})`} />
        <CardBody>
          {sessions.length === 0 ? (
            <p className="text-sm text-muted">{t('No laser or aesthetic sessions logged yet.')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left uppercase text-muted">
                    <th className="py-2 pr-3">{t('Session')}</th>
                    <th className="py-2 pr-3">{t('Procedure & Area')}</th>
                    <th className="py-2 pr-3">{t('Device Parameters')}</th>
                    <th className="py-2 pr-3">{t('Fee')}</th>
                    <th className="py-2">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-semibold text-foreground">{s.sessionNumber}</div>
                        <div className="text-[11px] text-muted">
                          {s.scheduledDate} · #{s.sessionIndex}/{s.totalSessions}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-foreground">{s.procedureName}</div>
                        {s.bodyArea && <div className="text-muted">{s.bodyArea}</div>}
                      </td>
                      <td className="py-2.5 pr-3 text-muted">
                        {[s.deviceUsed, s.wavelengthNm, s.fluenceJCm2 && `${s.fluenceJCm2} J/cm²`].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold">
                        {formatMoney(Math.max(0, s.feeAmount - s.discountAmount))}
                      </td>
                      <td className="py-2.5">
                        <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {photos.length > 0 && (
        <Card>
          <CardHeader title={`${t('Before / After & Dermoscopy Photos')} (${photos.length})`} />
          <CardBody>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {photos.map((photo) => (
                <DermPhotoCard key={photo.id} photo={photo} />
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
