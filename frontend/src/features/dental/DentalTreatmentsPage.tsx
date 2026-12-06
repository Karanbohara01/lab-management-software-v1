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
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import { DentalConsentPrintModal, DentalReceiptModal } from './DentalPrintModal';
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
  const [search, setSearch] = useState('');

  // Book treatment modal
  const [bookOpen, setBookOpen] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientId, setPatientId] = useState('');
  const [procedureId, setProcedureId] = useState('');
  const [toothNumbers, setToothNumbers] = useState('');
  const [toothSurfaces, setToothSurfaces] = useState('');
  const [arch, setArch] = useState('UPPER');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [feeAmount, setFeeAmount] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [usePackagePrice, setUsePackagePrice] = useState(false);
  const [collectNow, setCollectNow] = useState(false);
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
  const [savingEdit, setSavingEdit] = useState(false);

  // Payment / Receipt / Consent
  const [payItem, setPayItem] = useState<DentalTreatment | null>(null);
  const [receiptItem, setReceiptItem] = useState<DentalTreatment | null>(null);
  const [consentItem, setConsentItem] = useState<DentalTreatment | null>(null);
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

  const { data: patients } = useQuery(
    () => (bookOpen ? patientsApi.list({ query: patientQuery || undefined, activeOnly: true, size: 20 }) : Promise.resolve(null)),
    [bookOpen, patientQuery],
  );

  const { data: inventoryPage } = useQuery(
    () => (editItem && canReadInventory ? inventoryApi.list({ activeOnly: true, size: 100 }).catch(() => null) : Promise.resolve(null)),
    [editItem?.id, canReadInventory],
  );

  const selectedCatalogItem = (catalog ?? []).find((c) => String(c.id) === procedureId);

  const handleProcedureSelect = (idStr: string) => {
    setProcedureId(idStr);
    const found = (catalog ?? []).find((c) => String(c.id) === idStr);
    if (found) {
      setUsePackagePrice((found.defaultSessions ?? 1) > 1 && found.packagePrice != null);
      setFeeAmount(String(found.packagePrice != null && (found.defaultSessions ?? 1) > 1 ? found.packagePrice : found.unitPrice));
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
    if (!patientId || !procedureId) {
      toast.error(t('Patient and dental procedure are required'));
      return;
    }
    setBooking(true);
    try {
      await dentalApi.treatments.create({
        patientId: Number(patientId),
        procedureId: Number(procedureId),
        toothNumbers: toothNumbers || undefined,
        toothSurfaces: toothSurfaces || undefined,
        arch,
        scheduledDate,
        feeAmount: feeAmount ? Number(feeAmount) : undefined,
        discountAmount: discountAmount ? Number(discountAmount) : 0,
        usePackagePrice,
        collectPaymentNow: collectNow,
        paymentMethod: 'CASH',
      });
      toast.success(t('Dental treatment scheduled'));
      setBookOpen(false);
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
    setAnesthesiaUsed(s.anesthesiaUsed ?? '2% Lignocaine w/ Adrenaline 1:80,000');
    setClinicalNotes(s.clinicalNotes ?? '');
    setPostOpInstructions(s.postOpInstructions ?? 'Avoid chewing on treated side for 2 hours; warm saline rinses after 24 hours.');
    setComplications(s.complications ?? '');
    setConsentSigned(s.consentSigned);
    setConsumableItemId(s.consumableItemId != null ? String(s.consumableItemId) : '');
    setConsumableQty(s.consumableQty != null ? String(s.consumableQty) : '');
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
        consumableItemId: editItem.consumableDeducted ? undefined : (consumableItemId ? Number(consumableItemId) : 0),
        consumableQty: editItem.consumableDeducted ? undefined : (consumableQty ? Number(consumableQty) : 0),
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

  return (
    <>
      <DentalHeader
        title={t('Dental Treatments, Ortho & Implant Packages')}
        description={t('Track tooth-level RCT, extractions, ortho braces/aligners, implants, consent & FEFO consumables')}
        actions={
          canWrite && (
            <Button onClick={() => setBookOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('Book Dental Treatment')}
            </Button>
          )
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { value: '', label: t('All Treatments') },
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
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <Input
              placeholder={t('Search patient, procedure, tooth # or package…')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-72 pl-9"
            />
          </div>
        </div>
      </Card>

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
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="px-4 py-3">{t('Session / Package')}</th>
                  <th className="px-4 py-3">{t('Patient')}</th>
                  <th className="px-4 py-3">{t('Procedure & FDI Tooth')}</th>
                  <th className="px-4 py-3">{t('Consent')}</th>
                  <th className="px-4 py-3">{t('Fee & IRD')}</th>
                  <th className="px-4 py-3">{t('Status')}</th>
                  <th className="px-4 py-3 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {pageData.content.map((s) => {
                  const net = Math.max(0, s.feeAmount - s.discountAmount);
                  const due = Math.max(0, net - s.paidAmount);
                  return (
                    <tr key={s.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-foreground">{s.sessionNumber}</div>
                        <div className="text-[11px] text-muted">{s.scheduledDate} · #{s.sessionIndex}/{s.totalSessions}</div>
                        {s.packageCode && (
                          <div className="mt-0.5 inline-block rounded bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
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
                          {s.category.replace('_', ' ')}
                          {s.toothNumbers ? ` · FDI #${s.toothNumbers}` : ''}
                          {s.toothSurfaces ? ` (${s.toothSurfaces})` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className={s.consentSigned ? 'text-emerald-600' : 'text-muted'}>
                          {s.consentSignedAt ? '✓ Digital Consent' : s.consentSigned ? '✓ Consent' : '○ Pending'}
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
                        <Badge tone={STATUS_TONE[s.status] ?? 'neutral'}>{s.status.replace('_', ' ')}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canBill && !s.invoiceId && s.patientId && net > 0 && s.status !== 'CANCELLED' && (
                            <Button variant="secondary" size="sm" loading={issuingId === s.id} onClick={() => handleIssueInvoice(s)}>
                              <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                              {t('IRD Bill')}
                            </Button>
                          )}
                          {canBill && due > 0 && (
                            <Button variant="secondary" size="sm" onClick={() => { setPayItem(s); setPayAmount(String(due)); }}>
                              <Wallet className="h-3.5 w-3.5" aria-hidden />
                              {t('Pay')}
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => setReceiptItem(s)} title={t('Print Receipt')}>
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setConsentItem(s)} title={t('Consent & Touch Signature')}>
                            <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          {canWrite && s.packageCode && s.sessionIndex < s.totalSessions && (
                            <Button size="sm" variant="secondary" loading={bookingNextId === s.id} onClick={() => handleBookNext(s)}>
                              <Plus className="h-3.5 w-3.5" aria-hidden />
                              {t('Book #{n}/{total}', { n: s.sessionIndex + 1, total: s.totalSessions })}
                            </Button>
                          )}
                          {canWrite && (
                            <Button size="sm" variant="secondary" onClick={() => openEditModal(s)}>
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                              {s.status === 'COMPLETED' ? t('View Log') : t('Complete')}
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

      {/* Book Treatment Modal */}
      <Modal open={bookOpen} onClose={() => setBookOpen(false)} title={t('Book Dental Treatment / Ortho / Implant')} size="lg">
        <form onSubmit={handleBook} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <Input label={t('Find Patient')} placeholder={t('Name or MRN…')} value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} className="mb-2" />
            <Select
              label={t('Patient')}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              options={[
                { value: '', label: t('Select registered patient…') },
                ...(patients?.content ?? []).map((p) => ({ value: String(p.id), label: `${p.fullName} (${p.mrn})` })),
              ]}
            />
          </div>

          <Select
            label={t('Dental / Surgical Protocol')}
            value={procedureId}
            onChange={(e) => handleProcedureSelect(e.target.value)}
            options={[
              { value: '', label: t('Choose procedure…') },
              ...(catalog ?? []).map((c) => ({
                value: String(c.id),
                label: `${c.name} (${c.category}) — ${formatMoney(c.unitPrice)}`,
              })),
            ]}
          />

          {selectedCatalogItem && (selectedCatalogItem.defaultSessions ?? 1) > 1 && selectedCatalogItem.packagePrice != null && (
            <label className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-500/5 px-3 py-2 text-xs font-semibold text-foreground">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={usePackagePrice}
                  onChange={(e) => handleTogglePackagePrice(e.target.checked)}
                  className="h-4 w-4 rounded text-sky-600"
                />
                {t('Enroll in {n}-visit Package ({price})', {
                  n: selectedCatalogItem.defaultSessions,
                  price: formatMoney(selectedCatalogItem.packagePrice),
                })}
              </span>
              <Badge tone="info">{selectedCatalogItem.defaultSessions} Visits</Badge>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            <Input label={t('FDI Tooth #(s)')} value={toothNumbers} onChange={(e) => setToothNumbers(e.target.value)} placeholder="16, 46" />
            <Input label={t('Surfaces')} value={toothSurfaces} onChange={(e) => setToothSurfaces(e.target.value)} placeholder="MOD" />
            <Select
              label={t('Arch')}
              value={arch}
              onChange={(e) => setArch(e.target.value)}
              options={tOpts([
                { value: 'UPPER', label: 'Upper Arch' },
                { value: 'LOWER', label: 'Lower Arch' },
                { value: 'FULL_MOUTH', label: 'Full Mouth' },
                { value: 'QUADRANT', label: 'Quadrant' },
              ])}
            />
            <Input label={t('Scheduled Date')} type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t('Fee (NPR)')} type="number" min="0" step="0.01" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
            <Input label={t('Discount (NPR)')} type="number" min="0" step="0.01" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} />
          </div>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={collectNow} onChange={(e) => setCollectNow(e.target.checked)} className="h-4 w-4 rounded text-sky-600" />
            {t('Collect full fee in cash now')}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setBookOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit" loading={booking}>{t('Schedule Treatment')}</Button>
          </div>
        </form>
      </Modal>

      {/* Complete / Clinical Notes Modal */}
      <Modal
        open={!!editItem}
        onClose={() => setEditItem(null)}
        title={editItem ? `${editItem.sessionNumber} · ${editItem.procedureName}` : ''}
        size="lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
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

          <Input label={t('Anesthesia / Nerve Block Used')} value={anesthesiaUsed} onChange={(e) => setAnesthesiaUsed(e.target.value)} />
          <Textarea label={t('Clinical Procedure Notes (Working Length, Gutta Percha, Torque, Suture)')} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} rows={2} />
          <Textarea label={t('Post-Op Instructions')} value={postOpInstructions} onChange={(e) => setPostOpInstructions(e.target.value)} rows={2} />
          <Input label={t('Complications (if any)')} value={complications} onChange={(e) => setComplications(e.target.value)} />

          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={consentSigned} onChange={(e) => setConsentSigned(e.target.checked)} className="h-4 w-4 rounded text-sky-600" />
            {t('Informed Dental / Surgical Consent Signed')}
          </label>

          <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-foreground">{t('Consumable Stock Auto-Deduction (FEFO on Complete)')}</span>
              {editItem?.consumableDeducted && <Badge tone="success">{t('Deducted via FEFO')}</Badge>}
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Select
                label={t('Consumable / Implant / Kit')}
                value={consumableItemId}
                disabled={!!editItem?.consumableDeducted}
                onChange={(e) => {
                  setConsumableItemId(e.target.value);
                  if (e.target.value && !consumableQty) setConsumableQty('1');
                }}
                options={[
                  { value: '', label: t('None') },
                  ...(inventoryPage?.content ?? []).map((inv) => ({ value: String(inv.id), label: `${inv.name} (${inv.quantityOnHand} ${inv.unit})` })),
                ]}
              />
              <Input label={t('Qty Used')} type="number" min="0" step="0.01" disabled={!!editItem?.consumableDeducted} value={consumableQty} onChange={(e) => setConsumableQty(e.target.value)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditItem(null)}>{t('Close')}</Button>
            <Button type="submit" loading={savingEdit}>
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {t('Save Treatment Log')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal open={!!payItem} onClose={() => setPayItem(null)} title={t('Collect Treatment Payment')}>
        <form onSubmit={handlePay} className="space-y-4">
          <Input label={t('Amount (NPR)')} type="number" min="1" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
          <Select
            label={t('Payment Method')}
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            options={tOpts([
              { value: 'CASH', label: 'Cash' },
              { value: 'QR_ESEWA', label: 'Fonepay / eSewa QR' },
              { value: 'CARD', label: 'Card' },
            ])}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayItem(null)}>{t('Cancel')}</Button>
            <Button type="submit" loading={payBusy}>{t('Confirm Payment')}</Button>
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
          itemSubtitle={receiptItem.toothNumbers ? `FDI Tooth #${receiptItem.toothNumbers}` : receiptItem.category}
          feeAmount={receiptItem.feeAmount}
          discountAmount={receiptItem.discountAmount}
          paidAmount={receiptItem.paidAmount}
          paymentStatus={receiptItem.paymentStatus}
          paymentMethod={receiptItem.paymentMethod}
        />
      )}

      <DentalConsentPrintModal
        treatment={consentItem}
        onClose={() => setConsentItem(null)}
        onConsentSigned={() => refetch()}
      />
    </>
  );
}
