import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
  Syringe,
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
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import { DentalPostOpPrintModal, DentalReceiptModal } from './DentalPrintModal';
import { DentalConsentPrintModal } from './DentalConsentPrintModal';
import {
  ANESTHESIA_PRESETS,
  buildDentalWhatsAppPostOpMessage,
  buildDentalWhatsAppUrl,
  computeDentalPackageSavings,
  groupActiveDentalPackages,
} from './dentalPresets';
import type { DentalTreatment } from './types';

const STATUS_TONE: Record<string, 'warning' | 'info' | 'success' | 'danger' | 'neutral'> = {
  SCHEDULED: 'warning',
  CONSENT_SIGNED: 'info',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

export function DentalTreatmentsPage() {
  const t = useT();
  usePageTitle(t('Treatments & Ortho/Implants'));
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_CLINICAL);
  const canBill = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_BILLING);
  const canReadInventory = hasPermission(PERMISSIONS.INVENTORY_READ);

  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState<'sessions' | 'packages'>('sessions');
  const [search, setSearch] = useState('');

  // Book treatment modal
  const [bookOpen, setBookOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [procedureId, setProcedureId] = useState('');
  const [toothNumbers, setToothNumbers] = useState('');
  const [toothSurfaces, setToothSurfaces] = useState('');
  const [arch, setArch] = useState('UPPER');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [feeAmount, setFeeAmount] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [usePackagePrice, setUsePackagePrice] = useState(false);
  const [collectNow, setCollectNow] = useState(false);
  const [bookPayMethod, setBookPayMethod] = useState('CASH');
  const [booking, setBooking] = useState(false);
  const [bookingNextId, setBookingNextId] = useState<number | null>(null);

  // Edit / Complete treatment modal
  const [editItem, setEditItem] = useState<DentalTreatment | null>(null);
  const [status, setStatus] = useState('COMPLETED');
  const [editTeeth, setEditTeeth] = useState('');
  const [editSurfaces, setEditSurfaces] = useState('');
  const [anesthesiaUsed, setAnesthesiaUsed] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [postOpInstructions, setPostOpInstructions] = useState('');
  const [complications, setComplications] = useState('');
  const [consentSigned, setConsentSigned] = useState(true);
  const [consumableItemId, setConsumableItemId] = useState('');
  const [consumableQty, setConsumableQty] = useState('');
  const [safetyChecks, setSafetyChecks] = useState({
    medicalAlerts: false,
    correctTooth: false,
    allergies: false,
    vitalsCleared: false,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Payment / Receipt / Consent / Post-Op
  const [payItem, setPayItem] = useState<DentalTreatment | null>(null);
  const [receiptItem, setReceiptItem] = useState<DentalTreatment | null>(null);
  const [consentItem, setConsentItem] = useState<DentalTreatment | null>(null);
  const [postOpItem, setPostOpItem] = useState<DentalTreatment | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payBusy, setPayBusy] = useState(false);
  const [issuingId, setIssuingId] = useState<number | null>(null);

  const { data: pageData, loading, error, refetch } = useQuery(
    () => dentalApi.treatments.list({ status: statusFilter || undefined, search: search || undefined, size: 50 }),
    [statusFilter, search],
  );

  const { data: catalog } = useQuery(
    () => (bookOpen ? dentalApi.catalog.list({ activeOnly: true }) : Promise.resolve(null)),
    [bookOpen],
  );

  const { data: inventoryPage } = useQuery(
    () => (editItem && canReadInventory ? inventoryApi.list({ activeOnly: true, size: 100 }).catch(() => null) : Promise.resolve(null)),
    [editItem?.id, canReadInventory],
  );

  const selectedCatalogItem = (catalog ?? []).find((c) => String(c.id) === procedureId);
  const selectedPkgSavings = selectedCatalogItem
    ? computeDentalPackageSavings(selectedCatalogItem.unitPrice, selectedCatalogItem.defaultSessions, selectedCatalogItem.packagePrice)
    : null;

  const activePackages = useMemo(
    () => groupActiveDentalPackages(pageData?.content ?? []),
    [pageData?.content],
  );

  const treatmentKpis = useMemo(() => {
    const list = pageData?.content ?? [];
    const pendingConsent = list.filter((s) => s.status !== 'CANCELLED' && !s.consentSigned).length;
    const completed = list.filter((s) => s.status === 'COMPLETED').length;
    const pendingDues = list
      .filter((s) => s.status !== 'CANCELLED')
      .reduce((acc, s) => acc + Math.max(0, Math.max(0, s.feeAmount - s.discountAmount) - s.paidAmount), 0);
    return { pendingConsent, completed, pendingDues };
  }, [pageData?.content]);

  const handleProcedureSelect = (idStr: string) => {
    setProcedureId(idStr);
    const found = (catalog ?? []).find((c) => String(c.id) === idStr);
    if (found) {
      const hasPkg = (found.defaultSessions ?? 1) > 1 && found.packagePrice != null;
      setUsePackagePrice(hasPkg);
      setFeeAmount(String(hasPkg && found.packagePrice != null ? found.packagePrice : found.unitPrice));
    }
  };

  const handleTogglePackagePrice = (checked: boolean) => {
    setUsePackagePrice(checked);
    if (!selectedCatalogItem) return;
    if (checked && selectedCatalogItem.packagePrice != null) {
      setFeeAmount(String(selectedCatalogItem.packagePrice));
    } else {
      setFeeAmount(String(selectedCatalogItem.unitPrice));
    }
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient || !procedureId) {
      toast.error(t('Patient and dental procedure are required'));
      return;
    }
    setBooking(true);
    try {
      await dentalApi.treatments.create({
        patientId: selectedPatient.id,
        procedureId: Number(procedureId),
        toothNumbers: toothNumbers || undefined,
        toothSurfaces: toothSurfaces || undefined,
        arch,
        scheduledDate,
        feeAmount: feeAmount ? Number(feeAmount) : undefined,
        discountAmount: discountAmount ? Number(discountAmount) : 0,
        usePackagePrice,
        collectPaymentNow: collectNow,
        paymentMethod: bookPayMethod,
      });
      toast.success(t('Dental treatment scheduled'));
      setBookOpen(false);
      setSelectedPatient(null);
      setProcedureId('');
      setToothNumbers('');
      setToothSurfaces('');
      setDiscountAmount('0');
      setUsePackagePrice(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to schedule treatment'));
    } finally {
      setBooking(false);
    }
  };

  const handleBookNext = async (s: DentalTreatment) => {
    setBookingNextId(s.id);
    try {
      const next = await dentalApi.treatments.bookNextSession(s.id);
      toast.success(t('Scheduled visit #{n}/{total}', { n: next.sessionIndex, total: next.totalSessions }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not book next package visit'));
    } finally {
      setBookingNextId(null);
    }
  };

  const openEditModal = (s: DentalTreatment) => {
    setEditItem(s);
    setStatus(s.status === 'SCHEDULED' || s.status === 'CONSENT_SIGNED' ? 'COMPLETED' : s.status);
    setEditTeeth(s.toothNumbers ?? '');
    setEditSurfaces(s.toothSurfaces ?? '');
    setAnesthesiaUsed(s.anesthesiaUsed ?? '2% Lignocaine + Adr 1:80,000 (Infiltration)');
    setClinicalNotes(s.clinicalNotes ?? '');
    setPostOpInstructions(s.postOpInstructions ?? 'Avoid chewing on treated side for 2 hours; warm saline rinses after 24 hours.');
    setComplications(s.complications ?? '');
    setConsentSigned(s.consentSigned);
    setConsumableItemId(s.consumableItemId != null ? String(s.consumableItemId) : '');
    setConsumableQty(s.consumableQty != null ? String(s.consumableQty) : '');
    setSafetyChecks({
      medicalAlerts: s.status === 'COMPLETED',
      correctTooth: s.status === 'COMPLETED',
      allergies: s.status === 'COMPLETED',
      vitalsCleared: s.status === 'COMPLETED',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setSavingEdit(true);
    try {
      await dentalApi.treatments.update(editItem.id, {
        status,
        toothNumbers: editTeeth || undefined,
        toothSurfaces: editSurfaces || undefined,
        anesthesiaUsed: anesthesiaUsed || undefined,
        clinicalNotes: clinicalNotes || undefined,
        postOpInstructions: postOpInstructions || undefined,
        complications: complications || undefined,
        consentSigned,
        consumableItemId: editItem.consumableDeducted ? undefined : consumableItemId ? Number(consumableItemId) : 0,
        consumableQty: editItem.consumableDeducted ? undefined : consumableQty ? Number(consumableQty) : 0,
      });
      toast.success(t('Treatment session updated'));
      setEditItem(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update treatment'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payItem) return;
    setPayBusy(true);
    try {
      await dentalApi.treatments.collectPayment(payItem.id, {
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
      });
      toast.success(t('Treatment payment recorded'));
      setPayItem(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Payment failed'));
    } finally {
      setPayBusy(false);
    }
  };

  const handleIssueInvoice = async (s: DentalTreatment) => {
    setIssuingId(s.id);
    try {
      const updated = await dentalApi.treatments.issueInvoice(s.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
    } finally {
      setIssuingId(null);
    }
  };

  const sharePostOpWhatsApp = (s: DentalTreatment) => {
    window.open(buildDentalWhatsAppUrl(null, buildDentalWhatsAppPostOpMessage(s)), '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <DentalHeader
        title={t('Dental Treatments, Ortho & Implant Packages')}
        description={t('Track tooth-level RCT, extractions, ortho braces/aligners, implants, consent & post-op care')}
        actions={
          canWrite && (
            <Button onClick={() => setBookOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('Book Dental Treatment')}
            </Button>
          )
        }
      />

      {/* Dental Operational KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Active Ortho / Implant Plans')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground">{activePackages.length}</span>
            <span className="text-[11px] text-sky-600 dark:text-sky-400">
              {activePackages.filter((p) => p.canBookNext).length} {t('ongoing')}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Awaiting Consent')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold ${treatmentKpis.pendingConsent > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {treatmentKpis.pendingConsent}
            </span>
            <span className="text-[11px] text-muted">{t('digital signature')}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Completed Visits')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-600">{treatmentKpis.completed}</span>
            <span className="text-[11px] text-muted">{t('in current list')}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('Pending Treatment Dues')}</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`font-mono text-lg font-bold ${treatmentKpis.pendingDues > 0 ? 'text-rose-600' : 'text-foreground'}`}>
              {formatMoney(treatmentKpis.pendingDues)}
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
                {t('All Treatments')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('packages')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'packages' ? 'bg-sky-600 text-white shadow-sm' : 'text-muted hover:text-foreground'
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
                        ? 'bg-sky-600 text-white shadow-sm'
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
              placeholder={t('Search patient, procedure, tooth # or package…')}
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
              title={t('No active multi-visit Ortho / Implant / RCT packages')}
              message={t('Book a multi-visit treatment using Package Price to track visits, dues, and next adjustments here.')}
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
                        <span className="inline-block rounded bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300">
                          {pkg.packageCode}
                        </span>
                        <h3 className="mt-1 truncate text-sm font-bold text-foreground">{pkg.patientName}</h3>
                        <p className="text-xs text-muted">
                          {pkg.patientMrn || '—'} · {pkg.procedureName}
                          {pkg.toothOrArch ? ` (${pkg.toothOrArch})` : ''}
                        </p>
                      </div>
                      <Badge tone={finished ? 'success' : 'info'}>
                        {finished ? t('Completed') : `${pkg.completedSessions}/${pkg.totalSessions}`}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted">
                          {t('{done} done · {booked} scheduled of {total}', {
                            done: pkg.completedSessions,
                            booked: pkg.bookedSessions,
                            total: pkg.totalSessions,
                          })}
                        </span>
                        <span className="font-mono font-semibold text-foreground">{pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full rounded-full transition-all ${finished ? 'bg-emerald-600' : 'bg-sky-600'}`}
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
                          onClick={() => handleBookNext(pkg.latestSession)}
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
          {loading && !pageData ? (
            <LoadingState label={t('Loading dental treatments…')} />
          ) : error ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : !pageData || pageData.content.length === 0 ? (
            <EmptyState
              title={t('No dental treatments recorded')}
              message={t('Book an RCT, composite filling, extraction, dental implant, or orthodontic package.')}
            />
          ) : (
            <>
              {/* Mobile / Tablet Chairside Cards (< lg) */}
              <div className="divide-y divide-border lg:hidden">
                {pageData.content.map((s) => {
                  const net = Math.max(0, s.feeAmount - s.discountAmount);
                  const due = Math.max(0, net - s.paidAmount);
                  const pct = Math.min(100, Math.round((s.sessionIndex / Math.max(1, s.totalSessions)) * 100));
                  return (
                    <div key={s.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-primary">{s.sessionNumber}</span>
                            <Badge tone={STATUS_TONE[s.status] ?? 'neutral'}>{s.status.replace('_', ' ')}</Badge>
                            {s.packageCode && (
                              <span className="rounded bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                {s.packageCode}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 truncate text-sm font-bold text-foreground">{s.patientName}</div>
                          <div className="text-xs text-muted">
                            {s.procedureName} {s.toothNumbers ? `· FDI #${s.toothNumbers}` : s.arch ? `· ${s.arch}` : ''} · {s.scheduledDate}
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
                            <div className="h-full rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setConsentItem(s)}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            s.consentSigned
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300'
                          }`}
                        >
                          <PenTool className="h-3 w-3" aria-hidden />
                          {s.consentSignedAt ? t('Digital Consent ✓') : s.consentSigned ? t('Consent ✓') : t('Sign Consent')}
                        </button>
                        {s.anesthesiaUsed && <span className="truncate text-muted">· {s.anesthesiaUsed}</span>}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                        {canBill && due > 0 && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setPayItem(s);
                              setPayAmount(String(due));
                            }}
                          >
                            <Wallet className="h-3.5 w-3.5" aria-hidden />
                            {t('Pay')}
                          </Button>
                        )}
                        {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                          <Button size="sm" variant="secondary" loading={bookingNextId === s.id} onClick={() => handleBookNext(s)}>
                            <Plus className="h-3.5 w-3.5" aria-hidden />
                            {t('Book #{n}/{total}', { n: s.sessionIndex + 1, total: s.totalSessions })}
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => setPostOpItem(s)} title={t('Print Post-Op Sheet')}>
                          <FileText className="h-3.5 w-3.5 text-sky-600" aria-hidden />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => sharePostOpWhatsApp(s)} title={t('WhatsApp Post-Op')}>
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setReceiptItem(s)} title={t('Print Receipt')}>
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
                      <th className="w-[28%] px-3 py-2.5">{t('Procedure, FDI & Consent')}</th>
                      <th className="w-[22%] px-3 py-2.5">{t('Fee & Status')}</th>
                      <th className="w-[28%] px-3.5 py-2.5 text-right">{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {pageData.content.map((s) => {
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
                                  <span className="text-sky-600 dark:text-sky-400">
                                    #{s.sessionIndex}/{s.totalSessions}
                                  </span>
                                  <span className="font-mono text-muted">{pct}%</span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                                  <div className="h-full rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            ) : (
                              <div className="mt-0.5 text-[10px] text-muted">{s.scheduledDate}</div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top">
                            <div className="text-xs font-semibold text-foreground truncate" title={s.procedureName}>
                              {s.procedureName}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-muted">
                              {s.category.replace(/_/g, ' ')}
                              {s.toothNumbers ? ` · FDI #${s.toothNumbers}` : s.arch ? ` · ${s.arch}` : ''}
                            </div>
                            <div className="mt-1.5">
                              <button
                                type="button"
                                onClick={() => setConsentItem(s)}
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                  s.consentSigned
                                    ? 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300'
                                }`}
                              >
                                <PenTool className="h-3 w-3" aria-hidden />
                                {s.consentSignedAt ? t('Digital Consent ✓') : s.consentSigned ? t('Consent ✓') : t('Sign Consent')}
                              </button>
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
                              <Badge tone={STATUS_TONE[s.status] ?? 'neutral'}>{s.status.replace(/_/g, ' ')}</Badge>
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
                                <Button variant="secondary" size="sm" className="h-7 px-2 text-[11px]" loading={issuingId === s.id} onClick={() => handleIssueInvoice(s)}>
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
                                    setPayItem(s);
                                    setPayAmount(String(due));
                                  }}
                                >
                                  <Wallet className="h-3 w-3" aria-hidden />
                                  {t('Pay')}
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setPostOpItem(s)} title={t('Print Post-Op Care Sheet')}>
                                <FileText className="h-3.5 w-3.5 text-sky-600" aria-hidden />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => sharePostOpWhatsApp(s)} title={t('Share Post-Op via WhatsApp')}>
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setReceiptItem(s)} title={t('Print Receipt')}>
                                <Printer className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                              {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                                <Button size="sm" variant="secondary" className="h-7 px-2 text-[11px]" loading={bookingNextId === s.id} onClick={() => handleBookNext(s)}>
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

      {/* Book Dental Treatment Modal */}
      <Modal open={bookOpen} onClose={() => setBookOpen(false)} title={t('Book Dental Treatment / Package')} size="lg">
        <form onSubmit={handleBook} className="space-y-4">
          <div className="space-y-2 rounded-xl border border-border bg-surface-muted/35 p-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('1. Patient')}</span>
            {selectedPatient ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-foreground">
                    {selectedPatient.fullName} <span className="font-mono text-primary">({selectedPatient.mrn})</span>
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
            label={t('Dental Procedure')}
            value={procedureId}
            onChange={(e) => handleProcedureSelect(e.target.value)}
            options={[
              { value: '', label: t('Choose procedure from catalog…') },
              ...(catalog ?? []).map((c) => ({
                value: String(c.id),
                label: `${c.name} (${c.category.replace('_', ' ')}) — ${formatMoney(c.unitPrice)}`,
              })),
            ]}
            required
          />

          {selectedCatalogItem && (selectedCatalogItem.defaultSessions ?? 1) > 1 && (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs">
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={usePackagePrice}
                  onChange={(e) => handleTogglePackagePrice(e.target.checked)}
                  className="h-4 w-4 rounded border-input text-sky-600"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                    <span>{t('Book Full {n}-Visit Package', { n: selectedCatalogItem.defaultSessions })}</span>
                    {selectedPkgSavings && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {t('Save {pct}% ({amt})', {
                          pct: selectedPkgSavings.savedPercent,
                          amt: formatMoney(selectedPkgSavings.savedAmount),
                        })}
                      </span>
                    )}
                  </div>
                  <div className="text-muted">{t('Assigns shared package code for ortho / implant / multi-sitting RCT tracking')}</div>
                </div>
              </div>
              {selectedCatalogItem.packagePrice != null && (
                <span className="shrink-0 font-mono font-bold text-sky-600 dark:text-sky-400">
                  {formatMoney(selectedCatalogItem.packagePrice)}
                </span>
              )}
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t('FDI Tooth #(s)')} value={toothNumbers} onChange={(e) => setToothNumbers(e.target.value)} placeholder="16, 46" />
            <Input label={t('Surfaces')} value={toothSurfaces} onChange={(e) => setToothSurfaces(e.target.value)} placeholder="MOD / O" />
            <Select
              label={t('Arch')}
              value={arch}
              onChange={(e) => setArch(e.target.value)}
              options={tOpts([
                { value: 'UPPER', label: 'Upper Arch' },
                { value: 'LOWER', label: 'Lower Arch' },
                { value: 'BOTH', label: 'Both Arches' },
              ])}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t('Scheduled Date')} type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} required />
            <Input label={t('Fee (NPR)')} type="number" min="0" step="0.01" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
            <Input label={t('Discount (NPR)')} type="number" min="0" step="0.01" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} />
          </div>

          <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/35 p-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <input type="checkbox" checked={collectNow} onChange={(e) => setCollectNow(e.target.checked)} className="h-4 w-4 rounded text-sky-600" />
              {t('Collect full treatment fee now')}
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
              {t('Schedule Treatment')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit / Complete Treatment Modal */}
      <Modal
        open={!!editItem}
        onClose={() => setEditItem(null)}
        title={editItem ? `${editItem.sessionNumber} · ${editItem.procedureName}` : ''}
        size="lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {/* Pre-Op Dental Clinical Safety Time-Out */}
          <div className="space-y-2 rounded-xl border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-foreground">
                {t('Pre-Procedure Dental Safety Time-Out')}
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
                  { key: 'medicalAlerts', label: 'Medical alerts & anticoagulants reviewed' },
                  { key: 'correctTooth', label: 'Correct FDI tooth & radiograph verified' },
                  { key: 'allergies', label: 'Local anesthetic & drug allergies checked' },
                  { key: 'vitalsCleared', label: 'BP / RBS / pre-op vitals cleared' },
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

          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label={t('Status')}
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
            <Input label={t('FDI Tooth #(s)')} value={editTeeth} onChange={(e) => setEditTeeth(e.target.value)} />
            <Input label={t('Surfaces')} value={editSurfaces} onChange={(e) => setEditSurfaces(e.target.value)} />
          </div>

          {/* Local Anesthesia + 1-Click Presets */}
          <div className="space-y-1.5">
            <Input
              label={t('Local Anesthesia Used')}
              value={anesthesiaUsed}
              onChange={(e) => setAnesthesiaUsed(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-1">
              <Syringe className="mr-0.5 h-3 w-3 text-sky-600" aria-hidden />
              {ANESTHESIA_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAnesthesiaUsed(preset)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    anesthesiaUsed === preset
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-border bg-surface-muted/50 text-muted hover:border-sky-400 hover:text-foreground'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            label={t('Operative / Chairside Clinical Notes')}
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            rows={2}
            placeholder="Working length 21mm, Protaper F2 obturation / atraumatic forceps extraction..."
          />
          <Textarea
            label={t('Post-Op Instructions')}
            value={postOpInstructions}
            onChange={(e) => setPostOpInstructions(e.target.value)}
            rows={2}
          />
          <Input
            label={t('Intra-Op Complications (if any)')}
            value={complications}
            onChange={(e) => setComplications(e.target.value)}
            placeholder="None / mild mucosal bleeding controlled with gauze"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/40 p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={consentSigned} onChange={(e) => setConsentSigned(e.target.checked)} className="h-4 w-4 rounded text-sky-600" />
              {t('Informed Dental / Surgical Consent Signed')}
            </label>
            {editItem && !editItem.consentSignatureData && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const target = editItem;
                  setEditItem(null);
                  setConsentItem(target);
                }}
              >
                <PenTool className="h-3.5 w-3.5" aria-hidden />
                {t('Capture Digital Signature')}
              </Button>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-foreground">
                {t('Consumable Auto-Deduction (FEFO on Complete)')}
              </span>
              {editItem?.consumableDeducted && <Badge tone="success">{t('Deducted via FEFO')}</Badge>}
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Select
                label={t('Implant / Bracket / Endodontic Kit')}
                value={consumableItemId}
                disabled={!!editItem?.consumableDeducted}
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
                disabled={!!editItem?.consumableDeducted}
                value={consumableQty}
                onChange={(e) => setConsumableQty(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditItem(null)}>
              {t('Close')}
            </Button>
            <Button type="submit" loading={savingEdit}>
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {t('Save Treatment Log')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal open={!!payItem} onClose={() => setPayItem(null)} title={t('Collect Dental Treatment Payment')}>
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
            <Button type="button" variant="secondary" onClick={() => setPayItem(null)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={payBusy}>
              {t('Confirm Payment')}
            </Button>
          </div>
        </form>
      </Modal>

      {receiptItem && (
        <DentalReceiptModal
          open={true}
          onClose={() => setReceiptItem(null)}
          refNumber={receiptItem.sessionNumber}
          date={receiptItem.scheduledDate}
          patientName={receiptItem.patientName}
          patientMrn={receiptItem.patientMrn}
          providerName={receiptItem.performedBy}
          itemTitle={receiptItem.procedureName}
          itemSubtitle={`${receiptItem.category}${receiptItem.toothNumbers ? ` · FDI #${receiptItem.toothNumbers}` : ''}`}
          feeAmount={receiptItem.feeAmount}
          discountAmount={receiptItem.discountAmount}
          paidAmount={receiptItem.paidAmount}
          paymentStatus={receiptItem.paymentStatus}
          paymentMethod={receiptItem.paymentMethod}
        />
      )}

      <DentalConsentPrintModal treatment={consentItem} onClose={() => setConsentItem(null)} onSigned={() => refetch()} />
      <DentalPostOpPrintModal treatment={postOpItem} onClose={() => setPostOpItem(null)} />
    </>
  );
}
