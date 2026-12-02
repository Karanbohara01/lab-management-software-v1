import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useNavigateFrom } from '@/lib/navigation';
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
  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));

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
        size: PAGE_SIZE,
      }),
    [
      params.status,
      params.departmentId,
      params.critical,
      params.overdueOnly,
      params.criticalPendingOnly,
      params.q,
      params.page,
    ],
    {
      cacheKey: `results:${params.status}:${params.departmentId}:${params.critical}:${params.overdueOnly}:${params.criticalPendingOnly}:${params.q}:${params.page}`,
    },
  );

  // r.priority and r.testName/testCode/departmentName are clinical catalog/order data — left untranslated.
  const columns: Column<ResultListItem>[] = [
    {
      key: 'test',
      header: t('Test'),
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
    { key: 'acc', header: t('Accession'), cell: (r) => <span className="font-mono text-xs">{r.accessionNumber}</span>, hideOnMobile: true },
    { key: 'dept', header: t('Department'), cell: (r) => r.departmentName, hideOnMobile: true },
    { key: 'date', header: t('Received'), cell: (r) => formatDate(r.createdAt), hideOnMobile: true },
    {
      key: 'status',
      header: t('Status & Flow'),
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
                  title={t('Nothing in this queue')}
                  message={t('Results appear here once a sample is received into the lab.')}
                />
              }
              rowHref={(r) => `/app/results/${r.id}`}
              onRowClick={(r) => navigate(`/app/results/${r.id}`)}
            />
            {data && data.totalPages > 1 && (
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            )}
          </>
        )}
      </Card>
    </PathologyPageMotion>
  );
}
