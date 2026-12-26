import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, CalendarCheck2, FlaskConical, Smile, Stethoscope, Wallet } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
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
  badgeAlert?: boolean;
  icon: ComponentType<{ className?: string }>;
  mobileIcon: ComponentType<{ className?: string }>;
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
  const { data: stats } = useQuery(() => dentalApi.stats().catch(() => null), []);

  const steps: NavStep[] = [
    {
      to: '/app/dental',
      label: t('Consultations & Odontogram'),
      hint: t('FDI charting, chairs & analytics'),
      badge: stats?.totalVisitsToday,
      icon: Stethoscope,
      mobileIcon: FlatDentalDeskIcon,
    },
    {
      to: '/app/dental/treatments',
      label: t('Treatments & Packages'),
      hint: t('RCT, ortho & implants'),
      badge: stats?.activeTreatments,
      icon: CalendarCheck2,
      mobileIcon: FlatDentalImplantIcon,
    },
    {
      to: '/app/dental/labs',
      label: t('Prosthetics Lab Cases'),
      hint: t('Crowns, bridges, shades & due dates'),
      badge: stats?.openLabCases,
      badgeAlert: Boolean(stats?.overdueLabCases && stats.overdueLabCases > 0),
      icon: FlaskConical,
      mobileIcon: FlatDentalImplantIcon,
    },
    {
      to: '/app/dental/payouts',
      label: t('Specialist Payouts'),
      hint: t('Doctor commission net after lab cost'),
      icon: Wallet,
      mobileIcon: FlatDentalDeskIcon,
    },
    {
      to: '/app/dental/catalog',
      label: t('Tariff Catalog'),
      hint: t('Procedures, packages & consumables'),
      icon: BookOpen,
      mobileIcon: FlatDentalCatalogIcon,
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
        icon={activeStep?.mobileIcon ?? FlatDentalDeskIcon}
        actions={actions}
        items={steps.map((step) => ({
          to: step.to,
          label: step.label,
          hint: step.hint,
          icon: step.mobileIcon,
          active: isStepActive(step.to),
          badge: step.badge,
          badgeTone: step.badgeAlert ? 'danger' : 'primary',
        }))}
      />

      {/* Enterprise Monochrome Dental Command Header */}
      <div className="mb-4 hidden overflow-hidden rounded-xl border border-border bg-surface shadow-card sm:block" data-print-hide>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3 lg:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
              <Smile className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-base font-semibold tracking-tight text-foreground truncate">
                  {title ?? t('Dental & Oral Surgery')}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {t('Enterprise Dental')}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground truncate">
                {description ?? t('FDI odontogram, 6-point perio chart, prosthetics lab tracking, imaging & IRD billing')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {stats && (
              <div className="hidden xl:flex items-center gap-3 rounded-lg border border-border bg-surface-muted/60 px-3 py-1.5 text-xs text-muted-foreground tabular-nums">
                <span>
                  {t('Visits')}{' '}
                  <strong className="font-semibold text-foreground">{stats.totalVisitsToday}</strong>
                </span>
                <span className="h-3 w-px bg-border" aria-hidden />
                <span>
                  {t('Active Tx')}{' '}
                  <strong className="font-semibold text-foreground">{stats.activeTreatments}</strong>
                </span>
                <span className="h-3 w-px bg-border" aria-hidden />
                <span>
                  {t('Lab Cases')}{' '}
                  <strong className={cn('font-semibold', (stats.overdueLabCases ?? 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}>
                    {stats.openLabCases ?? 0}
                  </strong>
                </span>
              </div>
            )}
            {actions}
          </div>
        </div>

        <nav
          aria-label={t('Dental workflow')}
          className="flex items-center gap-1 overflow-x-auto bg-surface px-3 lg:px-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {steps.map((step) => {
            const active = isStepActive(step.to);
            const Icon = step.icon;
            return (
              <Link
                key={step.to}
                to={step.to}
                title={step.hint}
                className={cn(
                  'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs transition-colors',
                  active ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                <span>{step.label}</span>
                {typeof step.badge === 'number' && step.badge > 0 && (
                  <span
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                      step.badgeAlert
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : 'border-border bg-surface-muted text-muted-foreground',
                    )}
                  >
                    {step.badge}
                  </span>
                )}
                {active &&
                  (skipMotion ? (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-primary" />
                  ) : (
                    <motion.span
                      layoutId="dental-nav-active-bar"
                      transition={SPRING_SNAPPY}
                      className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-primary"
                    />
                  ))}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
