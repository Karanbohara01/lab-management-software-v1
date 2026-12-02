import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useNavigateFrom } from '@/lib/navigation';
import { formatDate } from '@/features/patients/format';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import {
  FlatApproveStampIcon,
  FlatCriticalAlertIcon,
  FlatDeliverReportIcon,
  FlatLabReportIcon,
  FlatTurnaroundClockIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  PathologyFilterPill,
  PathologyJourneyBar,
  PathologyKpiCard,
  PathologyKpiGrid,
  PathologyPageMotion,
} from '@/features/pathology/PathologyUi';
import { reportsApi } from './api';
import { REPORT_STATUS_TONE, type ReportListItem, type ReportStatus } from './types';
import { useT, tOpts } from '@/i18n';

const PAGE_SIZE = 20;
/** Lives in the URL, so returning from a report lands on the same filter, search and page. */
const PARAMS = { status: '', q: '', page: 1 };

export function ReportsPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));

  const { data, loading, error, refetch } = useQuery(
    () =>
      reportsApi.list({
        status: (params.status as ReportStatus) || undefined,
        query: params.q || undefined,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.status, params.q, params.page],
    { cacheKey: `reports:${params.status}:${params.q}:${params.page}` },
  );

  const columns: Column<ReportListItem>[] = [
    { key: 'no', header: t('Report'), cell: (r) => <span className="font-mono text-xs">{r.reportNumber}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (r) => (
        <span className="flex items-center gap-2">
          {r.hasCritical && <FlatCriticalAlertIcon className="h-4 w-4 shrink-0" />}
          <span className="font-medium">{r.patientName}</span>
          <span className="font-mono text-xs text-muted">{r.patientMrn}</span>
        </span>
      ),
    },
    { key: 'order', header: t('Order'), cell: (r) => r.orderNumber, hideOnMobile: true },
    { key: 'tests', header: t('Tests'), cell: (r) => r.testCount, hideOnMobile: true },
    { key: 'date', header: t('Generated'), cell: (r) => formatDate(r.generatedAt), hideOnMobile: true },
    {
      key: 'status',
      header: t('Status & Flow'),
      cell: (r) => (
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5">
            <Badge tone={REPORT_STATUS_TONE[r.status]}>{r.status}</Badge>
            {r.reportVersion > 1 && <Badge tone="warning">v{r.reportVersion}</Badge>}
          </span>
          <PathologyJourneyBar mode="report" status={r.status} variant="compact" />
        </div>
      ),
    },
  ];

  const rows = data?.content ?? [];
  const genCount = rows.filter((r) => r.status === 'GENERATED').length;
  const relCount = rows.filter((r) => r.status === 'RELEASED').length;
  const delCount = rows.filter((r) => r.status === 'DELIVERED').length;

  return (
    <PathologyPageMotion>
      <PathologyHeader />

      <PathologyKpiGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PathologyKpiCard
          label={t('Total reports')}
          numericValue={data?.totalElements ?? 0}
          subtitle={t('Diagnostic records')}
          icon={<FlatLabReportIcon className="h-5 w-5" />}
          tone="primary"
          loading={loading && !data}
        />
        <PathologyKpiCard
          label={t('Generated (page)')}
          numericValue={genCount}
          subtitle={t('Next → Sign & Release')}
          icon={<FlatTurnaroundClockIcon className="h-5 w-5" />}
          tone="warning"
          highlight={genCount > 0}
          loading={loading && !data}
        />
        <PathologyKpiCard
          label={t('Released (page)')}
          numericValue={relCount}
          subtitle={t('Next → Deliver to patient')}
          icon={<FlatApproveStampIcon className="h-5 w-5" />}
          tone="primary"
          loading={loading && !data}
        />
        <PathologyKpiCard
          label={t('Delivered (page)')}
          numericValue={delCount}
          subtitle={t('WhatsApp / Portal / Print')}
          icon={<FlatDeliverReportIcon className="h-5 w-5" />}
          tone="success"
          loading={loading && !data}
        />
      </PathologyKpiGrid>

      <Card>
        <div className="flex flex-wrap gap-1.5 border-b border-border p-3">
          {tOpts([
            { value: '', label: 'All statuses' },
            { value: 'GENERATED', label: 'Generated' },
            { value: 'RELEASED', label: 'Released' },
            { value: 'DELIVERED', label: 'Delivered' },
          ]).map((tab) => (
            <PathologyFilterPill
              key={tab.value || 'all'}
              active={params.status === tab.value}
              tone={tab.value === 'GENERATED' ? 'warning' : 'primary'}
              onClick={() => set({ status: tab.value })}
            >
              {tab.label}
            </PathologyFilterPill>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search report no., patient or MRN')}
            />
          </div>
          <div className="sm:w-48">
            <Select
              options={tOpts([
                { value: '', label: 'All statuses' },
                { value: 'GENERATED', label: 'Generated' },
                { value: 'RELEASED', label: 'Released' },
                { value: 'DELIVERED', label: 'Delivered' },
              ])}
              value={params.status}
              onChange={(e) => set({ status: e.target.value })}
            />
          </div>
        </div>

        {loading && !data ? (
          <TableSkeleton columns={columns.length} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.content.length === 0 ? (
          <EmptyState
            title={t('No reports')}
            message={t('Generate a report from a lab order once its results are approved.')}
          />
        ) : (
          data && (
            <>
              <DataTable
                columns={columns}
                rows={data.content}
                rowKey={(r) => r.id}
                rowHref={(r) => `/app/reports/${r.id}`}
                onRowClick={(r) => navigate(`/app/reports/${r.id}`)}
              />
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            </>
          )
        )}
      </Card>
    </PathologyPageMotion>
  );
}
