import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { SearchInput } from '@/components/ui/SearchInput';
import { Pagination } from '@/components/ui/Pagination';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';
import { platformApi } from './api';
import { FlatPlatformClinicsIcon } from './PlatformFlatIcons';
import { PlatformHeader } from './PlatformHeader';
import { PlatformMetrics, type ClinicFilter } from './PlatformMetrics';
import { AttentionStrip } from './AttentionStrip';
import { trialsEndingSoon } from './attention';
import { OrganizationFormModal } from './OrganizationFormModal';
import { OrganizationDetailModal } from './OrganizationDetailModal';
import { SignupsTrend } from './SignupsTrend';
import { PlanDistributionCard } from './PlanDistributionCard';
import { UpcomingRenewalsCard, RecentClinicsCard, IntegrationAdoptionCard } from './PlatformActivityCards';
import {
  ORG_STATUS_LABEL,
  ORG_STATUS_TONE,
  SUBSCRIPTION_STATUS_LABEL,
  SUBSCRIPTION_STATUS_TONE,
  type OrganizationListItem,
  type OrganizationStatus,
} from './types';

const PAGE_SIZE = 20;
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

function coercePageSize(size: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : PAGE_SIZE;
}

/** Newest clinic first: the one most likely to still need setting up. */
const DEFAULT_SORT = 'createdAt,desc';
const PARAMS = { q: '', filter: 'all', page: 1, sort: DEFAULT_SORT, size: PAGE_SIZE };

const FILTERS: readonly ClinicFilter[] = ['all', 'ACTIVE', 'TRIAL', 'SUSPENDED', 'pastDue'];

function coerceFilter(value: string): ClinicFilter {
  return (FILTERS as readonly string[]).includes(value) ? (value as ClinicFilter) : 'all';
}

/** What the table is showing right now, so its heading never disagrees with the pressed tile. */
const FILTER_HEADING: Record<ClinicFilter, string> = {
  all: 'All clinics',
  ACTIVE: 'Active clinics',
  TRIAL: 'Clinics on trial',
  SUSPENDED: 'Suspended clinics',
  pastDue: 'Clinics past due',
};

/** Translates the pressed tile into query parameters the server filters on. */
function filterParams(filter: ClinicFilter): { status?: OrganizationStatus; pastDue?: boolean } {
  if (filter === 'all') return {};
  if (filter === 'pastDue') return { pastDue: true };
  return { status: filter };
}

function dt(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE_TAG[getLocale()], { dateStyle: 'medium' });
}

/**
 * Platform-level super admin: onboard clinics, watch signups/plan mix/renewals/usage/integration
 * adoption at a glance, and manage each clinic's subscription. Every clinic is fully isolated —
 * patients/orders/results/billing/inventory/audit/test-catalog data, sequence numbering
 * (P000001/ORD000001/…), and IRD/eSewa/Khalti/SMS/WhatsApp credentials (each clinic can set its
 * own from Settings → Laboratory profile, falling back to this deployment's shared config
 * otherwise) — onboarding here creates a real, immediately usable clinic with its own login, not
 * just a registry row.
 *
 * <p>Ordered by what an operator opens it to do: anything needing action, then the revenue it
 * protects, then the clinic list they work in, and only then the trend charts — which are
 * week-in-review reading, and used to push the list itself below the fold.
 */
