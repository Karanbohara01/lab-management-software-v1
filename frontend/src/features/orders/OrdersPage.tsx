import { useEffect, useState } from 'react';
import { ArrowRight, Eye, FileText, User } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ActiveFilterBar, type ActiveFilterChip } from '@/components/ui/ActiveFilterBar';
import { Drawer } from '@/components/ui/Drawer';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState, EmptyState, LoadingState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { adToBs } from '@/lib/nepaliDate';
import { branchesApi, type Branch } from '@/features/branches/api';
import { useT } from '@/i18n';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import {
  FlatApproveStampIcon,
  FlatLabOrderIcon,
  FlatStatUrgentIcon,
  FlatTurnaroundClockIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  PathologyKpiCard,
  PathologyKpiGrid,
  PathologyPageMotion,
} from '@/features/pathology/PathologyUi';
import { ordersApi } from './api';
import { ORDER_STATUS_TONE, type OrderListItem, type OrderStatus } from './types';

const PAGE_SIZE = 20;
/** Lives in the URL, so returning from an order lands on the same search, filters and page. */
const PARAMS = { q: '', status: '', branchId: '', page: 1 };

/** OrderStatus has no shared label map (just a tone map) — the raw value doubles as the label. */
const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  DRAFT: 'Draft',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
};

