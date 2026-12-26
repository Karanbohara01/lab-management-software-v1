import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { cn } from '@/lib/cn';
import { MobileSectionAppBar } from '@/components/ui/MobileSectionAppBar';
import {
  FlatDentalCatalogIcon,
  FlatDentalDeskIcon,
  FlatDentalImplantIcon,
} from '@/components/ui/SectionFlatIcons';
import { useT } from '@/i18n';
import { dentalApi } from './api';

interface NavStep {
  to: string;
  label: string;
  hint: string;
  badge?: number;
  icon: ComponentType<{ className?: string }>;
}

interface DentalHeaderProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
}

export function DentalHeader({ title, description, actions }: DentalHeaderProps) {
  const t = useT();
  const location = useLocation();
  const { data: stats } = useQuery(() => dentalApi.stats().catch(() => null), []);

  const steps: NavStep[] = [
    {
      to: '/app/dental',
      label: t('Consultations & Odontogram'),
      hint: t('FDI charting & oral EMR'),
      badge: stats?.totalVisitsToday,
      icon: FlatDentalDeskIcon,
    },
    {
      to: '/app/dental/treatments',
      label: t('Treatments & Ortho/Implants'),
      hint: t('RCT, braces & implants'),
      badge: stats?.activeTreatments,
      icon: FlatDentalImplantIcon,
    },
    {
      to: '/app/dental/catalog',
      label: t('Dental Tariff Catalog'),
      hint: t('Packages & consumables'),
      icon: FlatDentalCatalogIcon,
    },
  ];

  const isStepActive = (to: string) => {
    if (to === '/app/dental') {
      return location.pathname === '/app/dental' || location.pathname.startsWith('/app/dental/visit/');
    }
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  const activeStep = steps.find((s) => isStepActive(s.to));

  return (
    <>
      <MobileSectionAppBar
        department={t('Dental & Oral Surgery')}
        title={title ?? activeStep?.label ?? t('Dental & Oral Surgery')}
        icon={activeStep?.icon ?? FlatDentalDeskIcon}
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

      <div className="mb-4 hidden overflow-hidden rounded-xl border border-border bg-surface shadow-card sm:block" data-print-hide>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-surface-muted/35 px-4 py-2.5 lg:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
            <FlatDentalDeskIcon className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                {t('Odontogram · Ortho · Implants')}
              </span>
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-foreground truncate">
                {title ?? t('Dental & Oral Surgery')}
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-muted truncate">
              {description ?? t('Interactive 32-tooth FDI odontogram, RCT/ortho/implant packages, digital consent & IRD billing')}
            </p>
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      <nav
        aria-label={t('Dental workflow')}
        className="flex items-center gap-1.5 overflow-x-auto bg-surface px-3 py-1.5 lg:px-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {steps.map((step, idx) => {
          const active = isStepActive(step.to);
          const Icon = step.icon;
          return (
            <div key={step.to} className="flex shrink-0 items-center gap-1.5">
              <Link
                to={step.to}
                title={step.hint}
                className={cn(
                  'relative flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-all',
                  active
                    ? 'border-primary/35 bg-primary/8 font-semibold text-primary shadow-xs ring-1 ring-primary/15'
                    : 'border-transparent text-muted-foreground hover:border-border hover:bg-surface-muted/50 hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">{step.label}</span>
                {typeof step.badge === 'number' && step.badge > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold tabular-nums',
                      active ? 'bg-primary text-primary-foreground' : 'bg-surface-muted text-muted-foreground',
                    )}
                  >
                    {step.badge}
                  </span>
                )}
              </Link>
              {idx < steps.length - 1 && (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" aria-hidden />
              )}
            </div>
          );
        })}
      </nav>
      </div>
    </>
  );
}
