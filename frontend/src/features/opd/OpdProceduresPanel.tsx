import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  Plus,
  Printer,
  Sparkles,
  Stethoscope,
  Wallet,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useBranding } from '@/hooks/useBranding';
import { doctorsApi } from '@/features/doctors/api';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { opdApi } from './api';
import type { OpdProcedureCatalogItem, OpdProcedureOrder } from './types';

const ORDER_STATUS_TONE: Record<string, 'warning' | 'info' | 'success' | 'danger' | 'neutral'> = {
  ORDERED: 'warning',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

const CATEGORIES = [
  { value: 'NURSING', label: 'Nursing / Injection / Dressing' },
  { value: 'MINOR_SURGERY', label: 'Minor Surgery / Suturing / I&D' },
  { value: 'CARDIAC_DIAGNOSTIC', label: 'Cardiac / ECG' },
  { value: 'RESPIRATORY', label: 'Respiratory / Nebulization / O2' },
  { value: 'ORTHO', label: 'Ortho / Plaster / POP' },
  { value: 'GYNAE', label: 'Gynae / OB' },
  { value: 'ENT', label: 'ENT' },
  { value: 'OTHER', label: 'Other Procedure' },
];

export function OpdProceduresPanel({ canWrite }: { canWrite: boolean }) {
  const t = useT();
  const toast = useToast();
  const { branding } = useBranding();

  const [subTab, setSubTab] = useState<'orders' | 'catalog'>('orders');
  const [orderDate, setOrderDate] = useState('');

  const { data: orders, loading, error, refetch } = useQuery(
    () => opdApi.procedures.listOrders(orderDate || undefined),
    [orderDate],
  );
  const { data: catalog, refetch: refetchCatalog } = useQuery(
    () => opdApi.procedures.listCatalog(false),
    [],
  );
  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true, size: 100 }).catch(() => null), []);
  const doctors = doctorsPage?.content ?? [];

  // Order Procedure modal
  const [orderOpen, setOrderOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [procedureId, setProcedureId] = useState('');
  const [customProcName, setCustomProcName] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('300');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [collectNow, setCollectNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Collect payment modal
  const [payOrder, setPayOrder] = useState<OpdProcedureOrder | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payBusy, setPayBusy] = useState(false);
  const [issuingId, setIssuingId] = useState<number | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<OpdProcedureOrder | null>(null);

  // Add catalog procedure modal
  const [catOpen, setCatOpen] = useState(false);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catCategory, setCatCategory] = useState('NURSING');
  const [catDept, setCatDept] = useState('Surgery');
  const [catPrice, setCatPrice] = useState('300');
  const [catMins, setCatMins] = useState('15');
  const [savingCat, setSavingCat] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const activeCatalog = useMemo(() => (catalog ?? []).filter((c) => c.active), [catalog]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await opdApi.procedures.seedDefaults();
      toast.success(t('Seeded 15 standard clinic procedures (ECG, Dressing, Suturing, Nebulization, IV, POP…)'));
      refetchCatalog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to seed procedures'));
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const pName = selectedPatient?.fullName || walkinName.trim();
    const selectedCat = activeCatalog.find((c) => String(c.id) === procedureId);
    const procName = selectedCat?.name || customProcName.trim();
    if (!pName || !procName) {
      toast.error(t('Patient and Procedure are required'));
      return;
    }
    setSubmittingOrder(true);
    try {
      await opdApi.procedures.createOrder({
        patientId: selectedPatient?.id ?? null,
        patientName: pName,
        patientMrn: selectedPatient?.mrn,
        patientPhone: selectedPatient?.phone ?? (walkinPhone.trim() || undefined),
        procedureId: selectedCat?.id ?? null,
        procedureName: procName,
        category: selectedCat?.category ?? 'NURSING',
        departmentName: selectedCat?.departmentName ?? undefined,
        doctorId: doctorId ? Number(doctorId) : null,
        quantity: Math.max(1, Number(quantity) || 1),
        unitPrice: Math.max(0, Number(unitPrice) || 0),
        discountAmount: Math.max(0, Number(discountAmount) || 0),
        collectPaymentNow: collectNow,
        paymentMethod,
        clinicalNotes: clinicalNotes.trim() || undefined,
      });
      toast.success(t('Procedure ordered & billed'));
      setOrderOpen(false);
      setSelectedPatient(null);
      setWalkinName('');
      setWalkinPhone('');
      setProcedureId('');
      setCustomProcName('');
      setClinicalNotes('');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create procedure order'));
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCreateCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catCode.trim() || !catName.trim()) return;
    setSavingCat(true);
    try {
      await opdApi.procedures.createCatalog({
        code: catCode.trim().toUpperCase(),
        name: catName.trim(),
        category: catCategory,
        departmentName: catDept.trim() || undefined,
        unitPrice: Math.max(0, Number(catPrice) || 0),
        durationMinutes: Math.max(5, Number(catMins) || 15),
        active: true,
      });
      toast.success(t('Procedure added to clinic tariff catalog'));
      setCatOpen(false);
      setCatCode('');
      setCatName('');
      refetchCatalog();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save procedure'));
    } finally {
      setSavingCat(false);
    }
  };

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    setPayBusy(true);
    try {
      await opdApi.procedures.collectPayment(payOrder.id, {
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
      });
      toast.success(t('Payment recorded & posted to Accounting GL 4020'));
      setPayOrder(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to collect payment'));
    } finally {
      setPayBusy(false);
    }
  };

  const handleIssueInvoice = async (ord: OpdProcedureOrder) => {
    setIssuingId(ord.id);
    try {
      const updated = await opdApi.procedures.issueInvoice(ord.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD invoice'));
    } finally {
      setIssuingId(null);
    }
  };

  const handleStatusChange = async (ord: OpdProcedureOrder, next: string) => {
    try {
      await opdApi.procedures.updateStatus(ord.id, next);
      toast.success(t('Procedure marked {s}', { s: next.replace('_', ' ').toLowerCase() }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Status update failed'));
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSubTab('orders')}
                className={`rounded-md px-3 py-1.5 ${subTab === 'orders' ? 'bg-surface text-foreground shadow-xs' : 'text-muted hover:text-foreground'}`}
              >
                {t('Procedure Orders & Billing')} ({(orders ?? []).length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('catalog')}
                className={`rounded-md px-3 py-1.5 ${subTab === 'catalog' ? 'bg-surface text-foreground shadow-xs' : 'text-muted hover:text-foreground'}`}
              >
                {t('Clinic Tariff Catalog')} ({(catalog ?? []).length})
              </button>
            </div>
            {subTab === 'orders' && (
              <Input
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="w-40"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (catalog ?? []).length === 0 && (
              <Button size="sm" variant="secondary" onClick={handleSeed} loading={seeding}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {t('Seed 15 Clinic Procedures')}
              </Button>
            )}
            {canWrite && subTab === 'catalog' && (
              <Button size="sm" onClick={() => setCatOpen(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('Add Tariff Procedure')}
              </Button>
            )}
            {canWrite && subTab === 'orders' && (
              <Button size="sm" onClick={() => setOrderOpen(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('Order & Bill Procedure')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {subTab === 'catalog' ? (
        <Card className="overflow-hidden">
          {!catalog || catalog.length === 0 ? (
            <EmptyState
              title={t('No minor procedures configured yet')}
              message={t('Click "Seed 15 Clinic Procedures" to load ECG, Nebulization, Dressing, Suturing, IV, Catheterization & Plaster tariffs in 1 click.')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-muted/40 text-left uppercase text-muted">
                  <th className="w-[14%] px-3 py-2.5">{t('Code')}</th>
                  <th className="w-[34%] px-3 py-2.5">{t('Procedure Name')}</th>
                  <th className="w-[20%] px-3 py-2.5">{t('Category')}</th>
                  <th className="w-[16%] px-3 py-2.5">{t('Department')}</th>
                  <th className="w-[16%] px-3 py-2.5 text-right">{t('Tariff (NPR)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {catalog.map((c: OpdProcedureCatalogItem) => (
                  <tr key={c.id} className="hover:bg-surface-muted/35">
                    <td className="px-3 py-2.5 font-mono font-semibold text-foreground">{c.code}</td>
                    <td className="truncate px-3 py-2.5 font-semibold text-foreground" title={c.name}>{c.name}</td>
                    <td className="truncate px-3 py-2.5 text-muted">{c.category.replace(/_/g, ' ')}</td>
                    <td className="truncate px-3 py-2.5 text-muted">{c.departmentName || 'OPD'}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">{formatMoney(c.unitPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {loading ? (
            <LoadingState label={t('Loading minor procedures…')} />
          ) : error ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : !orders || orders.length === 0 ? (
            <EmptyState
              title={t('No OPD minor procedures recorded')}
              message={t('Order ECG, Nebulization, Wound Dressing, Suturing, IV Infusion, Plaster/POP or any minor clinic procedure here.')}
            />
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-border md:hidden">
                {orders.map((o) => {
                  const due = Math.max(0, Number(o.netAmount) - Number(o.paidAmount));
                  return (
                    <div key={o.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs text-muted">{o.orderNumber} · {o.orderDate}</div>
                          <div className="text-sm font-bold text-foreground">{o.patientName}</div>
                          <div className="text-xs font-medium text-foreground">{o.procedureName} (×{o.quantity})</div>
                        </div>
                        <Badge tone={ORDER_STATUS_TONE[o.status] ?? 'neutral'}>{o.status.replace('_', ' ')}</Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold">{formatMoney(o.netAmount)}</span>
                        <Badge tone={o.paymentStatus === 'PAID' ? 'success' : 'warning'}>{o.paymentStatus}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {canWrite && due > 0 && (
                          <Button size="sm" variant="secondary" onClick={() => { setPayOrder(o); setPayAmount(String(due)); }}>
                            <Wallet className="h-3.5 w-3.5" aria-hidden /> {t('Collect')}
                          </Button>
                        )}
                        {canWrite && o.status !== 'COMPLETED' && (
                          <Button size="sm" onClick={() => handleStatusChange(o, 'COMPLETED')}>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {t('Complete')}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setReceiptOrder(o)}>
                          <Printer className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Zero-Scroll Table */}
              <div className="hidden md:block">
                <table className="w-full table-fixed text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/40 text-left uppercase text-muted">
                      <th className="w-[14%] px-3 py-2.5">{t('Order #')}</th>
                      <th className="w-[18%] px-3 py-2.5">{t('Patient')}</th>
                      <th className="w-[24%] px-3 py-2.5">{t('Procedure & Dept')}</th>
                      <th className="w-[13%] px-3 py-2.5 text-right">{t('Amount / Paid')}</th>
                      <th className="w-[11%] px-3 py-2.5">{t('Status')}</th>
                      <th className="w-[20%] px-3 py-2.5 text-right">{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {orders.map((o) => {
                      const due = Math.max(0, Number(o.netAmount) - Number(o.paidAmount));
                      return (
                        <tr key={o.id} className="hover:bg-surface-muted/35">
                          <td className="px-3 py-2.5 font-mono">
                            <div className="truncate font-semibold text-foreground">{o.orderNumber}</div>
                            <div className="text-[11px] text-muted">{o.orderDate}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="truncate font-semibold text-foreground" title={o.patientName}>{o.patientName}</div>
                            <div className="truncate text-[11px] text-muted">{o.patientMrn || 'WALK-IN'}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="truncate font-semibold text-foreground" title={o.procedureName}>
                              {o.procedureName}{o.quantity > 1 ? ` ×${o.quantity}` : ''}
                            </div>
                            <div className="truncate text-[11px] text-muted">
                              {o.departmentName || o.category.replace(/_/g, ' ')}{o.doctorName ? ` · ${o.doctorName}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            <div className="font-bold text-foreground">{formatMoney(o.netAmount)}</div>
                            <div className={`text-[11px] ${due > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                              {due > 0 ? `Due ${formatMoney(due)}` : o.paymentStatus}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge tone={ORDER_STATUS_TONE[o.status] ?? 'neutral'}>{o.status.replace('_', ' ')}</Badge>
                            {o.invoiceNumber && (
                              <div className="mt-0.5 truncate font-mono text-[10px] text-primary">{o.invoiceNumber}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              {canWrite && due > 0 && (
                                <Button size="sm" variant="secondary" onClick={() => { setPayOrder(o); setPayAmount(String(due)); }}>
                                  {t('Pay')}
                                </Button>
                              )}
                              {canWrite && !o.invoiceId && o.patientId && Number(o.netAmount) > 0 && (
                                <Button size="sm" variant="secondary" loading={issuingId === o.id} onClick={() => handleIssueInvoice(o)}>
                                  <FileCheck2 className="h-3 w-3" aria-hidden />
                                  {t('IRD')}
                                </Button>
                              )}
                              {canWrite && o.status !== 'COMPLETED' && (
                                <Button size="sm" onClick={() => handleStatusChange(o, 'COMPLETED')}>
                                  {t('Done')}
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" onClick={() => setReceiptOrder(o)} title={t('Print Receipt')}>
                                <Printer className="h-3.5 w-3.5" aria-hidden />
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

      {/* Order Procedure Modal */}
      <Modal
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        title={t('Order & Bill Clinic Procedure')}
        icon={<Stethoscope className="h-4 w-4 text-primary" aria-hidden />}
        size="lg"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Registered Patient (or walk-in below)')}</label>
              {selectedPatient ? (
                <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-surface-muted/35 px-3 py-1.5 text-xs">
                  <span className="font-semibold text-foreground">{selectedPatient.fullName} ({selectedPatient.mrn})</span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>{t('Change')}</Button>
                </div>
              ) : (
                <PatientPicker onSelect={(p) => { setSelectedPatient(p); setWalkinName(p.fullName); setWalkinPhone(p.phone ?? ''); }} />
              )}
            </div>
            {!selectedPatient && (
              <>
                <Input label={t('Walk-In Patient Name')} value={walkinName} onChange={(e) => setWalkinName(e.target.value)} required />
                <Input label={t('Phone')} value={walkinPhone} onChange={(e) => setWalkinPhone(e.target.value)} />
              </>
            )}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Select Procedure from Catalog')}</label>
              <select
                value={procedureId}
                onChange={(e) => {
                  setProcedureId(e.target.value);
                  const found = activeCatalog.find((c) => String(c.id) === e.target.value);
                  if (found) {
                    setUnitPrice(String(found.unitPrice));
                    setCustomProcName(found.name);
                  }
                }}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="">{t('— Custom procedure (type below) —')}</option>
                {activeCatalog.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.code} · {c.name} ({formatMoney(c.unitPrice)})
                  </option>
                ))}
              </select>
            </div>
            {!procedureId && (
              <Input label={t('Custom Procedure Name')} value={customProcName} onChange={(e) => setCustomProcName(e.target.value)} placeholder="e.g. Dressing / ECG / Suturing" required />
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Ordering Doctor')}</label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="">{t('Walk-in / Self')}</option>
                {doctors.map((d) => (
                  <option key={d.id} value={String(d.id)}>{d.fullName}</option>
                ))}
              </select>
            </div>
            <Input label={t('Quantity')} type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <Input label={t('Unit Price (NPR)')} type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
            <Input label={t('Discount (NPR)')} type="number" min="0" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} />
            <Input label={t('Clinical Notes')} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} placeholder="Optional site / instructions" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/35 p-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-foreground">
              <input type="checkbox" checked={collectNow} onChange={(e) => setCollectNow(e.target.checked)} />
              {t('Collect Payment Now')}
            </label>
            {collectNow && (
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-8 rounded-md border border-border bg-surface px-2 text-xs text-foreground"
              >
                <option value="CASH">Cash</option>
                <option value="DIGITAL_WALLET">FonePay / QR / eSewa</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOrderOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit" loading={submittingOrder}>{t('Confirm & Bill Procedure')}</Button>
          </div>
        </form>
      </Modal>

      {/* Add Catalog Procedure Modal */}
      <Modal open={catOpen} onClose={() => setCatOpen(false)} title={t('Add Clinic Procedure Tariff')} size="md">
        <form onSubmit={handleCreateCatalog} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t('Code')} value={catCode} onChange={(e) => setCatCode(e.target.value)} placeholder="ECG-12" required />
            <Input label={t('Tariff (NPR)')} type="number" min="0" value={catPrice} onChange={(e) => setCatPrice(e.target.value)} required />
            <div className="sm:col-span-2">
              <Input label={t('Procedure Name')} value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="12-Lead ECG / Minor Dressing" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Category')}</label>
              <select value={catCategory} onChange={(e) => setCatCategory(e.target.value)} className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs">
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <Input label={t('Department')} value={catDept} onChange={(e) => setCatDept(e.target.value)} placeholder="Surgery / Cardiology" />
            <Input label={t('Duration (mins)')} type="number" min="5" value={catMins} onChange={(e) => setCatMins(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCatOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit" loading={savingCat}>{t('Save Tariff')}</Button>
          </div>
        </form>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal open={Boolean(payOrder)} onClose={() => setPayOrder(null)} title={t('Collect Procedure Payment')} size="sm">
        {payOrder && (
          <form onSubmit={handleCollect} className="space-y-3">
            <div className="text-xs text-muted">{payOrder.patientName} · {payOrder.procedureName}</div>
            <Input label={t('Amount (NPR)')} type="number" min="1" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs">
              <option value="CASH">Cash</option>
              <option value="DIGITAL_WALLET">FonePay / QR</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setPayOrder(null)}>{t('Cancel')}</Button>
              <Button type="submit" loading={payBusy}>{t('Confirm Payment')}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Procedure Receipt */}
      <Modal open={Boolean(receiptOrder)} onClose={() => setReceiptOrder(null)} title={receiptOrder ? `${t('Procedure Receipt')} · ${receiptOrder.orderNumber}` : t('Receipt')} size="sm">
        {receiptOrder && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-white p-5 text-slate-900 space-y-3 print:border-0 print:p-0">
              <div className="border-b border-slate-300 pb-2 text-center">
                <div className="text-sm font-bold uppercase">{branding?.name || 'Clinic & Hospital'}</div>
                <div className="text-[11px] text-slate-600">{branding?.addressLine || ''} {branding?.phone ? `· ${branding.phone}` : ''}</div>
                <div className="mt-1 inline-block rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white">OPD PROCEDURE RECEIPT</div>
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span className="text-slate-500">Order #:</span> <strong className="font-mono">{receiptOrder.orderNumber}</strong></div>
                <div className="flex justify-between"><span className="text-slate-500">Date:</span> <span className="font-mono">{receiptOrder.orderDate}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Patient:</span> <strong>{receiptOrder.patientName}</strong></div>
                <div className="flex justify-between"><span className="text-slate-500">Procedure:</span> <strong>{receiptOrder.procedureName} (×{receiptOrder.quantity})</strong></div>
                {receiptOrder.doctorName && <div className="flex justify-between"><span className="text-slate-500">Doctor:</span> <span>{receiptOrder.doctorName}</span></div>}
              </div>
              <div className="border-t border-slate-200 pt-2 space-y-1 text-xs">
                <div className="flex justify-between"><span>Net Payable:</span> <strong className="font-mono">{formatMoney(receiptOrder.netAmount)}</strong></div>
                <div className="flex justify-between text-emerald-700"><span>Paid ({receiptOrder.paymentMethod || 'CASH'}):</span> <strong className="font-mono">{formatMoney(receiptOrder.paidAmount)}</strong></div>
              </div>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <Button size="sm" variant="secondary" onClick={() => setReceiptOrder(null)}>{t('Close')}</Button>
              <Button size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" aria-hidden /> {t('Print Receipt')}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
