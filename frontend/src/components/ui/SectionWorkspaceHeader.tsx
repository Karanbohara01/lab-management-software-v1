import type { ComponentType, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { BackLink } from '@/components/BackLink';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useNavigateFrom, type BackTarget } from '@/lib/navigation';
import { useT } from '@/i18n';
import {
  FlatCatalogFlaskIcon,
  FlatLabOrderIcon,
  FlatReflexBoltIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  FlatCommAutomationIcon,
  FlatCommCampaignsIcon,
  FlatCommConfigIcon,
  FlatCommOptOutIcon,
  FlatCommOverviewIcon,
  FlatCommSendSmsIcon,
  FlatFinCommissionIcon,
  FlatFinCorrectionsIcon,
  FlatFinInvoicesIcon,
  FlatFinIrdIcon,
  FlatFinMasterBillIcon,
  FlatFinRefundsIcon,
  FlatFinRevenueIcon,
  FlatFinSalesBookIcon,
  FlatFrontDeskAppointmentsIcon,
  FlatFrontDeskDoctorsIcon,
  FlatFrontDeskParametersIcon,
  FlatFrontDeskPatientsIcon,
  FlatIpdCensusIcon,
  FlatIpdDischargeIcon,
  FlatIpdRosterIcon,
  FlatIpdWardsIcon,
  FlatOpsAnalyticsIcon,
  FlatOpsControlIcon,
  FlatOpsInventoryIcon,
  FlatPharmGrnIcon,
  FlatPharmMedicinesIcon,
  FlatRadMachinesIcon,
  FlatRadPacsIcon,
  FlatRadReportingIcon,
  FlatRadTemplatesIcon,
  FlatRadWorklistIcon,
  FlatSupportHelpIcon,
  FlatSupportTicketIcon,
} from './SectionFlatIcons';

export type WorkspaceSectionKey =
  | 'frontDesk'
  | 'radiology'
  | 'ipd'
  | 'finance'
  | 'communication'
  | 'operations'
  | 'support';

interface FlowStep {
  key: string;
  label: string;
  hint: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  anyPermission: string[];
}

interface SectionConfig {
  badge: string;
  icon: ComponentType<{ className?: string }>;
  steps: FlowStep[];
}

