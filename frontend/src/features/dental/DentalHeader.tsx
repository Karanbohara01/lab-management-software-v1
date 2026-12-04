import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import {
  FlatDentalCatalogIcon,
  FlatDentalDeskIcon,
  FlatDentalImplantIcon,
} from '@/components/ui/SectionFlatIcons';
import { useT } from '@/i18n';

interface NavStep {
  to: string;
  label: string;
  hint: string;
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
  const skipMotion = isTestEnv();

  const steps: NavStep[] = [
    {
      to: '/app/dental',
      label: t('Consultations & Odontogram'),
      hint: t('FDI charting & oral EMR'),
      icon: FlatDentalDeskIcon,
    },
    {
      to: '/app/dental/treatments',
      label: t('Treatments & Ortho/Implants'),
      hint: t('RCT, braces & implants'),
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

  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-border bg-surface shadow-card" data-print-hide>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 px-4 py-4 lg:px-6">
        <div className="flex items-center gap-3.5">
          <motion.div
            whileHover={skipMotion ? undefined : { rotate: [-4, 4, 0], scale: 1.06 }}
            transition={{ duration: 0.35 }}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-500/20 bg-sky-500/10 shadow-sm"
          >
            <FlatDentalDeskIcon className="h-7 w-7" />
          </motion.div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" aria-hidden />
                {t('Odontogram · Ortho · Implants')}
              </span>
              <h1 className="text-lg font-bold tracking-tight text-foreground">
                {title ?? t('Dental & Oral Surgery')}
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {description ?? t('Interactive 32-tooth FDI odontogram, RCT/ortho/implant packages, digital consent & IRD billing')}
            </p>
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <nav className="flex items-center gap-1 overflow-x-auto bg-surface-muted/30 px-4 py-2 lg:px-6" aria-label={t('Dental workflow')}>
        {steps.map((step, idx) => {
          const active = isStepActive(step.to);
          const Icon = step.icon;
          return (
            <div key={step.to} className="flex items-center gap-1">
              <Link
                to={step.to}
                className={cn(
                  'relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition-colors',
                  active
                    ? 'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-sky-500/30'
                    : 'text-muted hover:bg-surface/60 hover:text-foreground',
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <div>
                  <div className="leading-tight">{step.label}</div>
                  <div className="text-[10px] font-normal text-muted">{step.hint}</div>
                </div>
                {active && !skipMotion && (
                  <motion.span
                    layoutId="dental-step-indicator"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-x-3 -bottom-2 h-0.5 rounded-full bg-sky-600"
                  />
                )}
              </Link>
              {idx < steps.length - 1 && (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted/60" aria-hidden />
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
