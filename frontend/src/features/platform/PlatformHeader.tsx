import type { ComponentType, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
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
  | 'plans'
  | 'catalog'
  | 'billing'
  | 'roles'
  | 'leadership'
  | 'inquiries';

interface PlatformStep {
  key: PlatformTabKey;
  label: string;
  hint: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
}

const STEPS: PlatformStep[] = [
  { key: 'clinics', label: 'Clinics', hint: 'Tenants & MRR', to: '/app/platform', icon: FlatPlatformClinicsIcon },
  { key: 'plans', label: 'Plans', hint: 'Pricing tiers', to: '/app/platform/plans', icon: FlatPlatformPlansIcon },
  { key: 'catalog', label: 'Master catalogue', hint: 'Global tests', to: '/app/platform/master-tests', icon: FlatPlatformCatalogIcon },
  { key: 'billing', label: 'Billing & IRD', hint: 'Subscriptions', to: '/app/platform/billing', icon: FlatPlatformBillingIcon },
  { key: 'roles', label: 'Roles & RBAC', hint: 'Global matrix', to: '/app/platform/roles', icon: FlatPlatformRolesIcon },
  { key: 'leadership', label: 'Leadership', hint: 'Website team', to: '/app/platform/leadership', icon: FlatPlatformLeadershipIcon },
  { key: 'inquiries', label: 'Clinic Inquiries', hint: 'Support desk', to: '/app/platform/inquiries', icon: FlatPlatformInquiriesIcon },
];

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
  const skipMotion = isTestEnv();
  const activeStep = STEPS.find((s) => s.key === active);
  const HeroIcon = activeStep?.icon ?? FlatPlatformCrownIcon;

  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <motion.div
            whileHover={skipMotion ? undefined : { rotate: [-5, 5, 0], scale: 1.08 }}
            transition={{ duration: 0.35 }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10"
          >
            <HeroIcon className="h-7 w-7" />
          </motion.div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden />
                {t('Platform Console')}
              </span>
              <h1 className="text-heading-2 text-foreground">{title}</h1>
            </div>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      <nav
        aria-label={t('Platform navigation')}
        className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface px-3 py-2 shadow-card [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isCurrent = s.key === active;
          return (
            <div key={s.key} className="flex shrink-0 items-center gap-1.5">
              <motion.button
                type="button"
                onClick={() => navigate(s.to)}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.97 }}
                transition={SPRING_SNAPPY}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors',
                  isCurrent
                    ? 'border-rose-500/40 bg-rose-500/10 shadow-sm'
                    : 'border-border/70 bg-surface hover:border-rose-500/35 hover:bg-rose-500/5',
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-110">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="leading-tight">
                  <span
                    className={cn(
                      'block whitespace-nowrap text-[11px] font-bold',
                      isCurrent ? 'text-rose-700 dark:text-rose-300' : 'text-foreground',
                    )}
                  >
                    {i + 1}. {t(s.label)}
                  </span>
                  <span className="hidden whitespace-nowrap text-[10px] text-muted md:block">{t(s.hint)}</span>
                </span>
              </motion.button>
              {i < STEPS.length - 1 && (
                <motion.span
                  aria-hidden="true"
                  animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.18 }}
                  className="inline-flex shrink-0 text-rose-400"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </motion.span>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