const SECTION_CONFIGS: Record<WorkspaceSectionKey, SectionConfig> = {
  frontDesk: {
    badge: 'Front Desk',
    icon: FlatFrontDeskPatientsIcon,
    steps: [
      { key: 'patients', label: 'Patients', hint: 'Registry & MRN', to: '/app/patients', icon: FlatFrontDeskPatientsIcon, anyPermission: [PERMISSIONS.PATIENT_READ] },
      { key: 'doctors', label: 'Referring doctors', hint: 'Referrers', to: '/app/doctors', icon: FlatFrontDeskDoctorsIcon, anyPermission: [PERMISSIONS.DOCTOR_READ] },
      { key: 'appointments', label: 'Appointments', hint: 'Booked visits', to: '/app/appointments', icon: FlatFrontDeskAppointmentsIcon, anyPermission: [PERMISSIONS.APPOINTMENT_READ] },
      { key: 'orders', label: 'Lab orders', hint: 'Requisitions', to: '/app/orders', icon: FlatLabOrderIcon, anyPermission: [PERMISSIONS.LAB_ORDER_READ] },
      { key: 'tests', label: 'Test catalog', hint: 'Panels & price', to: '/app/tests', icon: FlatCatalogFlaskIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { key: 'parameters', label: 'Parameters', hint: 'Analyte ranges', to: '/app/parameters', icon: FlatFrontDeskParametersIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { key: 'reflex', label: 'Reflex rules', hint: 'Follow-ups', to: '/app/reflex-rules', icon: FlatReflexBoltIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
    ],
  },
  radiology: {
    badge: 'Radiology & Imaging',
    icon: FlatRadWorklistIcon,
    steps: [
      { key: 'queue', label: 'Worklist Queue', hint: 'Scheduled scans', to: '/app/radiology', icon: FlatRadWorklistIcon, anyPermission: [] },
      { key: 'studies', label: 'PACS & DICOM', hint: 'Acquired studies', to: '/app/radiology/studies', icon: FlatRadPacsIcon, anyPermission: [] },
      { key: 'reporting', label: 'Reporting Desk', hint: 'Findings & sign', to: '/app/radiology/reporting', icon: FlatRadReportingIcon, anyPermission: [] },
      { key: 'templates', label: 'Templates', hint: 'Structured forms', to: '/app/radiology/templates', icon: FlatRadTemplatesIcon, anyPermission: [] },
      { key: 'catalog', label: 'Formulary & Machines', hint: 'Modalities', to: '/app/radiology/catalog', icon: FlatRadMachinesIcon, anyPermission: [] },
    ],
  },
  ipd: {
    badge: 'Inpatient (IPD)',
    icon: FlatIpdCensusIcon,
    steps: [
      { key: 'census', label: 'Bed Census', hint: 'Live ward matrix', to: '/app/ipd', icon: FlatIpdCensusIcon, anyPermission: [PERMISSIONS.IPD_READ] },
      { key: 'admissions', label: 'Admitted Roster', hint: 'Active inpatients', to: '/app/ipd/admissions', icon: FlatIpdRosterIcon, anyPermission: [PERMISSIONS.IPD_READ] },
      { key: 'discharge', label: 'Discharges', hint: 'Billing clearance', to: '/app/ipd/discharge', icon: FlatIpdDischargeIcon, anyPermission: [PERMISSIONS.IPD_READ] },
      { key: 'wards', label: 'Wards & Tariffs', hint: 'Beds & rates', to: '/app/ipd/wards', icon: FlatIpdWardsIcon, anyPermission: [PERMISSIONS.IPD_READ] },
    ],
  },
  finance: {
    badge: 'Finance & Billing',
    icon: FlatFinRevenueIcon,
    steps: [
      { key: 'revenue', label: 'Revenue', hint: 'Collections', to: '/app/revenue', icon: FlatFinRevenueIcon, anyPermission: [PERMISSIONS.REPORTING_READ] },
      { key: 'invoices', label: 'Invoices', hint: 'Patient bills', to: '/app/invoices', icon: FlatFinInvoicesIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { key: 'refunds', label: 'Refunds', hint: 'Approvals', to: '/app/refunds', icon: FlatFinRefundsIcon, anyPermission: [PERMISSIONS.PAYMENT_READ] },
      { key: 'sales-book', label: 'Sales book', hint: 'VAT register', to: '/app/sales-book', icon: FlatFinSalesBookIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { key: 'master-bill', label: 'Master bill', hint: 'IRD Anusuchi-5', to: '/app/master-bill', icon: FlatFinMasterBillIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { key: 'corrections', label: 'Corrections', hint: 'Adjustments', to: '/app/corrections', icon: FlatFinCorrectionsIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { key: 'ird', label: 'IRD / e-Billing', hint: 'CBMS sync', to: '/app/ird', icon: FlatFinIrdIcon, anyPermission: [PERMISSIONS.IRD_SUBMISSION_READ] },
      { key: 'commission', label: 'Commission', hint: 'Doctor shares', to: '/app/commission', icon: FlatFinCommissionIcon, anyPermission: [PERMISSIONS.COMMISSION_READ] },
    ],
  },
  communication: {
    badge: 'Communication Hub',
    icon: FlatCommOverviewIcon,
    steps: [
      { key: 'overview', label: 'Overview', hint: 'Quota & logs', to: '/app/communication', icon: FlatCommOverviewIcon, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { key: 'send', label: 'Send SMS', hint: 'Quick dispatch', to: '/app/communication/send', icon: FlatCommSendSmsIcon, anyPermission: [PERMISSIONS.COMMUNICATION_SEND] },
      { key: 'campaigns', label: 'Campaigns', hint: 'Bulk alerts', to: '/app/communication/campaigns', icon: FlatCommCampaignsIcon, anyPermission: [PERMISSIONS.COMMUNICATION_CAMPAIGN_MANAGE] },
      { key: 'templates', label: 'Templates', hint: 'Message text', to: '/app/communication/templates', icon: FlatRadTemplatesIcon, anyPermission: [PERMISSIONS.COMMUNICATION_TEMPLATE_MANAGE] },
      { key: 'automation', label: 'Automation', hint: 'Event triggers', to: '/app/communication/automation', icon: FlatCommAutomationIcon, anyPermission: [PERMISSIONS.COMMUNICATION_AUTOMATION_MANAGE] },
      { key: 'history', label: 'History', hint: 'Sent ledger', to: '/app/communication/history', icon: FlatFinInvoicesIcon, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { key: 'delivery', label: 'Delivery', hint: 'Gateway stats', to: '/app/communication/delivery-reports', icon: FlatOpsAnalyticsIcon, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { key: 'opt-outs', label: 'Opt-outs', hint: 'Blocked numbers', to: '/app/communication/opt-outs', icon: FlatCommOptOutIcon, anyPermission: [PERMISSIONS.COMMUNICATION_SEND] },
      { key: 'config', label: 'Config', hint: 'Provider keys', to: '/app/communication/config', icon: FlatCommConfigIcon, anyPermission: [PERMISSIONS.COMMUNICATION_CONFIG_MANAGE] },
    ],
  },
  operations: {
    badge: 'Operations',
    icon: FlatOpsControlIcon,
    steps: [
      { key: 'control', label: 'Control center', hint: 'Users & settings', to: '/app/admin', icon: FlatOpsControlIcon, anyPermission: [PERMISSIONS.SETTINGS_READ] },
      { key: 'inventory', label: 'Inventory', hint: 'Stock & expiry', to: '/app/inventory', icon: FlatOpsInventoryIcon, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { key: 'suppliers', label: 'Suppliers', hint: 'Vendors', to: '/app/suppliers', icon: FlatPharmMedicinesIcon, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { key: 'purchase-orders', label: 'Purchase orders', hint: 'Reagent POs', to: '/app/purchase-orders', icon: FlatPharmGrnIcon, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { key: 'analytics', label: 'Analytics', hint: 'Trends & KPIs', to: '/app/analytics', icon: FlatOpsAnalyticsIcon, anyPermission: [PERMISSIONS.REPORTING_READ] },
    ],
  },
  support: {
    badge: 'Help & Support',
    icon: FlatSupportTicketIcon,
    steps: [
      { key: 'help', label: 'Help Center', hint: 'Guides & FAQ', to: '/app/help', icon: FlatSupportHelpIcon, anyPermission: [] },
      { key: 'support', label: 'Support & Inquiries', hint: 'Tickets & chat', to: '/app/support', icon: FlatSupportTicketIcon, anyPermission: [] },
    ],
  },
};

export function SectionWorkspaceHeader({
  section,
  active,
  title,
  description,
  actions,
  back,
  className,
}: {
  section: WorkspaceSectionKey;
  active: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  back?: BackTarget | null;
  className?: string;
}) {
  const t = useT();
  const navigate = useNavigateFrom();
  const { hasAnyPermission } = useAuth();
  const skipMotion = isTestEnv();
  usePageTitle(title);

  const cfg = SECTION_CONFIGS[section];
  const visibleSteps = cfg.steps.filter(
    (s) => s.anyPermission.length === 0 || hasAnyPermission(s.anyPermission),
  );
  const activeStep = visibleSteps.find((s) => s.key === active);
  const HeroIcon = activeStep?.icon ?? cfg.icon;

  return (
    <div className={cn('mb-5 space-y-2.5', className)} data-print-hide>
      {back && (
        <BackLink to={back.href} className="mb-1">
          {t('Back to {label}', { label: back.label })}
        </BackLink>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-gradient-to-r from-surface via-surface to-surface-muted/35 p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <motion.div
            whileHover={skipMotion ? undefined : { rotate: [-5, 5, 0], scale: 1.08 }}
            transition={{ duration: 0.35 }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 ring-1 ring-rose-500/10"
          >
            <HeroIcon className="h-7 w-7" />
          </motion.div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                {t(cfg.badge)}
              </span>
              <h1 className="text-heading-2 tracking-tight text-foreground">{title}</h1>
            </div>
            {description && <p className="mt-1 text-caption text-muted">{description}</p>}
          </div>
        </div>

        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {visibleSteps.length > 1 && (
        <nav
          aria-label={t(cfg.badge)}
          className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface px-3 py-2 shadow-card [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {visibleSteps.map((s, i) => {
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
                {i < visibleSteps.length - 1 && (
                  <motion.span
                    aria-hidden="true"
                    animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.16 }}
                    className="inline-flex shrink-0 text-rose-400"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </motion.span>
                )}
              </div>
            );
          })}
        </nav>
      )}
    </div>
  );
}
