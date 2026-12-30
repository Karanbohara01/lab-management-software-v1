import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  BarChart3,
  CalendarClock,
  Coins,
  CreditCard,
  FileCheck2,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  Scissors,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { doctorsApi } from '@/features/doctors/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState, EmptyState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dermatologyApi } from './api';
import { printSpecialtyQrCareCard } from '@/features/portal/specialtyQrCard';
import { DermatologyHeader } from './DermatologyHeader';
import { DermReceiptModal } from './DermPrintModal';
import { DermAnalyticsPanel, DermProviderPayoutsPanel } from './DermAnalyticsAndPayoutsPanel';
import { DermHairTransplantPanel } from './DermHairTransplantPanel';
import { DermQuoteModal } from './DermQuoteModal';
import { buildWhatsAppFollowUpReminder } from './dermConsentClauses';
import { FITZPATRICK_SCALE } from './dermPresets';
import { buildWhatsAppUrl } from './dermScoring';
import {
  FlatDermCatalogIcon,
  FlatDermDeskIcon,
  FlatDermEmrIcon,
  FlatDermLaserIcon,
  FlatDermPhotoIcon,
} from '@/components/ui/SectionFlatIcons';
import type { DermVisit } from './types';

function localIsoToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function localIsoOffset(daysOffset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + daysOffset);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const STATUS_TONE: Record<string, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  CHECKED_IN: 'warning',
  IN_CONSULTATION: 'info',
  PROCEDURE_IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

