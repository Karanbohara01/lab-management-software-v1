import { useState } from 'react';
import { ArrowRight, ClipboardPlus, Eye, Mail, MapPin, Phone, Plus, ShieldAlert, Star, Upload, User } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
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
import { ordersApi } from '@/features/orders/api';
import { ORDER_STATUS_TONE } from '@/features/orders/types';
import { formatMoney } from '@/lib/money';
import { patientsApi } from './api';
import type { PatientCategory, PatientListItem } from './types';
import { PATIENT_CATEGORIES, categoryLabel, tOpts } from './constants';
import { formatAge, formatDate } from './format';
import { useT } from '@/i18n';

const PAGE_SIZE = 20;
/** Lives in the URL, so returning from a patient lands on the same search, filter and page. */
const PARAMS = { q: '', category: '', page: 1 };

export function PatientsPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.PATIENT_WRITE);
  const canImport = hasPermission(PERMISSIONS.PATIENT_IMPORT);
  const canCreateOrder = hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const canReadOrders = hasPermission(PERMISSIONS.LAB_ORDER_READ);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [peekPatientId, setPeekPatientId] = useState<number | null>(null);

  const peekDetailQ = useQuery(
    () => (peekPatientId != null ? patientsApi.get(peekPatientId) : Promise.resolve(null)),
    [peekPatientId],
  );
  const peekOrdersQ = useQuery(
    () =>
      peekPatientId != null && canReadOrders
        ? ordersApi
            .list({ patientId: peekPatientId, size: 6 })
            .then((r) => r.content)
            .catch(() => [])
        : Promise.resolve([]),
    [peekPatientId, canReadOrders],
  );

  const activeChips: ActiveFilterChip[] = [
    ...(params.q
      ? [{ key: 'q', label: t('Search'), value: params.q, onRemove: () => { setSearch(''); set({ q: '' }); } }]
      : []),
    ...(params.category
      ? [{ key: 'category', label: t('Category'), value: categoryLabel(params.category as PatientCategory), onRemove: () => set({ category: '' }) }]
      : []),
  ];

  const { data, loading, error, refetch } = useQuery(
    () =>
      patientsApi.list({
        query: params.q || undefined,
        category: (params.category as PatientCategory) || undefined,
        activeOnly: false,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.q, params.category, params.page],
    { cacheKey: `patients:${params.q}:${params.category}:${params.page}` },
  );

  const columns: Column<PatientListItem>[] = [
    { key: 'mrn', header: 'MRN', cell: (p) => <span className="font-mono text-xs text-muted">{p.mrn}</span> },
    {
      key: 'name',
      header: t('Name'),
      cell: (p) => (
        <span className="flex items-center gap-1.5">
          <span className="font-medium">
            {p.salutation ? `${p.salutation} ` : ''}
            {p.fullName}
          </span>
          {p.vip && <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-label="VIP" />}
          {p.confidential && <ShieldAlert className="h-3.5 w-3.5 text-danger" aria-label="Confidential" />}
        </span>
      ),
    },
    { key: 'demo', header: t('Age / Sex'), cell: (p) => `${formatAge(p.ageYears)} · ${p.gender[0]}` },
    { key: 'phone', header: t('Phone'), cell: (p) => p.phone ?? '—', hideOnMobile: true },
    {
      key: 'category',
      header: t('Category'),
      cell: (p) => <span className="text-sm text-muted">{categoryLabel(p.category)}</span>,
      hideOnMobile: true,
    },
    { key: 'doctor', header: t('Referred by'), cell: (p) => p.referringDoctorName ?? '—', hideOnMobile: true },
    {
      key: 'status',
      header: t('Status'),
      cell: (p) =>
        p.deceased ? (
          <Badge tone="neutral" variant="subtle">{t('Deceased')}</Badge>
        ) : (
          <Badge tone={p.active ? 'success' : 'neutral'} variant="subtle" dot={p.active}>
            {t(p.active ? 'Active' : 'Inactive')}
          </Badge>
        ),
    },
    {
      key: 'peek',
      header: '',
      className: 'w-10 text-right',
      cell: (p) => (
        <button
          type="button"
          onClick={() => setPeekPatientId(p.id)}
          title={t('Quick view')}
          aria-label={t('Quick view {name}', { name: p.fullName })}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-60 transition-all hover:bg-primary/10 hover:text-primary group-hover:opacity-100 focus:opacity-100"
        >
          <Eye className="h-4 w-4" aria-hidden />
        </button>
      ),
    },
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="frontDesk"
        active="patients"
        title={t('Patients')}
        description={t('Register patients and open a longitudinal view of their orders, invoices and reports.')}
        actions={
          <div className="flex flex-wrap gap-2">
            {canImport && (
              <Button variant="secondary" onClick={() => navigate('/app/patients/import')}>
                <Upload className="h-4 w-4" aria-hidden />
                {t('Import patients')}
              </Button>
            )}
            {canWrite && (
              <Button onClick={() => navigate('/app/patients/new')}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Register patient')}
              </Button>
            )}
          </div>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
          <div className="sm:max-w-sm sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by name, MRN, phone or email')}
            />
          </div>
          <Select
            aria-label={t('Filter by category')}
            className="sm:w-52"
            options={[{ value: '', label: t('All categories') }, ...tOpts(PATIENT_CATEGORIES)]}
            value={params.category}
            onChange={(e) => set({ category: e.target.value })}
          />
        </div>

        <ActiveFilterBar
          chips={activeChips}
          onClearAll={() => {
            setSearch('');
            set({ q: '', category: '' });
          }}
        />

        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.content ?? []}
              rowKey={(p) => p.id}
              loading={loading && !data}
              emptyState={
                <EmptyState
                  title={t('No patients found')}
                  message={
                    params.q || params.category
                      ? t('Try a different search or filter.')
                      : t('Register the first patient to get started.')
                  }
                  action={
                    canWrite && !params.q && !params.category ? (
                      <Button onClick={() => navigate('/app/patients/new')}>{t('Register patient')}</Button>
                    ) : undefined
                  }
                />
              }
              rowHref={(p) => `/app/patients/${p.id}`}
              onRowClick={(p) => navigate(`/app/patients/${p.id}`)}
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
        open={peekPatientId != null}
        onClose={() => setPeekPatientId(null)}
        title={
          peekDetailQ.data
            ? `${peekDetailQ.data.salutation ? `${peekDetailQ.data.salutation} ` : ''}${peekDetailQ.data.fullName}`
            : t('Patient summary')
        }
        subtitle={
          peekDetailQ.data
            ? `${peekDetailQ.data.mrn} · ${formatAge(peekDetailQ.data.ageYears)} · ${peekDetailQ.data.gender}`
            : undefined
        }
        icon={<User className="h-4 w-4" aria-hidden />}
        badge={
          peekDetailQ.data ? (
            <Badge tone={peekDetailQ.data.active ? 'success' : 'neutral'} variant="subtle">
              {t(peekDetailQ.data.active ? 'Active' : 'Inactive')}
            </Badge>
          ) : undefined
        }
        footer={
          peekPatientId != null && (
            <>
              {canCreateOrder && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const id = peekPatientId;
                    setPeekPatientId(null);
                    navigate(`/app/orders/new?patientId=${id}`);
                  }}
                >
                  <ClipboardPlus className="h-4 w-4" aria-hidden />
                  {t('New lab order')}
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => {
                  const id = peekPatientId;
                  setPeekPatientId(null);
                  navigate(`/app/patients/${id}`);
                }}
              >
                {t('Open full profile')}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </>
          )
        }
      >
        {peekDetailQ.loading && !peekDetailQ.data ? (
          <LoadingState label={t('Loading patient…')} />
        ) : peekDetailQ.error ? (
          <ErrorState message={peekDetailQ.error} onRetry={peekDetailQ.refetch} />
        ) : peekDetailQ.data ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-muted/35 p-3.5 text-xs">
              <div>
                <span className="block text-muted">{t('Category')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {categoryLabel(peekDetailQ.data.category)}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Payer')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {peekDetailQ.data.payer?.name || peekDetailQ.data.payer?.type || 'SELF'}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Referred by')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {peekDetailQ.data.referringDoctorName ?? '—'}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Registered')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {formatDate(peekDetailQ.data.createdAt)}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('Contact')}</p>
              <div className="space-y-1.5 rounded-xl border border-border p-3 text-xs">
                <p className="flex items-center gap-2 text-foreground">
                  <Phone className="h-3.5 w-3.5 text-muted" aria-hidden />
                  <span>{peekDetailQ.data.phone ?? '—'}</span>
                </p>
                {peekDetailQ.data.email && (
                  <p className="flex items-center gap-2 text-foreground">
                    <Mail className="h-3.5 w-3.5 text-muted" aria-hidden />
                    <span>{peekDetailQ.data.email}</span>
                  </p>
                )}
                {(peekDetailQ.data.address?.city || peekDetailQ.data.address?.line) && (
                  <p className="flex items-center gap-2 text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden />
                    <span>
                      {[peekDetailQ.data.address?.line, peekDetailQ.data.address?.city, peekDetailQ.data.address?.district]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {canReadOrders && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {t('Recent lab orders')} ({peekOrdersQ.data?.length ?? 0})
                  </p>
                </div>
                {peekOrdersQ.loading ? (
                  <LoadingState />
                ) : !peekOrdersQ.data || peekOrdersQ.data.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted">
                    {t('No lab orders recorded yet.')}
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {peekOrdersQ.data.slice(0, 6).map((order) => (
                      <li key={order.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPeekPatientId(null);
                            navigate(`/app/orders/${order.id}`);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-surface-muted/50"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-foreground">{order.orderNumber}</p>
                            <p className="text-[11px] text-muted">
                              {formatDate(order.orderedAt)} · {order.itemCount} {t('test(s)')}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatMoney(order.totalAmount)}
                            </span>
                            <Badge tone={ORDER_STATUS_TONE[order.status]} variant="subtle">
                              {order.status}
                            </Badge>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