export function PlatformPage() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const filter = coerceFilter(params.filter);

  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const summaryQ = useQuery(() => platformApi.summary(), []);
  const dashboardQ = useQuery(() => platformApi.dashboard(), []);
  const plansQ = useQuery(() => platformApi.plans(), []);
  const orgsQ = useQuery(
    () =>
      platformApi.organizations({
        query: params.q || undefined,
        ...filterParams(filter),
        page: params.page - 1,
        size: coercePageSize(params.size),
        sort: params.sort || undefined,
      }),
    [params.q, filter, params.page, params.sort, params.size],
    { cacheKey: `platform-orgs:${params.q}:${filter}:${params.page}:${params.sort}:${params.size}` },
  );

  const refreshAll = () => {
    summaryQ.refetch();
    dashboardQ.refetch();
    orgsQ.refetch();
  };

  const summary = summaryQ.data;
  const dashboard = dashboardQ.data;
  const endingTrials = dashboard ? trialsEndingSoon(dashboard.upcomingRenewals) : [];

  const columns: Column<OrganizationListItem>[] = [
    {
      key: 'name',
      header: t('Clinic'),
      sortKey: 'name',
      cell: (o) => (
        <span className="flex flex-col">
          <span className="font-medium text-foreground">{o.name}</span>
          <span className="font-mono text-[11px] text-muted sm:hidden">{o.slug}</span>
        </span>
      ),
    },
    { key: 'slug', header: t('Slug'), sortKey: 'slug', cell: (o) => <span className="font-mono text-xs">{o.slug}</span>, hideOnMobile: true },
    { key: 'city', header: t('City'), sortKey: 'city', cell: (o) => o.city ?? '—', hideOnMobile: true },
    { key: 'plan', header: t('Plan'), cell: (o) => o.planName ?? '—' },
    {
      key: 'usage',
      header: t('Usage'),
      cell: (o) => (
        <span className="text-xs tabular-nums text-muted">
          {t('{count} patients · {users} users', { count: o.patientCount.toLocaleString(), users: o.userCount.toLocaleString() })}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: 'subStatus',
      header: t('Subscription'),
      cell: (o) =>
        o.subscriptionStatus ? (
          <Badge tone={SUBSCRIPTION_STATUS_TONE[o.subscriptionStatus]}>{t(SUBSCRIPTION_STATUS_LABEL[o.subscriptionStatus])}</Badge>
        ) : (
          '—'
        ),
    },
    {
      key: 'status',
      header: t('Clinic status'),
      sortKey: 'status',
      cell: (o) => <Badge tone={ORG_STATUS_TONE[o.status]}>{t(ORG_STATUS_LABEL[o.status])}</Badge>,
    },
    { key: 'joined', header: t('Joined'), sortKey: 'createdAt', cell: (o) => dt(o.createdAt), hideOnMobile: true },
  ];

  return (
    <>
      <PlatformHeader
        active="clinics"
        title={t('Platform Command Center')}
        description={t('Onboard clinics, monitor MRR & renewals, and manage multi-tenant subscriptions.')}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('Onboard clinic')}
          </Button>
        }
      />

      {summary && (
        <AttentionStrip
          pastDueCount={summary.pastDueSubscriptions}
          endingTrials={endingTrials}
          onShowPastDue={() => set({ filter: 'pastDue' })}
          onShowTrials={() => set({ filter: 'TRIAL' })}
        />
      )}

      <PlatformMetrics
        summary={summary ?? null}
        loading={summaryQ.loading}
        filter={filter}
        onFilterChange={(next) => set({ filter: next })}
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <FlatPlatformClinicsIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">{t(FILTER_HEADING[filter])}</h2>
              {orgsQ.data && (
                <p className="text-xs tabular-nums text-muted">
                  {t('{total} total', { total: orgsQ.data.totalElements.toLocaleString() })}
                </p>
              )}
            </div>
          </div>
          <div className="sm:w-64">
            <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search clinics…')} />
          </div>
        </div>
        {orgsQ.loading && !orgsQ.data ? (
          <TableSkeleton columns={columns.length} />
        ) : orgsQ.error ? (
          <ErrorState message={orgsQ.error} onRetry={orgsQ.refetch} />
        ) : orgsQ.data && orgsQ.data.content.length === 0 ? (
          <EmptyState
            title={filter === 'all' && !params.q ? t('No clinics yet') : t('No matching clinics')}
            message={
              filter === 'all' && !params.q
                ? t('Onboard the first clinic to start tracking their subscription.')
                : t('No clinic matches this filter. Clear it to see every clinic.')
            }
            action={
              filter === 'all' && !params.q ? undefined : (
                <Button variant="secondary" onClick={() => set({ filter: 'all', q: '' })}>
                  {t('Show all clinics')}
                </Button>
              )
            }
          />
        ) : (
          orgsQ.data && (
            <>
              <DataTable
                columns={columns}
                rows={orgsQ.data.content}
                rowKey={(o) => o.id}
                onRowClick={(o) => setDetailId(o.id)}
                sort={params.sort}
                // Re-ordering is a server query, so it restarts at page 1 — staying on page 3 of a
                // differently-sorted list would show arbitrary clinics.
                onSortChange={(sort) => set({ sort })}
              />
              <Pagination
                page={orgsQ.data.page}
                totalPages={orgsQ.data.totalPages}
                totalElements={orgsQ.data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
                pageSize={coercePageSize(params.size)}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageSizeChange={(size) => set({ size })}
              />
            </>
          )
        )}
      </Card>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-3">
        {dashboard ? (
          <>
            <div className="lg:col-span-2">
              <SignupsTrend points={dashboard.signupsByMonth} />
            </div>
            <PlanDistributionCard points={dashboard.planDistribution} />
            <UpcomingRenewalsCard renewals={dashboard.upcomingRenewals} />
            <RecentClinicsCard clinics={dashboard.recentClinics} />
            <IntegrationAdoptionCard adoption={dashboard.integrationAdoption} />
          </>
        ) : dashboardQ.error ? (
          <div className="lg:col-span-3">
            <Card className="p-5">
              <ErrorState message={dashboardQ.error} onRetry={dashboardQ.refetch} />
            </Card>
          </div>
        ) : (
          // Placeholders in the final layout, so the charts land in place instead of shoving the
          // page down when they arrive.
          <>
            <Skeleton className="h-56 rounded-lg lg:col-span-2" />
            <Skeleton className="h-56 rounded-lg" />
            <Skeleton className="h-56 rounded-lg" />
            <Skeleton className="h-56 rounded-lg" />
            <Skeleton className="h-56 rounded-lg" />
          </>
        )}
      </div>

      <OrganizationFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        plans={plansQ.data ?? []}
        onSaved={refreshAll}
      />
      <OrganizationDetailModal
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        organizationId={detailId}
        plans={plansQ.data ?? []}
        onChanged={refreshAll}
      />
    </>
  );
}
