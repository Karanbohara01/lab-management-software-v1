import { Link, useParams } from 'react-router-dom';
import { Activity, Calendar, CheckCircle2, ClipboardList, FileText, Phone, Receipt, Sparkles, Stethoscope } from 'lucide-react';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { formatMoney } from '@/lib/money';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';
import { portalApi } from './api';
import { BrandMark } from '@/components/brand/BrandMark';

const REPORT_STATUS_TONE: Record<string, 'neutral' | 'info' | 'success'> = {
  GENERATED: 'neutral',
  RELEASED: 'info',
  DELIVERED: 'success',
};

const REPORT_STATUS_LABEL: Record<string, string> = {
  GENERATED: 'Generated',
  RELEASED: 'Released',
  DELIVERED: 'Delivered',
};

const INVOICE_STATUS_TONE: Record<string, 'neutral' | 'success' | 'danger'> = {
  DRAFT: 'neutral',
  ISSUED: 'success',
  CANCELLED: 'danger',
};

const INVOICE_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  ISSUED: 'Issued',
  CANCELLED: 'Cancelled',
};

/**
 * Public, unauthenticated landing page for a patient's self-service portal link — a real patient
 * has no LIMS login, so this is a standalone top-level route (not nested under `/app`), the same
 * reasoning as VerifyReportPage. Only ever shows what the backend already filtered to be
 * patient-safe (released reports, non-draft invoices) — nothing here re-filters or trusts client
 * state for that; the token itself scopes everything.
 */
