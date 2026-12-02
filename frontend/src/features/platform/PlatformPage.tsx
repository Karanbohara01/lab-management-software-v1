import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { StatTileRow, type StatTileData } from '@/features/dashboard/components/StatTile';
import { useQuery } from '@/hooks/useQuery';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useT } from '@/i18n';
import { platformApi } from './api';
import {
  FlatPlatformActiveIcon,
  FlatPlatformAlertIcon,
  FlatPlatformClinicsIcon,
  FlatPlatformMrrIcon,
  FlatPlatformTrialIcon,
} from './PlatformFlatIcons';
import { PlatformHeader } from './PlatformHeader';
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

const PARAMS = { q: '' };
const STATUS_TABS: { value: '' | OrganizationStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'TRIAL', label: 'Trial' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

/**
 * Platform-level super admin: onboard clinics, watch signups/plan mix/renewals/usage/integration
 * adoption at a glance, and manage each clinic's subscription. Every clinic is fully isolated —
 * patients/orders/results/billing/inventory/audit/test-catalog data, sequence numbering
 * (P000001/ORD000001/…), and IRD/eSewa/Khalti/SMS/WhatsApp credentials (each clinic can set its
 * own from Settings → Laboratory profile, falling back to this deployment's shared config
 * otherwise) — onboarding here creates a real, immediately usable clinic with its own login, not
 * just a registry row.
 */
export function PlatformPage() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [statusFilter, setStatusFilter] = useState<'' | OrganizationStatus>('');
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
    () => platformApi.organizations({ query: params.q || undefined, size: 50 }),
    [params.q],
    { cacheKey: `platform-orgs:${params.q}` },
  );

  const filteredOrgs = useMemo(() => {
    const rows = orgsQ.data?.content ?? [];
    if (!statusFilter) return rows;
    return rows.filter((o) => o.status === statusFilter);
  }, [orgsQ.data, statusFilter]);

  const refreshAll = () => {
    summaryQ.refetch();
    dashboardQ.refetch();
    orgsQ.refetch();
  };

  const summary = summaryQ.data;
  const stats: StatTileData[] = summary
    ? [
        { label: t('Clinics'), value: summary.totalOrganizations, icon: FlatPlatformClinicsIcon },
        { label: t('Active'), value: summary.activeOrganizations, icon: FlatPlatformActiveIcon },
        { label: t('Trial'), value: summary.trialOrganizations, icon: FlatPlatformTrialIcon },
        {
          label: t('Past due'),
          value: summary.pastDueSubscriptions,
          icon: FlatPlatformAlertIcon,
          tone: summary.pastDueSubscriptions > 0 ? 'warning' : 'neutral',
        },
        { label: t('MRR (NPR)'), value: summary.monthlyRecurringRevenue.toLocaleString(), icon: FlatPlatformMrrIcon },
      ]
    : [];

  const columns: Column<OrganizationListItem>[] = [
    { key: 'name', header: t('Clinic'), cell: (o) => <span className="font-medium">{o.name}</span> },
    { key: 'slug', header: t('Slug'), cell: (o) => <span className="font-mono text-xs">{o.slug}</span>, hideOnMobile: true },
    { key: 'city', header: t('City'), cell: (o) => o.city ?? '—', hideOnMobile: true },
    { key: 'plan', header: t('Plan'), cell: (o) => o.planName ?? '—' },
    {
      key: 'usage',
      header: t('Usage'),
      cell: (o) => (
        <span className="text-xs text-muted">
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
      cell: (o) => <Badge tone={ORG_STATUS_TONE[o.status]}>{t(ORG_STATUS_LABEL[o.status])}</Badge>,
    },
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

      <div className="mt-2">
        <StatTileRow stats={stats} />
      </div>

      {dashboardQ.data && (
        <div className="mb-5 grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <SignupsTrend points={dashboardQ.data.signupsByMonth} />
          </div>
          <PlanDistributionCard points={dashboardQ.data.planDistribution} />
          <UpcomingRenewalsCard renewals={dashboardQ.data.upcomingRenewals} />
          <RecentClinicsCard clinics={dashboardQ.data.recentClinics} />
          <IntegrationAdoptionCard adoption={dashboardQ.data.integrationAdoption} />
        </div>
      )}

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10">
              <FlatPlatformClinicsIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">{t('All clinics')}</h2>
              {orgsQ.data && <p className="text-xs text-muted">{t('{total} total', { total: orgsQ.data.totalElements.toLocaleString() })}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-muted/60 p-1">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.value;
                return (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => setStatusFilter(tab.value)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-surface text-foreground shadow-sm'
                        : 'text-muted hover:text-foreground',
                    )}
                  >
                    {t(tab.label)}
                  </button>
                );
              })}
            </div>
            <div className="sm:w-64">
              <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search clinics…')} />
            </div>
          </div>
        </div>
        {orgsQ.loading && !orgsQ.data ? (
          <TableSkeleton columns={columns.length} />
        ) : orgsQ.error ? (
          <ErrorState message={orgsQ.error} onRetry={orgsQ.refetch} />
        ) : filteredOrgs.length === 0 ? (
          <EmptyState
            title={statusFilter ? t('No matching clinics') : t('No clinics yet')}
            message={
              statusFilter
                ? t('No clinics match the selected status filter.')
                : t('Onboard the first clinic to start tracking their subscription.')
            }
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filteredOrgs}
            rowKey={(o) => o.id}
            onRowClick={(o) => setDetailId(o.id)}
          />
        )}
      </Card>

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
