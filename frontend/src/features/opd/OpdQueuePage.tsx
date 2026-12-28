import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BarChart3, FileText, Search, Stethoscope, Users, Wallet } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { doctorsApi } from '@/features/doctors/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { isTestEnv } from '@/components/ui/motion';
import { useT, tOpts, type Opt } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { opdApi } from './api';
import { OpdHeader } from './OpdHeader';
import { OpdAnalyticsAndFollowUpsPanel } from './OpdAnalyticsAndFollowUpsPanel';
import { OpdProceduresPanel } from './OpdProceduresPanel';
import { OpdRegisterModal } from './OpdRegisterModal';
import { OpdTokenSlipPrint } from './OpdTokenSlipPrint';
import {
  FlatBloodPressureIcon,
  FlatCheckInIcon,
  FlatClipboardNoteIcon,
  FlatDoctorDeskIcon,
  FlatFeeCoinIcon,
  FlatHeartPulseIcon,
  FlatPrinterReceiptIcon,
  FlatReceptionDeskIcon,
  FlatSpO2OximeterIcon,
  FlatStethoscopeIcon,
  FlatThermometerIcon,
  FlatTokenTicketIcon,
  FlatTriageVitalsIcon,
} from './OpdFlatIcons';
import {
  OpdEmptyState,
  OpdFilterPill,
  OpdKpiCard,
  OpdKpiGrid,
  OpdPageMotion,
  OpdPriorityBadge,
  OpdStatusBadge,
  OpdTableSkeleton,
  OpdVisitJourneyBar,
  isVitalAbnormal,
} from './OpdUi';
import type { OpdVisit } from './types';

function localIsoToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const PAYMENT_METHOD_OPTIONS: Opt<string>[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'FonePay / eSewa / Khalti' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
];

