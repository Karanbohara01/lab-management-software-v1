import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FlaskConical,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import { DentalRecallModal, type RecallTarget } from './DentalRecallModal';
import type { DentalLabCase, DentalLabStage } from './types';

const STAGES: { key: DentalLabStage; label: string; dot: string; next?: DentalLabStage; nextLabel?: string }[] = [
  { key: 'IMPRESSION_TAKEN', label: 'Impression', dot: 'bg-slate-400', next: 'SENT_TO_LAB', nextLabel: 'Send to Lab' },
  { key: 'SENT_TO_LAB', label: 'Sent to Lab', dot: 'bg-sky-500', next: 'TRY_IN', nextLabel: 'Try-In' },
  { key: 'TRY_IN', label: 'Try-In', dot: 'bg-amber-500', next: 'RECEIVED', nextLabel: 'Mark Received' },
  { key: 'RECEIVED', label: 'Received', dot: 'bg-indigo-500', next: 'SEATED', nextLabel: 'Seat Prosthesis' },
  { key: 'SEATED', label: 'Seated', dot: 'bg-emerald-500' },
  { key: 'REMAKE', label: 'Remake', dot: 'bg-rose-500', next: 'SENT_TO_LAB', nextLabel: 'Resend' },
];

const PROSTHESIS_TYPES = [
  { value: 'CROWN', label: 'Crown' },
  { value: 'BRIDGE', label: 'Bridge' },
  { value: 'VENEER', label: 'Veneer' },
  { value: 'DENTURE_COMPLETE', label: 'Complete Denture' },
  { value: 'DENTURE_PARTIAL', label: 'Partial Denture (RPD)' },
  { value: 'IMPLANT_ABUTMENT', label: 'Implant Crown / Abutment' },
  { value: 'ALIGNER', label: 'Clear Aligner' },
  { value: 'RETAINER', label: 'Ortho Retainer' },
  { value: 'NIGHT_GUARD', label: 'Night Guard / Splint' },
];

const MATERIALS = [
  { value: 'ZIRCONIA', label: 'Zirconia (Monolithic / Layered)' },
  { value: 'EMAX', label: 'E-Max Lithium Disilicate' },
  { value: 'PFM', label: 'PFM (Porcelain Fused to Metal)' },
  { value: 'ACRYLIC', label: 'Heat-Cure Acrylic' },
  { value: 'CAST_PARTIAL', label: 'Co-Cr Cast Partial' },
  { value: 'CLEAR_PETG', label: 'Clear PETG Thermoform' },
  { value: 'TITANIUM', label: 'Titanium Milled' },
];

const VITA_SHADES: { code: string; hex: string }[] = [
  { code: 'BL2', hex: '#FBFBF8' },
  { code: 'A1', hex: '#F7F2E2' },
  { code: 'A2', hex: '#F2E7CA' },
  { code: 'A3', hex: '#EAD9B0' },
  { code: 'A3.5', hex: '#E1CA98' },
  { code: 'B1', hex: '#F8F4E6' },
  { code: 'B2', hex: '#F1E8CA' },
  { code: 'C1', hex: '#EDE8D8' },
  { code: 'C2', hex: '#E3DBC4' },
  { code: 'D2', hex: '#EAE2CE' },
];

function localIsoOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function DentalLabCasesPage() {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_CLINICAL);

  usePageTitle(t('Dental Lab & Prosthetics'));

  const [stageFilter, setStageFilter] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'board'>('board');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [advancingId, setAdvancingId] = useState<number | null>(null);
  const [recallTarget, setRecallTarget] = useState<RecallTarget | null>(null);

  // Create form state
  const [selectedPatient, setSelectedPatient] = useState<PatientListItem | null>(null);
  const [labName, setLabName] = useState('');
  const [labContact, setLabContact] = useState('');
  const [prosthesisType, setProsthesisType] = useState('CROWN');
  const [material, setMaterial] = useState('ZIRCONIA');
  const [shade, setShade] = useState('A2');
  const [toothNumbers, setToothNumbers] = useState('');
  const [sentDate, setSentDate] = useState(() => localIsoOffset(0));
  const [dueDate, setDueDate] = useState(() => localIsoOffset(5));
  const [labCost, setLabCost] = useState('3500');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: page, loading, error, refetch } = useQuery(
    () => dentalApi.labCases.list({ stage: stageFilter || undefined, search: search || undefined, size: 100 }),
    [stageFilter, search],
  );
  const { data: allPage, refetch: refetchAll } = useQuery(
    () => dentalApi.labCases.list({ size: 200 }),
    [],
  );

  const cases = page?.content ?? [];
  const allCases = allPage?.content ?? cases;

  const metrics = useMemo(() => {
    const byStage: Record<string, number> = {};
    let open = 0;
    let overdue = 0;
    let readyToSeat = 0;
    let totalCost = 0;
    for (const c of allCases) {
      if (c.stage === 'CANCELLED') continue;
      byStage[c.stage] = (byStage[c.stage] ?? 0) + 1;
      if (c.stage !== 'SEATED') open++;
      if (c.overdue) overdue++;
      if (c.stage === 'RECEIVED') readyToSeat++;
      totalCost += c.labCost || 0;
    }
    return { byStage, open, overdue, readyToSeat, totalCost };
  }, [allCases]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) {
      toast.error(t('Please select a patient'));
      return;
    }
    if (!labName.trim()) {
      toast.error(t('External dental lab name is required'));
      return;
    }
    setSaving(true);
    try {
      await dentalApi.labCases.create({
        patientId: selectedPatient.id,
        labName: labName.trim(),
        labContact: labContact.trim() || undefined,
        prosthesisType,
        material,
        shade: shade || undefined,
        toothNumbers: toothNumbers.trim() || undefined,
        sentDate: sentDate || undefined,
        dueDate: dueDate || undefined,
        labCost: Number(labCost) || 0,
        notes: notes.trim() || undefined,
      });
      toast.success(t('Prosthetic lab case created'));
      setCreateOpen(false);
      setSelectedPatient(null);
      setToothNumbers('');
      setNotes('');
      refetch();
      refetchAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create lab case'));
    } finally {
      setSaving(false);
    }
  };

  const handleAdvanceStage = async (c: DentalLabCase, nextStage: DentalLabStage) => {
    setAdvancingId(c.id);
    try {
      await dentalApi.labCases.update(c.id, { stage: nextStage });
      toast.success(t('{num} moved to {stage}', { num: c.caseNumber, stage: nextStage.replace(/_/g, ' ') }));
      refetch();
      refetchAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to update lab case stage'));
    } finally {
      setAdvancingId(null);
    }
  };

  const maxStageCount = Math.max(1, ...STAGES.map((s) => metrics.byStage[s.key] ?? 0));

  return (
    <div className="space-y-4">
      <DentalHeader
        title={t('Prosthetics & External Dental Lab')}
        description={t('Track crowns, bridges, dentures & aligners from impression to seating with Vita shades and due dates')}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              {t('New Lab Case')}
            </Button>
          ) : undefined
        }
      />

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-border border-t-2 border-t-primary bg-surface px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Open Lab Cases')}</span>
            <FlaskConical className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <p className="mt-1 text-2xl font-semibold text-foreground">{metrics.open}</p>
          <p className="text-[11px] text-muted-foreground">{t('In progress across labs')}</p>
        </div>

        <div className={cn('rounded-xl border border-border border-t-2 bg-surface px-4 py-3', metrics.overdue > 0 ? 'border-t-rose-500' : 'border-t-border')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Overdue Deliveries')}</span>
            <AlertTriangle className={cn('h-3.5 w-3.5', metrics.overdue > 0 ? 'text-rose-500' : 'text-muted-foreground')} />
          </div>
          <p className={cn('mt-1 text-2xl font-semibold', metrics.overdue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}>
            {metrics.overdue}
          </p>
          <p className="text-[11px] text-muted-foreground">{t('Past lab due date')}</p>
        </div>

        <div className="rounded-xl border border-border border-t-2 border-t-emerald-500 bg-surface px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Ready to Seat')}</span>
            <PackageCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-1 text-2xl font-semibold text-foreground">{metrics.readyToSeat}</p>
          <p className="text-[11px] text-muted-foreground">{t('Received & awaiting patient')}</p>
        </div>

        <div className="rounded-xl border border-border border-t-2 border-t-border bg-surface px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">{t('Total Lab Fees')}</span>
            <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <p className="mt-1 text-2xl font-semibold text-foreground">{formatMoney(metrics.totalCost)}</p>
          <p className="text-[11px] text-muted-foreground">{t('Active & seated prosthetics')}</p>
        </div>
      </div>

      {/* Visual Stage Pipeline Chart (Clickable Filters) */}
      <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              {t('Prosthetics Stage Pipeline')}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {t('Click any stage to filter active lab orders')}
            </p>
          </div>
          {stageFilter && (
            <button
              type="button"
              onClick={() => setStageFilter('')}
              className="text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              {t('Show all stages')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {STAGES.map((st) => {
            const count = metrics.byStage[st.key] ?? 0;
            const pct = Math.round((count / maxStageCount) * 100);
            const active = stageFilter === st.key;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setStageFilter((prev) => (prev === st.key ? '' : st.key))}
                className={cn(
                  'text-left rounded-lg border p-2.5 transition-all cursor-pointer',
                  active
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border bg-surface-muted/30 hover:border-foreground/20',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground truncate">
                    <span className={cn('h-2 w-2 rounded-full shrink-0', st.dot)} />
                    {t(st.label)}
                  </span>
                  <span className="font-mono text-sm font-bold text-foreground tabular-nums">{count}</span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                  <div className={cn('h-full rounded-full transition-all', st.dot)} style={{ width: `${Math.max(count > 0 ? 12 : 0, pct)}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search Bar */}
      <div className="rounded-xl border border-border bg-surface p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search case #, patient, dental lab, tooth #...')}
            className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-input bg-surface text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface-muted/50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={cn(
                'rounded-md px-2.5 py-1 font-semibold transition-colors',
                viewMode === 'board' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t('Pipeline Board')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'rounded-md px-2.5 py-1 font-semibold transition-colors',
                viewMode === 'table' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t('Table')}
            </button>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {cases.length} {t('case(s)')}
          </span>
        </div>
      </div>

      {viewMode === 'board' && cases.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {(['IMPRESSION_TAKEN', 'SENT_TO_LAB', 'RECEIVED', 'SEATED'] as const).map((colKey) => {
            const stMeta = STAGES.find((s) => s.key === colKey)!;
            const colCases = cases.filter((c) => c.stage === colKey);
            return (
              <div key={colKey} className="flex flex-col rounded-xl border border-border bg-surface-muted/20 p-3">
                <div className="mb-2.5 flex items-center justify-between border-b border-border/70 pb-2">
                  <div className="flex items-center gap-2">
                    <span className={cn('h-2 w-2 rounded-full', stMeta.dot)} />
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      {t(stMeta.label)}
                    </span>
                  </div>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
                    {colCases.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colCases.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border/80 py-6 text-center text-[11px] text-muted-foreground">
                      {t('No cases')}
                    </div>
                  ) : (
                    colCases.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-border bg-surface p-3 shadow-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-bold text-primary">{c.caseNumber}</span>
                          {c.overdue && (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                              {t('OVERDUE')}
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-foreground truncate">{c.patientName}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {c.material.replace(/_/g, ' ')} {c.prosthesisType.replace(/_/g, ' ')}
                            {c.toothNumbers ? ` · #${c.toothNumbers}` : ''}
                            {c.shade ? ` · Shade ${c.shade}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="truncate">{c.labName}</span>
                          {c.dueDate && <span className="font-mono shrink-0">{c.dueDate}</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60">
                          {canWrite && stMeta.next && (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={advancingId === c.id}
                              onClick={() => void handleAdvanceStage(c, stMeta.next!)}
                              className="h-7 flex-1 text-[11px]"
                            >
                              {t(stMeta.nextLabel ?? 'Advance')}
                            </Button>
                          )}
                          {c.stage === 'RECEIVED' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setRecallTarget({
                                  patientId: c.patientId,
                                  patientName: c.patientName,
                                  visitId: c.visitId,
                                  labCaseId: c.id,
                                  recallType: 'LAB_READY',
                                })
                              }
                              className="h-7 px-2 text-[11px] text-emerald-600"
                            >
                              {t('Notify')}
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
      /* Cases List */
      <div className="rounded-xl border border-border bg-surface overflow-hidden shadow-card">
        {loading && !page ? (
          <LoadingState label={t('Loading dental lab cases…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : cases.length === 0 ? (
          <EmptyState
            title={t('No prosthetic lab cases')}
            message={t('Log crowns, bridges, dentures, or aligners sent to external dental laboratories to track shades and delivery dates.')}
            action={
              canWrite ? (
                <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  {t('Create First Lab Case')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Mobile / Tablet Cards (< lg) */}
            <div className="divide-y divide-border lg:hidden">
              {cases.map((c) => {
                const stMeta = STAGES.find((s) => s.key === c.stage);
                return (
                  <div key={c.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-foreground">{c.caseNumber}</span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                            <span className={cn('h-1.5 w-1.5 rounded-full', stMeta?.dot ?? 'bg-slate-400')} />
                            {t(stMeta?.label ?? c.stage)}
                          </span>
                          {c.overdue && (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                              {t('OVERDUE')}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-foreground truncate">{c.patientName}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.material.replace(/_/g, ' ')} {c.prosthesisType.replace(/_/g, ' ')}
                          {c.toothNumbers ? ` · #${c.toothNumbers}` : ''}
                          {c.shade ? ` · Shade ${c.shade}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="font-mono text-xs font-semibold text-foreground">{formatMoney(c.labCost)}</p>
                        {c.dueDate && (
                          <p className={cn('text-[11px]', c.overdue ? 'text-rose-600 font-semibold' : 'text-muted-foreground')}>
                            Due {c.dueDate}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                      <span className="truncate">{c.labName}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(c.stage === 'RECEIVED' || c.stage === 'TRY_IN') && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setRecallTarget({
                                patientId: c.patientId,
                                patientName: c.patientName,
                                visitId: c.visitId,
                                labCaseId: c.id,
                                recallType: 'LAB_READY',
                                doctorName: c.doctorName,
                                itemDetail: `${c.material} ${c.prosthesisType.replace(/_/g, ' ')}${c.toothNumbers ? ` (#${c.toothNumbers})` : ''}`,
                              })
                            }
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <MessageCircle className="h-3 w-3 text-emerald-600" />
                            {t('Notify')}
                          </Button>
                        )}
                        {canWrite && stMeta?.next && (
                          <Button
                            size="sm"
                            variant="primary"
                            loading={advancingId === c.id}
                            onClick={() => handleAdvanceStage(c, stMeta.next!)}
                            className="h-7 gap-1 px-2.5 text-[11px] shrink-0"
                          >
                            {t(stMeta.nextLabel!)}
                            <ArrowRight className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Zero-Scroll Fixed-Width Desktop Table (lg+) */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="w-[22%] py-2.5 px-3.5">{t('Case & Patient')}</th>
                    <th className="w-[24%] py-2.5 px-3">{t('Prosthesis, Teeth & Shade')}</th>
                    <th className="w-[21%] py-2.5 px-3">{t('Dental Lab & Dates')}</th>
                    <th className="w-[14%] py-2.5 px-3">{t('Stage & Cost')}</th>
                    <th className="w-[19%] py-2.5 px-3.5 text-right">{t('Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {cases.map((c) => {
                    const stMeta = STAGES.find((s) => s.key === c.stage);
                    const shadeSwatch = VITA_SHADES.find((v) => v.code === c.shade);
                    return (
                      <tr key={c.id} className="hover:bg-surface-muted/40 transition-colors">
                        <td className="py-3 px-3.5 align-top">
                          <div className="font-semibold text-foreground truncate">{c.patientName}</div>
                          <div className="mt-0.5 font-mono text-[11px] font-semibold text-primary truncate">{c.caseNumber}</div>
                          <div className="text-[11px] text-muted-foreground truncate">{c.doctorName}</div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="font-semibold text-foreground truncate">
                            {c.prosthesisType.replace(/_/g, ' ')} · {c.material.replace(/_/g, ' ')}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            {c.toothNumbers && (
                              <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                                #{c.toothNumbers}
                              </span>
                            )}
                            {c.shade && (
                              <span className="inline-flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                                {shadeSwatch && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-slate-400/60"
                                    style={{ backgroundColor: shadeSwatch.hex }}
                                  />
                                )}
                                {c.shade}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top tabular-nums">
                          <div className="font-medium text-foreground truncate" title={c.labName}>{c.labName}</div>
                          {c.dueDate && (
                            <div className={cn('mt-0.5 text-[11px] font-medium truncate', c.overdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-muted-foreground')}>
                              Due: {c.dueDate} {c.overdue ? `(${t('Overdue')})` : ''}
                            </div>
                          )}
                          {c.sentDate && <div className="text-[10px] text-muted-foreground">Sent: {c.sentDate}</div>}
                        </td>
                        <td className="py-3 px-3 align-top tabular-nums">
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                            <span className={cn('h-1.5 w-1.5 rounded-full', stMeta?.dot ?? 'bg-slate-400')} />
                            {t(stMeta?.label ?? c.stage)}
                          </span>
                          <div className="mt-1 font-mono text-xs font-semibold text-foreground">
                            {formatMoney(c.labCost)}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {(c.stage === 'RECEIVED' || c.stage === 'TRY_IN') && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setRecallTarget({
                                    patientId: c.patientId,
                                    patientName: c.patientName,
                                    visitId: c.visitId,
                                    labCaseId: c.id,
                                    recallType: 'LAB_READY',
                                    doctorName: c.doctorName,
                                    itemDetail: `${c.material} ${c.prosthesisType.replace(/_/g, ' ')}${c.toothNumbers ? ` (#${c.toothNumbers})` : ''}`,
                                  })
                                }
                                className="h-7 gap-1 px-2 text-[11px]"
                                title={t('Notify patient prosthesis is ready via WhatsApp / SMS')}
                              >
                                <MessageCircle className="h-3 w-3 text-emerald-600" />
                                {t('Notify')}
                              </Button>
                            )}
                            {canWrite && stMeta?.next && (
                              <Button
                                size="sm"
                                variant="primary"
                                loading={advancingId === c.id}
                                onClick={() => handleAdvanceStage(c, stMeta.next!)}
                                className="h-7 gap-1 px-2 text-[11px]"
                              >
                                {stMeta.next === 'SENT_TO_LAB' ? (
                                  <Send className="h-3 w-3" />
                                ) : stMeta.next === 'SEATED' ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <ArrowRight className="h-3 w-3" />
                                )}
                                {t(stMeta.nextLabel!)}
                              </Button>
                            )}
                            {canWrite && c.stage !== 'SEATED' && c.stage !== 'REMAKE' && c.stage !== 'CANCELLED' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceStage(c, 'REMAKE')}
                                title={t('Request Lab Remake')}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-rose-600 cursor-pointer"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                              </button>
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
      </div>
      )}

      {/* Create Lab Case Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('New Dental Lab / Prosthetics Order')}
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-foreground">{t('Patient')} *</label>
            {selectedPatient ? (
              <div className="flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-3 py-2">
                <span className="text-xs font-medium text-foreground">
                  {selectedPatient.fullName}{' '}
                  <span className="font-mono text-muted-foreground">({selectedPatient.mrn})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPatient(null)}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  {t('Change')}
                </button>
              </div>
            ) : (
              <PatientPicker onSelect={setSelectedPatient} />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={t('External Dental Lab Name') + ' *'}
              placeholder="e.g. Kathmandu CAD/CAM Dental Lab"
              value={labName}
              onChange={(e) => setLabName(e.target.value)}
              required
            />
            <Input
              label={t('Lab Phone / Contact')}
              placeholder="98XXXXXXXX"
              value={labContact}
              onChange={(e) => setLabContact(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-foreground">{t('Prosthesis Type')}</label>
              <select
                value={prosthesisType}
                onChange={(e) => setProsthesisType(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                {PROSTHESIS_TYPES.map((p) => (
                  <option key={p.value} value={p.value}>{t(p.label)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-foreground">{t('Material')}</label>
              <select
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                {MATERIALS.map((m) => (
                  <option key={m.value} value={m.value}>{t(m.label)}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Vita Shade Swatch Selector */}
          <div>
            <label className="mb-1.5 block font-semibold text-foreground">{t('Vita Classical Shade')}</label>
            <div className="flex flex-wrap gap-1.5">
              {VITA_SHADES.map((s) => {
                const active = shade === s.code;
                return (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setShade(s.code)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-all cursor-pointer',
                      active
                        ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/25'
                        : 'border-border bg-surface text-foreground hover:bg-surface-muted',
                    )}
                  >
                    <span className="h-3 w-3 rounded-full border border-slate-400/70" style={{ backgroundColor: s.hex }} />
                    {s.code}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input
              label={t('FDI Tooth #')}
              placeholder="e.g. 36, 37"
              value={toothNumbers}
              onChange={(e) => setToothNumbers(e.target.value)}
            />
            <Input
              label={t('Sent Date')}
              type="date"
              value={sentDate}
              onChange={(e) => setSentDate(e.target.value)}
            />
            <Input
              label={t('Due Date')}
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            <Input
              label={t('Lab Fee (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={labCost}
              onChange={(e) => setLabCost(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-foreground">{t('Technician Instructions / Margin Notes')}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('e.g. Supragingival chamfer margin, light occlusal contact, incisal translucency...')}
              className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" loading={saving} className="gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              {t('Create Lab Case')}
            </Button>
          </div>
        </form>
      </Modal>

      <DentalRecallModal
        target={recallTarget}
        onClose={() => setRecallTarget(null)}
      />
    </div>
  );
}
