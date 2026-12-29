import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileText,
  MessageCircle,
  PenTool,
  Plus,
  Printer,
  QrCode,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { inventoryApi } from '@/features/inventory/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState, EmptyState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dermatologyApi } from './api';
import { DermatologyHeader } from './DermatologyHeader';
import { DermAftercarePrintModal, DermConsentPrintModal, DermReceiptModal } from './DermPrintModal';
import { InjectionMapEditor, parseInjectionMap } from './InjectionMapEditor';
import {
  LASER_PARAMETER_PRESETS,
  checkLaserFluenceSafety,
  computePackageSavings,
  groupActivePackages,
  type LaserParameterPreset,
} from './dermPresets';
import { buildWhatsAppPostLaserMessage, buildWhatsAppUrl } from './dermScoring';
import type { DermSession, InjectionPoint } from './types';

const SESSION_TONE: Record<string, 'warning' | 'info' | 'success' | 'danger' | 'neutral'> = {
  SCHEDULED: 'warning',
  CONSENT_SIGNED: 'info',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

export function DermatologyProceduresPage() {
  const t = useT();
  usePageTitle(t('Laser & Aesthetic Procedures'));
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_CLINICAL);
  const canBill = hasPermission(PERMISSIONS.DERMATOLOGY_WRITE) || hasPermission(PERMISSIONS.DERMATOLOGY_BILLING);
  const canReadInventory = hasPermission(PERMISSIONS.INVENTORY_READ);

  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState<'sessions' | 'packages'>('sessions');
  const [search, setSearch] = useState('');

  // Book procedure modal
  const [bookOpen, setBookOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [procedureId, setProcedureId] = useState('');
  const [bodyArea, setBodyArea] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [feeAmount, setFeeAmount] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [usePackagePrice, setUsePackagePrice] = useState(false);
  const [collectNow, setCollectNow] = useState(false);
  const [bookPayMethod, setBookPayMethod] = useState('CASH');
  const [booking, setBooking] = useState(false);
  const [bookingNextId, setBookingNextId] = useState<number | null>(null);

  // Laser parameter / completion modal
  const [editSession, setEditSession] = useState<DermSession | null>(null);
  const [status, setStatus] = useState('COMPLETED');
  const [deviceUsed, setDeviceUsed] = useState('');
  const [wavelengthNm, setWavelengthNm] = useState('');
  const [fluenceJCm2, setFluenceJCm2] = useState('');
  const [pulseWidthMs, setPulseWidthMs] = useState('');
  const [spotSizeMm, setSpotSizeMm] = useState('');
  const [passesCount, setPassesCount] = useState('');
  const [coolingMethod, setCoolingMethod] = useState('');
  const [consentSigned, setConsentSigned] = useState(true);
  const [patchTestDone, setPatchTestDone] = useState(true);
  const [postCareNotes, setPostCareNotes] = useState('');
  const [adverseReaction, setAdverseReaction] = useState('');
  const [consumableItemId, setConsumableItemId] = useState('');
  const [consumableQty, setConsumableQty] = useState('');
  const [injectionPoints, setInjectionPoints] = useState<InjectionPoint[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [safetyChecks, setSafetyChecks] = useState({
    noIsotretinoin: false,
    notPregnant: false,
    eyeShields: false,
    noInfection: false,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const { data: inventoryPage } = useQuery(
    () => (editSession && canReadInventory ? inventoryApi.list({ activeOnly: true, size: 100 }).catch(() => null) : Promise.resolve(null)),
    [editSession?.id, canReadInventory],
  );

  // Collect payment modal
  const [paySession, setPaySession] = useState<DermSession | null>(null);
  const [receiptSession, setReceiptSession] = useState<DermSession | null>(null);
  const [consentSession, setConsentSession] = useState<DermSession | null>(null);
  const [aftercareSession, setAftercareSession] = useState<DermSession | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payBusy, setPayBusy] = useState(false);
  const [issuingSessionId, setIssuingSessionId] = useState<number | null>(null);

  const handleIssueInvoice = async (s: DermSession) => {
    setIssuingSessionId(s.id);
    try {
      const updated = await dermatologyApi.sessions.issueInvoice(s.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
    } finally {
      setIssuingSessionId(null);
    }
  };

  const { data: sessionsPage, loading, error, refetch } = useQuery(
    () =>
      dermatologyApi.sessions.list({
        status: statusFilter || undefined,
        search: search || undefined,
        size: 50,
      }),
    [statusFilter, search],
  );

  const { data: catalog } = useQuery(
    () => (bookOpen ? dermatologyApi.catalog.list({ activeOnly: true }) : Promise.resolve(null)),
    [bookOpen],
  );

  const selectedCatalogItem = (catalog ?? []).find((c) => String(c.id) === procedureId);
  const selectedPkgSavings = selectedCatalogItem
    ? computePackageSavings(selectedCatalogItem.unitPrice, selectedCatalogItem.defaultSessions, selectedCatalogItem.packagePrice)
    : null;

  const laserSafetyAlert = useMemo(
    () => checkLaserFluenceSafety(wavelengthNm, fluenceJCm2, deviceUsed),
    [wavelengthNm, fluenceJCm2, deviceUsed],
  );

  const activePackages = useMemo(
    () => groupActivePackages(sessionsPage?.content ?? []),
    [sessionsPage?.content],
  );

  const sessionKpis = useMemo(() => {
    const list = sessionsPage?.content ?? [];
    const pendingConsent = list.filter((s) => s.status !== 'CANCELLED' && !s.consentSigned).length;
    const completed = list.filter((s) => s.status === 'COMPLETED').length;
    const pendingDues = list
      .filter((s) => s.status !== 'CANCELLED')
      .reduce((acc, s) => acc + Math.max(0, Math.max(0, s.feeAmount - s.discountAmount) - s.paidAmount), 0);
    return { pendingConsent, completed, pendingDues };
  }, [sessionsPage?.content]);

  const handleProcedureSelect = (idStr: string) => {
    setProcedureId(idStr);
    const found = (catalog ?? []).find((c) => String(c.id) === idStr);
    if (found) {
      setUsePackagePrice(false);
      setFeeAmount(String(found.unitPrice));
    } else {
      setUsePackagePrice(false);
    }
  };

  const handlePackageToggle = (checked: boolean) => {
    setUsePackagePrice(checked);
    if (!selectedCatalogItem) return;
    if (checked) {
      const pkgFee =
        selectedCatalogItem.packagePrice ??
        selectedCatalogItem.unitPrice * (selectedCatalogItem.defaultSessions || 1);
      setFeeAmount(String(pkgFee));
    } else {
      setFeeAmount(String(selectedCatalogItem.unitPrice));
    }
  };

  const handleBookNextSession = async (s: DermSession) => {
    setBookingNextId(s.id);
    try {
      const created = await dermatologyApi.sessions.bookNextSession(s.id);
      toast.success(
        t('Booked session {idx}/{total} ({num})', {
          idx: created.sessionIndex,
          total: created.totalSessions,
          num: created.sessionNumber,
        }),
      );
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not schedule next package session'));
    } finally {
      setBookingNextId(null);
    }
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient || !procedureId) {
      toast.error(t('Patient and procedure are required'));
      return;
    }
    setBooking(true);
    try {
      await dermatologyApi.sessions.create({
        patientId: selectedPatient.id,
        procedureId: Number(procedureId),
        bodyArea: bodyArea || undefined,
        scheduledDate,
        totalSessions: usePackagePrice ? selectedCatalogItem?.defaultSessions : 1,
        feeAmount: feeAmount ? Number(feeAmount) : undefined,
        discountAmount: Number(discountAmount) || 0,
        usePackagePrice,
        collectPaymentNow: collectNow,
        paymentMethod: bookPayMethod,
      });
      toast.success(t('Procedure session scheduled'));
      setBookOpen(false);
      setSelectedPatient(null);
      setProcedureId('');
      setBodyArea('');
      setDiscountAmount('0');
      setUsePackagePrice(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to book procedure'));
    } finally {
      setBooking(false);
    }
  };

  const openEditModal = (s: DermSession) => {
    setEditSession(s);
    setActivePresetId(null);
    setStatus(s.status === 'SCHEDULED' || s.status === 'CONSENT_SIGNED' ? 'COMPLETED' : s.status);
    setDeviceUsed(s.deviceUsed ?? '');
    setWavelengthNm(s.wavelengthNm ?? '');
    setFluenceJCm2(s.fluenceJCm2 ?? '');
    setPulseWidthMs(s.pulseWidthMs ?? '');
    setSpotSizeMm(s.spotSizeMm ?? '');
    setPassesCount(s.passesCount != null ? String(s.passesCount) : '');
    setCoolingMethod(s.coolingMethod ?? 'Cryogen / Sapphire Contact');
    setConsentSigned(s.consentSigned);
    setPatchTestDone(s.patchTestDone);
    setPostCareNotes(s.postCareNotes ?? 'Apply SPF 50+ every 3 hours; avoid direct sun & harsh actives for 5 days.');
    setAdverseReaction(s.adverseReaction ?? '');
    setConsumableItemId(s.consumableItemId != null ? String(s.consumableItemId) : '');
    setConsumableQty(s.consumableQty != null ? String(s.consumableQty) : '');
    setInjectionPoints(parseInjectionMap(s.injectionMapJson));
    let parsedSafety = {
      noIsotretinoin: s.status === 'COMPLETED',
      notPregnant: s.status === 'COMPLETED',
      eyeShields: s.status === 'COMPLETED',
      noInfection: s.status === 'COMPLETED',
    };
    if (s.safetyChecklistJson) {
      try {
        const saved = JSON.parse(s.safetyChecklistJson);
        parsedSafety = {
          noIsotretinoin: Boolean(saved.noIsotretinoin),
          notPregnant: Boolean(saved.notPregnant),
          eyeShields: Boolean(saved.eyeShields),
          noInfection: Boolean(saved.noInfection),
        };
      } catch {
        // ignore malformed legacy json
      }
    }
    setSafetyChecks(parsedSafety);
  };

  const applyLaserPreset = (preset: LaserParameterPreset) => {
    setActivePresetId(preset.id);
    setDeviceUsed(preset.deviceUsed);
    setWavelengthNm(preset.wavelengthNm);
    setFluenceJCm2(preset.fluenceJCm2);
    setPulseWidthMs(preset.pulseWidthMs);
    setSpotSizeMm(preset.spotSizeMm);
    setPassesCount(preset.passesCount);
    setCoolingMethod(preset.coolingMethod);
    setPostCareNotes(preset.postCareNotes);
    toast.success(t('Applied "{name}" protocol defaults', { name: preset.label }));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSession) return;
    setSavingEdit(true);
    try {
      await dermatologyApi.sessions.update(editSession.id, {
        status,
        deviceUsed: deviceUsed || undefined,
        wavelengthNm: wavelengthNm || undefined,
        fluenceJCm2: fluenceJCm2 || undefined,
        pulseWidthMs: pulseWidthMs || undefined,
        spotSizeMm: spotSizeMm || undefined,
        passesCount: passesCount ? Number(passesCount) : null,
        coolingMethod: coolingMethod || undefined,
        consentSigned,
        patchTestDone,
        postCareNotes: postCareNotes || undefined,
        adverseReaction: adverseReaction || undefined,
        consumableItemId: editSession.consumableDeducted ? undefined : consumableItemId ? Number(consumableItemId) : 0,
        consumableQty: editSession.consumableDeducted ? undefined : consumableQty ? Number(consumableQty) : 0,
        injectionMapJson: injectionPoints.length > 0 ? JSON.stringify(injectionPoints) : '',
        safetyChecklistJson: JSON.stringify(safetyChecks),
      });
      toast.success(t('Laser parameters & session updated'));
      setEditSession(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update session'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySession) return;
    setPayBusy(true);
    try {
      await dermatologyApi.sessions.collectPayment(paySession.id, {
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
      });
      toast.success(t('Session payment recorded'));
      setPaySession(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Payment failed'));
    } finally {
      setPayBusy(false);
    }
  };

  const sharePostCareWhatsApp = (s: DermSession) => {
    const msg = buildWhatsAppPostLaserMessage(s);
    window.open(buildWhatsAppUrl(null, msg), '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <DermatologyHeader
        title={t('Laser & Aesthetic Procedures')}
        description={t('Track multi-session laser packages, Fitzpatrick-safe device presets, digital consent & billing')}
        actions={
          canWrite && (
            <Button onClick={() => setBookOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('Book Laser / Procedure Session')}
            </Button>
          )
        }
      />

      {/* Laser & Package Operational KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Active Packages')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground">{activePackages.length}</span>
            <span className="text-[11px] text-rose-600 dark:text-rose-400">
              {activePackages.filter((p) => p.canBookNext).length} {t('with sessions left')}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Awaiting Consent')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold ${sessionKpis.pendingConsent > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {sessionKpis.pendingConsent}
            </span>
            <span className="text-[11px] text-muted">{t('digital signature')}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Completed Sessions')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-600">{sessionKpis.completed}</span>
            <span className="text-[11px] text-muted">{t('in current list')}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Pending Procedure Dues')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`font-mono text-lg font-bold ${sessionKpis.pendingDues > 0 ? 'text-rose-600' : 'text-foreground'}`}>
              {formatMoney(sessionKpis.pendingDues)}
            </span>
          </div>
        </div>
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-surface-muted/50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('sessions')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'sessions' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                {t('All Sessions')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('packages')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'packages' ? 'bg-rose-600 text-white shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                {t('Active Packages')} ({activePackages.length})
              </button>
            </div>
            {viewMode === 'sessions' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { value: '', label: t('All') },
                  { value: 'SCHEDULED', label: t('Scheduled') },
                  { value: 'IN_PROGRESS', label: t('In Progress') },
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
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <Input
              placeholder={t('Search patient, procedure, or body area…')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9"
            />
          </div>
        </div>
      </Card>

      {viewMode === 'packages' ? (
        activePackages.length === 0 ? (
          <Card>
            <EmptyState
              title={t('No active multi-session laser packages')}
              message={t('Book a procedure with the Full Multi-Session Package toggle checked to track package progress here.')}
            />
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activePackages.map((pkg) => {
              const pct = Math.min(100, Math.round((pkg.completedSessions / Math.max(1, pkg.totalSessions)) * 100));
              const finished = pkg.completedSessions >= pkg.totalSessions;
              return (
                <Card key={pkg.packageCode} className="flex flex-col justify-between p-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block rounded bg-rose-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          {pkg.packageCode}
                        </span>
                        <h3 className="mt-1 truncate text-sm font-bold text-foreground">{pkg.patientName}</h3>
                        <p className="text-xs text-muted">
                          {pkg.patientMrn || '—'} · {pkg.procedureName}
                          {pkg.bodyArea ? ` (${pkg.bodyArea})` : ''}
                        </p>
                      </div>
                      <Badge tone={finished ? 'success' : 'info'}>
                        {finished ? t('Completed') : `${pkg.completedSessions}/${pkg.totalSessions}`}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted">
                          {t('{done} done · {booked} booked of {total}', {
                            done: pkg.completedSessions,
                            booked: pkg.bookedSessions,
                            total: pkg.totalSessions,
                          })}
                        </span>
                        <span className="font-mono font-semibold text-foreground">{pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full rounded-full transition-all ${finished ? 'bg-emerald-600' : 'bg-rose-600'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-surface-muted/45 px-3 py-2 text-xs">
                      <div>
                        <span className="text-muted">{t('Paid')}: </span>
                        <span className="font-mono font-semibold text-foreground">{formatMoney(pkg.totalPaid)}</span>
                      </div>
                      <div>
                        <span className="text-muted">{t('Due')}: </span>
                        <span className={`font-mono font-bold ${pkg.totalDue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {formatMoney(pkg.totalDue)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-[11px] text-muted">
                      {t('Latest')}: {pkg.latestSession.scheduledDate}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {canWrite && pkg.canBookNext && (
                        <Button
                          size="sm"
                          loading={bookingNextId === pkg.latestSession.id}
                          onClick={() => handleBookNextSession(pkg.latestSession)}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden />
                          {t('Book #{n}/{total}', {
                            n: pkg.latestSession.sessionIndex + 1,
                            total: pkg.totalSessions,
                          })}
                        </Button>
                      )}
                      {canWrite && (
                        <Button size="sm" variant="secondary" onClick={() => openEditModal(pkg.latestSession)}>
                          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                          {t('Log')}
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
      <Card>
        {loading && !sessionsPage ? (
          <LoadingState label={t('Loading procedure sessions…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !sessionsPage || sessionsPage.content.length === 0 ? (
          <EmptyState
            title={t('No laser or aesthetic sessions recorded')}
            message={t('Schedule a diode hair removal, Nd:YAG toning, CO2 fractional, PRP, or peel session.')}
          />
        ) : (
          <>
            {/* Mobile / Tablet Laser-Room Cards */}
            <div className="divide-y divide-border lg:hidden">
              {sessionsPage.content.map((s) => {
                const net = Math.max(0, s.feeAmount - s.discountAmount);
                const due = Math.max(0, net - s.paidAmount);
                const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                return (
                  <div key={s.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-primary">{s.sessionNumber}</span>
                          <Badge tone={SESSION_TONE[s.status] ?? 'neutral'}>{s.status.replace('_', ' ')}</Badge>
                          {s.packageCode && (
                            <span className="rounded bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                              {s.packageCode}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 truncate text-sm font-bold text-foreground">{s.patientName}</div>
                        <div className="text-xs text-muted">
                          {s.procedureName} {s.bodyArea ? `· ${s.bodyArea}` : ''} · {s.scheduledDate}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-xs font-bold text-foreground">{formatMoney(net)}</div>
                        <Badge tone={s.paymentStatus === 'PAID' ? 'success' : s.paymentStatus === 'PARTIAL' ? 'warning' : 'danger'}>
                          {s.paymentStatus}
                        </Badge>
                      </div>
                    </div>

                    {s.totalSessions > 1 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-foreground">
                            {t('Package Progress')}: #{s.sessionIndex} / {s.totalSessions}
                          </span>
                          <span className="font-mono text-muted">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div className="h-full rounded-full bg-rose-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setConsentSession(s)}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          s.consentSigned
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300'
                        }`}
                      >
                        <PenTool className="h-3 w-3" aria-hidden />
                        {s.consentSignedAt ? t('Digital Consent ✓') : s.consentSigned ? t('Consent ✓') : t('Sign Consent')}
                      </button>
                      <span className={s.patchTestDone ? 'text-emerald-600' : 'text-muted'}>
                        {s.patchTestDone ? '✓ Patch Test' : '○ Patch Test'}
                      </span>
                      {(s.deviceUsed || s.fluenceJCm2) && (
                        <span className="truncate text-muted">
                          · {[s.deviceUsed, s.wavelengthNm, s.fluenceJCm2 && `${s.fluenceJCm2} J/cm²`].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      {canBill && due > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setPaySession(s);
                            setPayAmount(String(due));
                          }}
                        >
                          <Wallet className="h-3.5 w-3.5" aria-hidden />
                          {t('Pay')}
                        </Button>
                      )}
                      {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={bookingNextId === s.id}
                          onClick={() => handleBookNextSession(s)}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden />
                          {t('Book #{n}/{total}', { n: s.sessionIndex + 1, total: s.totalSessions })}
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => setAftercareSession(s)} title={t('Print Post-Procedure Aftercare Sheet')}>
                        <FileText className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => sharePostCareWhatsApp(s)} title={t('Share Post-Care via WhatsApp')}>
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setReceiptSession(s)} title={t('Print Receipt')}>
                        <Printer className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                      {canWrite && (
                        <Button size="sm" onClick={() => openEditModal(s)}>
                          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                          {s.status === 'COMPLETED' ? t('View Log') : t('Log & Complete')}
                        </Button>
                      )}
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
                    <th className="w-[22%] px-3.5 py-2.5">{t('Patient & Session')}</th>
                    <th className="w-[30%] px-3 py-2.5">{t('Procedure, Device & Consent')}</th>
                    <th className="w-[21%] px-3 py-2.5">{t('Fee & Status')}</th>
                    <th className="w-[27%] px-3.5 py-2.5 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {sessionsPage.content.map((s) => {
                    const net = Math.max(0, s.feeAmount - s.discountAmount);
                    const due = Math.max(0, net - s.paidAmount);
                    const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                    return (
                      <tr key={s.id} className="hover:bg-surface-muted/40">
                        <td className="px-3.5 py-3 align-top">
                          <div className="font-semibold text-foreground truncate" title={s.patientName}>{s.patientName}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                            <span className="font-mono font-semibold text-primary">{s.sessionNumber}</span>
                            <span className="font-mono">{s.patientMrn || '—'}</span>
                          </div>
                          {s.totalSessions > 1 ? (
                            <div className="mt-1.5 max-w-[140px] space-y-0.5">
                              <div className="flex items-center justify-between text-[10px] font-semibold">
                                <span className="text-rose-600 dark:text-rose-400">#{s.sessionIndex}/{s.totalSessions}</span>
                                <span className="font-mono text-muted">{pct}%</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                                <div className="h-full rounded-full bg-rose-600" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          ) : (
                            <div className="mt-0.5 text-[10px] text-muted">{s.scheduledDate}</div>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="text-xs font-semibold text-foreground truncate" title={s.procedureName}>{s.procedureName}</div>
                          <div className="mt-0.5 truncate text-[11px] text-muted">
                            {s.category}{s.bodyArea ? ` · ${s.bodyArea}` : ''}{s.deviceUsed ? ` · ${s.deviceUsed}` : ''}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConsentSession(s)}
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                s.consentSigned
                                  ? 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300'
                              }`}
                              title={t('Open Informed Consent & Digital Signature Pad')}
                            >
                              <PenTool className="h-3 w-3" aria-hidden />
                              {s.consentSignedAt ? t('Digital ✓') : s.consentSigned ? t('Consent ✓') : t('Sign')}
                            </button>
                            <span className={`text-[10px] ${s.patchTestDone ? 'text-emerald-600 font-semibold' : 'text-muted'}`}>
                              {s.patchTestDone ? '✓ Patch' : '○ Patch'}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold tabular-nums text-foreground">{formatMoney(net)}</span>
                            <Badge tone={s.paymentStatus === 'PAID' ? 'success' : s.paymentStatus === 'PARTIAL' ? 'warning' : 'danger'}>
                              {s.paymentStatus}
                            </Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <Badge tone={SESSION_TONE[s.status] ?? 'neutral'}>{s.status.replace(/_/g, ' ')}</Badge>
                            {s.invoiceId && (
                              <Link
                                to={`/app/invoices/${s.invoiceId}`}
                                title={s.invoiceNumber || ''}
                                className="inline-flex max-w-full items-center gap-0.5 truncate rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 hover:underline dark:bg-indigo-950/40 dark:text-indigo-300"
                              >
                                <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden />
                                <span className="truncate">{s.invoiceNumber}</span>
                              </Link>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {canBill && !s.invoiceId && s.patientId && net > 0 && s.status !== 'CANCELLED' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                loading={issuingSessionId === s.id}
                                onClick={() => handleIssueInvoice(s)}
                                title={t('Issue formal IRD / CBMS Tax Invoice')}
                              >
                                <FileCheck2 className="h-3 w-3" aria-hidden />
                                {t('IRD')}
                              </Button>
                            )}
                            {canBill && due > 0 && (
                              <Button
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => {
                                  setPaySession(s);
                                  setPayAmount(String(due));
                                }}
                              >
                                <Wallet className="h-3 w-3" aria-hidden />
                                {t('Pay')}
                              </Button>
                            )}
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setAftercareSession(s)} title={t('Print Post-Procedure Aftercare Sheet')}>
                              <FileText className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => sharePostCareWhatsApp(s)} title={t('Share Post-Care via WhatsApp')}>
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setReceiptSession(s)} title={t('Print Receipt')}>
                              <Printer className="h-3.5 w-3.5" aria-hidden />
                            </Button>
                            {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2 text-[11px]"
                                loading={bookingNextId === s.id}
                                onClick={() => handleBookNextSession(s)}
                              >
                                <Plus className="h-3 w-3" aria-hidden />
                                #{s.sessionIndex + 1}/{s.totalSessions}
                              </Button>
                            )}
                            {canWrite && (
                              <Button size="sm" variant="secondary" className="h-7 px-2 text-[11px]" onClick={() => openEditModal(s)}>
                                <SlidersHorizontal className="h-3 w-3" aria-hidden />
                                {s.status === 'COMPLETED' ? t('Log') : t('Complete')}
                              </Button>
                            )}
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

      {/* Book Procedure Modal */}
      <Modal open={bookOpen} onClose={() => setBookOpen(false)} title={t('Book Laser / Aesthetic Session')} size="lg">
        <form onSubmit={handleBook} className="space-y-4">
          <div className="space-y-2 rounded-xl border border-border bg-surface-muted/35 p-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('1. Patient')}</span>
            {selectedPatient ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-foreground">
                    {selectedPatient.fullName}{' '}
                    <span className="font-mono text-primary">({selectedPatient.mrn})</span>
                  </div>
                  {selectedPatient.phone && <div className="text-muted">{selectedPatient.phone}</div>}
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>
                  {t('Change')}
                </Button>
              </div>
            ) : (
              <PatientPicker autoFocus onSelect={(p) => setSelectedPatient(p)} />
            )}
          </div>

          <Select
            label={t('Procedure / Laser Protocol')}
            value={procedureId}
            onChange={(e) => handleProcedureSelect(e.target.value)}
            options={[
              { value: '', label: t('Choose procedure from catalog…') },
              ...(catalog ?? []).map((c) => ({
                value: String(c.id),
                label: `${c.name} (${c.category}) — ${formatMoney(c.unitPrice)}`,
              })),
            ]}
            required
          />

          {selectedCatalogItem && (selectedCatalogItem.defaultSessions ?? 1) > 1 && (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-xs">
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={usePackagePrice}
                  onChange={(e) => handlePackageToggle(e.target.checked)}
                  className="h-4 w-4 rounded border-input text-rose-600 focus:ring-rose-500"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                    <span>{t('Book Full {n}-Session Package', { n: selectedCatalogItem.defaultSessions })}</span>
                    {selectedPkgSavings && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {t('Save {pct}% ({amt})', {
                          pct: selectedPkgSavings.savedPercent,
                          amt: formatMoney(selectedPkgSavings.savedAmount),
                        })}
                      </span>
                    )}
                  </div>
                  <div className="text-muted">{t('Assigns shared package code & unlocks prepaid follow-up sessions')}</div>
                </div>
              </div>
              {selectedCatalogItem.packagePrice != null && (
                <span className="shrink-0 font-mono font-bold text-rose-600 dark:text-rose-400">
                  {formatMoney(selectedCatalogItem.packagePrice)}
                </span>
              )}
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('Treatment Body Area')}
              value={bodyArea}
              onChange={(e) => setBodyArea(e.target.value)}
              placeholder="Full Face / Malar Cheeks / Scalp / Underarms"
            />
            <Input
              label={t('Scheduled Date')}
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('Session Fee (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
            />
            <Input
              label={t('Discount (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
            />
          </div>

          <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/35 p-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <input
                type="checkbox"
                checked={collectNow}
                onChange={(e) => setCollectNow(e.target.checked)}
                className="h-4 w-4 rounded border-input text-rose-600 focus:ring-rose-500"
              />
              {t('Collect full session fee now')}
            </label>
            {collectNow && (
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { value: 'CASH', label: 'Cash', icon: Banknote },
                  { value: 'QR_ESEWA', label: 'FonePay / QR', icon: QrCode },
                  { value: 'CARD', label: 'Card', icon: CreditCard },
                ].map((pm) => {
                  const Icon = pm.icon;
                  const active = bookPayMethod === pm.value;
                  return (
                    <button
                      key={pm.value}
                      type="button"
                      onClick={() => setBookPayMethod(pm.value)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                        active
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/20'
                          : 'border-border bg-surface text-muted hover:text-foreground'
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

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setBookOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={booking} disabled={!selectedPatient || !procedureId}>
              {t('Schedule Session')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Laser Parameters & Complete Modal */}
      <Modal
        open={!!editSession}
        onClose={() => setEditSession(null)}
        title={editSession ? `${editSession.sessionNumber} · ${editSession.procedureName}` : ''}
        size="lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {/* 1-Click Safe Laser / Aesthetic Protocol Presets */}
          <div className="space-y-2 rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {t('1-Click Safe Device & Laser Parameter Presets')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LASER_PARAMETER_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyLaserPreset(preset)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                        : 'border-border bg-surface text-foreground hover:border-rose-400'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Session Status')}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[
                { value: 'SCHEDULED', label: t('Scheduled') },
                { value: 'CONSENT_SIGNED', label: t('Consent Signed') },
                { value: 'IN_PROGRESS', label: t('In Progress') },
                { value: 'COMPLETED', label: t('Completed') },
                { value: 'CANCELLED', label: t('Cancelled') },
              ]}
            />
            <Input label={t('Device Used')} value={deviceUsed} onChange={(e) => setDeviceUsed(e.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t('Wavelength (nm)')} value={wavelengthNm} onChange={(e) => setWavelengthNm(e.target.value)} placeholder="808 nm / 1064 nm" />
            <Input label={t('Fluence (J/cm²)')} value={fluenceJCm2} onChange={(e) => setFluenceJCm2(e.target.value)} placeholder="14.5" />
            <Input label={t('Pulse Width (ms)')} value={pulseWidthMs} onChange={(e) => setPulseWidthMs(e.target.value)} placeholder="20" />
          </div>

          {/* Live Fitzpatrick IV-VI Laser Safety Alert */}
          {laserSafetyAlert && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                laserSafetyAlert.level === 'warning'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <div className="font-bold">{t('Laser Safety Check (Fitzpatrick IV–VI)')}</div>
                <p className="mt-0.5 leading-relaxed">{laserSafetyAlert.message}</p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t('Spot Size (mm)')} value={spotSizeMm} onChange={(e) => setSpotSizeMm(e.target.value)} placeholder="8 mm / 12x12" />
            <Input label={t('Passes Count')} type="number" min="1" value={passesCount} onChange={(e) => setPassesCount(e.target.value)} placeholder="2" />
            <Input label={t('Cooling Method')} value={coolingMethod} onChange={(e) => setCoolingMethod(e.target.value)} placeholder="Sapphire chill tip" />
          </div>

          <div className="space-y-2.5 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-foreground">
                {t('Pre-Procedure Clinical Safety Time-Out')}
              </span>
              {(() => {
                const done = Object.values(safetyChecks).filter(Boolean).length;
                return (
                  <Badge tone={done === 4 ? 'success' : 'warning'}>
                    {done}/4 {done === 4 ? t('Verified') : t('Checks')}
                  </Badge>
                );
              })()}
            </div>
            <div className="grid gap-2 text-xs sm:grid-cols-2">
              {(
                [
                  { key: 'noIsotretinoin', label: 'No oral Isotretinoin in last 6 months' },
                  { key: 'notPregnant', label: 'Pregnancy / lactation contraindication screened' },
                  { key: 'eyeShields', label: 'Laser safety goggles / eye shields in place' },
                  { key: 'noInfection', label: 'No active herpes, open wound, or sunburn' },
                ] as const
              ).map((chk) => (
                <label key={chk.key} className="flex cursor-pointer items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    checked={safetyChecks[chk.key]}
                    onChange={(e) => setSafetyChecks((prev) => ({ ...prev, [chk.key]: e.target.checked }))}
                    className="h-3.5 w-3.5 rounded text-emerald-600"
                  />
                  <span>{t(chk.label)}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={consentSigned} onChange={(e) => setConsentSigned(e.target.checked)} className="h-4 w-4 rounded text-rose-600" />
                {t('Informed Procedure Consent Signed')}
              </label>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={patchTestDone} onChange={(e) => setPatchTestDone(e.target.checked)} className="h-4 w-4 rounded text-rose-600" />
                {t('Laser Patch Test Verified')}
              </label>
            </div>
            {editSession && !editSession.consentSignatureData && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const target = editSession;
                  setEditSession(null);
                  setConsentSession(target);
                }}
              >
                <PenTool className="h-3.5 w-3.5" aria-hidden />
                {t('Capture Digital Signature')}
              </Button>
            )}
          </div>

          <Textarea
            label={t('Post-Care & Sun Protection Instructions')}
            value={postCareNotes}
            onChange={(e) => setPostCareNotes(e.target.value)}
            rows={2}
          />
          <Input
            label={t('Immediate Skin Response / Adverse Reaction (if any)')}
            value={adverseReaction}
            onChange={(e) => setAdverseReaction(e.target.value)}
            placeholder="Mild perifollicular erythema (expected endpoint)"
          />

          <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-foreground">
                {t('Consumable Stock Auto-Deduction (FEFO on Complete)')}
              </span>
              {editSession?.consumableDeducted && <Badge tone="success">{t('Deducted via FEFO')}</Badge>}
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Select
                label={t('Consumable / Kit / Vial')}
                value={consumableItemId}
                disabled={!!editSession?.consumableDeducted}
                onChange={(e) => {
                  setConsumableItemId(e.target.value);
                  if (e.target.value && !consumableQty) setConsumableQty('1');
                }}
                options={[
                  { value: '', label: t('None') },
                  ...(inventoryPage?.content ?? []).map((inv) => ({
                    value: String(inv.id),
                    label: `${inv.name} (${inv.quantityOnHand} ${inv.unit})`,
                  })),
                ]}
              />
              <Input
                label={t('Qty Used')}
                type="number"
                min="0"
                step="0.01"
                disabled={!!editSession?.consumableDeducted}
                value={consumableQty}
                onChange={(e) => setConsumableQty(e.target.value)}
                placeholder="1"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-foreground">
              {t('Aesthetic Injection & Treatment Site Map (Botox / Filler / PRP)')}
            </div>
            <InjectionMapEditor value={injectionPoints} onChange={setInjectionPoints} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditSession(null)}>
              {t('Close')}
            </Button>
            <Button type="submit" loading={savingEdit}>
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {t('Save Session Log')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal open={!!paySession} onClose={() => setPaySession(null)} title={t('Collect Procedure Payment')}>
        <form onSubmit={handlePay} className="space-y-4">
          <Input label={t('Amount (NPR)')} type="number" min="1" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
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
            <Button type="button" variant="secondary" onClick={() => setPaySession(null)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={payBusy}>
              {t('Confirm Payment')}
            </Button>
          </div>
        </form>
      </Modal>

      {receiptSession && (
        <DermReceiptModal
          open={true}
          onClose={() => setReceiptSession(null)}
          refNumber={receiptSession.sessionNumber}
          date={receiptSession.scheduledDate}
          patientName={receiptSession.patientName}
          patientMrn={receiptSession.patientMrn}
          providerName={receiptSession.performedBy}
          itemTitle={receiptSession.procedureName}
          itemSubtitle={`${receiptSession.category}${receiptSession.bodyArea ? ` · ${receiptSession.bodyArea}` : ''}`}
          feeAmount={receiptSession.feeAmount}
          discountAmount={receiptSession.discountAmount}
          paidAmount={receiptSession.paidAmount}
          paymentStatus={receiptSession.paymentStatus}
          paymentMethod={receiptSession.paymentMethod}
        />
      )}

      <DermConsentPrintModal
        session={consentSession}
        onClose={() => setConsentSession(null)}
        onConsentSigned={() => refetch()}
      />

      <DermAftercarePrintModal
        session={aftercareSession}
        onClose={() => setAftercareSession(null)}
      />
    </>
  );
}
