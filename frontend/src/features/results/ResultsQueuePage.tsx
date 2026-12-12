import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { departmentsApi } from '@/features/departments/api';
import { formatDate } from '@/features/patients/format';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import {
  FlatApproveStampIcon,
  FlatCriticalAlertIcon,
  FlatCulturePetriIcon,
  FlatResultEntryIcon,
  FlatTurnaroundClockIcon,
  FlatVerifyCheckIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  PathologyFilterPill,
  PathologyJourneyBar,
  PathologyKpiCard,
  PathologyKpiGrid,
  PathologyPageMotion,
} from '@/features/pathology/PathologyUi';
import { useT, tOpts } from '@/i18n';
import { resultsApi } from './api';
import { RESULT_STATUS_LABEL, RESULT_STATUS_TONE, type ResultListItem, type ResultStatus } from './types';

const PAGE_SIZE = 20;
/** Per-list, not global: a bench clearing a backlog wants bigger pages than a short list does. */
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

/** Guards the URL against a hand-edited size — an unbounded value would ask the server for everything. */
function coercePageSize(size: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : PAGE_SIZE;
}
const TABS: { value: '' | ResultStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending entry' },
  { value: 'ENTERED', label: 'For verification' },
  { value: 'VERIFIED', label: 'For approval' },
  { value: 'APPROVED', label: 'Approved' },
];
/**
 * Lives in the URL, so returning from a result lands on the same tab, filters, search and page.
 * The flag keys match what the dashboard's shortcuts already link with.
 */
const PARAMS = {
  size: PAGE_SIZE,
  sort: '',
  status: '',
  departmentId: '',
  critical: false,
  overdueOnly: false,
  criticalPendingOnly: false,
  q: '',
  page: 1,
};

