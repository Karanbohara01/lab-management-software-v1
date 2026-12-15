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
}: {
  hospital?: HospitalOverview | null;
  opdStats?: OpdStats | null;
}) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasRadiology, hasPharmacy, hasAnyHospitalModule } = useModuleAccess();
  const t = useT();
  const skipMotion = isTestEnv();

  const shouldFetchOpd = hasOpd && opdStats === undefined;
  const opdQ = useQuery(
    () => (shouldFetchOpd ? opdApi.stats().catch(() => null) : Promise.resolve(null)),
    [shouldFetchOpd],
  );
  const effectiveOpd = opdStats !== undefined ? opdStats : opdQ.data;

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
              title: 'Billing',
              hint: 'Invoices & dues',
              to: '/app/invoices',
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
      className="mb-5 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface px-3 py-2.5 shadow-card [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      aria-label={t('Hospital care flow')}
    >
      <span className="hidden shrink-0 rounded-md border border-rose-500/20 bg-rose-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-600 xl:inline-flex">
        {t('Care flow')}
      </span>
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <div key={s.key} className="flex shrink-0 items-center gap-1.5">
            <motion.button
              type="button"
              onClick={() => navigate(s.to)}
              whileHover={skipMotion ? undefined : { y: -2 }}
              whileTap={skipMotion ? undefined : { scale: 0.97 }}
              transition={SPRING_SNAPPY}
              className="group flex items-center gap-2 rounded-lg border border-border/80 bg-surface px-2.5 py-1.5 text-left transition-colors hover:border-rose-500/40 hover:bg-rose-500/5"
            >
              <motion.span
                whileHover={skipMotion ? undefined : { rotate: [-4, 4, 0], scale: 1.1 }}
                transition={{ duration: 0.35 }}
                className="flex h-7 w-7 shrink-0 items-center justify-center"
              >
                <Icon className="h-6 w-6" />
              </motion.span>
              <span className="leading-tight">
                <span className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap text-[11px] font-bold text-foreground">
                    {i + 1}. {t(s.title)}
                  </span>
                  {s.count !== undefined && s.count > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 text-[9px] font-extrabold tabular-nums text-white">
                      {s.count}
                    </span>
                  )}
                </span>
                <span className="hidden whitespace-nowrap text-[10px] text-muted md:block">{t(s.hint)}</span>
              </span>
            </motion.button>
            {i < steps.length - 1 && (
              <motion.span
                aria-hidden="true"
                animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.2 }}
                className={cn('inline-flex shrink-0 text-rose-400')}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </motion.span>
            )}
          </div>
        );
      })}
    </div>
  );
}
