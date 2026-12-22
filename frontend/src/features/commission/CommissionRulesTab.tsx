import { useEffect, useMemo, useState } from 'react';
import { Check, Edit2, Layers, Plus, RotateCcw, Save, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { SearchInput } from '@/components/ui/SearchInput';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Alert } from '@/components/ui/Alert';
import { LoadingState, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { doctorsApi } from '@/features/doctors/api';
import { departmentsApi } from '@/features/departments/api';
import { testCatalogApi } from '@/features/catalog/api';
import { commissionApi } from './api';
import type { CatalogTestCommissionRow, CommissionCalcType, CommissionRuleRow } from './types';

type SubTab = 'catalog' | 'overrides';

interface DraftRate {
  calcType: CommissionCalcType;
  rate: string;
}

export function CommissionRulesTab({ canManage }: { canManage: boolean }) {
  const t = useT();
  const toast = useToast();
  const [subTab, setSubTab] = useState<SubTab>('catalog');

  const catalogQ = useQuery(() => commissionApi.catalogRates(), []);
  const rulesQ = useQuery(() => commissionApi.listRules(), []);
  const doctorsQ = useQuery(() => doctorsApi.list({ activeOnly: false, page: 0, size: 100 }), []);
  const deptsQ = useQuery(() => departmentsApi.list(false), []);
  const [testSearch, setTestSearch] = useState('');
  const testsQ = useQuery(
    () => testCatalogApi.list({ query: testSearch || undefined, activeOnly: true, page: 0, size: 60 }),
    [testSearch],
  );

  // ---- Test Catalog Bulk Rate Sheet state ----
  const [sheetDoctorId, setSheetDoctorId] = useState('');
  const [sheetSearch, setSheetSearch] = useState('');
  const [sheetDept, setSheetDept] = useState('');
  const [drafts, setDrafts] = useState<Record<number, DraftRate>>({});
  const [bulkType, setBulkType] = useState<CommissionCalcType>('PERCENTAGE');
  const [bulkRate, setBulkRate] = useState('10');
  const [savingSheet, setSavingSheet] = useState(false);

  const doctorRatesQ = useQuery(
    () => (sheetDoctorId ? commissionApi.listDoctorTestRates(Number(sheetDoctorId)) : Promise.resolve([])),
    [sheetDoctorId],
  );

  const doctorRateMap = useMemo(
    () => new Map((doctorRatesQ.data ?? []).map((r) => [r.labTestId, r])),
    [doctorRatesQ.data],
  );

  const selectedSheetDoctor = useMemo(
    () => (doctorsQ.data?.content ?? []).find((d) => String(d.id) === sheetDoctorId) ?? null,
    [doctorsQ.data, sheetDoctorId],
  );

  useEffect(() => {
    if (!catalogQ.data) return;
    if (sheetDoctorId && doctorRatesQ.loading) return;
    const init: Record<number, DraftRate> = {};
    for (const row of catalogQ.data) {
      if (sheetDoctorId) {
        const override = doctorRateMap.get(row.labTestId);
        init[row.labTestId] = {
          calcType: override?.calcType ?? row.commissionCalcType ?? 'PERCENTAGE',
          rate: override != null ? String(override.rateValue) : '',
        };
      } else {
        init[row.labTestId] = {
          calcType: row.commissionCalcType ?? 'PERCENTAGE',
          rate: row.commissionRate != null ? String(row.commissionRate) : '',
        };
      }
    }
    setDrafts(init);
  }, [catalogQ.data, sheetDoctorId, doctorRateMap, doctorRatesQ.loading]);

  const filteredCatalog = useMemo(() => {
    const rows = catalogQ.data ?? [];
    const q = sheetSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (sheetDept && String(r.departmentId) !== sheetDept) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.departmentName.toLowerCase().includes(q)
      );
    });
  }, [catalogQ.data, sheetSearch, sheetDept]);

  const dirtyRows = useMemo(() => {
    const rows = catalogQ.data ?? [];
    return rows.filter((r) => {
      const d = drafts[r.labTestId];
      if (!d) return false;
      const override = sheetDoctorId ? doctorRateMap.get(r.labTestId) : undefined;
      const origRate = sheetDoctorId
        ? override != null
          ? String(override.rateValue)
          : ''
        : r.commissionRate != null
          ? String(r.commissionRate)
          : '';
      const origType = sheetDoctorId
        ? (override?.calcType ?? r.commissionCalcType ?? 'PERCENTAGE')
        : (r.commissionCalcType ?? 'PERCENTAGE');
      const curRate = d.rate.trim();
      if (curRate === '' && origRate === '') return false;
      if (curRate !== origRate) return true;
      return curRate !== '' && d.calcType !== origType;
    });
  }, [catalogQ.data, drafts, sheetDoctorId, doctorRateMap]);

  const updateDraft = (labTestId: number, patch: Partial<DraftRate>) => {
    setDrafts((prev) => ({
      ...prev,
      [labTestId]: {
        calcType: prev[labTestId]?.calcType ?? 'PERCENTAGE',
        rate: prev[labTestId]?.rate ?? '',
        ...patch,
      },
    }));
  };

  const applyBulkToFiltered = () => {
    const num = Number(bulkRate);
    if (bulkRate.trim() !== '' && (!Number.isFinite(num) || num < 0 || (bulkType === 'PERCENTAGE' && num > 100))) {
      toast.error(bulkType === 'PERCENTAGE' ? t('Enter a percentage between 0 and 100') : t('Enter a valid NPR amount'));
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      for (const r of filteredCatalog) {
        next[r.labTestId] = { calcType: bulkType, rate: bulkRate.trim() };
      }
      return next;
    });
    toast.success(
      t('Applied to {count} test(s) — click Save Changes to commit', { count: filteredCatalog.length }),
    );
  };

  const resetSheet = () => {
    if (!catalogQ.data) return;
    const init: Record<number, DraftRate> = {};
    for (const row of catalogQ.data) {
      if (sheetDoctorId) {
        const override = doctorRateMap.get(row.labTestId);
        init[row.labTestId] = {
          calcType: override?.calcType ?? row.commissionCalcType ?? 'PERCENTAGE',
          rate: override != null ? String(override.rateValue) : '',
        };
      } else {
        init[row.labTestId] = {
          calcType: row.commissionCalcType ?? 'PERCENTAGE',
          rate: row.commissionRate != null ? String(row.commissionRate) : '',
        };
      }
    }
    setDrafts(init);
  };

  const saveSheet = async () => {
    if (dirtyRows.length === 0) return;
    const payload: { labTestId: number; commissionCalcType: CommissionCalcType | null; commissionRate: number | null }[] = [];
    for (const r of dirtyRows) {
      const d = drafts[r.labTestId];
      if (!d) continue;
      const raw = d.rate.trim();
      if (raw === '') {
        payload.push({ labTestId: r.labTestId, commissionCalcType: null, commissionRate: null });
      } else {
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) {
          toast.error(t('Invalid commission value on {code}', { code: r.code }));
          return;
        }
        if (d.calcType === 'PERCENTAGE' && num > 100) {
          toast.error(t('Percentage for {code} cannot exceed 100%', { code: r.code }));
          return;
        }
        payload.push({ labTestId: r.labTestId, commissionCalcType: d.calcType, commissionRate: num });
      }
    }

    setSavingSheet(true);
    try {
      if (sheetDoctorId) {
        await commissionApi.bulkUpdateDoctorTestRates(Number(sheetDoctorId), payload);
        toast.success(
          t('Saved catalog-wise commission rates for {doctor} ({count} test(s))', {
            doctor: selectedSheetDoctor?.fullName ?? 'doctor',
            count: payload.length,
          }),
        );
        doctorRatesQ.refetch();
        rulesQ.refetch();
      } else {
        await commissionApi.bulkUpdateCatalogRates(payload);
        toast.success(t('Saved test-catalog commission rates for {count} test(s)', { count: payload.length }));
        catalogQ.refetch();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to save test commission rates'));
    } finally {
      setSavingSheet(false);
    }
  };

  const calcPreview = (row: CatalogTestCommissionRow, d?: DraftRate): { comm: number | null; net: number } => {
    const raw = d?.rate.trim() ?? '';
    if (raw === '') return { comm: null, net: row.price };
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) return { comm: null, net: row.price };
    const comm = d?.calcType === 'FIXED_AMOUNT' ? val : Math.round(row.price * val) / 100;
    return { comm, net: Math.max(0, row.price - comm) };
  };

  // ---- Override Rule modal state ----
  const [modalOpen, setModalOpen] = useState(false);
  // Deleting a negotiated rate is not recoverable from this screen and silently changes what
  // every future invoice pays that doctor, so the unlabelled trash icon now asks first.
  const [deleteTarget, setDeleteTarget] = useState<CommissionRuleRow | null>(null);
  const [editing, setEditing] = useState<CommissionRuleRow | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [scopeMode, setScopeMode] = useState<'department' | 'test'>('department');
  const [departmentId, setDepartmentId] = useState('');
  const [labTestId, setLabTestId] = useState('');
  const [calcType, setCalcType] = useState<CommissionCalcType>('PERCENTAGE');
  const [rateValue, setRateValue] = useState('');
  const [appliesToReferralTests, setAppliesToReferralTests] = useState(false);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doctorOptions = useMemo(
    () => [
      { value: '', label: t('All Doctors (Organization Default)'), description: t('Applies to every referring doctor unless overridden') },
      ...(doctorsQ.data?.content ?? []).map((d) => ({
        value: String(d.id),
        label: d.fullName,
        description: [d.specialization, d.nmcNumber ? `NMC ${d.nmcNumber}` : null].filter(Boolean).join(' · '),
        badge: d.commissionRate != null ? `${d.commissionRate}%` : undefined,
      })),
    ],
    [doctorsQ.data, t],
  );

  const deptOptions = useMemo(
    () =>
      (deptsQ.data ?? []).map((d) => ({
        value: String(d.id),
        label: d.name,
        description: d.code,
      })),
    [deptsQ.data],
  );

  const testOptions = useMemo(() => {
    const list: { value: string; label: string; description?: string; badge?: string }[] = (testsQ.data?.content ?? []).map((x) => ({
      value: String(x.id),
      label: `${x.code} — ${x.name}`,
      description: `${x.departmentName} · ${formatMoney(x.price)}`,
      badge: x.type,
    }));
    if (editing?.labTestId && !list.some((o) => o.value === String(editing.labTestId))) {
      list.unshift({
        value: String(editing.labTestId),
        label: `${editing.labTestCode ?? ''} — ${editing.labTestName ?? `Test #${editing.labTestId}`}`,
        description: t('Currently assigned'),
        badge: 'CURRENT',
      });
    }
    return list;
  }, [testsQ.data, editing, t]);

  const openCreate = () => {
    setEditing(null);
    setDoctorId('');
    setScopeMode('department');
    setDepartmentId('');
    setLabTestId('');
    setCalcType('PERCENTAGE');
    setRateValue('15');
    setAppliesToReferralTests(false);
    setActive(true);
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (r: CommissionRuleRow) => {
    setEditing(r);
    setDoctorId(r.doctorId ? String(r.doctorId) : '');
    setScopeMode(r.labTestId ? 'test' : 'department');
    setDepartmentId(r.departmentId ? String(r.departmentId) : '');
    setLabTestId(r.labTestId ? String(r.labTestId) : '');
    setCalcType(r.calcType);
    setRateValue(String(r.rateValue));
    setAppliesToReferralTests(r.appliesToReferralTests);
    setActive(r.active);
    setNotes(r.notes ?? '');
    setError(null);
    setModalOpen(true);
  };

  const saveRule = async () => {
    const numVal = Number(rateValue);
    if (!Number.isFinite(numVal) || numVal < 0) {
      setError(t('Rate value must be 0 or greater'));
      return;
    }
    if (calcType === 'PERCENTAGE' && numVal > 100) {
      setError(t('Percentage rate cannot exceed 100%'));
      return;
    }
    if (scopeMode === 'department' && !departmentId) {
      setError(t('Please select a department'));
      return;
    }
    if (scopeMode === 'test' && !labTestId) {
      setError(t('Please select a lab test'));
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      doctorId: doctorId ? Number(doctorId) : null,
      departmentId: scopeMode === 'department' && departmentId ? Number(departmentId) : null,
      labTestId: scopeMode === 'test' && labTestId ? Number(labTestId) : null,
      calcType,
      rateValue: numVal,
      appliesToReferralTests,
      active,
      notes: notes.trim() || undefined,
    };
    try {
      if (editing) {
        await commissionApi.updateRule(editing.id, payload);
        toast.success(t('Commission rule updated'));
      } else {
        await commissionApi.createRule(payload);
        toast.success(t('Commission rule created'));
      }
      setModalOpen(false);
      rulesQ.refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Unable to save rule'));
    } finally {
      setSaving(false);
    }
  };

  const removeRule = async (r: CommissionRuleRow) => {
    try {
      await commissionApi.deleteRule(r.id);
      toast.success(t('Rule deleted'));
      rulesQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to delete rule'));
      // Rethrown so ConfirmDialog keeps the message up instead of closing as though it worked.
      throw err;
    }
  };

  const priorityLabel = (r: CommissionRuleRow): string => {
    if (r.doctorId && r.labTestId) return 'P1 · Doctor + Test';
    if (r.doctorId && r.departmentId) return 'P2 · Doctor + Dept';
    if (!r.doctorId && r.labTestId) return 'P3 · Org + Test';
    return 'P5 · Org + Dept';
  };

  const configuredCatalogCount = (catalogQ.data ?? []).filter((r) => r.commissionRate != null).length;

  return (
    <div className="space-y-4">
      {/* Precedence Explainer + Sub-Tab Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/40 px-4 py-3 text-xs text-muted">
        <div className="flex items-start gap-2.5 max-w-3xl">
          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="font-semibold text-foreground">{t('6-Level Test-Wise Commission Resolution')}</p>
            <p className="mt-0.5 leading-relaxed">
              <strong>P1</strong> Doctor + Test → <strong>P2</strong> Doctor + Dept → <strong>P3</strong> Org + Test Rule →{' '}
              <strong className="text-primary">P4 Test Catalog Rate</strong> → <strong>P5</strong> Org + Dept Rule →{' '}
              <strong>P6</strong> Doctor Default %. Enter <strong>0</strong> on any test to explicitly exclude it from commission.
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'catalog' ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
            {t('Test Catalog Rate Sheet')} ({configuredCatalogCount}/{catalogQ.data?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('overrides')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'overrides' ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden />
            {t('Doctor & Dept Overrides')} ({rulesQ.data?.length ?? 0})
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: TEST CATALOG COMMISSION RATE SHEET */}
      {subTab === 'catalog' && (
        <Card>
          <div className="space-y-3 border-b border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="w-full sm:w-64">
                  <Select
                    size="sm"
                    value={sheetDoctorId}
                    onChange={(e) => setSheetDoctorId(e.target.value)}
                    options={[
                      { value: '', label: t('All Doctors (Catalog Default)') },
                      ...(doctorsQ.data?.content ?? []).map((d) => ({
                        value: String(d.id),
                        label: `${d.fullName}${d.commissionRate != null ? ` (Default ${d.commissionRate}%)` : ''}`,
                      })),
                    ]}
                  />
                </div>
                <div className="w-full sm:w-56">
                  <SearchInput
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                    placeholder={t('Search CBC, Lipid, LFT, department…')}
                  />
                </div>
                <div className="w-full sm:w-48">
                  <Select
                    size="sm"
                    value={sheetDept}
                    onChange={(e) => setSheetDept(e.target.value)}
                    options={[
                      { value: '', label: t('All Departments') },
                      ...(deptsQ.data ?? []).map((d) => ({ value: String(d.id), label: d.name })),
                    ]}
                  />
                </div>
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  {dirtyRows.length > 0 && (
                    <Button variant="secondary" size="sm" onClick={resetSheet} disabled={savingSheet}>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                      {t('Discard')}
                    </Button>
                  )}
                  <Button size="sm" onClick={saveSheet} loading={savingSheet} disabled={dirtyRows.length === 0}>
                    <Save className="h-3.5 w-3.5" aria-hidden />
                    {dirtyRows.length > 0
                      ? t('Save {count} Change(s)', { count: dirtyRows.length })
                      : t('All Saved')}
                  </Button>
                </div>
              )}
            </div>

            {/* Bulk Quick-Apply Helper Bar */}
            {canManage && filteredCatalog.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
                  <span>
                    {t('Bulk fill {count} shown test(s):', { count: filteredCatalog.length })}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-32">
                    <Select
                      size="sm"
                      value={bulkType}
                      onChange={(e) => setBulkType(e.target.value as CommissionCalcType)}
                      options={[
                        { value: 'PERCENTAGE', label: '% of Net Bill' },
                        { value: 'FIXED_AMOUNT', label: 'Fixed NPR' },
                      ]}
                    />
                  </div>
                  <div className="w-24">
                    <Input
                      inputSize="sm"
                      type="number"
                      step="any"
                      min={0}
                      placeholder="10"
                      value={bulkRate}
                      onChange={(e) => setBulkRate(e.target.value)}
                    />
                  </div>
                  <Button size="sm" variant="secondary" type="button" onClick={applyBulkToFiltered}>
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    {t('Apply to Filtered')}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {catalogQ.loading && !catalogQ.data ? (
            <LoadingState />
          ) : catalogQ.error ? (
            <ErrorState message={catalogQ.error} onRetry={catalogQ.refetch} />
          ) : filteredCatalog.length === 0 ? (
            <EmptyState title={t('No matching tests')} message={t('Adjust your search or department filter.')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-label uppercase text-muted">
                    <th className="px-4 py-2.5">{t('Test (Catalog)')}</th>
                    <th className="px-4 py-2.5">{t('Department')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Test Price')}</th>
                    <th className="px-4 py-2.5 w-44">{t('Calc Type')}</th>
                    <th className="px-4 py-2.5 w-36">{t('Rate (% / NPR)')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Est. Comm.')}</th>
                    <th className="px-4 py-2.5 text-right">{t('Lab Keeps')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCatalog.map((row) => {
                    const d = drafts[row.labTestId] ?? { calcType: 'PERCENTAGE' as CommissionCalcType, rate: '' };
                    const isDirty = dirtyRows.some((x) => x.labTestId === row.labTestId);
                    const preview = calcPreview(row, d);
                    return (
                      <tr
                        key={row.labTestId}
                        className={`border-b border-border last:border-0 transition-colors ${
                          isDirty ? 'bg-primary/[0.04]' : 'hover:bg-surface-muted/30'
                        }`}
                      >
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-primary">{row.code}</span>
                            <span className="font-medium text-foreground">{row.name}</span>
                            {row.referral && <Badge tone="warning">{t('Outsourced')}</Badge>}
                            {isDirty && <Badge tone="info">{t('Edited')}</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-xs text-muted">{row.departmentName}</td>
                        <td className="px-4 py-2 text-right font-medium tabular-nums">{formatMoney(row.price)}</td>
                        <td className="px-4 py-2">
                          <Select
                            size="sm"
                            disabled={!canManage}
                            value={d.calcType}
                            onChange={(e) =>
                              updateDraft(row.labTestId, { calcType: e.target.value as CommissionCalcType })
                            }
                            options={[
                              { value: 'PERCENTAGE', label: t('Percentage (%)') },
                              { value: 'FIXED_AMOUNT', label: t('Fixed (NPR)') },
                            ]}
                          />
                        </td>
                        <td className="px-4 py-2">
                          <Input
                            inputSize="sm"
                            type="number"
                            step="any"
                            min={0}
                            max={d.calcType === 'PERCENTAGE' ? 100 : undefined}
                            disabled={!canManage}
                            placeholder={t('Defer')}
                            value={d.rate}
                            onChange={(e) => updateDraft(row.labTestId, { rate: e.target.value })}
                            className="text-right tabular-nums"
                          />
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {preview.comm == null ? (
                            <span className="text-xs text-muted">
                              {sheetDoctorId
                                ? row.commissionRate != null
                                  ? t('Catalog: {val}', {
                                      val:
                                        row.commissionCalcType === 'FIXED_AMOUNT'
                                          ? formatMoney(row.commissionRate)
                                          : `${row.commissionRate}%`,
                                    })
                                  : selectedSheetDoctor?.commissionRate != null
                                    ? t('Doctor default: {rate}%', { rate: selectedSheetDoctor.commissionRate })
                                    : t('No default')
                                : t('Dept / Doctor default')}
                            </span>
                          ) : preview.comm === 0 ? (
                            <Badge tone="danger">NPR 0 (Excl.)</Badge>
                          ) : (
                            <span className="font-semibold text-warning">{formatMoney(preview.comm)}</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-xs font-medium text-success">
                          {formatMoney(preview.net)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* SUB-TAB 2: DOCTOR & DEPARTMENT OVERRIDE RULES */}
      {subTab === 'overrides' && (
        <div className="space-y-3">
          {canManage && (
            <div className="flex justify-end">
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Add Doctor / Dept Override Rule')}
              </Button>
            </div>
          )}

          <Card>
            {rulesQ.loading && !rulesQ.data ? (
              <LoadingState />
            ) : rulesQ.error ? (
              <ErrorState message={rulesQ.error} onRetry={rulesQ.refetch} />
            ) : rulesQ.data && rulesQ.data.length === 0 ? (
              <EmptyState
                title={t('No doctor or department override rules yet')}
                message={t(
                  'Use overrides when a specific VIP doctor gets a custom rate on a test/department, or to set a department-wide fallback.',
                )}
                action={canManage ? <Button onClick={openCreate}>{t('Add Override Rule')}</Button> : undefined}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-label uppercase text-muted">
                      <th className="px-4 py-2.5">{t('Priority')}</th>
                      <th className="px-4 py-2.5">{t('Doctor Scope')}</th>
                      <th className="px-4 py-2.5">{t('Target (Dept / Test)')}</th>
                      <th className="px-4 py-2.5">{t('Rate / Fixed Fee')}</th>
                      <th className="px-4 py-2.5">{t('Outsourced')}</th>
                      <th className="px-4 py-2.5">{t('Status')}</th>
                      {canManage && <th className="px-4 py-2.5 text-right">{t('Actions')}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rulesQ.data?.map((r) => (
                      <tr key={r.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-2.5">
                          <Badge tone={r.doctorId ? 'info' : 'neutral'}>{priorityLabel(r)}</Badge>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-foreground">
                          {r.doctorName ?? <span className="text-muted">{t('All Doctors (Org Default)')}</span>}
                        </td>
                        <td className="px-4 py-2.5">
                          {r.labTestId ? (
                            <div>
                              <span className="font-mono text-xs text-primary">{r.labTestCode}</span>{' '}
                              <span className="font-medium">{r.labTestName}</span>
                            </div>
                          ) : (
                            <span className="font-medium">{r.departmentName}</span>
                          )}
                          {r.notes && <p className="text-xs text-muted">{r.notes}</p>}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">
                          {r.rateValue === 0 ? (
                            <Badge tone="danger">0% (Excluded)</Badge>
                          ) : r.calcType === 'FIXED_AMOUNT' ? (
                            <Badge tone="success">{formatMoney(r.rateValue)} / test</Badge>
                          ) : (
                            <span>{r.rateValue}%</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted">
                          {r.appliesToReferralTests || r.labTestId ? t('Included') : t('Excluded')}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge tone={r.active ? 'success' : 'neutral'}>{t(r.active ? 'Active' : 'Inactive')}</Badge>
                        </td>
                        {canManage && (
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>
                                <Edit2 className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                aria-label={t('Delete this commission rule')}
                                onClick={() => setDeleteTarget(r)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('Edit Commission Rule') : t('New Tiered Commission Rule')}
        description={t('Configure percentage or fixed NPR referral rules by doctor, department, or specific lab test.')}
        icon={<Layers className="h-4 w-4" />}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button onClick={saveRule} loading={saving}>
              {editing ? t('Save Rule') : t('Create Rule')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}

          <Combobox
            label={t('Doctor (leave as All Doctors for org-wide rule)')}
            options={doctorOptions}
            value={doctorId}
            onChange={setDoctorId}
            clearable={false}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setScopeMode('department')}
              className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                scopeMode === 'department'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface text-muted hover:text-foreground'
              }`}
            >
              {t('Department-Wide Rule')}
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('test')}
              className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                scopeMode === 'test'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface text-muted hover:text-foreground'
              }`}
            >
              {t('Specific Lab Test Rule')}
            </button>
          </div>

          {scopeMode === 'department' ? (
            <Combobox
              label={t('Department')}
              placeholder={t('Select department…')}
              options={deptOptions}
              value={departmentId}
              onChange={setDepartmentId}
              clearable={false}
            />
          ) : (
            <Combobox
              label={t('Lab Test')}
              placeholder={t('Search test by code or name…')}
              options={testOptions}
              value={labTestId}
              onChange={setLabTestId}
              onSearchChange={setTestSearch}
              loading={testsQ.loading}
              clearable={false}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Calculation Type')}
              options={[
                { value: 'PERCENTAGE', label: t('Percentage (%) of net taxable') },
                { value: 'FIXED_AMOUNT', label: t('Fixed Amount (NPR per test)') },
              ]}
              value={calcType}
              onChange={(e) => setCalcType(e.target.value as CommissionCalcType)}
            />
            <Input
              label={calcType === 'PERCENTAGE' ? t('Rate (%)') : t('Fixed Amount (NPR)')}
              type="number"
              step="any"
              min={0}
              max={calcType === 'PERCENTAGE' ? 100 : undefined}
              value={rateValue}
              onChange={(e) => setRateValue(e.target.value)}
              hint={t('Enter 0 to exclude this target from commission')}
            />
          </div>

          <Input
            label={t('Notes (optional)')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Biochemistry high-margin tier / Exclude Histopathology"
          />

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border accent-primary"
                checked={appliesToReferralTests}
                onChange={(e) => setAppliesToReferralTests(e.target.checked)}
              />
              <span>{t('Also apply this rule to outsourced / referral tests')}</span>
            </label>
            {editing && (
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-border accent-primary"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                <span>{t('Rule is active')}</span>
              </label>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await removeRule(deleteTarget);
        }}
        title={t('Delete this commission rule?')}
        message={
          deleteTarget
            ? t(
                '{doctor} · {target} · {rate}. Future invoices fall back to the next rule in the precedence order, which may pay a different amount. Commission already accrued on past invoices is not touched.',
                {
                  doctor: deleteTarget.doctorName ?? t('All Doctors (Org Default)'),
                  target:
                    deleteTarget.labTestName ?? deleteTarget.departmentName ?? t('All departments'),
                  rate:
                    deleteTarget.calcType === 'FIXED_AMOUNT'
                      ? `${formatMoney(deleteTarget.rateValue)} / test`
                      : `${deleteTarget.rateValue}%`,
                },
              )
            : ''
        }
        confirmLabel={t('Delete rule')}
        tone="danger"
      />
    </div>
  );
}
