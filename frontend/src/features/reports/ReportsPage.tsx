import { useState } from 'react';
import { Eye, MessageCircle, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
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
import { SignAndReleaseModal } from './SignAndReleaseModal';
import { DeliverReportModal } from './DeliverReportModal';
import { REPORT_STATUS_TONE, type ReportDetail, type ReportListItem, type ReportStatus } from './types';
import { useT, tOpts } from '@/i18n';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';

const PAGE_SIZE = 20;
/** Per-list, not global: a bench clearing a backlog wants bigger pages than a short list does. */
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

/** Guards the URL against a hand-edited size — an unbounded value would ask the server for everything. */
function coercePageSize(size: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : PAGE_SIZE;
}
const PARAMS = { status: '', q: '', page: 1, sort: '', size: PAGE_SIZE };

export function ReportsPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const canGenerate = hasPermission(PERMISSIONS.REPORT_GENERATE);
  const canDeliver = hasPermission(PERMISSIONS.REPORT_DELIVER);

  const { params, set } = useListParams(PARAMS);
  const isFiltered = Boolean(params.status || params.q);
  const clearFilters = () => {
    // See ResultsQueuePage: the search box only follows the URL on back/forward.
    setSearch('');
    set({ status: '', q: '' });
  };
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const toast = useToast();
  const [signingRow, setSigningRow] = useState<ReportListItem | null>(null);
  // The list row has no signatories (ReportListItem is deliberately lightweight) — the modal needs
  // the full report detail to show the signature checkboxes, so it's fetched when a row is opened.
  const [signingDetail, setSigningDetail] = useState<ReportDetail | null>(null);
  const [signingLoadingId, setSigningLoadingId] = useState<number | null>(null);
  const [deliverRow, setDeliverRow] = useState<ReportListItem | null>(null);

  const openSignModal = async (row: ReportListItem) => {
    setSigningLoadingId(row.id);
    try {
      const detail = await reportsApi.get(row.id);
      setSigningDetail(detail);
      setSigningRow(row);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to load report details'));
    } finally {
      setSigningLoadingId(null);
    }
  };

  const closeSignModal = () => {
    setSigningRow(null);
    setSigningDetail(null);
  };

  const summary = useQuery(() => reportsApi.summary(), []);

  const { data, loading, error, refetch } = useQuery(
    () =>
      reportsApi.list({
        status: (params.status as ReportStatus) || undefined,
        query: params.q || undefined,
        page: params.page - 1,
        size: coercePageSize(params.size),
        sort: params.sort || undefined,
      }),
    [params.status, params.q, params.page, params.sort, params.size],
    { cacheKey: `reports:${params.status}:${params.q}:${params.page}:${params.sort}:${params.size}` },
  );

  const refreshAll = () => {
    refetch();
    summary.refetch();
  };

  const columns: Column<ReportListItem>[] = [
    { key: 'no', header: t('Report'), sortKey: 'reportNumber', cell: (r) => <span className="font-mono text-xs font-semibold text-primary">{r.reportNumber}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      sortKey: 'patient.fullName',
      cell: (r) => (
        <span className="flex items-center gap-2">
          {r.hasCritical && <FlatCriticalAlertIcon className="h-4 w-4 shrink-0" />}
          <span className="font-medium">{r.patientName}</span>
          <span className="font-mono text-xs text-muted">{r.patientMrn}</span>
        </span>
      ),
    },
    { key: 'order', header: t('Order'), cell: (r) => r.orderNumber, hideOnMobile: true },
    {
      key: 'tests',
      header: t('Tests'),
      cell: (r) => (
        <div className="max-w-[220px]">
          <span className="font-medium tabular-nums">{r.testCount}</span>
          {r.testNames && r.testNames.length > 0 && (
            <p className="truncate text-[11px] text-muted" title={r.testNames.join(', ')}>
              {r.testNames.join(', ')}
            </p>
          )}
        </div>
      ),
      hideOnMobile: true,
    },
    { key: 'date', header: t('Generated'), sortKey: 'generatedAt', cell: (r) => formatDate(r.generatedAt), hideOnMobile: true },
    {
      key: 'status',
      header: t('Status & Flow'),
      sortKey: 'status',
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
    {
      key: 'actions',
      header: t('Quick actions'),
      className: 'text-right',
      cell: (r) => (
        <div
          className="flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {r.status === 'GENERATED' && canGenerate && (
            <Button size="sm" onClick={() => openSignModal(r)} loading={signingLoadingId === r.id}>
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {t('Sign & Release')}
            </Button>
          )}
          {r.status !== 'GENERATED' && canDeliver && (
            <Button
              size="sm"
              variant="secondary"
              className="border-emerald-500/40 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-400"
              onClick={() => setDeliverRow(r)}
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden />
              {t('WhatsApp')}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/app/reports/${r.id}`)}
            title={t('Open & print report')}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      ),
    },
  ];

  const totalCount = summary.data?.TOTAL ?? data?.totalElements ?? 0;
  const genCount = summary.data?.GENERATED ?? 0;
  const relCount = summary.data?.RELEASED ?? 0;
  const delCount = summary.data?.DELIVERED ?? 0;

  return (
    <PathologyPageMotion>
      <PathologyHeader />

      <PathologyKpiGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PathologyKpiCard
          label={t('Total reports')}
          numericValue={totalCount}
          subtitle={t('All diagnostic records')}
          icon={<FlatLabReportIcon className="h-5 w-5" />}
          tone="primary"
          active={params.status === ''}
          onClick={() => set({ status: '' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Generated')}
          numericValue={genCount}
          subtitle={t('Next → Sign & Release')}
          icon={<FlatTurnaroundClockIcon className="h-5 w-5" />}
          tone="warning"
          highlight={genCount > 0}
          active={params.status === 'GENERATED'}
          onClick={() => set({ status: params.status === 'GENERATED' ? '' : 'GENERATED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Released')}
          numericValue={relCount}
          subtitle={t('Next → Deliver to patient')}
          icon={<FlatApproveStampIcon className="h-5 w-5" />}
          tone="primary"
          active={params.status === 'RELEASED'}
          onClick={() => set({ status: params.status === 'RELEASED' ? '' : 'RELEASED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Delivered')}
          numericValue={delCount}
          subtitle={t('WhatsApp / Portal / Print')}
          icon={<FlatDeliverReportIcon className="h-5 w-5" />}
          tone="success"
          active={params.status === 'DELIVERED'}
          onClick={() => set({ status: params.status === 'DELIVERED' ? '' : 'DELIVERED' })}
          loading={summary.loading && !summary.data}
        />
      </PathologyKpiGrid>

      <Card>
        <div className="flex flex-wrap gap-1.5 border-b border-border p-3">
          {tOpts([
            { value: '', label: 'All statuses' },
            { value: 'GENERATED', label: 'Generated' },
            { value: 'RELEASED', label: 'Released' },
            { value: 'DELIVERED', label: 'Delivered' },
          ]).map((tab) => {
            const count = tab.value ? summary.data?.[tab.value] : undefined;
            return (
              <PathologyFilterPill
                key={tab.value || 'all'}
                active={params.status === tab.value}
                tone={tab.value === 'GENERATED' ? 'warning' : 'primary'}
                onClick={() => set({ status: tab.value })}
              >
                <span>{tab.label}</span>
                {count != null && count > 0 && (
                  <span className="rounded-full bg-black/10 px-1.5 text-[10px] font-bold tabular-nums">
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
            title={isFiltered ? t('No reports match these filters') : t('No reports')}
            message={
              isFiltered
                ? t('No report matches the filters you have set. Clear them to see every report.')
                : t('Generate a report from a lab order once its results are approved.')
            }
            action={
              isFiltered ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  {t('Clear filters')}
                </Button>
              ) : undefined
            }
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
                sort={params.sort}
                // Sorting is a server query, so it resets to page 1 — staying on page 7 of a
                // differently-ordered list would show arbitrary rows.
                onSortChange={(sort) => set({ sort })}
              />
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
                              pageSize={coercePageSize(params.size)}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageSizeChange={(size) => set({ size })}
              />
            </>
          )
        )}
      </Card>

      {signingRow && signingDetail && (
        <SignAndReleaseModal
          open={!!signingRow}
          onClose={closeSignModal}
          reportId={signingRow.id}
          reportNumber={signingRow.reportNumber}
          patientName={signingRow.patientName}
          signatories={signingDetail.signatories}
          onReleased={() => {
            refreshAll();
            closeSignModal();
          }}
        />
      )}

      {deliverRow && (
        <DeliverReportModal
          open={!!deliverRow}
          onClose={() => setDeliverRow(null)}
          reportId={deliverRow.id}
          reportNumber={deliverRow.reportNumber}
          patientName={deliverRow.patientName}
          patientPhone={deliverRow.patientPhone}
          verificationToken={deliverRow.verificationToken}
          initialMethod="WHATSAPP_DIRECT"
          onDone={refreshAll}
        />
      )}
    </PathologyPageMotion>
  );
}