export function ResultsQueuePage() {
  const navigate = useNavigateFrom();
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canVerify = hasPermission(PERMISSIONS.RESULT_VERIFY);
  const canApprove = hasPermission(PERMISSIONS.RESULT_APPROVE);
  const { params, set } = useListParams(PARAMS);
  // "No results" and "your filter matched nothing" are different things to be told. Sort and page
  // are not filters — neither of them can empty a list.
  const isFiltered = Boolean(
    params.status || params.departmentId || params.critical || params.overdueOnly ||
      params.criticalPendingOnly || params.q,
  );
  const clearFilters = () => {
    // The search box keeps its own state and only follows the URL on back/forward, so clearing
    // has to reach it directly — otherwise the list resets while the old term stays on screen.
    setSearch('');
    set({ status: '', departmentId: '', critical: false, overdueOnly: false, criticalPendingOnly: false, q: '' });
  };
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [batchConfirm, setBatchConfirm] = useState<
    { kind: 'verify' | 'approve'; targets: ResultListItem[] } | null
  >(null);

  // Clear selection whenever queue filters or page change
  useEffect(() => {
    setSelectedIds(new Set());
  }, [params.status, params.departmentId, params.critical, params.overdueOnly, params.criticalPendingOnly, params.q, params.page]);

  const departments = useQuery(() => departmentsApi.list(true), []);
  const summary = useQuery(
    () => resultsApi.summary(params.departmentId ? Number(params.departmentId) : undefined),
    [params.departmentId],
  );

  const { data, loading, error, refetch } = useQuery(
    () =>
      resultsApi.list({
        status: (params.status as ResultStatus) || undefined,
        departmentId: params.departmentId ? Number(params.departmentId) : undefined,
        criticalOnly: params.critical || undefined,
        overdueOnly: params.overdueOnly || undefined,
        criticalPendingOnly: params.criticalPendingOnly || undefined,
        query: params.q || undefined,
        page: params.page - 1,
        size: coercePageSize(params.size),
        sort: params.sort || undefined,
      }),
    [
      params.size,
      params.sort,
      params.status,
      params.departmentId,
      params.critical,
      params.overdueOnly,
      params.criticalPendingOnly,
      params.q,
      params.page,
    ],
    {
      cacheKey: `results:${params.size}:${params.sort}:${params.status}:${params.departmentId}:${params.critical}:${params.overdueOnly}:${params.criticalPendingOnly}:${params.q}:${params.page}`,
    },
  );

  const rows = data?.content ?? [];
  const batchEligibleRows = rows.filter(
    (r) =>
      (r.status === 'ENTERED' && canVerify && (r.complete || r.resultMode === 'CULTURE')) ||
      (r.status === 'VERIFIED' && canApprove && (r.complete || r.resultMode === 'CULTURE') && !r.criticalAckRequired),
  );
  const selectedRows = rows.filter((r) => selectedIds.has(r.id));
  const selectedEntered = selectedRows.filter((r) => r.status === 'ENTERED');
  const selectedVerified = selectedRows.filter((r) => r.status === 'VERIFIED');

  const toggleRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllEligible = () => {
    if (batchEligibleRows.length === 0) return;
    if (batchEligibleRows.every((r) => selectedIds.has(r.id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(batchEligibleRows.map((r) => r.id)));
    }
  };

  const runBatchAction = async (kind: 'verify' | 'approve', targets: ResultListItem[]) => {
    if (targets.length === 0) return;
    setBatchBusy(true);
    setBatchProgress({ done: 0, total: targets.length });
    let ok = 0;
    let failed = 0;
    let firstErr: string | null = null;
    for (const [index, row] of targets.entries()) {
      try {
        if (kind === 'verify') {
          await resultsApi.verify(row.id);
        } else {
          await resultsApi.approve(row.id);
        }
        ok++;
      } catch (err) {
        failed++;
        if (!firstErr && err instanceof ApiError) firstErr = err.message;
      }
      // Sequential by necessity — each sign-off is an audited write — so say where it has got to
      // rather than freezing the bar for the length of the run.
      setBatchProgress({ done: index + 1, total: targets.length });
    }
    setBatchBusy(false);
    setBatchProgress(null);
    setSelectedIds(new Set());
    if (ok > 0) {
      toast.success(
        kind === 'verify'
          ? t('Batch verified {count} result(s)', { count: ok })
          : t('Batch approved {count} result(s)', { count: ok }),
      );
    }
    if (failed > 0) {
      toast.error(
        firstErr
          ? t('{count} skipped: {msg}', { count: failed, msg: firstErr })
          : t('{count} result(s) require individual review', { count: failed }),
      );
    }
    refetch();
    summary.refetch();
  };

  const showSelection = (canVerify || canApprove) && batchEligibleRows.length > 0;

  // r.priority and r.testName/testCode/departmentName are clinical catalog/order data — left untranslated.
  const columns: Column<ResultListItem>[] = [
    ...(showSelection
      ? [
          {
            key: 'select',
            header: (
              <input
                type="checkbox"
                aria-label={t('Select all eligible results')}
                checked={batchEligibleRows.length > 0 && batchEligibleRows.every((r) => selectedIds.has(r.id))}
                onChange={toggleAllEligible}
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
              />
            ),
            cell: (r: ResultListItem) => {
              const eligible = batchEligibleRows.some((x) => x.id === r.id);
              return (
                <div onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    disabled={!eligible}
                    checked={selectedIds.has(r.id)}
                    onChange={() => toggleRow(r.id)}
                    aria-label={t('Select {test}', { test: r.testName })}
                    className="h-4 w-4 rounded border-input text-primary focus:ring-primary disabled:opacity-30"
                  />
                </div>
              );
            },
          } as Column<ResultListItem>,
        ]
      : []),
    {
      key: 'test',
      header: t('Test'),
      sortKey: 'testName',
      cell: (r) => (
        <span className="flex items-center gap-2">
          {r.hasCritical && <FlatCriticalAlertIcon className="h-4 w-4 shrink-0" />}
          {r.priority !== 'ROUTINE' && <Badge tone={r.priority === 'STAT' ? 'critical' : 'warning'}>{r.priority}</Badge>}
          {r.resultMode === 'CULTURE' && (
            <Badge tone="info" variant="subtle">
              <FlatCulturePetriIcon className="mr-1 inline h-3.5 w-3.5" />
              {t('Culture')}
            </Badge>
          )}
          <span className="font-medium">{r.testName}</span>
          <span className="font-mono text-xs text-muted">{r.testCode}</span>
        </span>
      ),
    },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (r) => (
        <span>
          {r.patientName} <span className="font-mono text-xs text-muted">{r.patientMrn}</span>
        </span>
      ),
    },
    { key: 'acc', header: t('Accession'), sortKey: 'sample.accessionNumber', cell: (r) => <span className="font-mono text-xs">{r.accessionNumber}</span>, hideOnMobile: true },
    { key: 'dept', header: t('Department'), sortKey: 'departmentName', cell: (r) => r.departmentName, hideOnMobile: true },
    { key: 'date', header: t('Received'), sortKey: 'createdAt', cell: (r) => formatDate(r.createdAt), hideOnMobile: true },
    {
      key: 'status',
      header: t('Status & Flow'),
      sortKey: 'status',
      cell: (r) => (
        <div className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge
              tone={RESULT_STATUS_TONE[r.status]}
              variant="subtle"
              dot={r.status === 'PENDING' || r.hasCritical}
            >
              {t(RESULT_STATUS_LABEL[r.status])}
            </Badge>
            {r.hasAbnormal && !r.hasCritical && <Badge tone="warning" variant="subtle">{t('Abn')}</Badge>}
            {!r.complete && r.status !== 'PENDING' && r.resultMode !== 'CULTURE' && (
              <Badge tone="warning" variant="subtle">{t('Incomplete')}</Badge>
            )}
            {r.overdue && <Badge tone="danger" variant="subtle">{t('Overdue')}</Badge>}
            {r.criticalAckRequired && <Badge tone="critical" dot>{t('Callback due')}</Badge>}
            {r.autoVerified && <Badge tone="neutral" variant="subtle">{t('Auto')}</Badge>}
          </span>
          <PathologyJourneyBar mode="result" status={r.status} variant="compact" />
        </div>
      ),
    },
  ];

  const pendingCount = summary.data?.PENDING ?? 0;
  const enteredCount = summary.data?.ENTERED ?? 0;
  const verifiedCount = summary.data?.VERIFIED ?? 0;
  const approvedCount = summary.data?.APPROVED ?? 0;
  const criticalPendingCount = summary.data?.CRITICAL_PENDING ?? 0;

  return (
    <PathologyPageMotion>
      <PathologyHeader resultCounts={summary.data} />

      <PathologyKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <PathologyKpiCard
          label={t('Pending entry')}
          numericValue={pendingCount}
          subtitle={t('Next → Enter values')}
          icon={<FlatResultEntryIcon className="h-5 w-5" />}
          tone="warning"
          highlight={pendingCount > 0}
          active={params.status === 'PENDING'}
          onClick={() => set({ status: params.status === 'PENDING' ? '' : 'PENDING' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('For verification')}
          numericValue={enteredCount}
          subtitle={t('Next → Tech verify')}
          icon={<FlatVerifyCheckIcon className="h-5 w-5" />}
          tone="primary"
          active={params.status === 'ENTERED'}
          onClick={() => set({ status: params.status === 'ENTERED' ? '' : 'ENTERED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('For approval')}
          numericValue={verifiedCount}
          subtitle={t('Next → Pathologist sign')}
          icon={<FlatTurnaroundClockIcon className="h-5 w-5" />}
          tone="primary"
          active={params.status === 'VERIFIED'}
          onClick={() => set({ status: params.status === 'VERIFIED' ? '' : 'VERIFIED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Approved')}
          numericValue={approvedCount}
          subtitle={t('Next → Release report')}
          icon={<FlatApproveStampIcon className="h-5 w-5" />}
          tone="success"
          active={params.status === 'APPROVED'}
          onClick={() => set({ status: params.status === 'APPROVED' ? '' : 'APPROVED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Callback due')}
          numericValue={criticalPendingCount}
          subtitle={summary.data?.OVERDUE ? `${summary.data.OVERDUE} ${t('overdue')}` : t('Critical watch')}
          icon={<FlatCriticalAlertIcon className="h-5 w-5" />}
          tone={criticalPendingCount > 0 ? 'danger' : 'neutral'}
          highlight={criticalPendingCount > 0}
          active={params.criticalPendingOnly}
          onClick={() => set({ criticalPendingOnly: !params.criticalPendingOnly })}
          loading={summary.loading && !summary.data}
        />
      </PathologyKpiGrid>

      <Card>
        <div className="flex flex-wrap gap-1.5 border-b border-border p-3">
          {tOpts(TABS).map((tab) => {
            const count = tab.value ? summary.data?.[tab.value] : undefined;
            return (
              <PathologyFilterPill
                key={tab.value || 'all'}
                active={params.status === tab.value}
                tone={tab.value === 'PENDING' ? 'warning' : 'primary'}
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

        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search test, patient or MRN')}
            />
          </div>
          <div className="sm:w-56">
            {/* Department names are lab-configured catalog data; tOpts leaves them untouched since
                they won't match a dictionary key — only "All departments" actually translates. */}
            <Select
              options={tOpts([
                { value: '', label: 'All departments' },
                ...(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name })),
              ])}
              value={params.departmentId}
              onChange={(e) => set({ departmentId: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={params.critical}
              onChange={(e) => set({ critical: e.target.checked })}
              className="h-4 w-4 rounded border-input"
            />
            {t('Critical only')}
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={params.overdueOnly}
              onChange={(e) => set({ overdueOnly: e.target.checked })}
              className="h-4 w-4 rounded border-input"
            />
            {t('Overdue only')}
            {summary.data?.OVERDUE ? (
              <span className="rounded-full bg-danger/15 px-1.5 text-xs font-semibold text-danger">
                {summary.data.OVERDUE}
              </span>
            ) : null}
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={params.criticalPendingOnly}
              onChange={(e) => set({ criticalPendingOnly: e.target.checked })}
              className="h-4 w-4 rounded border-input"
            />
            {t('Callback pending')}
            {summary.data?.CRITICAL_PENDING ? (
              <span className="rounded-full bg-critical/15 px-1.5 text-xs font-semibold text-critical">
                {summary.data.CRITICAL_PENDING}
              </span>
            ) : null}
          </label>
        </div>

        {selectedRows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/25 bg-primary/5 px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">
              {t('{count} result(s) selected for batch sign-off', { count: selectedRows.length })}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {batchProgress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {t('{done} of {total}…', batchProgress)}
                </span>
              )}
              {selectedEntered.length > 0 && canVerify && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={batchBusy}
                  onClick={() => setBatchConfirm({ kind: 'verify', targets: selectedEntered })}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                  {t('Verify Selected ({n})', { n: selectedEntered.length })}
                </Button>
              )}
              {selectedVerified.length > 0 && canApprove && (
                <Button
                  size="sm"
                  loading={batchBusy}
                  onClick={() => setBatchConfirm({ kind: 'approve', targets: selectedVerified })}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  {t('Approve Selected ({n})', { n: selectedVerified.length })}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())} disabled={batchBusy}>
                {t('Clear')}
              </Button>
            </div>
          </div>
        )}

        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.content ?? []}
              rowKey={(r) => r.id}
              loading={loading && !data}
              emptyState={
                <EmptyState
                  title={isFiltered ? t('Nothing matches these filters') : t('Nothing in this queue')}
                  message={
                    isFiltered
                      ? t('No result matches the filters you have set. Clear them to see the whole queue.')
                      : t('Results appear here once a sample is received into the lab.')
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
              rowHref={(r) => `/app/results/${r.id}`}
              onRowClick={(r) => navigate(`/app/results/${r.id}`)}
              // The row link belongs on the test name, not on column 0 — with bulk selection on,
              // column 0 is the checkbox, and wrapping it put an <input> inside an <a>.
              linkColumnKey="test"
              sort={params.sort}
              onSortChange={(sort) => set({ sort })}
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

      {/* Batch sign-off is a clinical release of someone else's results, and undoing it needs a
          formal amendment — so it asks first, and says exactly how many and whose. */}
      <ConfirmDialog
        open={batchConfirm !== null}
        onClose={() => setBatchConfirm(null)}
        onConfirm={async () => {
          if (batchConfirm) await runBatchAction(batchConfirm.kind, batchConfirm.targets);
        }}
        title={
          batchConfirm?.kind === 'approve'
            ? t('Approve {n} result(s)?', { n: batchConfirm?.targets.length ?? 0 })
            : t('Verify {n} result(s)?', { n: batchConfirm?.targets.length ?? 0 })
        }
        message={t(
          'This signs off every selected result in one go: {names}. Any that need a documented override are skipped and stay in the queue for individual review.',
          {
            names: (batchConfirm?.targets ?? [])
              .slice(0, 8)
              .map((r) => `${r.patientName} · ${r.testName}`)
              .join('; ') + ((batchConfirm?.targets.length ?? 0) > 8 ? '; …' : ''),
          },
        )}
        confirmLabel={batchConfirm?.kind === 'approve' ? t('Approve all') : t('Verify all')}
        tone="danger"
      />
    </PathologyPageMotion>
  );
}
