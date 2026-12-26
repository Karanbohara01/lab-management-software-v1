import { useMemo, useState } from 'react';
import { FileText, MessageCircle, Plus, Printer, Trash2 } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { useBranding } from '@/hooks/useBranding';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';
import { computePackageSavings } from './dermPresets';
import { buildWhatsAppUrl } from './dermScoring';
import type { DermCatalogItem } from './types';

interface QuoteLine {
  id: string;
  name: string;
  category: string;
  sessions: number;
  unitPrice: number;
  usePackage: boolean;
  packagePrice: number | null;
}

export function DermQuoteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const { branding } = useBranding();
  const { data: catalog } = useQuery(() => (open ? dermatologyApi.catalog.list({ activeOnly: true }) : Promise.resolve([])), [open]);

  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [selectedProcId, setSelectedProcId] = useState('');
  const [lines, setLines] = useState<QuoteLine[]>([]);
  const [includeTransplant, setIncludeTransplant] = useState(false);
  const [transplantGrafts, setTransplantGrafts] = useState('2500');
  const [transplantRate, setTransplantRate] = useState('55');
  const [discountPct, setDiscountPct] = useState('0');
  const [installments, setInstallments] = useState('2');
  const [validDays, setValidDays] = useState('14');
  const [notes, setNotes] = useState('Includes complimentary baseline dermoscopy & post-procedure sun-care guidance.');

  const addCatalogLine = () => {
    const item = (catalog ?? []).find((c: DermCatalogItem) => String(c.id) === selectedProcId);
    if (!item) return;
    setLines((prev) => [
      ...prev,
      {
        id: `${item.id}-${Date.now()}`,
        name: item.name,
        category: item.category,
        sessions: item.defaultSessions || 1,
        unitPrice: Number(item.unitPrice || 0),
        usePackage: Boolean(item.packagePrice && item.defaultSessions > 1),
        packagePrice: item.packagePrice != null ? Number(item.packagePrice) : null,
      },
    ]);
    setSelectedProcId('');
  };

  const totals = useMemo(() => {
    let regularSum = 0;
    let packageSum = 0;
    for (const l of lines) {
      const reg = l.unitPrice * Math.max(1, l.sessions);
      regularSum += reg;
      packageSum += l.usePackage && l.packagePrice != null ? l.packagePrice : reg;
    }
    const htTotal = includeTransplant ? Math.max(0, Number(transplantGrafts) || 0) * Math.max(0, Number(transplantRate) || 0) : 0;
    regularSum += htTotal;
    packageSum += htTotal;

    const packageSaved = Math.max(0, regularSum - packageSum);
    const discPct = Math.max(0, Math.min(50, Number(discountPct) || 0));
    const extraDiscount = Math.round((packageSum * discPct) / 100);
    const netTotal = Math.max(0, packageSum - extraDiscount);
    const parts = Math.max(1, Math.min(6, Number(installments) || 1));
    const perInstallment = Math.ceil(netTotal / parts);
    return { regularSum, packageSum, packageSaved, extraDiscount, netTotal, parts, perInstallment, htTotal };
  }, [lines, includeTransplant, transplantGrafts, transplantRate, discountPct, installments]);

  const resolvedPatient = selectedPatient?.fullName || patientName.trim() || 'Valued Patient';
  const resolvedPhone = selectedPatient?.phone || patientPhone.trim();
  const validUntilDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + Math.max(1, Number(validDays) || 14));
    return d.toISOString().slice(0, 10);
  }, [validDays]);

  const handleWhatsAppShare = () => {
    const rows: string[] = [];
    rows.push(`Namaste ${resolvedPatient},`);
    rows.push(`Here is your personalized *Dermatology & Aesthetic Treatment Estimate* from *${branding?.name || 'Skin, Hair & Laser Hospital'}*:`);
    rows.push('');
    for (const l of lines) {
      const price = l.usePackage && l.packagePrice != null ? l.packagePrice : l.unitPrice * l.sessions;
      rows.push(`• ${l.name} (${l.sessions} ${l.sessions > 1 ? 'sessions' : 'session'}${l.usePackage ? ' Package' : ''}): ${formatMoney(price)}`);
    }
    if (includeTransplant && totals.htTotal > 0) {
      rows.push(`• FUE / DHI Hair Transplant (${Number(transplantGrafts).toLocaleString()} grafts @ NPR ${transplantRate}/graft): ${formatMoney(totals.htTotal)}`);
    }
    rows.push('');
    if (totals.packageSaved > 0) rows.push(`*Package Savings:* ${formatMoney(totals.packageSaved)}`);
    if (totals.extraDiscount > 0) rows.push(`*Special Discount (${discountPct}%):* -${formatMoney(totals.extraDiscount)}`);
    rows.push(`*Net Estimate:* ${formatMoney(totals.netTotal)}`);
    if (totals.parts > 1) {
      rows.push(`*Installment Plan:* ${totals.parts} installments × ${formatMoney(totals.perInstallment)}`);
    }
    rows.push(`Valid until: ${validUntilDate}`);
    if (notes.trim()) {
      rows.push('');
      rows.push(notes.trim());
    }
    window.open(buildWhatsAppUrl(resolvedPhone, rows.join('\n')), '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Aesthetic Package Quotation & Cost Estimator')}
      description={t('Build a branded A4 treatment estimate with single vs. package savings and installment schedule.')}
      icon={<FileText className="h-4 w-4 text-primary" aria-hidden />}
      size="xl"
    >
      <div className="space-y-4">
        {/* Builder Controls (hidden in print) */}
        <div className="space-y-3 rounded-xl border border-border bg-surface-muted/35 p-3.5 print:hidden">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Patient')}</label>
              {selectedPatient ? (
                <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-surface px-3 py-1.5 text-xs">
                  <span className="truncate font-semibold text-foreground">
                    {selectedPatient.fullName} <span className="font-mono text-primary">({selectedPatient.mrn})</span>
                  </span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>{t('Change')}</Button>
                </div>
              ) : (
                <PatientPicker onSelect={(p) => { setSelectedPatient(p); setPatientName(p.fullName); setPatientPhone(p.phone ?? ''); }} />
              )}
            </div>
            {!selectedPatient ? (
              <Input label={t('Or Walk-In Name')} value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="Patient name" />
            ) : (
              <Input label={t('WhatsApp / Phone')} value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} />
            )}
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Add Procedure / Laser / PRP Package')}</label>
              <select
                value={selectedProcId}
                onChange={(e) => setSelectedProcId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
              >
                <option value="">{t('Select procedure from catalog…')}</option>
                {(catalog ?? []).map((c: DermCatalogItem) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} · {formatMoney(c.unitPrice)}/sess{c.packagePrice ? ` (Pkg ${c.defaultSessions}x: ${formatMoney(c.packagePrice)})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <Button type="button" size="sm" onClick={addCatalogLine} disabled={!selectedProcId}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {t('Add Line')}
            </Button>
            <label className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground">
              <input type="checkbox" checked={includeTransplant} onChange={(e) => setIncludeTransplant(e.target.checked)} />
              {t('+ Hair Transplant Grafts')}
            </label>
          </div>

          {includeTransplant && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={t('Estimated Grafts (FUE / DHI)')} type="number" min="100" step="100" value={transplantGrafts} onChange={(e) => setTransplantGrafts(e.target.value)} />
              <Input label={t('Rate per Graft (NPR)')} type="number" min="10" step="5" value={transplantRate} onChange={(e) => setTransplantRate(e.target.value)} />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            <Input label={t('Extra Discount (%)')} type="number" min="0" max="50" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} />
            <Input label={t('Installments (1–6)')} type="number" min="1" max="6" value={installments} onChange={(e) => setInstallments(e.target.value)} />
            <Input label={t('Quote Valid (Days)')} type="number" min="1" max="90" value={validDays} onChange={(e) => setValidDays(e.target.value)} />
            <Input label={t('Quote Notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        {/* Printable A4 Quote Sheet */}
        <div className="rounded-xl border border-border bg-white p-6 text-slate-900 space-y-4 print:border-0 print:p-0">
          <div className="flex items-start justify-between border-b border-slate-300 pb-3">
            <div>
              <div className="text-base font-bold uppercase tracking-tight">{branding?.name || 'Dermatology, Hair & Laser Hospital'}</div>
              <div className="text-xs text-slate-600">{branding?.addressLine || ''}{branding?.phone ? ` · ${branding.phone}` : ''}</div>
            </div>
            <div className="text-right">
              <div className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-bold uppercase text-white">
                TREATMENT PLAN QUOTATION
              </div>
              <div className="mt-1 font-mono text-xs text-slate-600">Valid until: {validUntilDate}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-slate-500">Prepared For: </span>
              <strong className="text-sm">{resolvedPatient}</strong>
              {selectedPatient?.mrn && <span className="ml-1.5 font-mono text-slate-500">({selectedPatient.mrn})</span>}
            </div>
            {resolvedPhone && <div className="font-mono text-slate-600">Tel: {resolvedPhone}</div>}
          </div>

          {lines.length === 0 && !includeTransplant ? (
            <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
              {t('Select procedures above to build an itemized treatment & package estimate.')}
            </div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-300 text-left text-slate-600">
                  <th className="py-2">Treatment / Package</th>
                  <th className="py-2 text-center">Sessions</th>
                  <th className="py-2 text-center print:hidden">Pricing Mode</th>
                  <th className="py-2 text-right">Amount</th>
                  <th className="w-8 py-2 print:hidden" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lines.map((l) => {
                  const savings = computePackageSavings(l.unitPrice, l.sessions, l.packagePrice);
                  const rowTotal = l.usePackage && l.packagePrice != null ? l.packagePrice : l.unitPrice * l.sessions;
                  return (
                    <tr key={l.id}>
                      <td className="py-2">
                        <div className="font-semibold">{l.name}</div>
                        <div className="text-[11px] text-slate-500">{l.category.replace(/_/g, ' ')}</div>
                      </td>
                      <td className="py-2 text-center font-mono">
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={l.sessions}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((x) => (x.id === l.id ? { ...x, sessions: Math.max(1, Number(e.target.value) || 1) } : x)),
                            )
                          }
                          className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center font-mono text-xs print:border-0"
                        />
                      </td>
                      <td className="py-2 text-center print:hidden">
                        {l.packagePrice != null ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) => prev.map((x) => (x.id === l.id ? { ...x, usePackage: !x.usePackage } : x)))
                            }
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              l.usePackage ? 'bg-emerald-600 text-white' : 'border border-slate-300 text-slate-600'
                            }`}
                          >
                            {l.usePackage ? `Package${savings ? ` (-${savings.savedPercent}%)` : ''}` : 'Per Session'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Standard</span>
                        )}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold">{formatMoney(rowTotal)}</td>
                      <td className="py-2 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {includeTransplant && (
                  <tr>
                    <td className="py-2">
                      <div className="font-semibold">FUE / DHI Hair Transplant Surgery</div>
                      <div className="text-[11px] text-slate-500">
                        {Number(transplantGrafts).toLocaleString()} estimated grafts × NPR {transplantRate}/graft
                      </div>
                    </td>
                    <td className="py-2 text-center font-mono">1</td>
                    <td className="py-2 text-center print:hidden">
                      <Badge tone="info">Surgical</Badge>
                    </td>
                    <td className="py-2 text-right font-mono font-semibold">{formatMoney(totals.htTotal)}</td>
                    <td className="print:hidden" />
                  </tr>
                )}
              </tbody>
            </table>
          )}

          <div className="flex flex-col items-end gap-1 border-t border-slate-300 pt-3 text-xs">
            {totals.packageSaved > 0 && (
              <div className="flex w-64 justify-between text-emerald-700">
                <span>Multi-Session Package Savings:</span>
                <span className="font-mono font-semibold">-{formatMoney(totals.packageSaved)}</span>
              </div>
            )}
            {totals.extraDiscount > 0 && (
              <div className="flex w-64 justify-between text-slate-600">
                <span>Clinic Discount ({discountPct}%):</span>
                <span className="font-mono">-{formatMoney(totals.extraDiscount)}</span>
              </div>
            )}
            <div className="flex w-64 justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
              <span>Net Estimated Total:</span>
              <span className="font-mono">{formatMoney(totals.netTotal)}</span>
            </div>
            {totals.parts > 1 && totals.netTotal > 0 && (
              <div className="mt-1 rounded bg-slate-100 px-2.5 py-1 text-[11px] text-slate-700">
                Installment Option: <strong>{totals.parts}</strong> payments × <strong className="font-mono">{formatMoney(totals.perInstallment)}</strong>
              </div>
            )}
          </div>

          {notes.trim() && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700">
              <strong>Notes:</strong> {notes}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 print:hidden">
          <Button variant="secondary" onClick={onClose}>{t('Close')}</Button>
          <Button variant="secondary" onClick={handleWhatsAppShare} disabled={totals.netTotal <= 0}>
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
            {t('Send Quote on WhatsApp')}
          </Button>
          <Button onClick={() => window.print()} disabled={totals.netTotal <= 0}>
            <Printer className="h-3.5 w-3.5" aria-hidden />
            {t('Print A4 Quotation')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
