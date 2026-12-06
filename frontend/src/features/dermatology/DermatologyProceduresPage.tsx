import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileCheck2, Plus, Printer, Search, SlidersHorizontal, Wallet } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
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
import { DermConsentPrintModal, DermReceiptModal } from './DermPrintModal';
import { InjectionMapEditor, parseInjectionMap } from './InjectionMapEditor';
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
  const [search, setSearch] = useState('');

  // Book procedure modal
  const [bookOpen, setBookOpen] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientId, setPatientId] = useState('');
  const [procedureId, setProcedureId] = useState('');
  const [bodyArea, setBodyArea] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [feeAmount, setFeeAmount] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [usePackagePrice, setUsePackagePrice] = useState(false);
  const [collectNow, setCollectNow] = useState(false);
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
  const [savingEdit, setSavingEdit] = useState(false);

  const { data: inventoryPage } = useQuery(
    () => (editSession && canReadInventory ? inventoryApi.list({ activeOnly: true, size: 100 }).catch(() => null) : Promise.resolve(null)),
    [editSession?.id, canReadInventory],
  );

  // Collect payment modal
  const [paySession, setPaySession] = useState<DermSession | null>(null);
  const [receiptSession, setReceiptSession] = useState<DermSession | null>(null);
  const [consentSession, setConsentSession] = useState<DermSession | null>(null);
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

  const { data: patients } = useQuery(
    () => (bookOpen ? patientsApi.list({ query: patientQuery || undefined, activeOnly: true, size: 20 }) : Promise.resolve(null)),
    [bookOpen, patientQuery],
  );

  const selectedCatalogItem = (catalog ?? []).find((c) => String(c.id) === procedureId);

  const handleProcedureSelect = (idStr: string) => {
    setProcedureId(idStr);
    const found = (catalog ?? []).find((c) => String(c.id) === idStr);
    if (found) {
      const hasPkg = (found.defaultSessions ?? 1) > 1 && found.packagePrice != null;
      setUsePackagePrice(false);
      setFeeAmount(String(found.unitPrice));
      if (!hasPkg) setUsePackagePrice(false);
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
    if (!patientId || !procedureId) {
      toast.error(t('Patient and procedure are required'));
      return;
    }
    setBooking(true);
    try {
      await dermatologyApi.sessions.create({
        patientId: Number(patientId),
        procedureId: Number(procedureId),
        bodyArea: bodyArea || undefined,
        scheduledDate,
        totalSessions: usePackagePrice ? selectedCatalogItem?.defaultSessions : 1,
        feeAmount: feeAmount ? Number(feeAmount) : undefined,
        discountAmount: Number(discountAmount) || 0,
        usePackagePrice,
        collectPaymentNow: collectNow,
        paymentMethod: 'CASH',
      });
      toast.success(t('Procedure session scheduled'));
      setBookOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to book procedure'));
    } finally {
      setBooking(false);
    }
  };

  const openEditModal = (s: DermSession) => {
    setEditSession(s);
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
        consumableItemId: editSession.consumableDeducted ? undefined : (consumableItemId ? Number(consumableItemId) : 0),
        consumableQty: editSession.consumableDeducted ? undefined : (consumableQty ? Number(consumableQty) : 0),
        injectionMapJson: injectionPoints.length > 0 ? JSON.stringify(injectionPoints) : '',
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

  return (
    <>
      <DermatologyHeader
        title={t('Laser & Aesthetic Procedures')}
        description={t('Track multi-session laser packages, fluence/spot-size device logs, consent & billing')}
        actions={
          canWrite && (
            <Button onClick={() => setBookOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('Book Laser / Procedure Session')}
            </Button>
          )
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { value: '', label: t('All Sessions') },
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
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <Input
              placeholder={t('Search patient, procedure, or body area…')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-72 pl-9"
            />
          </div>
        </div>
      </Card>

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
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="px-4 py-3">{t('Session #')}</th>
                  <th className="px-4 py-3">{t('Patient')}</th>
                  <th className="px-4 py-3">{t('Procedure & Area')}</th>
                  <th className="px-4 py-3">{t('Device & Parameters')}</th>
                  <th className="px-4 py-3">{t('Safety')}</th>
                  <th className="px-4 py-3">{t('Fee')}</th>
                  <th className="px-4 py-3">{t('Status')}</th>
                  <th className="px-4 py-3 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {sessionsPage.content.map((s) => {
                  const net = Math.max(0, s.feeAmount - s.discountAmount);
                  const due = Math.max(0, net - s.paidAmount);
                  return (
                    <tr key={s.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-foreground">{s.sessionNumber}</div>
                        <div className="text-[11px] text-muted">
                          {s.scheduledDate} · #{s.sessionIndex}/{s.totalSessions}
                        </div>
                        {s.packageCode && (
                          <div className="mt-0.5 inline-block rounded bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            {s.packageCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{s.patientName}</div>
                        <div className="text-xs text-muted">{s.patientMrn || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{s.procedureName}</div>
                        <div className="text-xs text-muted">
                          {s.category} {s.bodyArea ? `· ${s.bodyArea}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="text-foreground">{s.deviceUsed || '—'}</div>
                        <div className="text-muted">
                          {[
                            s.wavelengthNm,
                            s.fluenceJCm2 ? `${s.fluenceJCm2} J/cm²` : null,
                            s.spotSizeMm ? `${s.spotSizeMm} mm` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || t('Not logged yet')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className={s.consentSigned ? 'text-emerald-600' : 'text-muted'}>
                          {s.consentSignedAt ? '✓ Digital Consent' : s.consentSigned ? '✓ Consent' : '○ No Consent'}
                        </div>
                        <div className={s.patchTestDone ? 'text-emerald-600' : 'text-muted'}>
                          {s.patchTestDone ? '✓ Patch Test' : '○ Patch Test'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold">{formatMoney(net)}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <Badge tone={s.paymentStatus === 'PAID' ? 'success' : s.paymentStatus === 'PARTIAL' ? 'warning' : 'danger'}>
                            {s.paymentStatus}
                          </Badge>
                          {s.invoiceId && (
                            <Link
                              to={`/app/invoices/${s.invoiceId}`}
                              className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 hover:underline dark:bg-indigo-950/40 dark:text-indigo-300"
                            >
                              <FileCheck2 className="h-3 w-3" aria-hidden />
                              {s.invoiceNumber}
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={SESSION_TONE[s.status] ?? 'neutral'}>{s.status.replace('_', ' ')}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canBill && !s.invoiceId && s.patientId && net > 0 && s.status !== 'CANCELLED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={issuingSessionId === s.id}
                              onClick={() => handleIssueInvoice(s)}
                              title={t('Issue formal IRD / CBMS Tax Invoice')}
                            >
                              <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                              {t('IRD Bill')}
                            </Button>
                          )}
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
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setReceiptSession(s)}
                            title={t('Print Receipt')}
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConsentSession(s)}
                            title={t('Print Informed Consent Form')}
                          >
                            <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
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
                          {canWrite && (
                            <Button size="sm" variant="secondary" onClick={() => openEditModal(s)}>
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                              {s.status === 'COMPLETED' ? t('View Log') : t('Log & Complete')}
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
        )}
      </Card>

      {/* Book Procedure Modal */}
      <Modal open={bookOpen} onClose={() => setBookOpen(false)} title={t('Book Laser / Aesthetic Session')} size="lg">
        <form onSubmit={handleBook} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <Input
              label={t('Find Patient')}
              placeholder={t('Search patient by name or MRN…')}
              value={patientQuery}
              onChange={(e) => setPatientQuery(e.target.value)}
              className="mb-2"
            />
            <Select
              label={t('Patient')}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              options={[
                { value: '', label: t('Select patient…') },
                ...(patients?.content ?? []).map((p) => ({
                  value: String(p.id),
                  label: `${p.fullName} (${p.mrn})`,
                })),
              ]}
              required
            />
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
            <label className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={usePackagePrice}
                  onChange={(e) => handlePackageToggle(e.target.checked)}
                  className="h-4 w-4 rounded border-input text-rose-600 focus:ring-rose-500"
                />
                <div>
                  <div className="font-semibold text-foreground">
                    {t('Book Full {n}-Session Package', { n: selectedCatalogItem.defaultSessions })}
                  </div>
                  <div className="text-muted">
                    {t('Assigns shared package code & unlocks prepaid follow-up sessions')}
                  </div>
                </div>
              </div>
              {selectedCatalogItem.packagePrice != null && (
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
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

          <label className="flex items-center gap-2 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={collectNow}
              onChange={(e) => setCollectNow(e.target.checked)}
              className="h-4 w-4 rounded border-input text-rose-600 focus:ring-rose-500"
            />
            {t('Collect full session fee in cash now')}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setBookOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={booking}>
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

          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t('Spot Size (mm)')} value={spotSizeMm} onChange={(e) => setSpotSizeMm(e.target.value)} placeholder="8 mm / 12x12" />
            <Input label={t('Passes Count')} type="number" min="1" value={passesCount} onChange={(e) => setPassesCount(e.target.value)} placeholder="2" />
            <Input label={t('Cooling Method')} value={coolingMethod} onChange={(e) => setCoolingMethod(e.target.value)} placeholder="Sapphire chill tip" />
          </div>

          <div className="flex flex-wrap gap-6 rounded-lg border border-border bg-surface-muted/40 p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={consentSigned} onChange={(e) => setConsentSigned(e.target.checked)} className="h-4 w-4 rounded text-rose-600" />
              {t('Informed Procedure Consent Signed')}
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={patchTestDone} onChange={(e) => setPatchTestDone(e.target.checked)} className="h-4 w-4 rounded text-rose-600" />
              {t('Laser Patch Test Verified')}
            </label>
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
              {editSession?.consumableDeducted && (
                <Badge tone="success">{t('Deducted via FEFO')}</Badge>
              )}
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
    </>
  );
}
