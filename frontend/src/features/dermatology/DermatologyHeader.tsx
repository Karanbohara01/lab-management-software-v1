import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import {
  FlatDermCatalogIcon,
  FlatDermDeskIcon,
  FlatDermLaserIcon,
  FlatDermPhotoIcon,
} from '@/components/ui/SectionFlatIcons';
import { useT } from '@/i18n';

interface NavStep {
  to: string;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
}

interface DermatologyHeaderProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
}

export function DermatologyHeader({ title, description, actions }: DermatologyHeaderProps) {
  const t = useT();
  const location = useLocation();
  const skipMotion = isTestEnv();

  const steps: NavStep[] = [
    {
      to: '/app/dermatology',
      label: t('Consultations & EMR'),
      hint: t('Skin, hair & dermoscopy'),
      icon: FlatDermDeskIcon,
    },
    {
      to: '/app/dermatology/procedures',
      label: t('Laser & Procedures'),
      hint: t('Fluence & sessions'),
      icon: FlatDermLaserIcon,
    },
    {
      to: '/app/dermatology/gallery',
      label: t('Before / After Gallery'),
      hint: t('Clinical photography'),
      icon: FlatDermPhotoIcon,
    },
    {
      to: '/app/dermatology/catalog',
      label: t('Procedure Catalog'),
      hint: t('Laser tariffs & devices'),
      icon: FlatDermCatalogIcon,
    },
  ];

  const isStepActive = (to: string) => {
    if (to === '/app/dermatology') {
      return location.pathname === '/app/dermatology' || location.pathname.startsWith('/app/dermatology/visit/');
    }
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-border bg-surface shadow-card" data-print-hide>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 px-4 py-4 lg:px-6">
        <div className="flex items-center gap-3.5">
          <motion.div
            whileHover={skipMotion ? undefined : { rotate: [-4, 4, 0], scale: 1.06 }}
            transition={{ duration: 0.35 }}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 shadow-sm"
          >
            <FlatDermDeskIcon className="h-7 w-7" />
          </motion.div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" aria-hidden />
                {t('Skin · Hair · Laser')}
              </span>
              <h1 className="text-lg font-bold tracking-tight text-foreground">
                {title ?? t('Dermatology & Aesthetics')}
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {description ?? t('Clinical dermatology EMR, laser fluency parameters, before/after comparison & topical prescriptions')}
            </p>
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto bg-surface-muted/40 px-4 py-2.5 lg:px-6">
        <span className="mr-1 hidden shrink-0 rounded-full border border-rose-500/20 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 sm:inline-flex">
          {t('Care flow')}
        </span>
        {steps.map((step, idx) => {
          const active = isStepActive(step.to);
          const Icon = step.icon;
          return (
            <div key={step.to} className="flex shrink-0 items-center gap-1.5">
              <Link
                to={step.to}
                className={cn(
                  'group relative flex items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left transition-all',
                  active
                    ? 'border-rose-500/35 bg-rose-500/10 text-foreground shadow-sm'
                    : 'border-transparent bg-surface/70 text-muted hover:border-border hover:bg-surface hover:text-foreground',
                )}
              >
                {active && !skipMotion && (
                  <motion.span
                    layoutId="derm-flow-pill"
                    transition={SPRING_SNAPPY}
                    className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-rose-500/30"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" />
                <div>
                  <div className={cn('text-xs font-semibold leading-tight', active && 'text-rose-700 dark:text-rose-300')}>
                    {step.label}
                  </div>
                  <div className="text-[10px] text-muted">{step.hint}</div>
                </div>
              </Link>
              {idx < steps.length - 1 && (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-rose-400/70" aria-hidden />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
