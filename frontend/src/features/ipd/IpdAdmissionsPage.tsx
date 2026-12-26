import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BedDouble, Clock, Printer, Search, Stethoscope, Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { ErrorState } from '@/components/ui/PageState';
import { ApiError } from '@/types/api';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import type { IpdAdmission, IpdStats, IpdWard } from './types';

function calcNetBalance(item: IpdAdmission): number {
  const paid = item.totalDepositsPaid ?? item.initialDepositAmount;
  const discount = item.discountAmount ?? 0;
  return item.runningChargesTotal - discount - paid;
}

export function IpdAdmissionsPage() {
  const t = useT();
  const navigate = useNavigate();

  const [admissions, setAdmissions] = useState<IpdAdmission[]>([]);
  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Modals
  const [wristbandData, setWristbandData] = useState<WristbandData | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(undefined);
      const [statsData, wardsData, admPage] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
        ipdApi.admissions.list({
          status: statusFilter,
          wardId: wardFilter,
          search: search.trim() || undefined,
          page,
          size: 20,
        }),
      ]);
      setStats(statsData);
      setWards(wardsData);
      setAdmissions(admPage.content);
      setTotalPages(admPage.totalPages || 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Could not load the admissions roster.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [statusFilter, wardFilter, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    void loadData();
  };

  const renderTriageBadge = (triage: string) => {
    switch (triage) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/12 border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
            {t('Critical')}
          </span>
        );
      case 'URGENT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {t('Urgent')}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {t('Routine')}
          </span>
        );
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'ADMITTED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
            {t('Admitted')}
          </span>
        );
      case 'DISCHARGED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-muted text-muted-foreground border border-border">
            {t('Discharged')}
          </span>
        );
      case 'TRANSFERRED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25">
            {t('Transferred')}
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-muted text-muted-foreground">
            {status.replace(/_/g, ' ')}
          </span>
        );
    }
  };

  const openWristband = (item: IpdAdmission) => {
    setWristbandData({
      patientName: item.patientName,
      patientMrn: item.patientMrn || 'N/A',
      admissionNumber: item.admissionNumber,
      ageGender: item.patientAgeGender || 'N/A',
      wardName: item.wardName,
      bedNumber: item.bedNumber,
      doctorName: item.attendingDoctorName,
      admittedAt: item.admissionDate,
      allergies: item.allergies,
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-5">
        {/* Filters Toolbar */}
        <div className="bg-surface p-3.5 rounded-xl border border-border flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2.5 flex-wrap flex-1 w-full">
            <div className="relative w-full sm:w-auto sm:min-w-[240px] flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('Search patient, IPD #, MRN, doctor...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-8.5 pl-8.5 pr-3 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <button
              type="submit"
              className="h-8.5 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {t('Search')}
            </button>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="h-8.5 px-2.5 text-xs rounded-lg border border-input bg-surface text-foreground focus:outline-none focus:border-primary"
            >
              <option value="ALL">{t('All Statuses')}</option>
              <option value="ADMITTED">{t('Currently Admitted')}</option>
              <option value="DISCHARGED">{t('Discharged')}</option>
            </select>

            <select
              value={wardFilter !== undefined ? wardFilter.toString() : ''}
              onChange={(e) => {
                setWardFilter(e.target.value ? Number(e.target.value) : undefined);
                setPage(0);
              }}
              className="h-8.5 px-2.5 text-xs rounded-lg border border-input bg-surface text-foreground focus:outline-none focus:border-primary"
            >
              <option value="">{t('All Wards')}</option>
              {wards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </form>

          <span className="text-xs text-muted-foreground tabular-nums">
            {t('Showing')}: <strong className="text-foreground font-semibold">{admissions.length}</strong>
          </span>
        </div>

        {/* Mobile Touch-First Roster Cards (< md) */}
        <div className="md:hidden space-y-2.5">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-32 rounded-xl border border-border bg-surface animate-pulse" />
            ))
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadData()} />
          ) : admissions.length === 0 ? (
            <div className="py-12 bg-surface rounded-xl border border-border text-center text-muted-foreground text-xs">
              <Users className="h-7 w-7 mx-auto mb-2 text-muted-foreground/40" />
              {t('No admissions found matching criteria.')}
            </div>
          ) : (
            admissions.map((item) => {
              const netBalance = calcNetBalance(item);
              return (
                <div
                  key={item.id}
                  onClick={() => navigate(`/app/ipd/patient/${item.id}`)}
                  className={cn(
                    'relative overflow-hidden rounded-xl border bg-surface p-3.5 pl-4 space-y-2.5 active:scale-[0.99] transition-transform cursor-pointer',
                    item.triageLevel === 'CRITICAL' ? 'border-rose-500/45' : 'border-border',
                  )}
                >
                  <span
                    className={cn(
                      'absolute inset-y-0 left-0 w-[3px]',
                      item.triageLevel === 'CRITICAL'
                        ? 'bg-rose-600'
                        : item.triageLevel === 'URGENT'
                        ? 'bg-amber-500'
                        : 'bg-primary',
                    )}
                    aria-hidden
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{item.patientName}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {item.admissionNumber}
                        {item.patientAgeGender ? ` · ${item.patientAgeGender}` : ''}
                      </p>
                    </div>
                    {renderTriageBadge(item.triageLevel)}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <BedDouble className="h-3.5 w-3.5 text-primary" />
                      {item.wardName} · {item.bedNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" />
                      Day {Math.max(1, item.losDays)}
                    </span>
                  </div>

                  {item.admittingDiagnosis && (
                    <p className="text-xs text-muted-foreground truncate">{item.admittingDiagnosis}</p>
                  )}

                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t border-border/70"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="tabular-nums text-xs">
                      <span
                        className={cn(
                          'font-semibold font-mono',
                          netBalance > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400',
                        )}
                      >
                        {netBalance > 0
                          ? `${t('Due')} NPR ${netBalance.toLocaleString()}`
                          : t('Settled / Credit')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openWristband(item)}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-border bg-surface text-muted-foreground"
                        aria-label={t('Print Wristband')}
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/app/ipd/patient/${item.id}`)}
                        className="h-7 px-3 rounded-md bg-primary text-primary-foreground text-[11px] font-semibold"
                      >
                        {t('Chart')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Executive Admissions Table (md+) */}
        <div className="hidden md:block bg-surface rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-muted/50 border-b border-border text-muted-foreground font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-4">{t('IPD # / Patient')}</th>
                  <th className="py-2.5 px-3">{t('Ward & Bed')}</th>
                  <th className="py-2.5 px-3">{t('Acuity')}</th>
                  <th className="py-2.5 px-3">{t('Admitted / LOS')}</th>
                  <th className="py-2.5 px-3">{t('Attending')}</th>
                  <th className="py-2.5 px-3">{t('Diagnosis')}</th>
                  <th className="py-2.5 px-3 text-right">{t('Charges / Balance')}</th>
                  <th className="py-2.5 px-3 text-center">{t('Status')}</th>
                  <th className="py-2.5 px-4 text-right">{t('Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={9} className="py-3 px-4">
                        <div className="h-8 rounded-lg bg-surface-muted/50 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : error ? (
                  <tr>
                    <td colSpan={9} className="p-0">
                      <ErrorState message={error} onRetry={() => void loadData()} />
                    </td>
                  </tr>
                ) : admissions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted-foreground">
                      <Users className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
                      <p className="font-semibold text-foreground">{t('No admissions found matching criteria.')}</p>
                    </td>
                  </tr>
                ) : (
                  admissions.map((item) => {
                    const netBalance = calcNetBalance(item);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => navigate(`/app/ipd/patient/${item.id}`)}
                        className="hover:bg-surface-muted/50 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div>
                              <span className="font-semibold text-foreground flex items-center gap-1.5">
                                {item.patientName}
                                {item.allergies && (
                                  <span title={`${t('Allergy')}: ${item.allergies}`}>
                                    <AlertTriangle className="h-3 w-3 text-rose-600" />
                                  </span>
                                )}
                              </span>
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {item.admissionNumber}
                                {item.patientAgeGender ? ` · ${item.patientAgeGender}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-semibold text-foreground block">{item.wardName}</span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {t('Bed')} {item.bedNumber}
                          </span>
                        </td>

                        <td className="py-3 px-3">{renderTriageBadge(item.triageLevel)}</td>

                        <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                          <span className="text-foreground block">
                            {new Date(item.admissionDate).toLocaleDateString()}
                          </span>
                          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {Math.max(1, item.losDays)}d
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <span className="font-medium text-foreground inline-flex items-center gap-1.5">
                            <Stethoscope className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span className="truncate max-w-[140px]">{item.attendingDoctorName || 'N/A'}</span>
                          </span>
                        </td>

                        <td className="py-3 px-3 max-w-[200px] truncate text-muted-foreground">
                          {item.admittingDiagnosis || '—'}
                        </td>

                        <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                          <span className="font-semibold text-foreground block font-mono">
                            NPR {item.runningChargesTotal.toLocaleString()}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-semibold',
                              netBalance > 0
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-emerald-700 dark:text-emerald-400',
                            )}
                          >
                            {netBalance > 0
                              ? `${t('Due')}: NPR ${netBalance.toLocaleString()}`
                              : `${t('Credit')}: NPR ${Math.abs(netBalance).toLocaleString()}`}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">{renderStatusBadge(item.status)}</td>

                        <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(`/app/ipd/patient/${item.id}`)}
                              className="h-7 px-2.5 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-[11px] cursor-pointer transition-colors"
                            >
                              {t('Workstation')}
                            </button>
                            <button
                              type="button"
                              onClick={() => openWristband(item)}
                              title={t('Print Wristband')}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-border bg-surface-muted/30 flex items-center justify-between text-xs">
              <span className="text-muted-foreground tabular-nums">
                {t('Page')} {page + 1} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="h-7 px-2.5 rounded-md border border-border bg-surface hover:bg-surface-muted disabled:opacity-40 text-foreground font-medium cursor-pointer"
                >
                  {t('Previous')}
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-7 px-2.5 rounded-md border border-border bg-surface hover:bg-surface-muted disabled:opacity-40 text-foreground font-medium cursor-pointer"
                >
                  {t('Next')}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
    </div>
  );
}
