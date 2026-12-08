import { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { Modal } from '@/components/ui/Modal';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatDate } from '@/features/patients/format';
import { useT } from '@/i18n';
import { purchaseOrdersApi, suppliersApi } from './api';
import { PurchaseOrderBuilderModal } from './PurchaseOrderModals';
import { PO_STATUS_TONE, type PurchaseOrderListItem, type PurchaseOrderStatus } from './types';

const PO_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PARTIALLY_RECEIVED: 'Partially received',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
};

const PAGE_SIZE = 20;
const PARAMS = { q: '', status: '', page: 1 };

export function PurchaseOrdersPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.INVENTORY_WRITE);

  const [open, setOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [fallbackSupId, setFallbackSupId] = useState('');
  const [autoBusy, setAutoBusy] = useState(false);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const suppliers = useQuery(() => suppliersApi.active(), [autoOpen]);

  const { data, loading, error, refetch } = useQuery(
    () =>
      purchaseOrdersApi.list({
        status: (params.status as PurchaseOrderStatus) || undefined,
        query: params.q || undefined,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.status, params.q, params.page],
    { cacheKey: `purchase-orders:${params.q}:${params.status}:${params.page}` },
  );

  const handleAutoPo = async () => {
    setAutoBusy(true);
    try {
      const created = await purchaseOrdersApi.autoGenerateLowStock(
        fallbackSupId ? Number(fallbackSupId) : undefined,
      );
      toast.success(`Auto-generated ${created.length} draft replenishment PO(s) from low-stock items`);
      setAutoOpen(false);
      refetch();
      const first = created[0];
      if (created.length === 1 && first) navigate(`/app/purchase-orders/${first.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Auto-PO generation failed');
    } finally {
      setAutoBusy(false);
    }
  };

  const columns: Column<PurchaseOrderListItem>[] = [
    {
      key: 'no',
      header: t('PO / GRN'),
      cell: (p) => (
        <div>
          <span className="font-mono text-xs font-semibold">{p.poNumber}</span>
          {p.grnNumber && <div className="font-mono text-[10px] text-emerald-600">{p.grnNumber}</div>}
        </div>
      ),
    },
    { key: 'supplier', header: t('Supplier'), cell: (p) => p.supplierName },
    { key: 'lines', header: t('Lines'), cell: (p) => p.lineCount, hideOnMobile: true },
    {
      key: 'total',
      header: 'Grand Total',
      cell: (p) => <span className="font-semibold tabular-nums">{p.grandTotal > 0 ? formatMoney(p.grandTotal) : '—'}</span>,
      className: 'text-right',
    },
    { key: 'expected', header: t('Expected'), cell: (p) => (p.expectedDate ? formatDate(p.expectedDate) : '—'), hideOnMobile: true },
    { key: 'status', header: t('Status'), cell: (p) => <Badge tone={PO_STATUS_TONE[p.status]}>{t(PO_STATUS_LABEL[p.status])}</Badge> },
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="operations"
        active="purchase-orders"
        title={t('Purchase orders')}
        description="Order lab reagents & kits with Nepal 13% VAT, GRN receiving, Accounting GL posting, and 1-click low-stock replenishment."
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setAutoOpen(true)}>
                <Sparkles className="h-4 w-4" aria-hidden /> Auto-PO Low Stock
              </Button>
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden /> {t('New PO')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search PO no. or supplier')} />
          </div>
          <div className="sm:w-52">
            <Select
              options={[
                { value: '', label: t('All statuses') },
                { value: 'DRAFT', label: t('Draft') },
                { value: 'SUBMITTED', label: t('Submitted') },
                { value: 'PARTIALLY_RECEIVED', label: t('Partially received') },
                { value: 'RECEIVED', label: t('Received') },
                { value: 'CANCELLED', label: t('Cancelled') },
              ]}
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
          <EmptyState title={t('No purchase orders')} message={t('Create a PO or click Auto-PO Low Stock to replenish reagents.')} />
        ) : (
          data && (
            <>
              <DataTable
                columns={columns}
                rows={data.content}
                rowKey={(p) => p.id}
                rowHref={(p) => `/app/purchase-orders/${p.id}`}
                onRowClick={(p) => navigate(`/app/purchase-orders/${p.id}`)}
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

      <PurchaseOrderBuilderModal open={open} onClose={() => setOpen(false)} po={null} onSaved={(id) => navigate(`/app/purchase-orders/${id}`)} />

      <Modal
        open={autoOpen}
        onClose={() => setAutoOpen(false)}
        title="Auto-Generate POs from Low / Out-of-Stock Items"
        description="Groups all items below minimum usable stock by their Preferred Supplier into Draft POs."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAutoOpen(false)} disabled={autoBusy}>Cancel</Button>
            <Button onClick={handleAutoPo} loading={autoBusy}>Generate Draft POs</Button>
          </>
        }
      >
        <Select
          label="Fallback Supplier (for items without a Preferred Supplier)"
          value={fallbackSupId}
          onChange={(e) => setFallbackSupId(e.target.value)}
          options={[
            { value: '', label: 'Only items with Preferred Supplier' },
            ...(suppliers.data ?? []).map((s) => ({ value: String(s.id), label: s.name })),
          ]}
        />
      </Modal>
    </>
  );
}
