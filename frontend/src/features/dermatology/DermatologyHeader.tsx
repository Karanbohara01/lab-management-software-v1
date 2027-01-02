import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@/hooks/useQuery';
import { cn } from '@/lib/cn';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
import {
  FlatDermCatalogIcon,
  FlatDermDeskIcon,
  FlatDermLaserIcon,
  FlatDermPhotoIcon,
} from '@/components/ui/SectionFlatIcons';
import { useT } from '@/i18n';
import { dermatologyApi } from './api';

interface NavStep {
  to: string;
  label: string;
  hint: string;
  badge?: number;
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
  const { data: stats } = useQuery(() => dermatologyApi.stats().catch(() => null), []);

  const steps: NavStep[] = [
    {
      to: '/app/dermatology',
      label: t('Consultations & EMR'),
      hint: t('Skin, hair & dermoscopy'),
      badge: stats?.totalVisitsToday,
      icon: FlatDermDeskIcon,
    },
    {
      to: '/app/dermatology/procedures',
      label: t('Laser & Procedures'),
      hint: t('Fluence & sessions'),
      badge: stats?.activeProcedures,
      icon: FlatDermLaserIcon,
    },
    {
      to: '/app/dermatology/gallery',
      label: t('Before / After Gallery'),
      hint: t('Clinical photography'),
      badge: stats?.totalPhotos,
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

  const activeStep = steps.find((s) => isStepActive(s.to));

  return (
    <>
      <MobileSectionAppBar
        department={t('Dermatology & Laser')}
        title={title ?? activeStep?.label ?? t('Dermatology & Aesthetics')}
        icon={activeStep?.icon ?? FlatDermDeskIcon}
        actions={actions}
        items={steps.map((step) => ({
          to: step.to,
          label: step.label,
          hint: step.hint,
          icon: step.icon,
          active: isStepActive(step.to),
          badge: step.badge,
          badgeTone: 'primary',
        }))}
      />

      <div className="mb-4 hidden overflow-hidden rounded-xl border border-border bg-surface sm:block" data-print-hide>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3 lg:px-5">
        <div className="min-w-0">
          <h1 className="font-display text-base font-semibold tracking-tight text-foreground truncate">
            {title ?? t('Dermatology & Aesthetics')}
          </h1>
          <p className="mt-0.5 text-xs text-muted truncate">
            {description ?? t('Clinical dermatology EMR, laser fluency parameters, before/after comparison & topical prescriptions')}
          </p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      <nav
        aria-label={t('Dermatology workflow')}
        className="flex items-center gap-1 overflow-x-auto bg-surface px-3 lg:px-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {steps.map((step) => {
          const active = isStepActive(step.to);
          return (
            <Link
              key={step.to}
              to={step.to}
              title={step.hint}
              className={cn(
                'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px',
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:text-foreground hover:border-border',
              )}
            >
              <span>{step.label}</span>
              {typeof step.badge === 'number' && step.badge > 0 && (
                <span className="rounded-md border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                  {step.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      </div>
    </>
  );
}
