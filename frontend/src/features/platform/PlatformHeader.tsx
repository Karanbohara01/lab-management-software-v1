import type { ComponentType, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import { FlatOpsControlIcon } from '@/components/ui/SectionFlatIcons';
import {
  FlatPlatformBillingIcon,
  FlatPlatformCatalogIcon,
  FlatPlatformClinicsIcon,
  FlatPlatformCrownIcon,
  FlatPlatformInquiriesIcon,
  FlatPlatformLeadershipIcon,
  FlatPlatformPlansIcon,
  FlatPlatformRolesIcon,
} from './PlatformFlatIcons';

export type PlatformTabKey =
  | 'clinics'
  | 'ops'
  | 'control'
  | 'backups'
  | 'plans'
  | 'catalog'
  | 'billing'
  | 'roles'
  | 'leadership'
  | 'inquiries';

interface PlatformDestination {
  key: PlatformTabKey;
  label: string;
  hint: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
}

/**
 * Seven independent destinations, not seven steps. They were previously numbered
 * "1. Clinics → 2. Plans → …" with animated chevrons between them, which asserted a sequence that
 * does not exist: nothing about Plans comes after Clinics, and an operator opening the console to
 * chase a past-due subscription starts at step 4. Ordered by how often they are opened instead.
 */
const DESTINATIONS: PlatformDestination[] = [
  { key: 'clinics', label: 'Clinics', hint: 'Tenants & MRR', to: '/app/platform', icon: FlatPlatformClinicsIcon },
  { key: 'ops', label: 'System Health', hint: 'Disk, LIS & Audit', to: '/app/platform/ops', icon: FlatPlatformCrownIcon },
  { key: 'control', label: 'Control center', hint: 'Status & Admin', to: '/app/admin', icon: FlatOpsControlIcon },
  { key: 'backups', label: 'Backups', hint: 'DB Snapshots', to: '/app/backups', icon: FlatPlatformCatalogIcon },
  { key: 'billing', label: 'Billing & IRD', hint: 'Subscriptions', to: '/app/platform/billing', icon: FlatPlatformBillingIcon },
  { key: 'inquiries', label: 'Clinic Inquiries', hint: 'Support desk', to: '/app/platform/inquiries', icon: FlatPlatformInquiriesIcon },
  { key: 'plans', label: 'Plans', hint: 'Pricing tiers', to: '/app/platform/plans', icon: FlatPlatformPlansIcon },
  { key: 'catalog', label: 'Master catalogue', hint: 'Global tests', to: '/app/platform/master-tests', icon: FlatPlatformCatalogIcon },
  { key: 'roles', label: 'Roles & RBAC', hint: 'Global matrix', to: '/app/platform/roles', icon: FlatPlatformRolesIcon },
  { key: 'leadership', label: 'Leadership', hint: 'Website team', to: '/app/platform/leadership', icon: FlatPlatformLeadershipIcon },
];

/**
 * Shared chrome for every platform-console page: who you are and where you can go.
 *
 * <p>Deliberately flatter than it was — the title and the navigation used to sit in two stacked
 * bordered, shadowed cards above whatever cards the page itself drew, so the chrome competed with
 * the content for the same visual weight. The title is now plain page text and the navigation a
 * single ruled row, leaving borders and shadows to mean "this is a piece of content".
 */
export function PlatformHeader({
  active,
  title,
  description,
  actions,
}: {
  active: PlatformTabKey;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  const navigate = useNavigateFrom();
  const t = useT();
  const reducedMotion = usePrefersReducedMotion();
  const skipMotion = isTestEnv() || reducedMotion;
  const activeDestination = DESTINATIONS.find((d) => d.key === active);
  const HeroIcon = activeDestination?.icon ?? FlatPlatformCrownIcon;

  return (
    <>
      <MobileSectionAppBar
        department={t('Platform Console')}
        title={title}
        icon={HeroIcon}
        backTo="/app/platform"
        actions={actions}
        items={DESTINATIONS.map((d) => ({
          to: d.to,
          label: t(d.label),
          hint: t(d.hint),
          icon: d.icon,
          active: d.key === active,
          onClick: () => navigate(d.to),
        }))}
      />

      <div className="mb-5 hidden sm:block">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <HeroIcon className="h-7 w-7 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-heading-2 text-foreground">{title}</h1>
            {description && <p className="mt-0.5 max-w-prose text-sm text-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <nav
        aria-label={t('Platform navigation')}
        className="mt-4 flex items-stretch gap-1 overflow-x-auto border-b border-border [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {DESTINATIONS.map((d) => {
          const Icon = d.icon;
          const isCurrent = d.key === active;
          return (
            <motion.button
              key={d.key}
              type="button"
              onClick={() => navigate(d.to)}
              whileTap={skipMotion ? undefined : { scale: 0.98 }}
              transition={SPRING_SNAPPY}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-left transition-colors',
                isCurrent
                  ? 'border-primary'
                  : 'border-transparent hover:border-border hover:bg-surface-muted/50',
              )}
            >
              <Icon className={cn('h-5 w-5 shrink-0 transition-opacity', isCurrent ? 'opacity-100' : 'opacity-60')} />
              <span className="leading-tight">
                <span
                  className={cn(
                    'block whitespace-nowrap text-xs font-semibold',
                    isCurrent ? 'text-primary' : 'text-muted',
                  )}
                >
                  {t(d.label)}
                </span>
                <span className="hidden whitespace-nowrap text-[10px] text-muted lg:block">{t(d.hint)}</span>
              </span>
            </motion.button>
          );
        })}
      </nav>
      </div>
    </>
  );
}
