import { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, FileText, Plus, Printer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print/PrintLetterhead';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import type { DentalCatalogItem, DentalVisit } from './types';

export interface TreatmentQuoteItem {
  id: string;
  phase: 1 | 2 | 3;
  procedureId?: number | null;
  procedureName: string;
  category: string;
  toothNumbers: string;
  qty: number;
  unitFee: number;
  discount: number;
  approved: boolean;
  scheduled?: boolean;
}

export interface TreatmentQuoteState {
  items: TreatmentQuoteItem[];
  patientApproved: boolean;
  approvedAt?: string;
  notes?: string;
}

export function parseTreatmentQuote(raw: string | null | undefined): TreatmentQuoteState {
  if (!raw) return { items: [], patientApproved: false };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) {
      return {
        items: parsed.items,
        patientApproved: Boolean(parsed.patientApproved),
        approvedAt: parsed.approvedAt,
        notes: parsed.notes,
      };
    }
  } catch {
    // ignore malformed json
  }
  return { items: [], patientApproved: false };
}

const PHASE_META: Record<1 | 2 | 3, { label: string; color: string }> = {
  1: { label: 'Phase 1 · Urgent & Pain Relief', color: 'bg-rose-500' },
  2: { label: 'Phase 2 · Restorative & Endodontics', color: 'bg-primary' },
  3: { label: 'Phase 3 · Prosthetics, Implants & Ortho', color: 'bg-emerald-500' },
};

