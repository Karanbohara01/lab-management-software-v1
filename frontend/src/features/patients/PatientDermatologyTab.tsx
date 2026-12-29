import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Plus, Sparkles } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { dermatologyApi } from '@/features/dermatology/api';
import { BeforeAfterSlider } from '@/features/dermatology/BeforeAfterSlider';
import { DermPhotoCard } from '@/features/dermatology/DermPhotoCard';
import { FITZPATRICK_SCALE, groupActivePackages } from '@/features/dermatology/dermPresets';

export function PatientDermatologyTab({ patientId }: { patientId: number }) {
  const t = useT();

  const { data, loading, error, refetch } = useQuery(
    async () => {
      const [visits, sessionsPage, photos, transplants] = await Promise.all([
        dermatologyApi.visits.byPatient(patientId),
        dermatologyApi.sessions.list({ patientId, size: 50 }),
        dermatologyApi.photos.list({ patientId }),
        dermatologyApi.hairTransplants.byPatient(patientId).catch(() => []),
      ]);
      return { visits, sessions: sessionsPage.content, photos, transplants };
    },
    [patientId],
  );

  const latestVisit = data?.visits[0] ?? null;
  const latestFitz = useMemo(
    () => FITZPATRICK_SCALE.find((f) => f.value === latestVisit?.fitzpatrickType) ?? null,
    [latestVisit?.fitzpatrickType],
  );

  const activePackages = useMemo(
    () => groupActivePackages(data?.sessions ?? []),
    [data?.sessions],
  );

  const comparePair = useMemo(() => {
    const photos = data?.photos ?? [];
    if (photos.length < 2) return null;
    const chronological = [...photos].sort((a, b) => {
      const cmp = (a.takenDate || '').localeCompare(b.takenDate || '');
      return cmp !== 0 ? cmp : a.id - b.id;
    });
    const before = chronological.find((p) => p.phase === 'BEFORE') ?? chronological[0];
    if (!before) return null;
    const after =
      [...chronological].reverse().find((p) => (p.phase === 'AFTER' || p.phase === 'FOLLOW_UP') && p.id !== before.id) ??
      [...chronological].reverse().find((p) => p.id !== before.id);
    if (!after) return null;
    return { before, after };
  }, [data?.photos]);

  if (loading && !data) return <LoadingState label={t('Loading Dermatology history…')} />;
  if (error || !data) return <ErrorState message={error || t('Failed to load dermatology records')} onRetry={refetch} />;

  const { visits, sessions, photos, transplants } = data;

  return (
    <div className="space-y-5">
      {/* Patient Skin & Hair Profile Strip */}
      <Card className="border-rose-500/20 bg-rose-500/[0.03] p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <Sparkles className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-foreground">{t('Skin, Hair & Laser Profile')}</span>
                {latestFitz && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold text-foreground">
                    <span
                      className="h-3 w-3 rounded-full border"
                      style={{ backgroundColor: latestFitz.swatch, borderColor: latestFitz.ring }}
                    />
                    Fitzpatrick {latestFitz.shortLabel}
                  </span>
                )}
                {latestVisit?.skinType && <Badge tone="neutral">{latestVisit.skinType.replace('_', ' ')}</Badge>}
                {activePackages.length > 0 && (
                  <Badge tone="info">
                    {activePackages.length} {t('active package(s)')}
                  </Badge>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                {latestVisit?.diagnosis && (
                  <span>
                    <strong className="text-foreground">{t('Latest Dx')}:</strong> {latestVisit.diagnosis}
                  </span>
                )}
                {latestVisit?.hairScalpType && <span>· {latestVisit.hairScalpType}</span>}
                {latestVisit?.followUpDate && (
                  <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-300">
                    <Calendar className="h-3.5 w-3.5" aria-hidden />
                    {t('Follow-Up')}: {latestVisit.followUpDate}
                  </span>
                )}
                {!latestVisit && <span>{t('No dermatology consultation recorded yet')}</span>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/app/dermatology?patientId=${patientId}`}>
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('New Skin / Hair Visit')}
              </Button>
            </Link>
            <Link to="/app/dermatology/procedures">
              <Button variant="secondary" size="sm">
                {t('Laser Desk')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Interactive Before / After Comparison inside Patient 360° */}
      {comparePair && (
        <Card className="p-4">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-foreground">{t('Clinical Progress · Before & After Slider')}</h3>
            <p className="text-xs text-muted">
              {t('Drag the divider to compare baseline vs latest follow-up capture for this patient.')}
            </p>
          </div>
          <BeforeAfterSlider before={comparePair.before} after={comparePair.after} heightClass="h-64 sm:h-80" />
        </Card>
      )}

      <Card>
        <CardHeader title={`${t('Dermatology & Aesthetics Consultations')} (${visits.length})`} />
        <CardBody>
          {visits.length === 0 ? (
            <p className="text-sm text-muted">
              {t('No skin, hair, or aesthetic consultations recorded for this patient yet.')}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {visits.map((v) => {
                const fitz = FITZPATRICK_SCALE.find((f) => f.value === v.fitzpatrickType);
                return (
                  <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-foreground">{v.visitNumber}</span>
                        <Badge tone={v.status === 'COMPLETED' ? 'success' : 'info'}>{v.status.replace(/_/g, ' ')}</Badge>
                        {fitz && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted/60 px-2 py-0.5 text-[11px] font-semibold">
                            <span className="h-2.5 w-2.5 rounded-full border border-black/15" style={{ backgroundColor: fitz.swatch }} />
                            Type {fitz.shortLabel}
                          </span>
                        )}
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
                );
              })}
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
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {sessions.map((s) => {
                  const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                  return (
                    <div key={s.id} className="space-y-1.5 rounded-xl border border-border p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-primary">{s.sessionNumber}</span>
                        <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status.replace('_', ' ')}</Badge>
                      </div>
                      <div className="font-semibold text-foreground">{s.procedureName}</div>
                      <div className="text-muted">
                        {s.scheduledDate} {s.bodyArea ? `· ${s.bodyArea}` : ''} ·{' '}
                        <span className="font-mono font-semibold text-foreground">
                          {formatMoney(Math.max(0, s.feeAmount - s.discountAmount))}
                        </span>
                      </div>
                      {s.totalSessions > 1 && (
                        <div className="space-y-0.5 pt-1">
                          <div className="flex justify-between text-[10px] font-semibold">
                            <span className="text-rose-600">#{s.sessionIndex}/{s.totalSessions}</span>
                            <span className="text-muted">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                            <div className="h-full rounded-full bg-rose-600" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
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
                    {sessions.map((s) => {
                      const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                      return (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-3">
                            <div className="font-mono font-semibold text-foreground">{s.sessionNumber}</div>
                            <div className="text-[11px] text-muted">{s.scheduledDate}</div>
                            {s.totalSessions > 1 && (
                              <div className="mt-1 w-24 space-y-0.5">
                                <div className="text-[10px] font-semibold text-rose-600">
                                  #{s.sessionIndex}/{s.totalSessions}
                                </div>
                                <div className="h-1 w-full overflow-hidden rounded-full bg-surface-muted">
                                  <div className="h-full rounded-full bg-rose-600" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-foreground">{s.procedureName}</div>
                            {s.bodyArea && <div className="text-muted">{s.bodyArea}</div>}
                          </td>
                          <td className="py-2.5 pr-3 text-muted">
                            {[s.deviceUsed, s.wavelengthNm, s.fluenceJCm2 && `${s.fluenceJCm2} J/cm²`]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-semibold">
                            {formatMoney(Math.max(0, s.feeAmount - s.discountAmount))}
                          </td>
                          <td className="py-2.5">
                            <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>{s.status.replace('_', ' ')}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {transplants.length > 0 && (
        <Card>
          <CardHeader title={`${t('Hair Transplant (FUE / DHI) Cases')} (${transplants.length})`} />
          <CardBody>
            <div className="divide-y divide-border">
              {transplants.map((ht) => (
                <div key={ht.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-xs">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-foreground">{ht.caseNumber}</span>
                      <Badge tone={ht.status === 'COMPLETED' ? 'success' : 'info'}>{ht.status.replace(/_/g, ' ')}</Badge>
                      {ht.invoiceNumber && <Badge tone="neutral">{ht.invoiceNumber}</Badge>}
                    </div>
                    <div className="mt-1 text-muted">
                      {ht.procedureDate} · {ht.technique} ({ht.totalGrafts.toLocaleString()} grafts / {ht.totalHairs.toLocaleString()} hairs) · {ht.leadSurgeon}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-semibold text-foreground">{formatMoney(ht.packageFee)}</div>
                    <div className="text-[11px] text-emerald-600">{t('Paid')}: {formatMoney(ht.paidAmount)}</div>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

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
