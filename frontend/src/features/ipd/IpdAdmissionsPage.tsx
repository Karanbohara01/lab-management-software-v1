import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaHospitalUser,
  FaMagnifyingGlass,
  FaPrint,
  FaUserDoctor,
  FaClock,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ErrorState } from '@/components/ui/PageState';
import { ApiError } from '@/types/api';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import type { IpdAdmission, IpdStats, IpdWard } from './types';

export function IpdAdmissionsPage() {
  const t = useT();
  const navigate = useNavigate();

  const [admissions, setAdmissions] = useState<IpdAdmission[]>([]);
  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed roster fetch used to log to the console and leave "No admissions found matching
  // criteria." on screen — a backend hiccup reading as an empty ward.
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
    loadData();
  }, [statusFilter, wardFilter, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    loadData();
  };

  const getTriageBadge = (triage: string) => {
    switch (triage) {
      case 'CRITICAL':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white">CRITICAL</span>;
      case 'URGENT':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-500 text-white">URGENT</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-600 text-white">ROUTINE</span>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ADMITTED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300">Admitted</span>;
      case 'DISCHARGED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-muted text-foreground/90">Discharged</span>;
      case 'TRANSFERRED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">Transferred</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-muted text-muted-foreground">{status.replace(/_/g, ' ')}</span>;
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
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {/* Filters Toolbar */}
        <div className="bg-surface p-4 rounded-xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-3 flex-wrap flex-1 w-full">
            <div className="relative w-full sm:w-auto sm:min-w-[240px] flex-1 sm:max-w-md">
              <FaMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-xs" />
              <input
                type="text"
                placeholder={t('Search patient, IPD #, MRN, doctor...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-3.5 bg-neutral-800 hover:bg-neutral-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              {t('Search')}
            </button>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="h-9 px-2.5 text-xs rounded-lg border border-input bg-surface text-foreground"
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
              className="h-9 px-2.5 text-xs rounded-lg border border-input bg-surface text-foreground"
            >
              <option value="">{t('All Wards')}</option>
              {wards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </form>

          <span className="text-xs text-muted-foreground font-medium">
            {t('Total Inpatients')}: <strong className="text-foreground">{admissions.length}</strong>
          </span>
        </div>

        {/* Admissions Table */}
        <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-muted border-b border-border text-muted-foreground font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">{t('IPD # / Patient')}</th>
                  <th className="py-3 px-3">{t('Ward & Bed')}</th>
                  <th className="py-3 px-3">{t('Triage')}</th>
                  <th className="py-3 px-3">{t('Admitted / LOS')}</th>
                  <th className="py-3 px-3">{t('Attending Doctor')}</th>
                  <th className="py-3 px-3">{t('Diagnosis')}</th>
                  <th className="py-3 px-3 text-right">{t('Charges / Balance')}</th>
                  <th className="py-3 px-3 text-center">{t('Status')}</th>
                  <th className="py-3 px-4 text-right">{t('Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted-foreground">
                      <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      {t('Loading admissions roster...')}
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={9} className="p-0">
                      <ErrorState message={error} onRetry={() => void loadData()} />
                    </td>
                  </tr>
                ) : admissions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted-foreground">
                      <FaHospitalUser className="text-3xl text-border mx-auto mb-2" />
                      <p className="font-semibold">{t('No admissions found matching criteria.')}</p>
                    </td>
                  </tr>
                ) : (
                  admissions.map((item) => {
                    const paid = item.totalDepositsPaid ?? item.initialDepositAmount;
                    const netBalance = item.runningChargesTotal - paid;
                    return (
                      <tr key={item.id} className="hover:bg-surface-muted/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold text-xs">
                              <FaHospitalUser />
                            </div>
                            <div>
                              <span className="font-bold text-foreground block uppercase">
                                {item.patientName}
                              </span>
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {item.admissionNumber}
                                {item.patientAgeGender ? ` • ${item.patientAgeGender}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <span className="font-bold text-foreground block">{item.wardName}</span>
                          <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                            Bed: {item.bedNumber}
                          </span>
                        </td>

                        <td className="py-3 px-3">{getTriageBadge(item.triageLevel)}</td>

                        <td className="py-3 px-3">
                          <span className="text-foreground block">
                            {new Date(item.admissionDate).toLocaleDateString()}
                          </span>
                          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <FaClock className="text-[9px]" /> {item.losDays} Days Stay
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <span className="font-semibold text-foreground flex items-center gap-1.5">
                            <FaUserDoctor className="text-teal-600 text-xs" />
                            {item.attendingDoctorName || 'N/A'}
                          </span>
                        </td>

                        <td className="py-3 px-3 max-w-[200px] truncate text-foreground/90">
                          {item.admittingDiagnosis || 'N/A'}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <span className="font-bold text-foreground block font-mono">
                            NPR {item.runningChargesTotal.toLocaleString()}
                          </span>
                          <span
                            className={`text-[10px] font-bold ${
                              netBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                            }`}
                          >
                            {netBalance > 0
                              ? `Due: NPR ${netBalance.toLocaleString()}`
                              : `Credit: NPR ${Math.abs(netBalance).toLocaleString()}`}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">{getStatusBadge(item.status)}</td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => navigate(`/app/ipd/patient/${item.id}`)}
                              className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs cursor-pointer"
                            >
                              {t('Workstation')}
                            </button>
                            <button
                              onClick={() => openWristband(item)}
                              title={t('Print Wristband')}
                              className="p-1.5 rounded-lg bg-surface-muted hover:bg-surface-muted/80 text-foreground/90 text-xs cursor-pointer"
                            >
                              <FaPrint />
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
            <div className="p-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {t('Page')} {page + 1} {t('of')} {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 rounded border border-border bg-surface disabled:opacity-40"
                >
                  {t('Previous')}
                </button>
                <button
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-border bg-surface disabled:opacity-40"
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
