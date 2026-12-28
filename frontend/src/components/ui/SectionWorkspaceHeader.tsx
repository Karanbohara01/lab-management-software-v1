import type { ComponentType, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { BackLink } from '@/components/BackLink';
import { MobileSectionAppBar } from './MobileSectionAppBar';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useNavigateFrom, type BackTarget } from '@/lib/navigation';
import { useT } from '@/i18n';
import {
  FlatCatalogFlaskIcon,
  FlatLabOrderIcon,
  FlatReflexBoltIcon,
} from '@/features/pathology/PathologyFlatIcons';
import { FlatPosTerminalIcon } from '@/features/billing/BillingFlatIcons';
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
      { key: 'billing-counter', label: 'Billing Counter', hint: 'Cashier POS & shifts', to: '/app/billing-counter', icon: FlatPosTerminalIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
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
  const { hasAnyHospitalModule } = useModuleAccess();
  const skipMotion = isTestEnv();
  usePageTitle(title);

  const cfg = SECTION_CONFIGS[section];
  const LAB_FRONT_KEYS = new Set(['orders', 'tests', 'parameters', 'reflex']);
  const isHospitalLabSubpage = section === 'frontDesk' && hasAnyHospitalModule && LAB_FRONT_KEYS.has(active);
  const sectionSteps =
    section === 'frontDesk' && hasAnyHospitalModule
      ? isHospitalLabSubpage
        ? cfg.steps.filter((s) => LAB_FRONT_KEYS.has(s.key))
        : cfg.steps
            .filter((s) => !LAB_FRONT_KEYS.has(s.key))
            .map((s) => (s.key === 'doctors' ? { ...s, label: 'Doctors & Referrers', hint: 'Consultants & partners' } : s))
      : cfg.steps;
  const badgeLabel = isHospitalLabSubpage ? 'Laboratory' : cfg.badge;
  const visibleSteps = sectionSteps.filter(
    (s) => s.anyPermission.length === 0 || hasAnyPermission(s.anyPermission),
  );
  const activeStep = visibleSteps.find((s) => s.key === active);
  const HeroIcon = activeStep?.icon ?? cfg.icon;

  return (
    <div className={cn('mb-4 space-y-2', className)} data-print-hide>
      {/* Mobile-Native 1-Row App Header + Icon-Card Section Drawer (< sm) */}
      <MobileSectionAppBar
        department={t(badgeLabel)}
        title={title}
        icon={HeroIcon}
        backTo={back?.href ?? '/app'}
        actions={actions}
        className="mb-0"
        items={visibleSteps.map((s) => ({
          to: s.to,
          label: t(s.label),
          hint: t(s.hint),
          icon: s.icon,
          active: s.key === active,
          onClick: () => navigate(s.to),
        }))}
      />

      {/* Desktop / Tablet Workspace Header (sm+) */}
      <div className="hidden space-y-2 sm:block">
      {back && (
        <BackLink to={back.href} className="mb-1">
          {t('Back to {label}', { label: back.label })}
        </BackLink>
      )}

      <div className="overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-xs">
        <div className="flex flex-col gap-3 border-b border-border/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-surface-muted/50 shadow-xs">
              <HeroIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h1 className="font-display text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  {title}
                </h1>
                <span className="inline-flex items-center rounded-full border border-border/80 bg-surface-muted/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                  {t(badgeLabel)}
                </span>
              </div>
              {description && (
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:truncate">
                  {description}
                </p>
              )}
            </div>
          </div>

          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>

        {visibleSteps.length > 1 && (
          <nav
            aria-label={t(cfg.badge)}
            className="no-scrollbar touch-scroll flex snap-x items-center gap-1 overflow-x-auto bg-surface px-3 sm:px-4"
          >
            {visibleSteps.map((s) => {
              const Icon = s.icon;
              const isCurrent = s.key === active;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => navigate(s.to)}
                  aria-current={isCurrent ? 'page' : undefined}
                  title={t(s.hint)}
                  className={cn(
                    'group relative flex min-h-[42px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs transition-colors cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/25',
                    isCurrent
                      ? 'font-semibold text-primary'
                      : 'font-medium text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
                  <span>{t(s.label)}</span>
                  {isCurrent &&
                    (skipMotion ? (
                      <span className="absolute bottom-0 left-1 right-1 h-0.5 rounded-full bg-primary" />
                    ) : (
                      <motion.span
                        layoutId={`workspace-tab-${section}`}
                        transition={SPRING_SNAPPY}
                        className="absolute bottom-0 left-1 right-1 h-0.5 rounded-full bg-primary"
                      />
                    ))}
                </button>
              );
            })}
          </nav>
        )}
      </div>
      </div>
    </div>
  );
}
