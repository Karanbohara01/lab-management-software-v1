import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Download } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Tabs } from '@/components/ui/Tabs';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { adToBs } from '@/lib/nepaliDate';
import { branchesApi, type Branch } from '@/features/branches/api';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { exportCsv, exportExcel, exportXml } from '@/lib/exportData';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';
import { invoicesApi } from './api';
import {
  INVOICE_STATUS_TONE,
  PAYMENT_STATUS_TONE,
  type InvoiceListItem,
  type InvoiceStatus,
} from './types';
import { useT } from '@/i18n';

const EXPORT_COLUMNS: { key: keyof InvoiceListItem; header: string }[] = [
  { key: 'invoiceNumber', header: 'InvoiceNumber' },
  { key: 'orderNumber', header: 'OrderNumber' },
  { key: 'patientName', header: 'PatientName' },
  { key: 'patientMrn', header: 'PatientMrn' },
  { key: 'status', header: 'Status' },
  { key: 'paymentStatus', header: 'PaymentStatus' },
  { key: 'totalAmount', header: 'TotalAmount' },
  { key: 'balance', header: 'Balance' },
  { key: 'createdAt', header: 'CreatedAt' },
];

const PAGE_SIZE = 20;
/** Lives in the URL, so returning from an invoice lands on the same search, filters and page. */
const PARAMS = { source: 'lab', q: '', status: '', unpaidOnly: false, branchId: '', page: 1 };

function computeIpdBalance(a: IpdAdmission) {
  const paid = a.totalDepositsPaid ?? a.initialDepositAmount;
  const discount = a.discountAmount || 0;
  const netBillable = Math.max(0, a.runningChargesTotal - discount);
  const due = Math.max(0, netBillable - paid);
  return { paid, netBillable, due };
}

