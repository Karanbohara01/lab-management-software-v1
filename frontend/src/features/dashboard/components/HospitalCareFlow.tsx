import type { ComponentType } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { opdApi } from '@/features/opd/api';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';
import type { OpdStats } from '@/features/opd/types';
import type { DentalStats } from '@/features/dental/types';
import { dentalApi } from '@/features/dental/api';
import { FlatDentalDeskIcon } from '@/components/ui/SectionFlatIcons';
import type { HospitalOverview } from '../api';
import {
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashOpdIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashRevenueIcon,
} from './DashboardFlatIcons';

interface Step {
  key: string;
  title: string;
  hint: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  count?: number;
  countLabel?: string;
  permission?: string;
}

/** Hospital-wide patient journey ribbon: where each department sits and how work flows between them. */
export function HospitalCareFlow({
  hospital,
  opdStats,
  dentalStats,
}: {
  hospital?: HospitalOverview | null;
  opdStats?: OpdStats | null;
  dentalStats?: DentalStats | null;
}) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasDental, hasRadiology, hasPharmacy, hasAnyHospitalModule } = useModuleAccess();
  const t = useT();
  const skipMotion = isTestEnv();

  const shouldFetchOpd = hasOpd && opdStats === undefined;
  const opdQ = useQuery(
    () => (shouldFetchOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)),
    [shouldFetchOpd],
  );
  const shouldFetchDental = hasDental && dentalStats === undefined;
  const dentalQ = useQuery(
    () => (shouldFetchDental ? dentalApi.stats().catch(() => null) : Promise.resolve(null)),
    [shouldFetchDental],
  );
  const effectiveOpd = opdStats !== undefined ? opdStats : opdQ.data;
  const effectiveDental = dentalStats !== undefined ? dentalStats : dentalQ.data;

  if (!hasAnyHospitalModule) return null;

  const steps: Step[] = (
    [
      ...(hasOpd
        ? [
            {
              key: 'opd',
              title: 'Reception & OPD',
              hint: 'Token, triage, consult',
              to: '/app/opd',
              icon: FlatDashOpdIcon,
              count: effectiveOpd ? effectiveOpd.waitingCount + effectiveOpd.vitalsDoneCount : undefined,
              countLabel: 'in queue',
            },
          ]
        : []),
      ...(hasDental
        ? [
            {
              key: 'dental',
              title: 'Dental Desk',
              hint: 'Chair queue & odontogram',
              to: '/app/dental',
              icon: FlatDentalDeskIcon,
              count: effectiveDental?.totalVisitsToday,
              countLabel: 'today',
            },
          ]
        : []),
      ...(hasPermission(PERMISSIONS.LAB_ORDER_READ)
        ? [
            {
              key: 'lab',
              title: 'Laboratory',
              hint: 'Orders, samples, results',
              to: '/app/orders',
              icon: FlatDashLabIcon,
            },
          ]
        : []),
      ...(hasRadiology
        ? [
            {
              key: 'radiology',
              title: 'Radiology',
              hint: 'Scans & reports',
              to: '/app/radiology',
              icon: FlatDashRadiologyIcon,
              count: hospital ? hospital.radiologyPendingAcquisitions + hospital.radiologyPendingReports : undefined,
              countLabel: 'pending',
            },
          ]
        : []),
      ...(hasPharmacy
        ? [
            {
              key: 'pharmacy',
              title: 'Pharmacy',
              hint: 'Rx queue & dispensing',
              to: '/app/pharmacy/prescriptions',
              icon: FlatDashPharmacyIcon,
              count: hospital?.pharmacyPendingPrescriptions,
              countLabel: 'Rx',
            },
          ]
        : []),
      ...(hasIpd
        ? [
            {
              key: 'ipd',
              title: 'Inpatient (IPD)',
              hint: 'Beds & admissions',
              to: '/app/ipd',
              icon: FlatDashIpdBedIcon,
              count: hospital?.ipdActiveAdmissions,
              countLabel: 'admitted',
            },
          ]
        : []),
      ...(hasPermission(PERMISSIONS.INVOICE_READ)
        ? [
            {
              key: 'billing',
              title: 'Billing Counter',
              hint: 'POS, dues & IRD bills',
              to: '/app/billing-counter',
              icon: FlatDashRevenueIcon,
            },
          ]
        : []),
    ] as Step[]
  );

  if (steps.length < 2) return null;

  return (
    <div
      data-print-hide
      className="mb-4 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface px-3 py-2 shadow-card [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      aria-label={t('Hospital care flow')}
    >
      <span className="hidden shrink-0 rounded-md border border-primary/20 bg-primary/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary xl:inline-flex">
        {t('Care flow')}
      </span>
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <div key={s.key} className="flex shrink-0 items-center gap-1.5">
            <motion.button
              type="button"
              onClick={() => navigate(s.to)}
              whileHover={skipMotion ? undefined : { y: -1 }}
              whileTap={skipMotion ? undefined : { scale: 0.98 }}
              transition={SPRING_SNAPPY}
              className="group flex items-center gap-2 rounded-lg border border-border/80 bg-surface px-2.5 py-1.5 text-left transition-colors hover:border-primary/35 hover:bg-primary/[0.04]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105">
                <Icon className="h-5 w-5" />
              </span>
              <span className="leading-tight">
                <span className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap text-[11px] font-semibold text-foreground">
                    {i + 1}. {t(s.title)}
                  </span>
                  {s.count !== undefined && s.count > 0 && (
                    <span className="rounded-full bg-primary px-1.5 text-[9px] font-bold tabular-nums text-primary-foreground">
                      {s.count}
                    </span>
                  )}
                </span>
                <span className="hidden whitespace-nowrap text-[10px] text-muted md:block">{t(s.hint)}</span>
              </span>
            </motion.button>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className={cn('inline-flex shrink-0 text-muted/60')}>
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