export function DermatologyQueuePage() {
  const t = useT();
  usePageTitle(t('Dermatology & Aesthetics'));
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE);
  const canBill = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_BILLING);

  const [visitDate, setVisitDate] = useState(localIsoToday());
  const [statusFilter, setStatusFilter] = useState('');
  const [deskMode, setDeskMode] = useState<'queue' | 'followups' | 'transplant' | 'analytics' | 'payouts'>('queue');
  const [search, setSearch] = useState('');
  const [quoteOpen, setQuoteOpen] = useState(false);

  // Register visit modal state
  const [registerOpen, setRegisterOpen] = useState(false);
  const [patientMode, setPatientMode] = useState<'REGISTERED' | 'WALKIN'>('REGISTERED');
  const [selectedPatient, setSelectedPatient] = useState<{ id: number; fullName: string; mrn: string; phone?: string | null } | null>(null);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [doctorId, setDoctorId] = useState<string>('');
  const [visitType, setVisitType] = useState('CONSULTATION');
  const [fitzpatrickType, setFitzpatrickType] = useState('TYPE_IV');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [consultationFee, setConsultationFee] = useState('800');
  const [collectNow, setCollectNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);

  // Support `/app/dermatology?patientId=123` deep link from Appointments & Patient 360°
  useEffect(() => {
    const rawId = searchParams.get('patientId');
    if (!rawId) return;
    const pid = Number(rawId);
    if (!Number.isFinite(pid) || pid <= 0) return;
    patientsApi
      .get(pid)
      .then((p) => {
        setPatientMode('REGISTERED');
        setSelectedPatient({ id: p.id, fullName: p.fullName, mrn: p.mrn, phone: p.phone });
        setRegisterOpen(true);
      })
      .finally(() => setSearchParams({}, { replace: true }));
  }, [searchParams, setSearchParams]);

  // Fee collection modal state
  const [feeVisit, setFeeVisit] = useState<DermVisit | null>(null);
  const [receiptVisit, setReceiptVisit] = useState<DermVisit | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payBusy, setPayBusy] = useState(false);
  const [issuingVisitId, setIssuingVisitId] = useState<number | null>(null);

  const handleIssueInvoice = async (v: DermVisit) => {
    setIssuingVisitId(v.id);
    try {
      const updated = await dermatologyApi.visits.issueInvoice(v.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      refetchVisits();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
    } finally {
      setIssuingVisitId(null);
    }
  };

  const { data: stats, refetch: refetchStats } = useQuery(
    () => dermatologyApi.stats(visitDate || undefined),
    [visitDate],
  );

  const { data: visitsPage, loading, error, refetch: refetchVisits } = useQuery(
    () =>
      dermatologyApi.visits.list({
        visitDate: visitDate || undefined,
        status: statusFilter || undefined,
        search: search || undefined,
        size: 50,
      }),
    [visitDate, statusFilter, search],
  );

  const { data: doctors } = useQuery(
    () => (registerOpen ? doctorsApi.list({ activeOnly: true, size: 100 }) : Promise.resolve(null)),
    [registerOpen],
  );

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    const useRegistered = patientMode === 'REGISTERED' && selectedPatient != null;
    if (!useRegistered && !walkInName.trim()) {
      toast.error(t('Select a registered patient or enter a patient name'));
      return;
    }
    if (!doctorId) {
      toast.error(t('Select a consulting dermatologist'));
      return;
    }
    setSubmitting(true);
    try {
      const created = await dermatologyApi.visits.create({
        patientId: useRegistered ? selectedPatient.id : null,
        patientName: !useRegistered ? walkInName.trim() : undefined,
        patientPhone: !useRegistered && walkInPhone.trim() ? walkInPhone.trim() : undefined,
        doctorId: Number(doctorId),
        visitType,
        fitzpatrickType: fitzpatrickType || undefined,
        chiefComplaint: chiefComplaint || undefined,
        consultationFee: Number(consultationFee) || 0,
        collectPaymentNow: collectNow,
        paymentMethod,
      });
      toast.success(t('Dermatology visit registered ({number})', { number: created.visitNumber }));
      setRegisterOpen(false);
      setSelectedPatient(null);
      setWalkInName('');
      setWalkInPhone('');
      setChiefComplaint('');
      refetchVisits();
      refetchStats();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not create dermatology visit'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollectFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeVisit) return;
    setPayBusy(true);
    try {
      await dermatologyApi.visits.collectFee(feeVisit.id, {
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
      });
      toast.success(t('Payment recorded'));
      setFeeVisit(null);
      refetchVisits();
      refetchStats();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to collect fee'));
    } finally {
      setPayBusy(false);
    }
  };

  const { data: recentFollowUpPage } = useQuery(
    () => dermatologyApi.visits.list({ size: 80 }),
    [],
  );

  const dueFollowUps = useMemo(() => {
    const today = localIsoToday();
    const horizon = localIsoOffset(14);
    const list = recentFollowUpPage?.content ?? [];
    return list
      .filter((v) => v.followUpDate && v.status !== 'CANCELLED' && v.followUpDate <= horizon)
      .sort((a, b) => (a.followUpDate || '').localeCompare(b.followUpDate || ''))
      .map((v) => ({
        visit: v,
        isOverdue: (v.followUpDate || '') < today,
        isToday: v.followUpDate === today,
      }));
  }, [recentFollowUpPage?.content]);

  const [startingVisitId, setStartingVisitId] = useState<number | null>(null);
  const [qrBusyId, setQrBusyId] = useState<number | null>(null);

  const handlePrintQrCard = async (v: DermVisit) => {
    if (!v.patientId) {
      toast.error(t('Register patient profile first to generate a QR Care Card'));
      return;
    }
    setQrBusyId(v.id);
    try {
      const link = await patientsApi.portalLink(v.patientId);
      const fitz = FITZPATRICK_SCALE.find((f) => f.value === v.fitzpatrickType);
      await printSpecialtyQrCareCard({
        specialty: 'DERMATOLOGY',
        clinicName: user?.homeBranchName || 'Dermatology & Aesthetics Clinic',
        patientName: v.patientName,
        patientMrn: v.patientMrn,
        patientAgeGender: v.patientAgeGender,
        doctorName: v.doctorName,
        visitNumber: v.visitNumber,
        visitDate: v.visitDate,
        diagnosis: v.diagnosis,
        chiefComplaint: v.chiefComplaint,
        fitzpatrickLabel: fitz?.shortLabel || v.fitzpatrickType || undefined,
        followUpDate: v.followUpDate,
        portalUrl: link.url,
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not generate QR Care Card'));
    } finally {
      setQrBusyId(null);
    }
  };

  const handleStartConsult = async (v: DermVisit) => {
    if (v.status === 'CHECKED_IN') {
      setStartingVisitId(v.id);
      try {
        await dermatologyApi.visits.updateStatus(v.id, 'IN_CONSULTATION');
      } catch {
        // Non-blocking: still open EMR even if status transition fails
      } finally {
        setStartingVisitId(null);
      }
    }
    navigate(`/app/dermatology/visit/${v.id}`);
  };

  const openFollowUpBooking = (v: DermVisit) => {
    if (v.patientId) {
      setPatientMode('REGISTERED');
      setSelectedPatient({ id: v.patientId, fullName: v.patientName, mrn: v.patientMrn || '', phone: v.patientPhone });
    } else {
      setPatientMode('WALKIN');
      setWalkInName(v.patientName);
      setWalkInPhone(v.patientPhone || '');
    }
    if (v.doctorId) setDoctorId(String(v.doctorId));
    if (v.fitzpatrickType) setFitzpatrickType(v.fitzpatrickType);
    setVisitType('FOLLOW_UP');
    setChiefComplaint(v.diagnosis ? `Follow-up: ${v.diagnosis}` : 'Scheduled dermatology follow-up');
    setRegisterOpen(true);
  };

  return (
    <>
      <DermatologyHeader
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setQuoteOpen(true)}>
              <FileText className="h-4 w-4" aria-hidden />
              {t('Cosmetic Quote')}
            </Button>
            {canWrite && (
              <Button onClick={() => setRegisterOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Register Skin / Hair Visit')}
              </Button>
            )}
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Visits Today')}</div>
            <div className="mt-1 text-2xl font-bold text-foreground">{stats?.totalVisitsToday ?? 0}</div>
          </div>
          <div className="rounded-lg bg-rose-500/10 p-2.5">
            <FlatDermDeskIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Active Procedures')}</div>
            <div className="mt-1 text-2xl font-bold text-foreground">{stats?.activeProcedures ?? 0}</div>
          </div>
          <div className="rounded-lg bg-rose-500/10 p-2.5">
            <FlatDermLaserIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Completed Today')}</div>
            <div className="mt-1 text-2xl font-bold text-emerald-600">{stats?.completedSessionsToday ?? 0}</div>
          </div>
          <div className="rounded-lg bg-emerald-500/10 p-2.5">
            <FlatDermEmrIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Clinical Photos')}</div>
            <div className="mt-1 text-2xl font-bold text-foreground">{stats?.totalPhotos ?? 0}</div>
          </div>
          <div className="rounded-lg bg-sky-500/10 p-2.5">
            <FlatDermPhotoIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Revenue Today')}</div>
            <div className="mt-1 text-xl font-bold text-foreground">{formatMoney(stats?.collectedRevenueToday ?? 0)}</div>
            {(stats?.pendingDuesToday ?? 0) > 0 && (
              <div className="text-[11px] text-rose-600">{t('Due')}: {formatMoney(stats?.pendingDuesToday ?? 0)}</div>
            )}
          </div>
          <div className="rounded-lg bg-amber-500/10 p-2.5">
            <FlatDermCatalogIcon className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-lg border border-border bg-surface-muted/50 p-0.5">
              <button
                type="button"
                onClick={() => setDeskMode('queue')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  deskMode === 'queue' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                {t('Visit Queue')}
              </button>
              <button
                type="button"
                onClick={() => setDeskMode('followups')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  deskMode === 'followups' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                {t('Follow-Ups')} ({dueFollowUps.length})
              </button>
              <button
                type="button"
                onClick={() => setDeskMode('transplant')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  deskMode === 'transplant' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                <Scissors className="h-3.5 w-3.5" aria-hidden />
                {t('Hair Transplant')}
              </button>
              <button
                type="button"
                onClick={() => setDeskMode('analytics')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  deskMode === 'analytics' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden />
                {t('Analytics')}
              </button>
              <button
                type="button"
                onClick={() => setDeskMode('payouts')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  deskMode === 'payouts' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                <Coins className="h-3.5 w-3.5" aria-hidden />
                {t('Payouts')}
              </button>
            </div>
            {deskMode === 'queue' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { value: '', label: t('All') },
                  { value: 'CHECKED_IN', label: t('Checked In') },
                  { value: 'IN_CONSULTATION', label: t('In Consultation') },
                  { value: 'PROCEDURE_IN_PROGRESS', label: t('Procedure') },
                  { value: 'COMPLETED', label: t('Completed') },
                ].map((pill) => (
                  <button
                    key={pill.value || 'all'}
                    type="button"
                    onClick={() => setStatusFilter(pill.value)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === pill.value
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'border border-border bg-surface-muted/50 text-muted hover:text-foreground'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {deskMode === 'queue' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setVisitDate(localIsoToday())}
                  className={`rounded px-2 py-1 ${visitDate === localIsoToday() ? 'bg-surface text-foreground shadow-xs' : 'text-muted hover:text-foreground'}`}
                >
                  {t('Today')}
                </button>
                <button
                  type="button"
                  onClick={() => setVisitDate(localIsoOffset(-1))}
                  className={`rounded px-2 py-1 ${visitDate === localIsoOffset(-1) ? 'bg-surface text-foreground shadow-xs' : 'text-muted hover:text-foreground'}`}
                >
                  {t('Yesterday')}
                </button>
                <button
                  type="button"
                  onClick={() => setVisitDate('')}
                  className={`rounded px-2 py-1 ${visitDate === '' ? 'bg-surface text-foreground shadow-xs' : 'text-muted hover:text-foreground'}`}
                >
                  {t('All')}
                </button>
              </div>
              <Input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-40"
              />
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <Input
                  placeholder={t('Search patient, visit # or diagnosis…')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-60 pl-9"
                />
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Enterprise Panels vs Follow-Ups Due vs Queue Table */}
      {deskMode === 'transplant' ? (
        <DermHairTransplantPanel canWrite={canWrite} />
      ) : deskMode === 'analytics' ? (
        <DermAnalyticsPanel />
      ) : deskMode === 'payouts' ? (
        <DermProviderPayoutsPanel canBill={canBill} />
      ) : deskMode === 'followups' ? (
        <Card>
          {dueFollowUps.length === 0 ? (
            <EmptyState
              title={t('No dermatology follow-ups due in the next 14 days')}
              message={t('Set a Next Follow-up Date inside any Dermatology EMR to track patient recall reminders here.')}
            />
          ) : (
            <div className="divide-y divide-border">
              {dueFollowUps.map(({ visit: fv, isOverdue, isToday }) => (
                <div key={fv.id} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-surface-muted/35">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={isOverdue ? 'danger' : isToday ? 'warning' : 'info'}>
                        {isOverdue ? t('Overdue') : isToday ? t('Due Today') : t('Upcoming')} · {fv.followUpDate}
                      </Badge>
                      <span className="font-mono text-xs text-muted">{fv.visitNumber}</span>
                    </div>
                    <div className="text-sm font-bold text-foreground">
                      {fv.patientName}{' '}
                      <span className="font-mono text-xs font-normal text-muted">
                        {fv.patientMrn || 'WALK-IN'}{fv.patientPhone ? ` · ${fv.patientPhone}` : ''}
                      </span>
                    </div>
                    <div className="text-xs text-muted">
                      {fv.doctorName} · {fv.diagnosis || fv.chiefComplaint || t('Skin / Hair review')} ({t('Last visit')} {fv.visitDate})
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const msg = buildWhatsAppFollowUpReminder(fv);
                        window.open(buildWhatsAppUrl(fv.patientPhone, msg), '_blank', 'noopener,noreferrer');
                      }}
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                      {t('WhatsApp Reminder')}
                    </Button>
                    {canWrite && (
                      <Button size="sm" onClick={() => openFollowUpBooking(fv)}>
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                        {t('Check-In Follow-Up')}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => navigate(`/app/dermatology/visit/${fv.id}`)}>
                      {t('Prior EMR')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
      <Card>
        {loading && !visitsPage ? (
          <LoadingState label={t('Loading dermatology queue…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetchVisits} />
        ) : !visitsPage || visitsPage.content.length === 0 ? (
          <EmptyState
            title={t('No dermatology visits found')}
            message={t('Register a consultation, laser session check-in, or clear filters to see previous visits.')}
          />
        ) : (
          <>
            {/* Mobile / Tablet Responsive Cards (< lg) */}
            <div className="divide-y divide-border lg:hidden">
              {visitsPage.content.map((v) => {
                const balance = Math.max(0, v.consultationFee - v.paidAmount);
                const fitz = FITZPATRICK_SCALE.find((f) => f.value === v.fitzpatrickType);
                return (
                  <div key={v.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-primary">{v.visitNumber}</span>
                          <Badge tone={STATUS_TONE[v.status] ?? 'neutral'}>{v.status.replace(/_/g, ' ')}</Badge>
                        </div>
                        <div className="mt-1 truncate text-sm font-bold text-foreground">{v.patientName}</div>
                        <div className="text-xs text-muted">
                          {v.patientMrn || 'WALK-IN'}
                          {v.patientAgeGender ? ` · ${v.patientAgeGender}` : ''} · {v.doctorName}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-xs font-bold text-foreground">{formatMoney(v.consultationFee)}</div>
                        <Badge tone={v.paymentStatus === 'PAID' ? 'success' : v.paymentStatus === 'PARTIAL' ? 'warning' : 'danger'}>
                          {v.paymentStatus}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {fitz && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted/60 px-2 py-0.5 text-[11px] font-semibold">
                          <span className="h-2.5 w-2.5 rounded-full border border-black/15" style={{ backgroundColor: fitz.swatch }} />
                          Fitz {fitz.shortLabel}
                        </span>
                      )}
                      <span className="truncate text-muted">{v.diagnosis || v.chiefComplaint || v.visitType.replace('_', ' ')}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      {canBill && !v.invoiceId && v.patientId && v.consultationFee > 0 && v.status !== 'CANCELLED' && (
                        <Button variant="secondary" size="sm" loading={issuingVisitId === v.id} onClick={() => handleIssueInvoice(v)}>
                          <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                          {t('IRD Bill')}
                        </Button>
                      )}
                      {canBill && balance > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setFeeVisit(v);
                            setPayAmount(String(balance));
                          }}
                        >
                          <Wallet className="h-3.5 w-3.5" aria-hidden />
                          {t('Collect')}
                        </Button>
                      )}
                      {v.patientId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={qrBusyId === v.id}
                          onClick={() => handlePrintQrCard(v)}
                          title={t('Print QR Skincare Card')}
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => setReceiptVisit(v)} title={t('Print Receipt')}>
                        <Printer className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                      <Button size="sm" loading={startingVisitId === v.id} onClick={() => handleStartConsult(v)}>
                        {v.status === 'CHECKED_IN' ? t('Start Consult') : t('Open EMR')}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Zero-Scroll Fixed-Width Desktop Table (lg+) */}
            <div className="hidden lg:block">
            <table className="w-full table-fixed text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <th className="w-[23%] px-3.5 py-2.5">{t('Patient & Visit')}</th>
                  <th className="w-[33%] px-3 py-2.5">{t('Doctor, Skin & Clinical')}</th>
                  <th className="w-[22%] px-3 py-2.5">{t('Fee & Status')}</th>
                  <th className="w-[22%] px-3.5 py-2.5 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visitsPage.content.map((v) => {
                  const balance = Math.max(0, v.consultationFee - v.paidAmount);
                  const fitz = FITZPATRICK_SCALE.find((f) => f.value === v.fitzpatrickType);
                  return (
                    <tr key={v.id} className="hover:bg-surface-muted/40">
                      <td className="px-3.5 py-3 align-top">
                        <div className="font-semibold text-foreground truncate" title={v.patientName}>{v.patientName}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                          <span className="font-mono font-semibold text-primary">{v.visitNumber}</span>
                          <span className="font-mono">{v.patientMrn || 'WALK-IN'}</span>
                        </div>
                        <div className="text-[10px] text-muted">{v.visitDate}{v.patientAgeGender ? ` · ${v.patientAgeGender}` : ''}</div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-foreground truncate">{v.doctorName}</span>
                          {fitz ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-muted/60 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                              <span className="h-2 w-2 rounded-full border border-black/15" style={{ backgroundColor: fitz.swatch }} />
                              Fitz {fitz.shortLabel}
                            </span>
                          ) : v.fitzpatrickType ? (
                            <Badge tone="neutral">{v.fitzpatrickType.replace('_', ' ')}</Badge>
                          ) : null}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-muted" title={v.diagnosis || v.chiefComplaint || ''}>
                          {v.diagnosis || v.chiefComplaint || v.visitType.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                            {formatMoney(v.consultationFee)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                v.paymentStatus === 'PAID'
                                  ? 'bg-emerald-500'
                                  : v.paymentStatus === 'PARTIAL'
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                              }`}
                            />
                            {v.paymentStatus === 'PAID' ? t('Paid') : v.paymentStatus === 'PARTIAL' ? t('Partial') : t('Unpaid')}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-surface-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                v.status === 'COMPLETED'
                                  ? 'bg-emerald-500'
                                  : v.status === 'IN_CONSULTATION'
                                    ? 'bg-sky-500'
                                    : v.status === 'CANCELLED'
                                      ? 'bg-rose-500'
                                      : 'bg-amber-500'
                              }`}
                            />
                            {v.status.replace(/_/g, ' ')}
                          </span>
                          {v.invoiceId && (
                            <Link
                              to={`/app/invoices/${v.invoiceId}`}
                              title={v.invoiceNumber || ''}
                              className="inline-flex max-w-full items-center gap-0.5 truncate rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 hover:underline dark:bg-indigo-950/40 dark:text-indigo-300"
                            >
                              <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden />
                              <span className="truncate">{v.invoiceNumber}</span>
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 align-top text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {canBill && !v.invoiceId && v.patientId && v.consultationFee > 0 && v.status !== 'CANCELLED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              loading={issuingVisitId === v.id}
                              onClick={() => handleIssueInvoice(v)}
                              title={t('Issue formal IRD / CBMS Tax Invoice')}
                            >
                              <FileCheck2 className="h-3 w-3" aria-hidden />
                              {t('IRD')}
                            </Button>
                          )}
                          {canBill && balance > 0 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => {
                                setFeeVisit(v);
                                setPayAmount(String(balance));
                              }}
                            >
                              <Wallet className="h-3 w-3" aria-hidden />
                              {t('Pay')}
                            </Button>
                          )}
                          {v.patientId && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0"
                              loading={qrBusyId === v.id}
                              onClick={() => handlePrintQrCard(v)}
                              title={t('Print QR Skincare Card')}
                            >
                              <QrCode className="h-3.5 w-3.5" aria-hidden />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => setReceiptVisit(v)}
                            title={t('Print Receipt')}
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button size="sm" className="h-7 px-2.5 text-[11px]" loading={startingVisitId === v.id} onClick={() => handleStartConsult(v)}>
                            {v.status === 'CHECKED_IN' ? t('Start') : t('EMR')}
                            <ArrowRight className="h-3 w-3" aria-hidden />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Card>
      )}

      {/* Register Visit Modal */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title={t('Register Dermatology Visit')}
        description={t('Select patient, assign dermatologist & skin phototype, and record fee.')}
        icon={<Sparkles className="h-4 w-4 text-primary" aria-hidden />}
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted">{t('Consultation Fee')}</span>
              <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-primary">
                {formatMoney(Number(consultationFee) || 0)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => setRegisterOpen(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" form="derm-register-form" loading={submitting}>
                {t('Register Visit')}
              </Button>
            </div>
          </div>
        }
      >
        <form id="derm-register-form" onSubmit={handleCreateVisit} className="space-y-4">
          <div className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                {t('1. Patient Selection')}
              </span>
              <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setPatientMode('REGISTERED')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    patientMode === 'REGISTERED' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t('Registered (MRN)')}
                </button>
                <button
                  type="button"
                  onClick={() => setPatientMode('WALKIN')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    patientMode === 'WALKIN' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t('Quick Walk-In')}
                </button>
              </div>
            </div>

            {patientMode === 'REGISTERED' ? (
              selectedPatient ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-surface px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {selectedPatient.fullName}{' '}
                      <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                        {selectedPatient.mrn}
                      </span>
                    </p>
                    {selectedPatient.phone && <p className="text-xs text-muted">{selectedPatient.phone}</p>}
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>
                    {t('Change')}
                  </Button>
                </div>
              ) : (
                <PatientPicker
                  autoFocus
                  onSelect={(p: PatientListItem) =>
                    setSelectedPatient({ id: p.id, fullName: p.fullName, mrn: p.mrn, phone: p.phone })
                  }
                />
              )
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={t('Walk-in Patient Name')}
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="Full name"
                />
                <Input
                  label={t('Phone Number')}
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Consulting Dermatologist')}
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              options={[
                { value: '', label: t('Choose doctor…') },
                ...(doctors?.content ?? []).map((d) => ({
                  value: String(d.id),
                  label: `${d.fullName}${d.specialization ? ` (${d.specialization})` : ''}`,
                })),
              ]}
              required
            />
            <Select
              label={t('Visit Type')}
              value={visitType}
              onChange={(e) => setVisitType(e.target.value)}
              options={[
                { value: 'CONSULTATION', label: t('New Skin / Hair Consultation') },
                { value: 'FOLLOW_UP', label: t('Follow-up Review') },
                { value: 'LASER_SESSION', label: t('Laser Therapy Session') },
                { value: 'AESTHETIC_PROCEDURE', label: t('Aesthetic Procedure') },
              ]}
            />
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">{t('Fitzpatrick Skin Phototype')}</label>
              <div className="grid grid-cols-6 gap-1.5">
                {FITZPATRICK_SCALE.map((f) => {
                  const selected = fitzpatrickType === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setFitzpatrickType(f.value)}
                      title={`${f.label} — ${f.description}`}
                      className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-xs font-bold transition-all ${
                        selected
                          ? 'border-rose-600 bg-rose-500/10 text-foreground ring-1 ring-rose-500/30'
                          : 'border-border bg-surface text-muted hover:border-rose-300'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border"
                        style={{ backgroundColor: f.swatch, borderColor: f.ring }}
                      />
                      <span>{f.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <Input
              label={t('Consultation Fee (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={consultationFee}
              onChange={(e) => setConsultationFee(e.target.value)}
            />
          </div>

          <Input
            label={t('Chief Skin / Hair Complaint')}
            value={chiefComplaint}
            onChange={(e) => setChiefComplaint(e.target.value)}
            placeholder="Melasma, cystic acne scars, androgenetic alopecia, unwanted facial hair..."
          />

          <div className="space-y-2.5 rounded-xl border border-border/80 bg-surface-muted/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                {t('Payment & Receipt')}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={collectNow}
                onClick={() => setCollectNow((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground"
              >
                <span className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${collectNow ? 'bg-primary' : 'bg-surface-muted border border-border'}`}>
                  <span className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${collectNow ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                </span>
                {t('Collect consultation fee now')}
              </button>
            </div>
            {collectNow && (
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { value: 'CASH', label: 'Cash', icon: Banknote },
                  { value: 'QR_ESEWA', label: 'FonePay / QR', icon: QrCode },
                  { value: 'CARD', label: 'Card', icon: CreditCard },
                ].map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.value;
                  return (
                    <button
                      key={pm.value}
                      type="button"
                      onClick={() => setPaymentMethod(pm.value)}
                      aria-pressed={active}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                        active
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/20'
                          : 'border-border bg-surface text-muted-foreground hover:border-primary/30 hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {t(pm.label)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Collect Fee Modal */}
      <Modal open={!!feeVisit} onClose={() => setFeeVisit(null)} title={t('Collect Consultation Fee')}>
        <form onSubmit={handleCollectFee} className="space-y-4">
          {feeVisit && (
            <div className="rounded-lg bg-surface-muted p-3 text-xs">
              <div className="font-semibold text-foreground">{feeVisit.patientName}</div>
              <div className="text-muted">
                {feeVisit.visitNumber} · {t('Total Fee')}: {formatMoney(feeVisit.consultationFee)} · {t('Paid')}: {formatMoney(feeVisit.paidAmount)}
              </div>
            </div>
          )}
          <Input
            label={t('Amount to Collect (NPR)')}
            type="number"
            min="1"
            step="0.01"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            required
          />
          <Select
            label={t('Payment Method')}
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            options={tOpts([
              { value: 'CASH', label: 'CASH' },
              { value: 'QR_ESEWA', label: 'Fonepay / eSewa QR' },
              { value: 'CARD', label: 'Card' },
            ])}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setFeeVisit(null)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={payBusy}>
              {t('Confirm Payment')}
            </Button>
          </div>
        </form>
      </Modal>

      {receiptVisit && (
        <DermReceiptModal
          open={true}
          onClose={() => setReceiptVisit(null)}
          refNumber={receiptVisit.visitNumber}
          date={receiptVisit.visitDate}
          patientName={receiptVisit.patientName}
          patientMrn={receiptVisit.patientMrn}
          providerName={receiptVisit.doctorName}
          itemTitle={`${t('Dermatology')} · ${receiptVisit.visitType.replace(/_/g, ' ')}`}
          itemSubtitle={receiptVisit.chiefComplaint}
          feeAmount={receiptVisit.consultationFee}
          paidAmount={receiptVisit.paidAmount}
          paymentStatus={receiptVisit.paymentStatus}
          paymentMethod={receiptVisit.paymentMethod}
        />
      )}

      <DermQuoteModal open={quoteOpen} onClose={() => setQuoteOpen(false)} />
    </>
  );
}
