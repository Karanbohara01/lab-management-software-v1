import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Users, GitBranch } from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { StatTileRow, type StatTileData } from '@/features/dashboard/components/StatTile';
import { cn } from '@/lib/cn';
import { useQuery } from '@/hooks/useQuery';
import { useT } from '@/i18n';
import { platformApi } from './api';
import {
  FlatPlatformActiveIcon,
  FlatPlatformMrrIcon,
  FlatPlatformPlansIcon,
} from './PlatformFlatIcons';
import { PlatformHeader } from './PlatformHeader';
import { PlanFormModal } from './PlanFormModal';
import type { Plan } from './types';

/** Subscription plans offered to clinics — previously fixed at three seeded rows with no way to
 * change a price or add a tier without a migration. Real CRUD now, same as everything else. */
export function PlansPage() {
  const t = useT();
  const skipMotion = isTestEnv();
  const [editing, setEditing] = useState<Plan | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const { data, loading, error, refetch } = useQuery(() => platformApi.plans(), []);

  const sorted = useMemo(
    () => (data ? [...data].sort((a, b) => a.displayOrder - b.displayOrder) : []),
    [data],
  );

  const stats: StatTileData[] = data
    ? [
        { label: t('Total plans'), value: data.length, icon: FlatPlatformPlansIcon },
        { label: t('Active (offered to new clinics)'), value: data.filter((p) => p.active).length, icon: FlatPlatformActiveIcon },
        {
          label: t('Price range'),
          value:
            data.length === 0
              ? '—'
              : `NPR ${Math.min(...data.map((p) => p.priceMonthly)).toLocaleString()} – ${Math.max(...data.map((p) => p.priceMonthly)).toLocaleString()}`,
          icon: FlatPlatformMrrIcon,
        },
      ]
    : [];

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (p: Plan) => {
    setEditing(p);
    setModalOpen(true);
  };

  return (
    <>
      <PlatformHeader
        active="plans"
        title={t('Subscription plans')}
        description={t('Pricing tiers offered when onboarding a clinic. Only active plans are offered for new clinics.')}
        actions={
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('New plan')}
          </Button>
        }
      />

      {data && data.length > 0 && <StatTileRow stats={stats} />}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-lg border border-border bg-surface-muted" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data && data.length === 0 ? (
        <EmptyState
          title={t('No plans yet')}
          message={t('Create the first plan to start onboarding clinics.')}
          action={<Button onClick={openNew}>{t('New plan')}</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sorted.map((p) => (
            <motion.button
              key={p.id}
              type="button"
              onClick={() => openEdit(p)}
              whileHover={skipMotion ? undefined : { y: -3 }}
              whileTap={skipMotion ? undefined : { scale: 0.99 }}
              transition={SPRING_SNAPPY}
              className={cn(
                'flex flex-col rounded-xl border bg-surface p-5 text-left shadow-card transition-colors hover:border-rose-400/50 hover:shadow-md',
                p.active ? 'border-border' : 'border-border opacity-70',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-muted">{p.code}</p>
                  <h3 className="mt-0.5 text-heading-4 text-foreground">{p.name}</h3>
                </div>
                <Badge tone={p.active ? 'success' : 'neutral'}>{p.active ? t('Active') : t('Inactive')}</Badge>
              </div>

              <p className="mt-4 flex items-baseline gap-1">
                <span className="text-price text-foreground">NPR {p.priceMonthly.toLocaleString()}</span>
                <span className="text-sm text-muted">{t('/ mo')}</span>
              </p>

              {p.description ? (
                <p className="mt-2 line-clamp-2 text-sm text-muted">{p.description}</p>
              ) : (
                <p className="mt-2 text-sm italic text-muted">{t('No description')}</p>
              )}

              <ul className="mt-4 flex-1 space-y-2 border-t border-border pt-4 text-sm text-foreground">
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted" aria-hidden />
                  {t(p.maxUsers === 1 ? 'Up to {count} user' : 'Up to {count} users', { count: p.maxUsers.toLocaleString() })}
                </li>
                <li className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-muted" aria-hidden />
                  {t(p.maxBranches === 1 ? 'Up to {count} branch' : 'Up to {count} branches', { count: p.maxBranches.toLocaleString() })}
                </li>
              </ul>
            </motion.button>
          ))}
        </div>
      )}

      <PlanFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        plan={editing}
        nextDisplayOrder={(data?.length ?? 0) + 1}
        onSaved={refetch}
      />
    </>
  );
}