export function OrdersPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const isHq = !user?.homeBranchId;

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [branches, setBranches] = useState<Branch[]>([]);
  const [peekOrderId, setPeekOrderId] = useState<number | null>(null);

  const peekOrderQ = useQuery(
    () => (peekOrderId != null ? ordersApi.get(peekOrderId) : Promise.resolve(null)),
    [peekOrderId],
  );

  const activeChips: ActiveFilterChip[] = [
    ...(params.q
      ? [{ key: 'q', label: t('Search'), value: params.q, onRemove: () => { setSearch(''); set({ q: '' }); } }]
      : []),
    ...(params.status
      ? [{ key: 'status', label: t('Status'), value: t(ORDER_STATUS_LABEL[params.status as OrderStatus] ?? params.status), onRemove: () => set({ status: '' }) }]
      : []),
    ...(params.branchId
      ? [{
          key: 'branchId',
          label: t('Branch'),
          value: branches.find((b) => String(b.id) === params.branchId)?.name ?? `#${params.branchId}`,
          onRemove: () => set({ branchId: '' }),
        }]
      : []),
  ];

  useEffect(() => {
    if (isHq) branchesApi.list(true).then(setBranches);
  }, [isHq]);

  const summary = useQuery(
    () => ordersApi.summary(params.branchId ? Number(params.branchId) : undefined),
    [params.branchId],
  );

  const { data, loading, error, refetch } = useQuery(
    () =>
      ordersApi.list({
        query: params.q || undefined,
        status: (params.status as OrderStatus) || undefined,
        branchId: params.branchId ? Number(params.branchId) : undefined,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.q, params.status, params.branchId, params.page],
    { cacheKey: `orders:${params.q}:${params.status}:${params.branchId}:${params.page}` },
  );

  const columns: Column<OrderListItem>[] = [
    {
      key: 'no',
      header: t('Order number'),
      cell: (o) => (
        <span className="flex items-center gap-2">
          {o.priority !== 'ROUTINE' && (
            <Badge tone={o.priority === 'STAT' ? 'critical' : 'warning'}>{o.priority}</Badge>
          )}
          <span className="font-mono text-xs">{o.orderNumber}</span>
          {o.hasPrescription && (
            <span title={t('Prescription attached')} className="text-primary inline-flex items-center">
              <FileText className="h-3.5 w-3.5" />
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (o) => (
        <span>
          <span className="font-medium">{o.patientName}</span>
          <span className="ml-2 font-mono text-xs text-muted">{o.patientMrn}</span>
        </span>
      ),
    },
    { key: 'items', header: t('Tests'), cell: (o) => o.itemCount, hideOnMobile: true, numeric: true },
    {
      key: 'date',
      header: t('Ordered'),
      cell: (o) => (
        <span className="flex flex-col">
          <span>{formatDate(o.orderedAt)}</span>
          {adToBs(o.orderedAt) && (
            <span className="font-mono text-xs text-muted">
              {adToBs(o.orderedAt)!.formatted} BS
            </span>
          )}
        </span>
      ),
      hideOnMobile: true,
    },
    { key: 'total', header: t('Total'), cell: (o) => formatMoney(o.totalAmount), numeric: true },
    {
      key: 'status',
      header: t('Status'),
      cell: (o) => (
        <Badge
          tone={ORDER_STATUS_TONE[o.status]}
          variant="subtle"
          dot={o.status === 'CONFIRMED'}
        >
          {t(ORDER_STATUS_LABEL[o.status])}
        </Badge>
      ),
    },
    ...(isHq
      ? [{ key: 'branch', header: t('Branch'), cell: (o: OrderListItem) => o.branchName, hideOnMobile: true } as Column<OrderListItem>]
      : []),
    {
      key: 'peek',
      header: '',
      className: 'w-10 text-right',
      cell: (o) => (
        <button
          type="button"
          onClick={() => setPeekOrderId(o.id)}
          title={t('Quick view')}
          aria-label={t('Quick view {order}', { order: o.orderNumber })}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-60 transition-all hover:bg-primary/10 hover:text-primary group-hover:opacity-100 focus:opacity-100"
        >
          <Eye className="h-4 w-4" aria-hidden />
        </button>
      ),
    },
  ];

  const totalCount = summary.data?.total ?? data?.totalElements ?? 0;
  const confirmedCount = summary.data?.confirmed ?? 0;
  const draftCount = summary.data?.draft ?? 0;
  const urgentCount = summary.data?.urgent ?? 0;

  return (
    <PathologyPageMotion>
      <PathologyHeader
        rightSlot={
          canWrite ? (
            <Button size="sm" onClick={() => navigate('/app/orders/new')} className="h-8 gap-1.5 text-xs font-semibold">
              <FlatLabOrderIcon className="h-4 w-4" />
              {t('New order')}
            </Button>
          ) : undefined
        }
      />

      <PathologyKpiGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PathologyKpiCard
          label={t('Total orders')}
          numericValue={totalCount}
          subtitle={t('All requisitions')}
          icon={<FlatLabOrderIcon className="h-5 w-5" />}
          tone="primary"
          active={params.status === ''}
          onClick={() => set({ status: '' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Confirmed')}
          numericValue={confirmedCount}
          subtitle={t('Next → Sample Collection')}
          icon={<FlatApproveStampIcon className="h-5 w-5" />}
          tone="success"
          active={params.status === 'CONFIRMED'}
          onClick={() => set({ status: params.status === 'CONFIRMED' ? '' : 'CONFIRMED' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('Draft orders')}
          numericValue={draftCount}
          subtitle={t('Awaiting confirmation')}
          icon={<FlatTurnaroundClockIcon className="h-5 w-5" />}
          tone="warning"
          highlight={draftCount > 0}
          active={params.status === 'DRAFT'}
          onClick={() => set({ status: params.status === 'DRAFT' ? '' : 'DRAFT' })}
          loading={summary.loading && !summary.data}
        />
        <PathologyKpiCard
          label={t('STAT / Urgent')}
          numericValue={urgentCount}
          subtitle={t('Active priority queue')}
          icon={<FlatStatUrgentIcon className="h-5 w-5" />}
          tone={urgentCount > 0 ? 'danger' : 'neutral'}
          highlight={urgentCount > 0}
          loading={summary.loading && !summary.data}
        />
      </PathologyKpiGrid>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by order no., patient or MRN')}
            />
          </div>
          <div className="sm:w-48">
            <Select
              options={[
                { value: '', label: t('All statuses') },
                { value: 'DRAFT', label: t('Draft') },
                { value: 'CONFIRMED', label: t('Confirmed') },
                { value: 'CANCELLED', label: t('Cancelled') },
              ]}
              value={params.status}
              onChange={(e) => set({ status: e.target.value })}
            />
          </div>
          {isHq && (
            <div className="sm:w-48">
              <Select
                options={[{ value: '', label: t('All branches') }, ...branches.map((b) => ({ value: String(b.id), label: b.name }))]}
                value={params.branchId}
                onChange={(e) => set({ branchId: e.target.value })}
              />
            </div>
          )}
        </div>

        <ActiveFilterBar
          chips={activeChips}
          onClearAll={() => {
            setSearch('');
            set({ q: '', status: '', branchId: '' });
          }}
        />

        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.content ?? []}
              rowKey={(o) => o.id}
              loading={loading && !data}
              emptyState={
                <EmptyState
                  title={t('No orders found')}
                  message={params.q || params.status ? t('Adjust the filters.') : t('Create the first lab order.')}
                  action={canWrite && !params.q && !params.status ? <Button onClick={() => navigate('/app/orders/new')}>{t('New order')}</Button> : undefined}
                />
              }
              rowHref={(o) => `/app/orders/${o.id}`}
              onRowClick={(o) => navigate(`/app/orders/${o.id}`)}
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

      <Drawer
        open={peekOrderId != null}
        onClose={() => setPeekOrderId(null)}
        title={peekOrderQ.data ? peekOrderQ.data.orderNumber : t('Order summary')}
        subtitle={
          peekOrderQ.data
            ? `${peekOrderQ.data.patientName} (${peekOrderQ.data.patientMrn}) · ${peekOrderQ.data.branchName}`
            : undefined
        }
        icon={<FileText className="h-4 w-4" aria-hidden />}
        badge={
          peekOrderQ.data ? (
            <Badge tone={ORDER_STATUS_TONE[peekOrderQ.data.status]} variant="subtle">
              {t(ORDER_STATUS_LABEL[peekOrderQ.data.status])}
            </Badge>
          ) : undefined
        }
        footer={
          peekOrderQ.data && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const patientId = peekOrderQ.data!.patientId;
                  setPeekOrderId(null);
                  navigate(`/app/patients/${patientId}`);
                }}
              >
                <User className="h-4 w-4" aria-hidden />
                {t('Open patient')}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const id = peekOrderQ.data!.id;
                  setPeekOrderId(null);
                  navigate(`/app/orders/${id}`);
                }}
              >
                {t('Open full order')}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </>
          )
        }
      >
        {peekOrderQ.loading && !peekOrderQ.data ? (
          <LoadingState label={t('Loading order…')} />
        ) : peekOrderQ.error ? (
          <ErrorState message={peekOrderQ.error} onRetry={peekOrderQ.refetch} />
        ) : peekOrderQ.data ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-muted/35 p-3.5 text-xs">
              <div>
                <span className="block text-muted">{t('Ordered')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {formatDate(peekOrderQ.data.orderedAt)}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Priority')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">{peekOrderQ.data.priority}</span>
              </div>
              <div>
                <span className="block text-muted">{t('Referring doctor')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {peekOrderQ.data.referringDoctorName ?? '—'}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Billed to')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {peekOrderQ.data.billToClientName ?? t('Self-pay')}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t('Tests')} ({peekOrderQ.data.items.length})
              </p>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {peekOrderQ.data.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{item.testName}</p>
                      <p className="font-mono text-[11px] text-muted">
                        {item.testCode} · {item.departmentName}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {formatMoney(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-surface-muted/30 p-3.5 text-xs">
              <div className="flex justify-between text-muted">
                <span>{t('Subtotal')}</span>
                <span className="tabular-nums">{formatMoney(peekOrderQ.data.pricing.subtotal)}</span>
              </div>
              {peekOrderQ.data.pricing.discountAmount > 0 && (
                <div className="flex justify-between text-muted">
                  <span>{t('Discount')}</span>
                  <span className="tabular-nums">−{formatMoney(peekOrderQ.data.pricing.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-foreground">
                <span>{t('Total')}</span>
                <span className="tabular-nums">{formatMoney(peekOrderQ.data.pricing.totalAmount)}</span>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </PathologyPageMotion>
  );
}
