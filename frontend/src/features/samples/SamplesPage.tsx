import { useEffect, useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useNavigateFrom } from '@/lib/navigation';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { SearchInput } from '@/components/ui/SearchInput';
import { departmentsApi } from '@/features/departments/api';
import { branchesApi, type Branch } from '@/features/branches/api';
import { useAuth } from '@/features/auth/useAuth';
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
const TABS: { value: '' | SampleStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'AWAITING_COLLECTION', label: 'Awaiting collection' },
  { value: 'COLLECTED', label: 'Collected' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'REJECTED', label: 'Rejected' },
];
/** Lives in the URL, so returning from a sample lands on the same tab, filters, search and page. */
const PARAMS = { status: '', departmentId: '', branchId: '', q: '', page: 1 };

export function SamplesPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { user } = useAuth();
  const isHq = !user?.homeBranchId;
  const tabs = tOpts(TABS);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [scan, setScan] = useState('');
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
        size: PAGE_SIZE,
      }),
    [params.status, params.departmentId, params.branchId, params.q, params.page],
    { cacheKey: `samples:${params.status}:${params.departmentId}:${params.branchId}:${params.q}:${params.page}` },
  );

  const onScan = async (e: FormEvent) => {
    e.preventDefault();
    const code = scan.trim();
    if (!code) return;
    try {
      const found = await samplesApi.lookup(code);
      setScan('');
      navigate(`/app/samples/${found.id}`);
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.status === 404
          ? t('No sample with barcode {code}', { code })
          : t('Lookup failed'),
      );
    }
  };

  const columns: Column<SampleListItem>[] = [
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
        <form onSubmit={onScan} className="flex items-center gap-2 p-3.5">
          <div className="flex-1">
            <Input
              leadingIcon={<FlatBarcodeScanIcon className="h-4 w-4" />}
              placeholder={t('Scan or type a barcode / accession number')}
              value={scan}
              onChange={(e) => setScan(e.target.value)}
              autoFocus
            />
          </div>
          <Button type="submit">{t('Look up')}</Button>
        </form>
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

        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.content ?? []}
              rowKey={(s) => s.id}
              loading={loading && !data}
              emptyState={
                <EmptyState
                  title={t('No samples')}
                  message={t('Samples are generated automatically when a lab order is confirmed.')}
                />
              }
              rowHref={(s) => `/app/samples/${s.id}`}
              onRowClick={(s) => navigate(`/app/samples/${s.id}`)}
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