export function InvoicesPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { user } = useAuth();
  const isHq = !user?.homeBranchId;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [exporting, setExporting] = useState(false);

  const { params, set } = useListParams(PARAMS);
  const source: 'lab' | 'ipd' = params.source === 'ipd' ? 'ipd' : 'lab';
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));

  useEffect(() => {
    if (isHq) branchesApi.list(true).then(setBranches);
  }, [isHq]);

  const { data, loading, error, refetch } = useQuery(
    () =>
      source === 'lab'
        ? invoicesApi.list({
            status: (params.status as InvoiceStatus) || undefined,
            unpaidOnly: params.unpaidOnly || undefined,
            branchId: params.branchId ? Number(params.branchId) : undefined,
            query: params.q || undefined,
            page: params.page - 1,
            size: PAGE_SIZE,
          })
        : Promise.resolve(null),
    [source, params.status, params.unpaidOnly, params.branchId, params.q, params.page],
    { cacheKey: `invoices:${source}:${params.q}:${params.status}:${params.unpaidOnly}:${params.branchId}:${params.page}` },
  );

  const {
    data: ipdPage,
    loading: ipdLoading,
    error: ipdError,
    refetch: refetchIpd,
  } = useQuery(
    () =>
      source === 'ipd'
        ? ipdApi.admissions.list({
            search: params.q || undefined,
            page: params.page - 1,
            size: PAGE_SIZE,
          })
        : Promise.resolve(null),
    [source, params.q, params.page],
  );

  const exportAll = async (format: 'csv' | 'xls' | 'xml') => {
    setExporting(true);
    try {
      const rows = await invoicesApi.exportAll({
        status: (params.status as InvoiceStatus) || undefined,
        unpaidOnly: params.unpaidOnly || undefined,
        branchId: params.branchId ? Number(params.branchId) : undefined,
        query: params.q || undefined,
      });
      if (format === 'csv') {
        exportCsv(rows as unknown as Record<string, unknown>[], EXPORT_COLUMNS as { key: string; header: string }[], 'invoices.csv');
      } else if (format === 'xls') {
        exportExcel(rows as unknown as Record<string, unknown>[], EXPORT_COLUMNS as { key: string; header: string }[], 'Invoices', 'invoices.xls');
      } else {
        exportXml(
          rows as unknown as Record<string, unknown>[],
          EXPORT_COLUMNS as { key: string; header: string }[],
          'Invoices',
          'Invoice',
          'invoices.xml',
        );
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<InvoiceListItem>[] = [
    { key: 'no', header: t('Invoice'), cell: (i) => <span className="font-mono text-xs">{i.invoiceNumber ?? t('Draft')}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (i) => (
        <span>
          <span className="font-medium">{i.patientName}</span>
          <span className="ml-2 font-mono text-xs text-muted">{i.patientMrn}</span>
        </span>
      ),
    },
    {
      key: 'date',
      header: t('Date'),
      cell: (i) => (
        <span className="flex flex-col">
          <span>{formatDate(i.createdAt)}</span>
          {adToBs(i.createdAt) && (
            <span className="font-mono text-xs text-muted">
              {adToBs(i.createdAt)!.formatted} BS
            </span>
          )}
        </span>
      ),
      hideOnMobile: true,
    },
    { key: 'total', header: t('Total'), cell: (i) => formatMoney(i.totalAmount), className: 'text-right' },
    { key: 'balance', header: t('Balance'), cell: (i) => formatMoney(i.balance), className: 'text-right' },
    {
      key: 'status',
      header: t('Status'),
      cell: (i) => (
        <span className="flex items-center gap-1.5">
          <Badge tone={INVOICE_STATUS_TONE[i.status]}>{i.status}</Badge>
          {i.status === 'ISSUED' && <Badge tone={PAYMENT_STATUS_TONE[i.paymentStatus]}>{i.paymentStatus}</Badge>}
        </span>
      ),
    },
  ];

  const ipdRows = (ipdPage?.content ?? []).filter((a) => {
    if (!params.unpaidOnly) return true;
    return computeIpdBalance(a).due > 0;
  });

  const ipdColumns: Column<IpdAdmission>[] = [
    {
      key: 'no',
      header: t('IPD / Bill #'),
      cell: (a) => (
        <span className="flex flex-col">
          <span className="font-mono text-xs font-semibold text-foreground">{a.finalBillNumber || a.admissionNumber}</span>
          {a.finalBillNumber && <span className="font-mono text-[11px] text-muted">{a.admissionNumber}</span>}
        </span>
      ),
    },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (a) => (
        <span>
          {a.patientId ? (
            <Link
              to={`/app/patients/${a.patientId}`}
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-primary hover:underline"
            >
              {a.patientName}
            </Link>
          ) : (
            <span className="font-medium">{a.patientName}</span>
          )}
          {a.patientMrn && <span className="ml-2 font-mono text-xs text-muted">{a.patientMrn}</span>}
        </span>
      ),
    },
    {
      key: 'ward',
      header: t('Ward & Bed'),
      cell: (a) => (
        <span className="text-xs text-muted">
          {a.wardName} · <strong className="text-foreground">{a.bedNumber}</strong>
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: 'net',
      header: t('Net Billable'),
      cell: (a) => formatMoney(computeIpdBalance(a).netBillable),
      className: 'text-right',
    },
    {
      key: 'paid',
      header: t('Paid / Deposits'),
      cell: (a) => <span className="text-emerald-600 dark:text-emerald-400">{formatMoney(computeIpdBalance(a).paid)}</span>,
      className: 'text-right',
      hideOnMobile: true,
    },
    {
      key: 'due',
      header: t('Balance Due'),
      cell: (a) => {
        const { due } = computeIpdBalance(a);
        return (
          <span className={due > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-muted'}>
            {formatMoney(due)}
          </span>
        );
      },
      className: 'text-right',
    },
    {
      key: 'status',
      header: t('Status'),
      cell: (a) => {
        const { due } = computeIpdBalance(a);
        const settled = a.billingStatus === 'SETTLED' || due === 0;
        return (
          <span className="flex items-center gap-1.5">
            <Badge tone={settled ? 'success' : 'warning'}>{settled ? t('SETTLED') : t('DUE')}</Badge>
            <Badge tone={a.status === 'ADMITTED' ? 'info' : 'neutral'}>{a.status}</Badge>
          </span>
        );
      },
    },
    {
      key: 'action',
      header: '',
      cell: (a) => {
        const { due } = computeIpdBalance(a);
        return (
          <Button
            size="sm"
            variant={due > 0 ? 'primary' : 'secondary'}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`);
            }}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden />
            {due > 0 ? t('Pay Bill') : t('View Folio')}
          </Button>
        );
      },
      className: 'text-right',
    },
  ];

  return (
    <>
      <PageHeader
        title={t('Invoices')}
        description={t('Centralized billing for Laboratory Orders and Inpatient (IPD) admissions.')}
        actions={
          source === 'lab' ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" loading={exporting} onClick={() => exportAll('csv')}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export CSV')}
              </Button>
              <Button variant="secondary" loading={exporting} onClick={() => exportAll('xls')}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export Excel')}
              </Button>
              <Button variant="secondary" loading={exporting} onClick={() => exportAll('xml')}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export XML')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <Tabs
        tabs={[
          { id: 'lab', label: t('Laboratory Invoices') },
          { id: 'ipd', label: t('Inpatient (IPD) Bills') },
        ]}
        value={source}
        onChange={(next) => set({ source: next, page: 1 })}
        className="mb-4"
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                source === 'lab'
                  ? t('Search invoice no., patient or MRN')
                  : t('Search IPD #, patient or MRN')
              }
            />
          </div>
          {source === 'lab' && (
            <div className="sm:w-44">
              <Select
                options={[
                  { value: '', label: t('All statuses') },
                  { value: 'DRAFT', label: t('Draft') },
                  { value: 'ISSUED', label: t('Issued') },
                  { value: 'CANCELLED', label: t('Cancelled') },
                ]}
                value={params.status}
                onChange={(e) => set({ status: e.target.value })}
              />
            </div>
          )}
          {source === 'lab' && isHq && (
            <div className="sm:w-56">
              <Select
                options={[{ value: '', label: t('All branches') }, ...branches.map((b) => ({ value: String(b.id), label: b.name }))]}
                value={params.branchId}
                onChange={(e) => set({ branchId: e.target.value })}
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={params.unpaidOnly}
              onChange={(e) => set({ unpaidOnly: e.target.checked })}
              className="h-4 w-4 rounded border-input"
            />
            {t('Outstanding only')}
          </label>
        </div>

        {source === 'lab' ? (
          loading && !data ? (
            <TableSkeleton columns={columns.length} />
          ) : error ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : data && data.content.length === 0 ? (
            <EmptyState title={t('No invoices')} message={t('Raise an invoice from a confirmed lab order.')} />
          ) : (
            data && (
              <>
                <DataTable
                  columns={columns}
                  rows={data.content}
                  rowKey={(i) => i.id}
                  rowHref={(i) => `/app/invoices/${i.id}`}
                  onRowClick={(i) => navigate(`/app/invoices/${i.id}`)}
                />
                <Pagination
                  page={data.page}
                  totalPages={data.totalPages}
                  totalElements={data.totalElements}
                  onPageChange={(p) => set({ page: p + 1 })}
                />
              </>
            )
          )
        ) : ipdLoading && !ipdPage ? (
          <TableSkeleton columns={ipdColumns.length} />
        ) : ipdError ? (
          <ErrorState message={ipdError} onRetry={refetchIpd} />
        ) : ipdRows.length === 0 ? (
          <EmptyState
            title={t('No IPD bills found')}
            message={params.unpaidOnly ? t('All inpatient bills are settled.') : t('Admit a patient in IPD to generate an inpatient bill.')}
          />
        ) : (
          ipdPage && (
            <>
              <DataTable
                columns={ipdColumns}
                rows={ipdRows}
                rowKey={(a) => a.id}
                rowHref={(a) => `/app/ipd/patient/${a.id}?tab=FOLIO`}
                onRowClick={(a) => navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`)}
              />
              <Pagination
                page={ipdPage.page}
                totalPages={ipdPage.totalPages}
                totalElements={ipdPage.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            </>
          )
        )}
      </Card>
    </>
  );
}