export function OpdQueuePage() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const skipMotion = isTestEnv();
  const [searchParams, setSearchParams] = useSearchParams();

  const [visitDate, setVisitDate] = useState(localIsoToday());
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [doctorFilter, setDoctorFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const [registerOpen, setRegisterOpen] = useState(false);
  const [prefill, setPrefill] = useState<{
    patientId?: number | null;
    doctorId?: number | null;
    appointmentId?: number | null;
  }>({});

  const [slipVisit, setSlipVisit] = useState<OpdVisit | null>(null);
  const [feeVisit, setFeeVisit] = useState<OpdVisit | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payBusy, setPayBusy] = useState(false);
  const [issuingInvoiceId, setIssuingInvoiceId] = useState<number | null>(null);
  const [queueView, setQueueView] = useState<'queue' | 'procedures' | 'analytics'>('queue');

  useEffect(() => {
    const apptId = searchParams.get('appointmentId');
    const patId = searchParams.get('patientId');
    const docId = searchParams.get('doctorId');
    if (apptId || patId) {
      setPrefill({
        appointmentId: apptId ? Number(apptId) : null,
        patientId: patId ? Number(patId) : null,
        doctorId: docId ? Number(docId) : null,
      });
      setRegisterOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { data: stats, loading: statsLoading, refetch: refetchStats } = useQuery(
    () => opdApi.stats(visitDate),
    [visitDate],
  );

  const { data: visitsPage, loading: visitsLoading, refetch: refetchVisits } = useQuery(
    () =>
      opdApi.visits.list({
        visitDate: visitDate || undefined,
        status: statusFilter || undefined,
        doctorId: doctorFilter ? Number(doctorFilter) : undefined,
        search: search.trim() || undefined,
        size: 100,
      }),
    [visitDate, statusFilter, doctorFilter, search],
  );

  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true, size: 100 }), []);
  const doctors = doctorsPage?.content ?? [];
  const rawVisits = visitsPage?.content ?? [];
  const visits = rawVisits.filter((v) => {
    if (priorityOnly && v.triagePriority !== 'EMERGENCY' && v.triagePriority !== 'URGENT') return false;
    if (unpaidOnly && Math.max(0, (v.netFee || 0) - (v.paidAmount || 0)) <= 0) return false;
    return true;
  });

  const refreshAll = () => {
    refetchStats();
    refetchVisits();
  };

  const openCollectModal = (v: OpdVisit) => {
    const due = Math.max(0, (v.netFee || 0) - (v.paidAmount || 0));
    setPayAmount(String(due));
    setPayMethod('CASH');
    setFeeVisit(v);
  };

  const handleCollectFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeVisit) return;
    setPayBusy(true);
    try {
      await opdApi.visits.collectFee(feeVisit.id, {
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
      });
      toast.success(t('Collected OPD fee for {token}', { token: feeVisit.tokenDisplay }));
      setFeeVisit(null);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to collect fee'));
    } finally {
      setPayBusy(false);
    }
  };

  const handleCallFromQueue = async (v: OpdVisit) => {
    if (v.status === 'VITALS_DONE' || v.status === 'WAITING') {
      try {
        await opdApi.visits.updateStatus(v.id, { status: 'IN_CONSULTATION' });
      } catch {
        // Proceed into consult view even if status update raced
      }
    }
    navigate(`/app/opd/consult/${v.id}`);
  };

  const handleIssueIrdInvoice = async (v: OpdVisit) => {
    setIssuingInvoiceId(v.id);
    try {
      const updated = await opdApi.visits.issueInvoice(v.id);
      toast.success(
        t('Issued official IRD Tax Invoice {inv}', { inv: updated.invoiceNumber || '' }),
      );
      refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to issue IRD invoice'));
    } finally {
      setIssuingInvoiceId(null);
    }
  };

  return (
    <OpdPageMotion>
      <OpdHeader
        stats={stats}
        rightSlot={
          <Button
            size="sm"
            onClick={() => {
              setPrefill({});
              setRegisterOpen(true);
            }}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <FlatReceptionDeskIcon className="h-4 w-4" />
            {t('Register OPD Visit')}
          </Button>
        }
      />

      {/* KPI Strip */}
      <OpdKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <OpdKpiCard
          label={t('Total Tokens')}
          numericValue={stats?.totalVisitsToday ?? 0}
          subtitle={t('Registered today')}
          icon={<FlatTokenTicketIcon className="h-5 w-5" />}
          tone="primary"
          loading={statsLoading && !stats}
        />
        <OpdKpiCard
          label={t('Waiting')}
          numericValue={stats?.waitingCount ?? 0}
          subtitle={t('Next → Nursing Triage')}
          icon={<FlatHeartPulseIcon className="h-5 w-5" />}
          tone="warning"
          highlight={(stats?.waitingCount ?? 0) > 0}
          loading={statsLoading && !stats}
        />
        <OpdKpiCard
          label={t('Triage Done')}
          numericValue={stats?.vitalsDoneCount ?? 0}
          subtitle={t('Next → Doctor Consult')}
          icon={<FlatTriageVitalsIcon className="h-5 w-5" />}
          tone="primary"
          loading={statsLoading && !stats}
        />
        <OpdKpiCard
          label={t('In Consultation')}
          numericValue={stats?.inConsultationCount ?? 0}
          subtitle={
            stats?.emergencyCount ? t('{n} Urgent/Emerg', { n: stats.emergencyCount }) : t('Active rooms')
          }
          icon={<FlatDoctorDeskIcon className="h-5 w-5" />}
          tone={stats?.emergencyCount ? 'danger' : 'success'}
          highlight
          loading={statsLoading && !stats}
        />
        <OpdKpiCard
          label={t('Completed')}
          numericValue={(stats?.completedCount ?? 0) + (stats?.admittedCount ?? 0)}
          subtitle={stats?.admittedCount ? t('{n} admitted IPD', { n: stats.admittedCount }) : t('Signed off')}
          icon={<FlatCheckInIcon className="h-5 w-5" />}
          tone="success"
          loading={statsLoading && !stats}
        />
        <OpdKpiCard
          label={t('OPD Fees Paid')}
          value={formatMoney(stats?.collectedFeeToday ?? 0)}
          numericValue={Number(stats?.collectedFeeToday ?? 0)}
          formatValue={(n) => formatMoney(n)}
          subtitle={
            (stats?.pendingFeeToday ?? 0) > 0
              ? t('Due: {amount}', { amount: formatMoney(stats?.pendingFeeToday ?? 0) })
              : t('All cleared')
          }
          icon={<FlatFeeCoinIcon className="h-5 w-5" />}
          tone="success"
          loading={statsLoading && !stats}
        />
      </OpdKpiGrid>

      {/* View Mode Switcher (Live Queue vs Analytics & Follow-Up Recall) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1 shadow-card">
          <button
            type="button"
            onClick={() => setQueueView('queue')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              queueView === 'queue' ? 'bg-foreground text-surface shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {t('Live Visit Queue')}
          </button>
          <button
            type="button"
            onClick={() => setQueueView('procedures')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              queueView === 'procedures' ? 'bg-foreground text-surface shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5" />
            {t('Minor Procedures')}
          </button>
          <button
            type="button"
            onClick={() => setQueueView('analytics')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              queueView === 'analytics' ? 'bg-foreground text-surface shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            {t('Analytics & Follow-Up Recall')}
          </button>
        </div>
      </div>

      {queueView === 'procedures' ? (
        <OpdProceduresPanel canWrite />
      ) : queueView === 'analytics' ? (
        <OpdAnalyticsAndFollowUpsPanel />
      ) : (
        <>
      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <OpdFilterPill active={statusFilter === ''} onClick={() => setStatusFilter('')}>
            {t('All Visits')}
          </OpdFilterPill>
          <OpdFilterPill active={statusFilter === 'WAITING'} onClick={() => setStatusFilter('WAITING')} tone="warning">
            {t('1. Waiting')}
          </OpdFilterPill>
          <OpdFilterPill active={statusFilter === 'VITALS_DONE'} onClick={() => setStatusFilter('VITALS_DONE')}>
            {t('2. Triage Done')}
          </OpdFilterPill>
          <OpdFilterPill active={statusFilter === 'IN_CONSULTATION'} onClick={() => setStatusFilter('IN_CONSULTATION')}>
            {t('3. In Consult')}
          </OpdFilterPill>
          <OpdFilterPill active={statusFilter === 'COMPLETED'} onClick={() => setStatusFilter('COMPLETED')}>
            {t('4. Completed')}
          </OpdFilterPill>
          <OpdFilterPill active={statusFilter === 'ADMITTED_TO_IPD'} onClick={() => setStatusFilter('ADMITTED_TO_IPD')} tone="danger">
            {t('Admitted IPD')}
          </OpdFilterPill>
          <span className="mx-0.5 hidden h-4 w-px bg-border sm:inline-block" aria-hidden />
          <OpdFilterPill active={priorityOnly} onClick={() => setPriorityOnly((v) => !v)} tone="danger">
            {t('Urgent / ER')}
          </OpdFilterPill>
          <OpdFilterPill active={unpaidOnly} onClick={() => setUnpaidOnly((v) => !v)} tone="warning">
            {t('Fee Due')}
          </OpdFilterPill>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center">
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              aria-label={t('Visit date')}
              className="h-9 w-full sm:w-auto rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <select
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              aria-label={t('Doctor')}
              className="h-9 w-full sm:w-auto rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">{t('All Doctors')}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-56">
            <Input
              leadingIcon={<Search className="h-3.5 w-3.5" aria-hidden />}
              placeholder={t('Search token, patient, MRN...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Mobile / Tablet OPD Queue Cards (< lg) */}
      <div className="space-y-3 lg:hidden">
        {visitsLoading && !visitsPage ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 rounded-xl border border-border bg-surface animate-pulse" />
          ))
        ) : visits.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface shadow-card">
            <OpdEmptyState
              icon={<FlatTokenTicketIcon className="h-7 w-7" />}
              title={t('No OPD visits found')}
              description={t(
                'Register a new outpatient visit to assign a queue token, record nursing triage vitals, and start doctor consultation.',
              )}
              action={
                <Button size="sm" onClick={() => setRegisterOpen(true)} className="gap-1.5">
                  <FlatReceptionDeskIcon className="h-4 w-4" />
                  {t('Register First OPD Visit')}
                </Button>
              }
            />
          </div>
        ) : (
          visits.map((v) => {
            const vital = v.latestVital;
            const abnormal = isVitalAbnormal(vital);
            const due = Math.max(0, (v.netFee || 0) - (v.paidAmount || 0));
            const priorityCardClass =
              v.triagePriority === 'EMERGENCY'
                ? 'border-l-4 border-l-rose-500'
                : v.triagePriority === 'URGENT'
                  ? 'border-l-4 border-l-amber-400'
                  : '';

            return (
              <div
                key={v.id}
                className={`rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-3 ${priorityCardClass}`}
              >
                {/* Row 1: Token + Priority + Status */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="inline-flex items-center justify-center rounded-lg bg-primary px-2.5 py-1 font-mono text-xs font-extrabold text-primary-foreground tabular-nums shrink-0">
                      {v.tokenDisplay}
                    </span>
                    <OpdPriorityBadge priority={v.triagePriority} />
                  </div>
                  <div className="shrink-0">
                    <OpdStatusBadge status={v.status} />
                  </div>
                </div>

                {/* Row 2: Patient + Consultant */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">{v.patientName}</div>
                    <div className="mt-0.5 text-[11px] text-muted">
                      <span className="font-mono">{v.patientMrn || t('WALK-IN')}</span>
                      {v.patientAgeGender ? ` · ${v.patientAgeGender}` : ''}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-muted">{v.visitNumber}</div>
                  </div>
                  <div className="text-right shrink-0 max-w-[46%]">
                    <div className="text-xs font-semibold text-foreground truncate">{v.doctorName}</div>
                    <div className="mt-0.5 text-[11px] text-muted truncate">
                      {v.departmentName || t('General Medicine')}
                    </div>
                    <div className="text-[11px] font-semibold text-foreground">{v.roomNumber || 'OPD-101'}</div>
                  </div>
                </div>

                {v.chiefComplaint && (
                  <p className="text-xs text-muted-foreground line-clamp-2 rounded-lg bg-surface-muted/50 px-2.5 py-1.5">
                    {v.chiefComplaint}
                  </p>
                )}

                {/* Row 3: Vitals + Fee */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                  <div>
                    {vital ? (
                      <div
                        className={`inline-flex flex-wrap items-center gap-2 rounded-md border px-2 py-1 text-[11px] font-semibold tabular-nums ${
                          abnormal
                            ? 'border-danger/30 bg-danger/10 text-danger'
                            : 'border-border bg-surface-muted text-foreground'
                        }`}
                      >
                        {vital.bpSystolic != null && (
                          <span className="inline-flex items-center gap-0.5">
                            <FlatBloodPressureIcon className="h-3.5 w-3.5" />
                            {vital.bpSystolic}/{vital.bpDiastolic ?? '--'}
                          </span>
                        )}
                        {vital.spo2Percent != null && (
                          <span className="inline-flex items-center gap-0.5">
                            <FlatSpO2OximeterIcon className="h-3.5 w-3.5" />
                            {vital.spo2Percent}%
                          </span>
                        )}
                        {vital.temperatureC != null && (
                          <span className="inline-flex items-center gap-0.5">
                            <FlatThermometerIcon className="h-3.5 w-3.5" />
                            {vital.temperatureC}°C
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] italic text-muted">{t('Awaiting vitals')}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-xs font-bold text-foreground">{formatMoney(v.netFee)}</span>
                    {v.paymentStatus === 'PAID' ? (
                      <span className="rounded bg-success/12 px-1.5 py-0.5 text-[10px] font-semibold text-success">
                        {t('Paid ({method})', { method: v.paymentMethod || 'CASH' })}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCollectModal(v)}
                        className="inline-flex items-center gap-1 rounded bg-warning/15 px-2 py-1 text-[10px] font-bold text-warning hover:bg-warning/25 cursor-pointer"
                      >
                        <Wallet className="h-3 w-3" />
                        {t('Collect {amount}', { amount: formatMoney(due) })}
                      </button>
                    )}
                    {v.invoiceId && v.invoiceNumber ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/app/billing/invoices/${v.invoiceId}`)}
                        className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                      >
                        <FileText className="h-2.5 w-2.5" />
                        {v.invoiceNumber}
                      </button>
                    ) : v.patientId && v.consultationFee > 0 ? (
                      <button
                        type="button"
                        disabled={issuingInvoiceId === v.id}
                        onClick={() => void handleIssueIrdInvoice(v)}
                        className="inline-flex items-center gap-1 rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground hover:bg-surface-muted/80 cursor-pointer"
                      >
                        <FileText className="h-2.5 w-2.5" />
                        {issuingInvoiceId === v.id ? '…' : t('IRD Bill')}
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Row 4: Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  {v.status === 'WAITING' ? (
                    <>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => navigate(`/app/opd/triage?visitId=${v.id}`)}
                        className="flex-1 h-8 gap-1 text-xs"
                      >
                        <FlatTriageVitalsIcon className="h-3.5 w-3.5" />
                        {t('Triage Vitals')}
                        <ArrowRight className="h-3 w-3" aria-hidden />
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleCallFromQueue(v)}
                        className="h-8 px-3 text-xs"
                      >
                        {t('Consult')}
                      </Button>
                    </>
                  ) : v.status === 'VITALS_DONE' ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate(`/app/opd/triage?visitId=${v.id}`)}
                        className="h-8 px-3 text-xs"
                      >
                        {t('Vitals')}
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handleCallFromQueue(v)}
                        className="flex-1 h-8 gap-1 text-xs"
                      >
                        <FlatDoctorDeskIcon className="h-3.5 w-3.5" />
                        {t('Call Doctor')}
                        <ArrowRight className="h-3 w-3" aria-hidden />
                      </Button>
                    </>
                  ) : v.status === 'IN_CONSULTATION' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate(`/app/opd/consult/${v.id}`)}
                      className="flex-1 h-8 gap-1 text-xs"
                    >
                      <FlatStethoscopeIcon className="h-3.5 w-3.5" />
                      {t('Continue EMR')}
                      <ArrowRight className="h-3 w-3" aria-hidden />
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/app/opd/consult/${v.id}`)}
                      className="flex-1 h-8 gap-1 text-xs"
                    >
                      <FlatClipboardNoteIcon className="h-3.5 w-3.5" />
                      {t('View Summary')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    title={t('Print Token Slip')}
                    aria-label={t('Print Token Slip')}
                    onClick={() => setSlipVisit(v)}
                    className="h-8 w-8 p-0 shrink-0"
                  >
                    <FlatPrinterReceiptIcon className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Zero-Scroll Fixed-Width OPD Queue Table (Desktop lg+) */}
      <div className="hidden lg:block overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <table className="w-full table-fixed text-left text-xs">
          <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
            <tr>
              <th className="w-[26%] px-3.5 py-2.5">{t('Token, Patient & Visit')}</th>
              <th className="w-[26%] px-3 py-2.5">{t('Consultant, Priority & Vitals')}</th>
              <th className="w-[24%] px-3 py-2.5">{t('Fee & Flow Status')}</th>
              <th className="w-[24%] px-3.5 py-2.5 text-right">{t('Next Direction')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {visitsLoading && !visitsPage ? (
              <OpdTableSkeleton columns={4} rows={6} />
            ) : visits.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <OpdEmptyState
                    icon={<FlatTokenTicketIcon className="h-7 w-7" />}
                    title={t('No OPD visits found')}
                    description={t(
                      'Register a new outpatient visit to assign a queue token, record nursing triage vitals, and start doctor consultation.',
                    )}
                    action={
                      <Button size="sm" onClick={() => setRegisterOpen(true)} className="gap-1.5">
                        <FlatReceptionDeskIcon className="h-4 w-4" />
                        {t('Register First OPD Visit')}
                      </Button>
                    }
                  />
                </td>
              </tr>
            ) : (
              visits.map((v, idx) => {
                const vital = v.latestVital;
                const abnormal = isVitalAbnormal(vital);
                const due = Math.max(0, (v.netFee || 0) - (v.paidAmount || 0));

                const RowTag = skipMotion ? 'tr' : motion.tr;
                const rowProps = skipMotion
                  ? {}
                  : {
                      initial: { opacity: 0, y: 4 },
                      animate: { opacity: 1, y: 0 },
                      transition: { duration: 0.2, delay: Math.min(idx * 0.025, 0.25) },
                    };

                const priorityRowClass =
                  v.triagePriority === 'EMERGENCY'
                    ? 'border-l-4 border-l-rose-500 bg-rose-500/[0.025]'
                    : v.triagePriority === 'URGENT'
                      ? 'border-l-4 border-l-amber-400 bg-amber-500/[0.02]'
                      : '';

                return (
                  <RowTag
                    key={v.id}
                    {...rowProps}
                    className={`transition-colors hover:bg-surface-muted/40 ${priorityRowClass}`}
                  >
                    <td className="px-3.5 py-3 align-top">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-primary px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-primary-foreground tabular-nums">
                          {v.tokenDisplay}
                        </span>
                        <span className="font-bold text-foreground truncate" title={v.patientName}>{v.patientName}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                        <span className="font-mono">{v.patientMrn || t('WALK-IN')}</span>
                        {v.patientAgeGender && <span>· {v.patientAgeGender}</span>}
                        <span className="font-mono text-[10px]">· {v.visitNumber}</span>
                      </div>
                      {v.chiefComplaint && (
                        <div className="mt-0.5 truncate text-[11px] text-muted-foreground" title={v.chiefComplaint}>
                          {v.chiefComplaint}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground truncate">{v.doctorName}</span>
                        <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                          {v.roomNumber || 'OPD-101'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <OpdPriorityBadge priority={v.triagePriority} />
                        {vital ? (
                          <div
                            className={`inline-flex flex-wrap items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                              abnormal
                                ? 'border-danger/30 bg-danger/10 text-danger'
                                : 'border-border bg-surface-muted text-foreground'
                            }`}
                          >
                            {vital.bpSystolic != null && (
                              <span className="inline-flex items-center gap-0.5">
                                <FlatBloodPressureIcon className="h-3 w-3" />
                                {vital.bpSystolic}/{vital.bpDiastolic ?? '--'}
                              </span>
                            )}
                            {vital.spo2Percent != null && (
                              <span className="inline-flex items-center gap-0.5">
                                <FlatSpO2OximeterIcon className="h-3 w-3" />
                                {vital.spo2Percent}%
                              </span>
                            )}
                            {vital.temperatureC != null && (
                              <span className="inline-flex items-center gap-0.5">
                                <FlatThermometerIcon className="h-3 w-3" />
                                {vital.temperatureC}°C
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] italic text-muted">{t('Awaiting vitals')}</span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top tabular-nums">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-foreground">{formatMoney(v.netFee)}</span>
                        {v.paymentStatus === 'PAID' ? (
                          <span className="text-[10px] font-semibold text-success">
                            {t('Paid')} ({v.paymentMethod || 'CASH'})
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCollectModal(v)}
                            className="inline-flex items-center gap-1 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning hover:bg-warning/25 cursor-pointer"
                          >
                            <Wallet className="h-3 w-3" />
                            {t('Pay')} {formatMoney(due)}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <OpdStatusBadge status={v.status} />
                          {v.invoiceId && v.invoiceNumber ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/app/billing/invoices/${v.invoiceId}`)}
                              className="inline-flex items-center gap-0.5 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                            >
                              <FileText className="h-2.5 w-2.5" />
                              {v.invoiceNumber}
                            </button>
                          ) : v.patientId && v.consultationFee > 0 ? (
                            <button
                              type="button"
                              disabled={issuingInvoiceId === v.id}
                              onClick={() => void handleIssueIrdInvoice(v)}
                              className="inline-flex items-center gap-0.5 rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[9.5px] font-semibold text-foreground hover:bg-surface-muted/80 cursor-pointer"
                            >
                              <FileText className="h-2.5 w-2.5" />
                              {issuingInvoiceId === v.id ? '…' : t('IRD Bill')}
                            </button>
                          ) : null}
                        </div>
                        <OpdVisitJourneyBar status={v.status} variant="compact" />
                      </div>
                    </td>

                    <td className="px-3.5 py-3 align-top text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {v.status === 'WAITING' ? (
                          <>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => navigate(`/app/opd/triage?visitId=${v.id}`)}
                              className="h-7 gap-1 px-2 text-[11px]"
                            >
                              <FlatTriageVitalsIcon className="h-3.5 w-3.5" />
                              {t('Triage')}
                              <ArrowRight className="h-3 w-3" aria-hidden />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleCallFromQueue(v)}
                              className="h-7 px-2 text-[11px]"
                            >
                              {t('Consult')}
                            </Button>
                          </>
                        ) : v.status === 'VITALS_DONE' ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => navigate(`/app/opd/triage?visitId=${v.id}`)}
                              className="h-7 px-2 text-[11px]"
                            >
                              {t('Vitals')}
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => handleCallFromQueue(v)}
                              className="h-7 gap-1 px-2 text-[11px]"
                            >
                              <FlatDoctorDeskIcon className="h-3.5 w-3.5" />
                              {t('Call')}
                              <ArrowRight className="h-3 w-3" aria-hidden />
                            </Button>
                          </>
                        ) : v.status === 'IN_CONSULTATION' ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => navigate(`/app/opd/consult/${v.id}`)}
                            className="h-7 gap-1 px-2.5 text-[11px]"
                          >
                            <FlatStethoscopeIcon className="h-3.5 w-3.5" />
                            {t('EMR')}
                            <ArrowRight className="h-3 w-3" aria-hidden />
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => navigate(`/app/opd/consult/${v.id}`)}
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <FlatClipboardNoteIcon className="h-3.5 w-3.5" />
                            {t('Summary')}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          title={t('Print Token Slip')}
                          aria-label={t('Print Token Slip')}
                          onClick={() => setSlipVisit(v)}
                          className="h-7 w-7 p-0"
                        >
                          <FlatPrinterReceiptIcon className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </RowTag>
                );
              })
            )}
          </tbody>
        </table>
      </div>
        </>
      )}

      {/* Registration Modal */}
      <OpdRegisterModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        prefillPatientId={prefill.patientId}
        prefillDoctorId={prefill.doctorId}
        prefillAppointmentId={prefill.appointmentId}
        onCreated={(created) => {
          refreshAll();
          setSlipVisit(created);
        }}
      />

      {/* Collect Fee Modal */}
      <Modal
        open={Boolean(feeVisit)}
        onClose={() => setFeeVisit(null)}
        title={t('Collect OPD Fee — {token}', { token: feeVisit?.tokenDisplay ?? '' })}
        size="md"
      >
        {feeVisit && (
          <form onSubmit={handleCollectFee} className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg bg-surface-muted p-3 text-xs">
              <FlatFeeCoinIcon className="h-7 w-7 shrink-0" />
              <div>
                <p className="font-bold text-foreground">{feeVisit.patientName}</p>
                <p className="text-muted">
                  {t('Net Fee: {net} · Already Paid: {paid}', {
                    net: formatMoney(feeVisit.netFee),
                    paid: formatMoney(feeVisit.paidAmount),
                  })}
                </p>
              </div>
            </div>
            <Input
              label={t('Amount Receiving (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">{t('Payment Method')}</label>
              <div className="grid grid-cols-2 gap-1.5">
                {tOpts(PAYMENT_METHOD_OPTIONS).map((o) => {
                  const active = payMethod === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => setPayMethod(o.value)}
                      aria-pressed={active}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                        active
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/20'
                          : 'border-border bg-surface text-muted-foreground hover:border-primary/30 hover:text-foreground'
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setFeeVisit(null)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" disabled={payBusy} className="gap-1.5">
                <FlatCheckInIcon className="h-4 w-4" />
                {payBusy ? t('Recording…') : t('Confirm Payment')}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Token Slip Print Modal */}
      <OpdTokenSlipPrint
        visit={slipVisit}
        open={Boolean(slipVisit)}
        onClose={() => setSlipVisit(null)}
      />
    </OpdPageMotion>
  );
}
