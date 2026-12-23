import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, FlaskConical, Search, TestTubes, Zap } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ActiveFilterBar, type ActiveFilterChip } from '@/components/ui/ActiveFilterBar';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useNavigateFrom } from '@/lib/navigation';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { SearchInput } from '@/components/ui/SearchInput';
import { departmentsApi } from '@/features/departments/api';
import { branchesApi, type Branch } from '@/features/branches/api';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { SPECIMEN_LABELS } from '@/features/catalog/types';
import { formatDate } from '@/features/patients/format';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import {
  FlatBarcodeScanIcon,
  FlatLabReceiveIcon,
  FlatRejectSampleIcon,
  FlatSampleTubeIcon,
  FlatUrineCupIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  PathologyFilterPill,
  PathologyJourneyBar,
  PathologyKpiCard,
  PathologyKpiGrid,
  PathologyPageMotion,
} from '@/features/pathology/PathologyUi';
import { samplesApi } from './api';
import { SAMPLE_STATUS_LABEL, SAMPLE_STATUS_TONE, type SampleListItem, type SampleStatus } from './types';
import { useT, tOpts } from '@/i18n';

const PAGE_SIZE = 20;
/** Per-list, not global: a bench clearing a backlog wants bigger pages than a short list does. */
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

/** Guards the URL against a hand-edited size — an unbounded value would ask the server for everything. */
function coercePageSize(size: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : PAGE_SIZE;
}
const TABS: { value: '' | SampleStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'AWAITING_COLLECTION', label: 'Awaiting collection' },
  { value: 'COLLECTED', label: 'Collected' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'REJECTED', label: 'Rejected' },
];
/** Lives in the URL, so returning from a sample lands on the same tab, filters, search and page. */
const PARAMS = { status: '', departmentId: '', branchId: '', q: '', page: 1, size: PAGE_SIZE };

