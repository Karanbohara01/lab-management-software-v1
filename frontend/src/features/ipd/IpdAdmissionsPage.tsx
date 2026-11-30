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
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdWristbandPrint, type WristbandData } from './IpdWristbandPrint';
import type { IpdAdmissionListItem, IpdStats, IpdWard } from './types';

export function IpdAdmissionsPage() {
  const t = useT();
  const navigate = useNavigate();

  const [admissions, setAdmissions] = useState<IpdAdmissionListItem[]>([]);
  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [loading, setLoading] = useState(true);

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
      console.error('Failed to load admissions:', err);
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
      case 'RED':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white">🔴 RED</span>;
      case 'ORANGE':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-500 text-white">🟠 ORANGE</span>;
      case 'YELLOW':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-yellow-400 text-neutral-900">🟡 YELLOW</span>;
      case 'GREEN':
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-600 text-white">🟢 GREEN</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-black bg-sky-500 text-white">🔵 BLUE</span>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ADMITTED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800">Admitted</span>;
      case 'PENDING_DISCHARGE':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 animate-pulse">Discharge Pending</span>;
      case 'DISCHARGED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-700">Discharged</span>;
      case 'TRANSFERRED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">Transferred</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-600">{status}</span>;
    }
  };

  const openWristband = (item: IpdAdmissionListItem) => {
    setWristbandData({
      patientName: item.patientName,
      patientCode: item.patientCode,
      ipdNumber: item.ipdNumber,
      gender: item.gender,
      age: item.age,
      wardName: item.wardName,
      bedNumber: item.bedNumber,
      doctorName: item.attendingDoctorName,
      admittedAt: item.admittedAt,
    });
  };

  return (
    <div className="min-h-screen bg-neutral-50/50 flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-6">
        {/* Filters Toolbar */}
        <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-3 flex-wrap flex-1">
            <div className="relative min-w-[260px] flex-1 max-w-md">
              <FaMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
              <input
                type="text"
                placeholder={t('Search patient, IPD #, diagnosis, doctor...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-neutral-300 focus:outline-none focus:border-teal-500"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-neutral-800 hover:bg-neutral-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              {t('Search')}
            </button>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 bg-white"
            >
              <option value="ALL">{t('All Statuses')}</option>
              <option value="ADMITTED">{t('Currently Admitted')}</option>
              <option value="PENDING_DISCHARGE">{t('Pending Discharge')}</option>
              <option value="DISCHARGED">{t('Discharged')}</option>
            </select>

            {/* Ward Filter */}
            <select
              value={wardFilter !== undefined ? wardFilter.toString() : ''}
              onChange={(e) => {
                setWardFilter(e.target.value ? Number(e.target.value) : undefined);
                setPage(0);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 bg-white"
            >
              <option value="">{t('All Wards')}</option>
              {wards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.wardName}
                </option>
              ))}
            </select>
          </form>

          <span className="text-xs text-neutral-500 font-medium">
            {t('Total Inpatients')}: <strong className="text-neutral-900">{admissions.length}</strong>
          </span>
        </div>

        {/* Admissions Table */}
        <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-bold uppercase text-[10px] tracking-wider">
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
              <tbody className="divide-y divide-neutral-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-neutral-500">
                      <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      {t('Loading admissions roster...')}
                    </td>
                  </tr>
                ) : admissions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-neutral-500">
                      <FaHospitalUser className="text-3xl text-neutral-300 mx-auto mb-2" />
                      <p className="font-semibold">{t('No admissions found matching criteria.')}</p>
                    </td>
                  </tr>
                ) : (
                  admissions.map((item) => (
                    <tr key={item.id} className="hover:bg-neutral-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold text-xs">
                            <FaHospitalUser />
                          </div>
                          <div>
                            <span className="font-bold text-neutral-900 block uppercase">
                              {item.patientName}
                            </span>
                            <span className="text-[11px] text-neutral-500 font-mono">
                              {item.ipdNumber} • {item.age}Y/{item.gender}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-bold text-neutral-800 block">{item.wardName}</span>
                        <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                          Bed: {item.bedNumber}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {getTriageBadge(item.triageCategory)}
                      </td>

                      <td className="py-3 px-3">
                        <span className="text-neutral-800 block">
                          {new Date(item.admittedAt).toLocaleDateString()}
                        </span>
                        <span className="text-[11px] text-neutral-500 flex items-center gap-1">
                          <FaClock className="text-[9px]" /> {item.lengthOfStayDays} Days Stay
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-neutral-800 flex items-center gap-1.5">
                          <FaUserDoctor className="text-teal-600 text-xs" />
                          {item.attendingDoctorName || 'N/A'}
                        </span>
                      </td>

                      <td className="py-3 px-3 max-w-[200px] truncate text-neutral-700">
                        {item.provisionalDiagnosis || 'N/A'}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <span className="font-bold text-neutral-900 block font-mono">
                          NPR {item.totalCharges.toLocaleString()}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            item.netBalance > 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {item.netBalance > 0
                            ? `Due: NPR ${item.netBalance.toLocaleString()}`
                            : 'Paid in Full'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center">
                        {getStatusBadge(item.status)}
                      </td>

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
                            className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs cursor-pointer"
                          >
                            <FaPrint />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-3 border-t border-neutral-200 flex items-center justify-between text-xs text-neutral-500">
              <span>
                {t('Page')} {page + 1} {t('of')} {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 rounded border border-neutral-200 bg-white disabled:opacity-40"
                >
                  {t('Previous')}
                </button>
                <button
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-neutral-200 bg-white disabled:opacity-40"
                >
                  {t('Next')}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Wristband Modal */}
      <IpdWristbandPrint data={wristbandData} onClose={() => setWristbandData(null)} />
    </div>
  );
}