export function TreatmentPlanQuotePanel({
  visit,
  catalog,
  value,
  onChange,
  canEdit,
  onScheduleApproved,
  scheduling,
}: {
  visit: DentalVisit;
  catalog: DentalCatalogItem[];
  value: TreatmentQuoteState;
  onChange: (next: TreatmentQuoteState) => void;
  canEdit: boolean;
  onScheduleApproved: (items: TreatmentQuoteItem[]) => Promise<void>;
  scheduling: boolean;
}) {
  const t = useT();
  const [phase, setPhase] = useState<1 | 2 | 3>(2);
  const [selectedProcId, setSelectedProcId] = useState('');
  const [toothNumbers, setToothNumbers] = useState('');
  const [qty, setQty] = useState('1');
  const [discount, setDiscount] = useState('0');
  const [printOpen, setPrintOpen] = useState(false);

  const totals = useMemo(() => {
    let gross = 0;
    let totalDiscount = 0;
    const byPhase: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
    for (const item of value.items) {
      const lineGross = item.unitFee * item.qty;
      const lineNet = Math.max(0, lineGross - item.discount);
      gross += lineGross;
      totalDiscount += item.discount;
      byPhase[item.phase] += lineNet;
    }
    const net = Math.max(0, gross - totalDiscount);
    const approvedPending = value.items.filter((i) => i.approved && !i.scheduled);
    return { gross, totalDiscount, net, byPhase, approvedPending };
  }, [value.items]);

  const handleAddItem = () => {
    const proc = catalog.find((c) => String(c.id) === selectedProcId);
    if (!proc) return;
    const newItem: TreatmentQuoteItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      phase,
      procedureId: proc.id,
      procedureName: proc.name,
      category: proc.category,
      toothNumbers: toothNumbers.trim(),
      qty: Math.max(1, Number(qty) || 1),
      unitFee: proc.packagePrice ?? proc.unitPrice,
      discount: Math.max(0, Number(discount) || 0),
      approved: true,
      scheduled: false,
    };
    onChange({ ...value, items: [...value.items, newItem] });
    setSelectedProcId('');
    setToothNumbers('');
    setQty('1');
    setDiscount('0');
  };

  const handleRemove = (id: string) => {
    onChange({ ...value, items: value.items.filter((i) => i.id !== id) });
  };

  const handleToggleItemApproval = (id: string) => {
    onChange({
      ...value,
      items: value.items.map((i) => (i.id === id ? { ...i, approved: !i.approved } : i)),
    });
  };

  const handleTogglePatientApproval = () => {
    const nextApproved = !value.patientApproved;
    onChange({
      ...value,
      patientApproved: nextApproved,
      approvedAt: nextApproved ? new Date().toISOString() : undefined,
    });
  };

  const handlePrint = () => {
    setPrintOpen(true);
    window.setTimeout(() => window.print(), 120);
  };

  return (
    <div className="space-y-4">
      {/* Summary + Phase Allocation Bar Chart */}
      <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-foreground">{t('Itemized Treatment Plan & Financial Quote')}</h3>
              {value.patientApproved ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> {t('Patient Approved')}
                </span>
              ) : (
                <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {t('Draft Estimate')}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('Build phased dental estimates, print patient quote, and convert approved items into scheduled treatments.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {value.items.length > 0 && (
              <Button size="sm" variant="secondary" onClick={handlePrint} className="gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" />
                {t('Print A4 Quote')}
              </Button>
            )}
            {canEdit && value.items.length > 0 && (
              <Button size="sm" variant="secondary" onClick={handleTogglePatientApproval} className="gap-1.5 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {value.patientApproved ? t('Revoke Approval') : t('Mark Patient Approved')}
              </Button>
            )}
            {canEdit && totals.approvedPending.length > 0 && visit.patientId && (
              <Button
                size="sm"
                variant="primary"
                loading={scheduling}
                onClick={() => onScheduleApproved(totals.approvedPending)}
                className="gap-1.5 text-xs"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                {t('Schedule Approved ({n})', { n: totals.approvedPending.length })}
              </Button>
            )}
          </div>
        </div>

        {/* Phase Allocation Proportional Bar */}
        {totals.net > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-muted">
              {([1, 2, 3] as const).map((ph) => {
                const pct = (totals.byPhase[ph] / totals.net) * 100;
                if (pct <= 0) return null;
                return <div key={ph} className={PHASE_META[ph].color} style={{ width: `${pct}%` }} />;
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
              <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                {([1, 2, 3] as const).map((ph) => (
                  <span key={ph} className="inline-flex items-center gap-1.5">
                    <span className={cn('h-2 w-2 rounded-full', PHASE_META[ph].color)} />
                    P{ph}: <strong className="text-foreground">{formatMoney(totals.byPhase[ph])}</strong>
                  </span>
                ))}
              </div>
              <div className="font-mono text-xs font-bold text-foreground">
                {t('Total Estimate')}: {formatMoney(totals.net)}
                {totals.totalDiscount > 0 && (
                  <span className="ml-1.5 text-[11px] font-normal text-emerald-600 dark:text-emerald-400">
                    ({t('Saved')} {formatMoney(totals.totalDiscount)})
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add Procedure to Quote */}
      {canEdit && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-foreground">{t('Phase')}</label>
              <select
                value={phase}
                onChange={(e) => setPhase(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full h-9 rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                <option value={1}>{t('Phase 1 · Urgent')}</option>
                <option value={2}>{t('Phase 2 · Restorative / RCT')}</option>
                <option value={3}>{t('Phase 3 · Prosthetics / Ortho')}</option>
              </select>
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-semibold text-foreground">{t('Procedure')}</label>
              <select
                value={selectedProcId}
                onChange={(e) => setSelectedProcId(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                <option value="">{t('Select from dental catalog...')}</option>
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({formatMoney(c.packagePrice ?? c.unitPrice)})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Input label={t('Tooth #')} placeholder="36" value={toothNumbers} onChange={(e) => setToothNumbers(e.target.value)} />
            </div>
            <div className="sm:col-span-1">
              <Input label={t('Qty')} type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="primary"
                disabled={!selectedProcId}
                onClick={handleAddItem}
                className="w-full h-9 gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('Add Line')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Quote Line Table */}
      <div className="rounded-xl border border-border bg-surface overflow-hidden">
        {value.items.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-2">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted text-muted-foreground">
              <FileText className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-foreground">{t('No quote items added yet')}</p>
            <p className="text-xs text-muted-foreground">
              {t('Select procedures above to create a clear, phased cost estimate for the patient. Remember to Save EMR.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-2.5 px-3">{t('Phase')}</th>
                  <th className="py-2.5 px-3">{t('Procedure')}</th>
                  <th className="py-2.5 px-3">{t('Tooth')}</th>
                  <th className="py-2.5 px-3 text-right">{t('Qty × Fee')}</th>
                  <th className="py-2.5 px-3 text-right">{t('Net')}</th>
                  <th className="py-2.5 px-3 text-center">{t('Approved')}</th>
                  {canEdit && <th className="py-2.5 px-3 text-right" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {value.items.map((item) => {
                  const lineNet = Math.max(0, item.unitFee * item.qty - item.discount);
                  return (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                          <span className={cn('h-2 w-2 rounded-full', PHASE_META[item.phase].color)} />
                          P{item.phase}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-foreground">{item.procedureName}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {item.category.replace(/_/g, ' ')}
                          {item.scheduled ? ` · ${t('Scheduled')}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">{item.toothNumbers ? `#${item.toothNumbers}` : '—'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted-foreground">
                        {item.qty} × {formatMoney(item.unitFee)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-foreground tabular-nums">
                        {formatMoney(lineNet)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={item.approved}
                          disabled={!canEdit}
                          onChange={() => handleToggleItemApproval(item.id)}
                          className="h-4 w-4 accent-emerald-600 cursor-pointer"
                        />
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemove(item.id)}
                            className="text-muted-foreground hover:text-rose-600 cursor-pointer"
                            title={t('Remove line')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable A4 Treatment Plan Quotation */}
      {printOpen && (
        <PrintPortal>
          <div className="p-6 text-black bg-white space-y-4">
            <PrintLetterhead
              documentTitle={t('Dental Treatment Estimate')}
              documentSubtitle={`${visit.visitNumber} · ${visit.visitDate}`}
            />
            <div className="grid grid-cols-2 gap-3 rounded border border-gray-300 bg-gray-50 p-3 text-xs">
              <div><span className="text-gray-500">Patient:</span> <strong>{visit.patientName}</strong></div>
              <div><span className="text-gray-500">MRN:</span> <strong className="font-mono">{visit.patientMrn || 'WALK-IN'}</strong></div>
              <div><span className="text-gray-500">Dental Surgeon:</span> <strong>{visit.doctorName}</strong></div>
              <div><span className="text-gray-500">Estimate Date:</span> <strong>{visit.visitDate}</strong></div>
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-gray-800 text-left text-[10px] uppercase">
                  <th className="py-1.5">Phase</th>
                  <th className="py-1.5">Procedure</th>
                  <th className="py-1.5">Tooth</th>
                  <th className="py-1.5 text-right">Qty</th>
                  <th className="py-1.5 text-right">Fee</th>
                  <th className="py-1.5 text-right">Net Total</th>
                </tr>
              </thead>
              <tbody>
                {value.items.map((it) => (
                  <tr key={it.id} className="border-b border-gray-200">
                    <td className="py-1.5 font-semibold">Phase {it.phase}</td>
                    <td className="py-1.5">{it.procedureName}</td>
                    <td className="py-1.5 font-mono">{it.toothNumbers || '—'}</td>
                    <td className="py-1.5 text-right font-mono">{it.qty}</td>
                    <td className="py-1.5 text-right font-mono">{formatMoney(it.unitFee)}</td>
                    <td className="py-1.5 text-right font-mono font-semibold">
                      {formatMoney(Math.max(0, it.unitFee * it.qty - it.discount))}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-800 font-bold">
                  <td colSpan={5} className="py-2 text-right">Estimated Grand Total</td>
                  <td className="py-2 text-right font-mono">{formatMoney(totals.net)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="mt-10 grid grid-cols-2 gap-10 pt-6 text-xs">
              <div>
                <div className="h-10 border-b border-gray-400" />
                <div className="mt-1 font-semibold">Patient Acceptance Signature & Date</div>
              </div>
              <div className="text-right">
                <div className="h-10 border-b border-gray-400" />
                <div className="mt-1 font-semibold">{visit.doctorName} · Dental Surgeon</div>
              </div>
            </div>
          </div>
        </PrintPortal>
      )}
    </div>
  );
}
