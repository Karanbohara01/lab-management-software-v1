import { useState } from 'react';
import { Download, Library, Plus, Upload } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { departmentsApi } from '@/features/departments/api';
import { testCatalogApi } from './api';
import { SPECIMEN_LABELS, type TestDetail, type TestListItem } from './types';
import { TestFormModal } from './TestFormModal';
import { ImportMasterTestsModal } from './masterCatalog/ImportMasterTestsModal';
import { ImportTestsCsvModal } from './ImportTestsCsvModal';
import { useT } from '@/i18n';

const PAGE_SIZE = 20;
const npr = new Intl.NumberFormat('en-NP', { style: 'currency', currency: 'NPR', maximumFractionDigits: 0 });
/** Lives in the URL, so returning to the list lands on the same search, filter and page. */
const PARAMS = { q: '', departmentId: '', page: 1 };

export function TestCatalogPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.TEST_CATALOG_WRITE);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TestDetail | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvOpen, setImportCsvOpen] = useState(false);

  const departments = useQuery(() => departmentsApi.list(false), []);
  const { data, loading, error, refetch } = useQuery(
    () =>
      testCatalogApi.list({
        query: params.q || undefined,
        departmentId: params.departmentId ? Number(params.departmentId) : undefined,
        activeOnly: false,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.q, params.departmentId, params.page],
    { cacheKey: `tests:${params.q}:${params.departmentId}:${params.page}` },
  );

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = async (row: TestListItem) => {
    setLoadingEdit(true);
    try {
      const detail = await testCatalogApi.get(row.id);
      setEditing(detail);
      setModalOpen(true);
    } finally {
      setLoadingEdit(false);
    }
  };

  const columns: Column<TestListItem>[] = [
    {
      key: 'code',
      header: t('Code'),
      cell: (row) => <span className="whitespace-nowrap font-mono text-xs">{row.code}</span>,
    },
    {
      key: 'name',
      header: t('Test'),
      cell: (row) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{row.name}</span>
          {row.type === 'PROFILE' && (
            <Badge tone="warning" variant="subtle">
              {t('Package')}
            </Badge>
          )}
          {row.hasInterpretation && (
            <Badge tone="info" variant="subtle">
              {t('Interpretation')}
            </Badge>
          )}
        </span>
      ),
    },
    { key: 'dept', header: t('Department'), cell: (row) => row.departmentName, hideOnMobile: true },
    { key: 'specimen', header: t('Specimen'), cell: (row) => t(SPECIMEN_LABELS[row.specimenType]), hideOnMobile: true },
    {
      key: 'params',
      header: t('Params / Tests'),
      cell: (row) =>
        row.type === 'PROFILE' ? (
          <span className="whitespace-nowrap font-medium text-sky-700 dark:text-sky-300">
            {row.memberCount} {row.memberCount === 1 ? t('test') : t('tests')}
          </span>
        ) : (
          row.parameterCount
        ),
      hideOnMobile: true,
    },
    {
      key: 'price',
      header: t('Price / B2B / Comm.'),
      cell: (row) => (
        <div className="text-right">
          <div className="font-medium">{npr.format(row.price)}</div>
          {row.b2bDiscountType && (
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
              {row.b2bDiscountType === 'NONE'
                ? t('B2B: 0% net')
                : row.b2bDiscountType === 'AMOUNT'
                  ? `B2B: −NPR ${row.b2bDiscountValue ?? 0}`
                  : `B2B: −${row.b2bDiscountValue ?? 0}%`}
            </div>
          )}
          {row.commissionRate != null && (
            <div className="text-[11px] text-muted">
              {row.commissionRate === 0
                ? t('Comm: 0% excl.')
                : row.commissionCalcType === 'FIXED_AMOUNT'
                  ? `Comm: NPR ${row.commissionRate}`
                  : `Comm: ${row.commissionRate}%`}
            </div>
          )}
        </div>
      ),
      className: 'text-right',
    },
    {
      key: 'status',
      header: t('Status'),
      cell: (row) => <Badge tone={row.active ? 'success' : 'neutral'}>{t(row.active ? 'Active' : 'Inactive')}</Badge>,
    },
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="frontDesk"
        active="tests"
        title={t('Test catalog')}
        description={t('Configure tests, their specimen requirements, pricing and result parameters.')}
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => testCatalogApi.exportCsv()}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export CSV')}
              </Button>
              <Button variant="secondary" onClick={() => setImportCsvOpen(true)}>
                <Upload className="h-4 w-4" aria-hidden />
                {t('Import CSV')}
              </Button>
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                <Library className="h-4 w-4" aria-hidden />
                {t('Import from master catalogue')}
              </Button>
              <Button onClick={openCreate} loading={loadingEdit}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('New test')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by name or code')}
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
        </div>

        {loading && !data ? (
          <TableSkeleton columns={columns.length} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.content.length === 0 ? (
          <EmptyState
            title={t('No tests found')}
            message={params.q || params.departmentId ? t('Adjust the filters.') : t('Add the first test to the catalog.')}
            action={canWrite && !params.q && !params.departmentId ? <Button onClick={openCreate}>{t('New test')}</Button> : undefined}
          />
        ) : (
          data && (
            <>
              <DataTable
                columns={columns}
                rows={data.content}
                rowKey={(row) => row.id}
                onRowClick={canWrite ? openEdit : undefined}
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

      <TestFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        test={editing}
        departments={departments.data ?? []}
        onSaved={refetch}
      />

      <ImportMasterTestsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          refetch();
          departments.refetch();
        }}
      />

      <ImportTestsCsvModal
        open={importCsvOpen}
        onClose={() => setImportCsvOpen(false)}
        onImported={() => {
          refetch();
          departments.refetch();
        }}
      />
    </>
  );
}