export function SamplesPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { user, hasPermission } = useAuth();
  const isHq = !user?.homeBranchId;
  const canCollect = hasPermission(PERMISSIONS.SAMPLE_COLLECT);
  const canReceive = hasPermission(PERMISSIONS.SAMPLE_RECEIVE);
  const tabs = tOpts(TABS);

  const { params, set } = useListParams(PARAMS);
  // Filter samples to REJECTED and finding none used to say "Samples are generated automatically
  // when a lab order is confirmed", which answers a question nobody asked.
  const isFiltered = Boolean(params.status || params.departmentId || params.branchId || params.q);
  const clearFilters = () => {
    // See ResultsQueuePage: the search box only follows the URL on back/forward.
    setSearch('');
    set({ status: '', departmentId: '', branchId: '', q: '' });
  };
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [scan, setScan] = useState('');
  const [scanMode, setScanMode] = useState<'LOOKUP' | 'COLLECT' | 'RECEIVE'>('LOOKUP');
  const [scanning, setScanning] = useState(false);
  const [lastScanned, setLastScanned] = useState<{
    id: number;
    accession: string;
    patientName: string;
    message: string;
  } | null>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const [branches, setBranches] = useState<Branch[]>([]);

  const departments = useQuery(() => departmentsApi.list(true), []);
  const summary = useQuery(() => samplesApi.summary(), []);

  useEffect(() => {
    if (isHq) branchesApi.list(true).then(setBranches);
  }, [isHq]);

  const { data, loading, error, refetch } = useQuery(
    () =>
      samplesApi.list({
        status: (params.status as SampleStatus) || undefined,
        departmentId: params.departmentId ? Number(params.departmentId) : undefined,
        branchId: params.branchId ? Number(params.branchId) : undefined,
        query: params.q || undefined,
        page: params.page - 1,
        size: coercePageSize(params.size),
      }),
    [params.status, params.departmentId, params.branchId, params.q, params.page, params.size],
    { cacheKey: `samples:${params.status}:${params.departmentId}:${params.branchId}:${params.q}:${params.page}:${params.size}` },
  );

  const onScan = async (e: FormEvent) => {
    e.preventDefault();
    const code = scan.trim();
    if (!code) return;
    setScanning(true);
    try {
      const found = await samplesApi.lookup(code);
      setScan('');

      if (scanMode === 'LOOKUP') {
        navigate(`/app/samples/${found.id}`);
        return;
      }

      if (scanMode === 'COLLECT') {
        if (found.status !== 'AWAITING_COLLECTION') {
          toast.info(
            t('{acc} is already {status} — opening sample.', {
              acc: found.accessionNumber,
              status: t(SAMPLE_STATUS_LABEL[found.status]),
            }),
          );
          navigate(`/app/samples/${found.id}`);
          return;
        }
        await samplesApi.collect(found.id, {
          container: found.suggestedContainer ?? undefined,
          collectionSite: found.specimenType === 'URINE' ? 'Midstream urine' : 'Venipuncture',
        });
        toast.success(t('Collected {acc} ({patient})', { acc: found.accessionNumber, patient: found.patientName }));
        setLastScanned({
          id: found.id,
          accession: found.accessionNumber,
          patientName: found.patientName,
          message: t('Collected · ready for lab receipt'),
        });
        refetch();
        summary.refetch();
        scanInputRef.current?.focus();
        return;
      }

      if (scanMode === 'RECEIVE') {
        if (found.status !== 'COLLECTED') {
          toast.info(
            t('{acc} is currently {status} — opening sample.', {
              acc: found.accessionNumber,
              status: t(SAMPLE_STATUS_LABEL[found.status]),
            }),
          );
          navigate(`/app/samples/${found.id}`);
          return;
        }
        await samplesApi.receive(found.id, {});
        toast.success(
          t('Received {acc} into lab — result worklist ready', { acc: found.accessionNumber }),
        );
        setLastScanned({
          id: found.id,
          accession: found.accessionNumber,
          patientName: found.patientName,
          message: t('Received in Lab · results opened'),
        });
        refetch();
        summary.refetch();
        scanInputRef.current?.focus();
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(err.message);
        // Payment gate or state conflict: open sample so user can inspect/override
        const found = await samplesApi.lookup(code).catch(() => null);
        if (found) navigate(`/app/samples/${found.id}`);
      } else {
        toast.error(
          err instanceof ApiError && err.status === 404
            ? t('No sample with barcode {code}', { code })
            : err instanceof ApiError
              ? err.message
              : t('Lookup failed'),
        );
      }
      scanInputRef.current?.focus();
    } finally {
      setScanning(false);
    }
  };

  // Bulk receive only. Collect is deliberately NOT offered here: its payload carries the
  // collection site — which vein — which is a fact about one patient, and one shared value
  // applied across tubes from different patients would be a fabricated clinical detail.
  // Receiving carries no such payload; it records that tubes arrived at the bench.
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const rows = data?.content ?? [];
  const receivableRows = rows.filter((r) => r.status === 'COLLECTED');
  const selectedReceivable = receivableRows.filter((r) => selectedIds.has(r.id));
  const showSelection = canReceive && receivableRows.length > 0;

  const [batchBusy, setBatchBusy] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [confirmReceive, setConfirmReceive] = useState(false);

  const runBatchReceive = async () => {
    const targets = selectedReceivable;
    if (targets.length === 0) return;
    setBatchBusy(true);
    setBatchProgress({ done: 0, total: targets.length });
    let ok = 0;
    let failed = 0;
    let firstErr: string | null = null;
    for (const [index, row] of targets.entries()) {
      try {
        // No body: receiving records that the tube arrived. Specimen condition is per-specimen
        // and belongs on the single-sample form, not applied wholesale.
        await samplesApi.receive(row.id);
        ok++;
      } catch (err) {
        failed++;
        if (!firstErr && err instanceof ApiError) firstErr = err.message;
      }
      // Every tube is attempted — an early break would leave the rest silently unprocessed,
      // which is what the per-order batch modal does and is wrong for a worklist.
      setBatchProgress({ done: index + 1, total: targets.length });
    }
    setBatchBusy(false);
    setBatchProgress(null);
    setSelectedIds(new Set());
    if (ok > 0) toast.success(t('Received {count} sample(s)', { count: ok }));
    if (failed > 0) {
      toast.error(
        firstErr
          ? t('{count} could not be received: {msg}', { count: failed, msg: firstErr })
          : t('{count} sample(s) need individual attention', { count: failed }),
      );
    }
    refetch();
    summary.refetch();
  };

  const toggleRow = (id: number) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });


  const columns: Column<SampleListItem>[] = [
    ...(showSelection
      ? [
          {
            key: 'select',
            header: (
              <input
                type="checkbox"
                aria-label={t('Select all collected samples')}
                checked={receivableRows.length > 0 && receivableRows.every((r) => selectedIds.has(r.id))}
                onChange={(e) =>
                  setSelectedIds(e.target.checked ? new Set(receivableRows.map((r) => r.id)) : new Set())
                }
                className="h-4 w-4 cursor-pointer accent-primary"
              />
            ),
            className: 'w-10',
            cell: (s2: SampleListItem) =>
              s2.status === 'COLLECTED' ? (
                <input
                  type="checkbox"
                  aria-label={t('Select {acc}', { acc: s2.accessionNumber })}
                  checked={selectedIds.has(s2.id)}
                  onChange={() => toggleRow(s2.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="h-4 w-4 cursor-pointer accent-primary"
                />
              ) : null,
          } as Column<SampleListItem>,
        ]
      : []),
    {
      key: 'acc',
      header: t('Accession'),
      cell: (s) => (
        <span className="flex items-center gap-2">
          {s.priority !== 'ROUTINE' && (
            <Badge tone={s.priority === 'STAT' ? 'critical' : 'warning'}>{s.priority}</Badge>
          )}
          <span className="font-mono text-xs">{s.accessionNumber}</span>
        </span>
      ),
    },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (s) => (
        <span>
          <span className="font-medium">{s.patientName}</span>
          <span className="ml-2 font-mono text-xs text-muted">{s.patientMrn}</span>
        </span>
      ),
    },
    {
      key: 'specimen',
      header: t('Specimen'),
      cell: (s) => (
        <span className="inline-flex items-center gap-1.5">
          {s.specimenType === 'URINE' || s.specimenType === 'STOOL' ? (
            <FlatUrineCupIcon className="h-4 w-4 shrink-0" />
          ) : (
            <FlatSampleTubeIcon className="h-4 w-4 shrink-0" />
          )}
          <span>{t(SPECIMEN_LABELS[s.specimenType])}</span>
        </span>
      ),
      hideOnMobile: true,
    },
    { key: 'dept', header: t('Departments'), cell: (s) => s.departments.join(', '), hideOnMobile: true },
    { key: 'date', header: t('Created (date)'), cell: (s) => formatDate(s.createdAt), hideOnMobile: true },
    {
      key: 'status',
      header: t('Status & Flow'),
      cell: (s) => (
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
          <Badge
            tone={SAMPLE_STATUS_TONE[s.status]}
            variant="subtle"
            dot={s.status !== 'REJECTED'}
          >
            {t(SAMPLE_STATUS_LABEL[s.status])}
          </Badge>
          <PathologyJourneyBar mode="sample" status={s.status} variant="compact" />
        </div>
      ),
    },
  ];

  const awaitingCount = summary.data?.AWAITING_COLLECTION ?? 0;
  const collectedCount = summary.data?.COLLECTED ?? 0;
  const receivedCount = summary.data?.RECEIVED ?? 0;
  const rejectedCount = summary.data?.REJECTED ?? 0;

  return (
    <PathologyPageMotion>
      <PathologyHeader sampleCounts={summary.data} />

      <PathologyKpiGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PathologyKpiCard
          label={t('Awaiting collection')}
          numericValue={awaitingCount}
          subtitle={t('Next → Phlebotomy Collect')}
          icon={<FlatSampleTubeIcon className="h-5 w-5" />}
          tone="warning"
          highlight={awaitingCount > 0}
          active={params.status === 'AWAITING_COLLECTION'}
          onClick={() => set({ status: params.status === 'AWAITING_COLLECTION' ? '' : 'AWAITING_COLLECTION' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Collected')}
          numericValue={collectedCount}
          subtitle={t('Next → Receive into Lab')}
          icon={<FlatBarcodeScanIcon className="h-5 w-5" />}
          tone="primary"
          active={params.status === 'COLLECTED'}
          onClick={() => set({ status: params.status === 'COLLECTED' ? '' : 'COLLECTED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Received in Lab')}
          numericValue={receivedCount}
          subtitle={t('Next → Result Entry')}
          icon={<FlatLabReceiveIcon className="h-5 w-5" />}
          tone="success"
          active={params.status === 'RECEIVED'}
          onClick={() => set({ status: params.status === 'RECEIVED' ? '' : 'RECEIVED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Rejected')}
          numericValue={rejectedCount}
          subtitle={t('Needs recollection')}
          icon={<FlatRejectSampleIcon className="h-5 w-5" />}
          tone={rejectedCount > 0 ? 'danger' : 'neutral'}
          highlight={rejectedCount > 0}
          active={params.status === 'REJECTED'}
          onClick={() => set({ status: params.status === 'REJECTED' ? '' : 'REJECTED' })}
          loading={summary.loading && !summary.data}
        />
      </PathologyKpiGrid>

      <Card className="mb-4">
        <div className="space-y-2.5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Zap className="h-3.5 w-3.5 text-primary" aria-hidden />
              <span>{t('Express Barcode Station')}</span>
            </div>
            {/* What a scan will DO is the whole point of this control, and it was signalled by
                colour alone — a mis-set mode silently collects or receives the wrong tube. */}
            <div
              role="group"
              aria-label={t('What a scan should do')}
              className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={scanMode === 'LOOKUP'}
                onClick={() => {
                  setScanMode('LOOKUP');
                  scanInputRef.current?.focus();
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  scanMode === 'LOOKUP' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
                }`}
              >
                <Search className="h-3 w-3" aria-hidden />
                {t('Look up')}
              </button>
              {canCollect && (
                <button
                  type="button"
                  aria-pressed={scanMode === 'COLLECT'}
                  onClick={() => {
                    setScanMode('COLLECT');
                    scanInputRef.current?.focus();
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    scanMode === 'COLLECT'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <TestTubes className="h-3 w-3" aria-hidden />
                  {t('Scan to Collect')}
                </button>
              )}
              {canReceive && (
                <button
                  type="button"
                  aria-pressed={scanMode === 'RECEIVE'}
                  onClick={() => {
                    setScanMode('RECEIVE');
                    scanInputRef.current?.focus();
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    scanMode === 'RECEIVE'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <FlaskConical className="h-3 w-3" aria-hidden />
                  {t('Scan to Receive')}
                </button>
              )}
            </div>
          </div>

          <form onSubmit={onScan} className="flex items-center gap-2">
            <div className="flex-1">
              <Input
                ref={scanInputRef}
                leadingIcon={<FlatBarcodeScanIcon className="h-4 w-4" />}
                placeholder={
                  scanMode === 'COLLECT'
                    ? t('Scan tube barcode to immediately mark COLLECTED…')
                    : scanMode === 'RECEIVE'
                      ? t('Scan tube barcode to immediately RECEIVE into Lab…')
                      : t('Scan or type a barcode / accession number')
                }
                value={scan}
                onChange={(e) => setScan(e.target.value)}
                autoFocus
              />
            </div>
            <Button type="submit" loading={scanning}>
              {scanMode === 'COLLECT'
                ? t('Collect')
                : scanMode === 'RECEIVE'
                  ? t('Receive')
                  : t('Look up')}
            </Button>
          </form>

          {lastScanned && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="font-mono font-bold">{lastScanned.accession}</span> · {lastScanned.patientName} —{' '}
                {lastScanned.message}
              </span>
              <button
                type="button"
                onClick={() => navigate(`/app/samples/${lastScanned.id}`)}
                className="font-semibold underline hover:opacity-80"
              >
                {t('Open sample')}
              </button>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap gap-1.5 border-b border-border p-3">
          {tabs.map((tab) => {
            const count = tab.value ? summary.data?.[tab.value] : undefined;
            return (
              <PathologyFilterPill
                key={tab.value || 'all'}
                active={params.status === tab.value}
                tone={tab.value === 'REJECTED' ? 'danger' : tab.value === 'AWAITING_COLLECTION' ? 'warning' : 'primary'}
                onClick={() => set({ status: tab.value })}
              >
                <span>{tab.label}</span>
                {count != null && count > 0 && (
                  <span className="rounded-full bg-black/10 px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                    {count}
                  </span>
                )}
              </PathologyFilterPill>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search accession, patient or MRN')}
            />
          </div>
          <div className="sm:w-56">
            <Select
              options={[
                { value: '', label: t('All departments') },
                ...(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name })),
              ]}
              value={params.departmentId}
              onChange={(e) => set({ departmentId: e.target.value })}
            />
          </div>
          {isHq && (
            <div className="sm:w-56">
              <Select
                options={[{ value: '', label: t('All branches') }, ...branches.map((b) => ({ value: String(b.id), label: b.name }))]}
                value={params.branchId}
                onChange={(e) => set({ branchId: e.target.value })}
              />
            </div>
          )}
        </div>

        <ActiveFilterBar
          chips={[
            ...(params.status
              ? [{
                  key: 'status',
                  label: t('Status'),
                  value: t(SAMPLE_STATUS_LABEL[params.status as SampleStatus] ?? params.status),
                  onRemove: () => set({ status: '' }),
                }]
              : []),
            ...(params.q
              ? [{ key: 'q', label: t('Search'), value: params.q, onRemove: () => { setSearch(''); set({ q: '' }); } }]
              : []),
            ...(params.departmentId
              ? [{
                  key: 'departmentId',
                  label: t('Department'),
                  value: (departments.data ?? []).find((d) => String(d.id) === params.departmentId)?.name ?? `#${params.departmentId}`,
                  onRemove: () => set({ departmentId: '' }),
                }]
              : []),
            ...(params.branchId
              ? [{
                  key: 'branchId',
                  label: t('Branch'),
                  value: branches.find((b) => String(b.id) === params.branchId)?.name ?? `#${params.branchId}`,
                  onRemove: () => set({ branchId: '' }),
                }]
              : []),
          ] as ActiveFilterChip[]}
          onClearAll={clearFilters}
        />

        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <>
            {selectedReceivable.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/25 bg-primary/5 px-4 py-2.5 text-xs">
                <span className="font-semibold text-foreground">
                  {t('{count} collected sample(s) selected', { count: selectedReceivable.length })}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {batchProgress && (
                    <span className="font-mono text-[11px] text-muted" aria-live="polite">
                      {t('{done} of {total}…', batchProgress)}
                    </span>
                  )}
                  <Button size="sm" loading={batchBusy} onClick={() => setConfirmReceive(true)}>
                    <FlatLabReceiveIcon className="h-3.5 w-3.5" />
                    {t('Receive Selected ({n})', { n: selectedReceivable.length })}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={batchBusy}
                    onClick={() => setSelectedIds(new Set())}
                  >
                    {t('Clear')}
                  </Button>
                </div>
              </div>
            )}
            <DataTable
              columns={columns}
              rows={data?.content ?? []}
              rowKey={(s) => s.id}
              loading={loading && !data}
              emptyState={
                <EmptyState
                  title={isFiltered ? t('No samples match these filters') : t('No samples')}
                  message={
                    isFiltered
                      ? t('No sample matches the filters you have set. Clear them to see every sample.')
                      : t('Samples are generated automatically when a lab order is confirmed.')
                  }
                  action={
                    isFiltered ? (
                      <Button variant="secondary" size="sm" onClick={clearFilters}>
                        {t('Clear filters')}
                      </Button>
                    ) : undefined
                  }
                />
              }
              rowHref={(s) => `/app/samples/${s.id}`}
              linkColumnKey="acc"
              onRowClick={(s) => navigate(`/app/samples/${s.id}`)}
            />
            {/* Not gated on totalPages: the size selector lives in this bar, so hiding it once
                everything fits on one page would strand anyone who picked 100. */}
            {data && (
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
                              pageSize={coercePageSize(params.size)}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageSizeChange={(size) => set({ size })}
              />
            )}
          </>
        )}
      </Card>

      {/* Receiving starts the clock on a specimen's stability and opens it for result entry, so
          it asks first and says how many. */}
      <ConfirmDialog
        open={confirmReceive}
        onClose={() => setConfirmReceive(false)}
        onConfirm={runBatchReceive}
        title={t('Receive {n} sample(s) into the lab?', { n: selectedReceivable.length })}
        message={t(
          'This records every selected tube as arrived: {accessions}. Anything needing a specimen condition noted should be received one at a time instead.',
          { accessions: selectedReceivable.slice(0, 8).map((r) => r.accessionNumber).join(', ') + (selectedReceivable.length > 8 ? ', …' : '') },
        )}
        confirmLabel={t('Receive all')}
      />
    </PathologyPageMotion>
  );
}