export function PatientPortalPage() {
  const t = useT();
  const { token } = useParams<{ token: string }>();
  const { data, loading, error } = useQuery(() => portalApi.summary(token!), [token]);

  return (
    <div className="min-h-screen bg-surface-muted px-4 py-12">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Link
            to="/"
            aria-label={t('LIMS home')}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <BrandMark className="h-14" />
          </Link>
          <div>
            <h1 className="text-heading-3 text-foreground">
              {data?.clinicName || t('Your clinical & care records')}
            </h1>
            {data && (
              <p className="mt-1 text-caption text-muted">
                {data.patientName} · <span className="font-mono">{data.patientMrn}</span>
                {data.clinicPhone && (
                  <span className="ml-2 inline-flex items-center gap-1">
                    · <Phone className="h-3 w-3" /> {data.clinicPhone}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {loading && !data ? (
          <LoadingState label={t('Loading…')} />
        ) : error ? (
          <ErrorState message={error} />
        ) : !data ? null : (
          <div className="space-y-4">
            {/* Physiotherapy Home Exercises & Attendance Tracker (QR Companion View) */}
            {((data.physioPlans && data.physioPlans.length > 0) ||
              (data.physioExercises && data.physioExercises.length > 0)) && (
              <>
                {data.physioPlans && data.physioPlans.length > 0 && (
                  <Card>
                    <CardBody className="space-y-4">
                      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                        <Activity className="h-4 w-4 text-emerald-500" aria-hidden />
                        Physiotherapy Attendance &amp; Rehab Progress
                      </h2>
                      {data.physioPlans.map((p) => {
                        const total = Math.max(1, p.plannedSessions);
                        const done = Math.min(total, p.completedSessions);
                        const remaining = Math.max(0, total - done);
                        const pct = Math.round((done / total) * 100);
                        const stamps = Math.min(20, Math.max(5, total));
                        return (
                          <div key={p.id} className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-foreground">{p.diagnosis}</div>
                                <div className="text-xs text-muted">
                                  {p.bodyRegion ? `${p.bodyRegion} · ` : ''}Physiotherapist: {p.therapistName}
                                </div>
                              </div>
                              <Badge tone={p.status === 'COMPLETED' ? 'success' : 'info'}>
                                {remaining === 0 ? 'Plan Completed' : `${remaining} sessions left`}
                              </Badge>
                            </div>

                            {p.recommendedModalities && (
                              <div className="text-xs text-muted">
                                <strong className="text-foreground">Protocol:</strong> {p.recommendedModalities}
                              </div>
                            )}

                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-foreground">
                                  {done} of {total} sessions completed ({pct}%)
                                </span>
                                {p.baselineVasPain != null && (
                                  <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                                    Pain VAS: {p.baselineVasPain} → {p.latestVasPain ?? p.baselineVasPain}/10
                                  </span>
                                )}
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                              </div>
                            </div>

                            {/* Visual Attendance Stamp Grid */}
                            <div className="grid grid-cols-5 gap-1.5 pt-1">
                              {Array.from({ length: stamps }, (_, idx) => {
                                const day = idx + 1;
                                const completed = day <= done;
                                return (
                                  <div
                                    key={day}
                                    className={`rounded-lg border px-2 py-1.5 text-center text-[11px] font-semibold ${
                                      completed
                                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                        : 'border-dashed border-border bg-surface text-muted'
                                    }`}
                                  >
                                    <div>Day {day}</div>
                                    <div className="mt-0.5 text-[10px]">
                                      {completed ? (
                                        <span className="inline-flex items-center gap-0.5">
                                          <CheckCircle2 className="h-3 w-3" /> Done
                                        </span>
                                      ) : (
                                        'Pending'
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </CardBody>
                  </Card>
                )}

                {data.physioExercises && data.physioExercises.some((e) => e.homeExercisePlan) && (
                  <Card>
                    <CardBody className="space-y-3">
                      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                        <ClipboardList className="h-4 w-4 text-primary" aria-hidden />
                        Home Exercises (घरमा गर्ने व्यायाम)
                      </h2>
                      {data.physioExercises
                        .filter((e) => e.homeExercisePlan)
                        .slice(0, 3)
                        .map((ex) => (
                          <div key={ex.id} className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-foreground">
                                {ex.diagnosis || ex.bodyRegion || 'Physiotherapy Home Regimen'}
                              </span>
                              <span className="font-mono text-muted">{ex.visitDate} · {ex.doctorName}</span>
                            </div>
                            <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                              {ex.homeExercisePlan}
                            </div>
                          </div>
                        ))}
                    </CardBody>
                  </Card>
                )}
              </>
            )}

            {/* Dermatology Skincare Regimen & Aesthetic/Laser Procedures (QR Companion View) */}
            {((data.dermVisits && data.dermVisits.length > 0) ||
              (data.dermProcedures && data.dermProcedures.length > 0)) && (
              <Card>
                <CardBody className="space-y-4">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                    <Sparkles className="h-4 w-4 text-rose-500" aria-hidden />
                    Dermatology Skincare Regimen &amp; Procedures
                  </h2>

                  {data.dermVisits && data.dermVisits.length > 0 && (
                    <div className="space-y-3">
                      {data.dermVisits.slice(0, 3).map((v) => (
                        <div key={v.id} className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-foreground">
                                {v.diagnosis || 'Dermatology Consultation'}
                              </div>
                              <div className="text-xs text-muted">
                                {v.visitDate} · {v.doctorName}
                                {v.fitzpatrickType ? ` · Fitzpatrick ${v.fitzpatrickType}` : ''}
                                {v.skinType ? ` · ${v.skinType}` : ''}
                              </div>
                            </div>
                            {v.followUpDate && (
                              <Badge tone="info">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" /> Follow-up: {v.followUpDate}
                                </span>
                              </Badge>
                            )}
                          </div>

                          {v.homeCareRegimen && (
                            <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-2.5">
                              <div className="text-[11px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                                Daily Skincare Regimen (AM / PM)
                              </div>
                              <div className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                                {v.homeCareRegimen}
                              </div>
                            </div>
                          )}

                          {v.sunscreenAdvice && (
                            <div className="text-xs text-muted">
                              <strong className="text-foreground">Sunscreen &amp; UV Care:</strong> {v.sunscreenAdvice}
                            </div>
                          )}

                          {v.treatmentPlan && (
                            <div className="text-xs text-muted">
                              <strong className="text-foreground">Treatment Plan:</strong> {v.treatmentPlan}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {data.dermProcedures && data.dermProcedures.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wide text-muted">
                        Laser &amp; Aesthetic Sessions
                      </div>
                      {data.dermProcedures.slice(0, 6).map((s) => (
                        <div key={s.id} className="rounded-lg border border-border bg-surface p-3 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-foreground">
                              {s.procedureName}
                              {s.totalSessions > 1 && (
                                <span className="ml-1.5 font-mono text-xs text-muted">
                                  (Session {s.sessionIndex}/{s.totalSessions})
                                </span>
                              )}
                            </div>
                            <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>
                              {s.status.replace('_', ' ')}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted">
                            {s.scheduledDate}
                            {s.bodyArea ? ` · Area: ${s.bodyArea}` : ''}
                            {s.performedBy ? ` · ${s.performedBy}` : ''}
                          </div>
                          {s.postCareNotes && (
                            <div className="rounded-md bg-surface-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                              <strong>Post-Procedure Care:</strong> {s.postCareNotes}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>
            )}

            {/* Dental Care Plan, Treatments & Post-Op Aftercare (QR Companion View) */}
            {((data.dentalVisits && data.dentalVisits.length > 0) ||
              (data.dentalTreatments && data.dentalTreatments.length > 0)) && (
              <Card>
                <CardBody className="space-y-4">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                    <Stethoscope className="h-4 w-4 text-cyan-500" aria-hidden />
                    Dental Care Plan &amp; Post-Op Aftercare
                  </h2>

                  {data.dentalVisits && data.dentalVisits.length > 0 && (
                    <div className="space-y-3">
                      {data.dentalVisits.slice(0, 3).map((v) => (
                        <div key={v.id} className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-foreground">
                                {v.diagnosis || 'Dental Consultation'}
                              </div>
                              <div className="text-xs text-muted">
                                {v.visitDate} · {v.doctorName}
                              </div>
                            </div>
                            {v.followUpDate && (
                              <Badge tone="info">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" /> Follow-up: {v.followUpDate}
                                </span>
                              </Badge>
                            )}
                          </div>

                          {v.treatmentPlan && (
                            <div className="text-xs text-muted">
                              <strong className="text-foreground">Treatment Plan:</strong> {v.treatmentPlan}
                            </div>
                          )}

                          {v.homeCareAdvice && (
                            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-2.5">
                              <div className="text-[11px] font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-400">
                                Oral Hygiene &amp; Home Care Advice
                              </div>
                              <div className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                                {v.homeCareAdvice}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {data.dentalTreatments && data.dentalTreatments.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wide text-muted">
                        Dental Procedures &amp; Post-Op Instructions
                      </div>
                      {data.dentalTreatments.slice(0, 6).map((s) => (
                        <div key={s.id} className="rounded-lg border border-border bg-surface p-3 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-foreground">
                              {s.procedureName}
                              {s.toothNumbers && (
                                <span className="ml-1.5 rounded bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[11px] text-cyan-700 dark:text-cyan-300">
                                  Tooth #{s.toothNumbers}
                                </span>
                              )}
                            </div>
                            <Badge tone={s.status === 'COMPLETED' ? 'success' : 'info'}>
                              {s.status.replace('_', ' ')}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted">
                            {s.scheduledDate}
                            {s.toothSurfaces ? ` · Surface: ${s.toothSurfaces}` : ''}
                            {s.totalSessions > 1 ? ` · Visit ${s.sessionIndex}/${s.totalSessions}` : ''}
                            {s.performedBy ? ` · ${s.performedBy}` : ''}
                          </div>
                          {s.postOpInstructions && (
                            <div className="rounded-md bg-surface-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                              <strong>Post-Op Instructions:</strong> {s.postOpInstructions}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>
            )}

            <Card>
              <CardBody>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <FileText className="h-4 w-4" aria-hidden />
                  {t('Reports')}
                </h2>
                {data.reports.length === 0 ? (
                  <p className="text-sm text-muted">{t('No reports available yet.')}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {data.reports.map((r) => (
                      <li key={r.id}>
                        <Link
                          to={`/portal/${token}/reports/${r.id}`}
                          className="flex items-center justify-between gap-3 py-2.5 text-sm hover:underline"
                        >
                          <span>
                            <span className="font-medium text-foreground">{r.reportNumber}</span>{' '}
                            <span className="text-muted">
                              {r.releasedAt ? new Date(r.releasedAt).toLocaleDateString(LOCALE_TAG[getLocale()]) : ''}
                            </span>
                          </span>
                          <Badge tone={REPORT_STATUS_TONE[r.status] ?? 'neutral'}>{t(REPORT_STATUS_LABEL[r.status] ?? r.status)}</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Receipt className="h-4 w-4" aria-hidden />
                  {t('Invoices')}
                </h2>
                {data.invoices.length === 0 ? (
                  <p className="text-sm text-muted">{t('No invoices yet.')}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {data.invoices.map((i) => (
                      <li key={i.id}>
                        <Link
                          to={`/portal/${token}/invoices/${i.id}`}
                          className="flex items-center justify-between gap-3 py-2.5 text-sm hover:underline"
                        >
                          <span>
                            <span className="font-medium text-foreground">{i.invoiceNumber ?? '—'}</span>{' '}
                            <span className="text-muted">{formatMoney(i.totalAmount)}</span>
                          </span>
                          <Badge tone={INVOICE_STATUS_TONE[i.status] ?? 'neutral'}>
                            {i.status === 'ISSUED' && i.balance > 0
                              ? t('Due {amount}', { amount: formatMoney(i.balance) })
                              : t(INVOICE_STATUS_LABEL[i.status] ?? i.status)}
                          </Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
