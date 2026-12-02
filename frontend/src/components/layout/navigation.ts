import {
  FcOrganization,
  FcLock,
  FcBusinessman,
  FcBusinesswoman,
  FcCalendar,
  FcTodoList,
  FcTreeStructure,
  FcDocument,
  FcInspection,
  FcSalesPerformance,
  FcFinePrint,
  FcUndo,
  FcShop,
  FcDatabase,
  FcEditImage,
  FcDiploma1,
  FcCurrencyExchange,
  FcComments,
  FcSms,
  FcAdvertising,
  FcTemplate,
  FcAutomatic,
  FcTimeline,
  FcPieChart,
  FcEndCall,
  FcSettings,
  FcGrid,
  FcPackage,
  FcShipped,
  FcInTransit,
  FcBarChart,
  FcFaq,
  FcDepartment,
} from 'react-icons/fc';
import type { ComponentType } from 'react';
import { PERMISSIONS } from '@/features/auth/permissions';
import { FlatDashTrendIcon } from '@/features/dashboard/components/DashboardFlatIcons';
import {
  FlatPlatformBillingIcon,
  FlatPlatformCatalogIcon,
  FlatPlatformClinicsIcon,
  FlatPlatformInquiriesIcon,
  FlatPlatformLeadershipIcon,
  FlatPlatformPlansIcon,
  FlatPlatformRolesIcon,
} from '@/features/platform/PlatformFlatIcons';
import {
  FlatDoctorDeskIcon,
  FlatQueueTvIcon,
  FlatTokenTicketIcon,
  FlatTriageVitalsIcon,
} from '@/features/opd/OpdFlatIcons';
import {
  FlatCatalogFlaskIcon,
  FlatLabOrderIcon,
  FlatLabReportIcon,
  FlatQcChartIcon,
  FlatReflexBoltIcon,
  FlatResultEntryIcon,
  FlatSampleTubeIcon,
} from '@/features/pathology/PathologyFlatIcons';

export interface NavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  /** Visible when the user has at least one of these permissions. Empty = always visible. */
  anyPermission: string[];
  /** Not yet implemented — shown disabled with a "Soon" marker. */
  upcoming?: boolean;
}

export interface NavSection {
  heading: string;
  items: NavItem[];
  /** Dedicated to platform operators (SUPER_ADMIN / PLATFORM_ADMIN) when clinic menus are hidden. */
  platformOnly?: boolean;
}

export const NAV_SECTIONS: NavSection[] = [
  {
    heading: 'Platform',
    platformOnly: true,
    items: [
      { label: 'Clinics', to: '/app/platform', icon: FlatPlatformClinicsIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Plans', to: '/app/platform/plans', icon: FlatPlatformPlansIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Master catalogue', to: '/app/platform/master-tests', icon: FlatPlatformCatalogIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Billing', to: '/app/platform/billing', icon: FlatPlatformBillingIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Roles & permissions', to: '/app/platform/roles', icon: FlatPlatformRolesIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Leadership', to: '/app/platform/leadership', icon: FlatPlatformLeadershipIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Clinic Inquiries', to: '/app/platform/inquiries', icon: FlatPlatformInquiriesIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
    ],
  },
  {
    heading: 'Overview',
    items: [{ label: 'Dashboard', to: '/app', icon: FlatDashTrendIcon, anyPermission: [] }],
  },
  {
    heading: 'Front desk',
    items: [
      { label: 'Patients', to: '/app/patients', icon: FcBusinessman, anyPermission: [PERMISSIONS.PATIENT_READ] },
      { label: 'Referring doctors', to: '/app/doctors', icon: FcBusinesswoman, anyPermission: [PERMISSIONS.DOCTOR_READ] },
      { label: 'Appointments', to: '/app/appointments', icon: FcCalendar, anyPermission: [PERMISSIONS.APPOINTMENT_READ] },
      { label: 'Lab orders', to: '/app/orders', icon: FlatLabOrderIcon, anyPermission: [PERMISSIONS.LAB_ORDER_READ] },
      { label: 'Test catalog', to: '/app/tests', icon: FlatCatalogFlaskIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { label: 'Parameter dictionary', to: '/app/parameters', icon: FcTreeStructure, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { label: 'Reflex rules', to: '/app/reflex-rules', icon: FlatReflexBoltIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
    ],
  },
  {
    heading: 'Outpatient (OPD)',
    items: [
      { label: 'OPD Queue & Desk', to: '/app/opd', icon: FlatTokenTicketIcon, anyPermission: [PERMISSIONS.OPD_READ] },
      { label: 'Nursing Triage', to: '/app/opd/triage', icon: FlatTriageVitalsIcon, anyPermission: [PERMISSIONS.OPD_READ] },
      { label: 'Doctor Desk', to: '/app/opd/doctor-desk', icon: FlatDoctorDeskIcon, anyPermission: [PERMISSIONS.OPD_READ] },
      { label: 'Queue TV Display', to: '/app/opd/display', icon: FlatQueueTvIcon, anyPermission: [PERMISSIONS.OPD_READ] },
    ],
  },
  {
    heading: 'Laboratory',
    items: [
      { label: 'Samples', to: '/app/samples', icon: FlatSampleTubeIcon, anyPermission: [PERMISSIONS.SAMPLE_READ] },
      { label: 'Results', to: '/app/results', icon: FlatResultEntryIcon, anyPermission: [PERMISSIONS.RESULT_READ] },
      { label: 'Reports', to: '/app/reports', icon: FlatLabReportIcon, anyPermission: [PERMISSIONS.REPORT_READ] },
      { label: 'Quality control', to: '/app/qc', icon: FlatQcChartIcon, anyPermission: [PERMISSIONS.RESULT_READ] },
    ],
  },
  {
    heading: 'Radiology & Imaging',
    items: [
      { label: 'Worklist Queue', to: '/app/radiology', icon: FcTodoList, anyPermission: [] },
      { label: 'PACS & DICOM Studies', to: '/app/radiology/studies', icon: FcEditImage, anyPermission: [] },
      { label: 'Reporting Workstation', to: '/app/radiology/reporting', icon: FcDocument, anyPermission: [] },
      { label: 'Clinical Templates', to: '/app/radiology/templates', icon: FcTemplate, anyPermission: [] },
      { label: 'Formulary & Machines', to: '/app/radiology/catalog', icon: FcInspection, anyPermission: [] },
    ],
  },
  {
    heading: 'Inpatient (IPD)',
    items: [
      { label: 'Bed Census Matrix', to: '/app/ipd', icon: FcDepartment, anyPermission: [PERMISSIONS.IPD_READ] },
      { label: 'Admitted Roster', to: '/app/ipd/admissions', icon: FcBusinessman, anyPermission: [PERMISSIONS.IPD_READ] },
      { label: 'Discharge Clearances', to: '/app/ipd/discharge', icon: FcDocument, anyPermission: [PERMISSIONS.IPD_READ] },
      { label: 'Wards & Tariffs', to: '/app/ipd/wards', icon: FcInspection, anyPermission: [PERMISSIONS.IPD_READ] },
    ],
  },
  {
    heading: 'Pharmacy',
    items: [
      { label: 'Counter POS', to: '/app/pharmacy/pos', icon: FcShop, anyPermission: [] },
      { label: 'Sales & Invoices', to: '/app/pharmacy/sales', icon: FcFinePrint, anyPermission: [] },
      { label: 'Doctor Rx Queue', to: '/app/pharmacy/prescriptions', icon: FcDocument, anyPermission: [] },
      { label: 'Ward Indents (IPD)', to: '/app/pharmacy/ward-indents', icon: FcDepartment, anyPermission: [] },
      { label: 'Medicines & Formulary', to: '/app/pharmacy/medicines', icon: FcPackage, anyPermission: [] },
      { label: 'Purchases (GRN)', to: '/app/pharmacy/purchases', icon: FcInTransit, anyPermission: [] },
      { label: 'Reorder & PO', to: '/app/pharmacy/reorder', icon: FcTodoList, anyPermission: [] },
      { label: 'Satellite Transfers', to: '/app/pharmacy/transfers', icon: FcShipped, anyPermission: [] },
      { label: 'Wholesalers & Resellers', to: '/app/pharmacy/wholesalers', icon: FcOrganization, anyPermission: [] },
      { label: 'Expiry Tracker', to: '/app/pharmacy/expiry', icon: FcTimeline, anyPermission: [] },
      { label: 'Returns & Credit Notes', to: '/app/pharmacy/returns', icon: FcUndo, anyPermission: [] },
      { label: 'Refill Tracker', to: '/app/pharmacy/refills', icon: FcSms, anyPermission: [] },
      { label: 'Narcotics Register', to: '/app/pharmacy/narcotics', icon: FcLock, anyPermission: [] },
    ],
  },
  {
    heading: 'Finance',
    items: [
      { label: 'Revenue', to: '/app/revenue', icon: FcSalesPerformance, anyPermission: [PERMISSIONS.REPORTING_READ] },
      { label: 'Invoices', to: '/app/invoices', icon: FcFinePrint, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Refunds', to: '/app/refunds', icon: FcUndo, anyPermission: [PERMISSIONS.PAYMENT_READ] },
      { label: 'Sales book', to: '/app/sales-book', icon: FcShop, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Master bill', to: '/app/master-bill', icon: FcDatabase, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Corrections', to: '/app/corrections', icon: FcEditImage, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'IRD / e-Billing', to: '/app/ird', icon: FcDiploma1, anyPermission: [PERMISSIONS.IRD_SUBMISSION_READ] },
      { label: 'Doctor commission', to: '/app/commission', icon: FcCurrencyExchange, anyPermission: [PERMISSIONS.COMMISSION_READ] },
    ],
  },
  {
    heading: 'Communication',
    items: [
      { label: 'Overview', to: '/app/communication', icon: FcComments, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { label: 'Send SMS', to: '/app/communication/send', icon: FcSms, anyPermission: [PERMISSIONS.COMMUNICATION_SEND] },
      { label: 'Bulk SMS campaigns', to: '/app/communication/campaigns', icon: FcAdvertising, anyPermission: [PERMISSIONS.COMMUNICATION_CAMPAIGN_MANAGE] },
      { label: 'SMS templates', to: '/app/communication/templates', icon: FcTemplate, anyPermission: [PERMISSIONS.COMMUNICATION_TEMPLATE_MANAGE] },
      { label: 'Automated notifications', to: '/app/communication/automation', icon: FcAutomatic, anyPermission: [PERMISSIONS.COMMUNICATION_AUTOMATION_MANAGE] },
      { label: 'SMS history', to: '/app/communication/history', icon: FcTimeline, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { label: 'Delivery reports', to: '/app/communication/delivery-reports', icon: FcPieChart, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { label: 'Opted-out numbers', to: '/app/communication/opt-outs', icon: FcEndCall, anyPermission: [PERMISSIONS.COMMUNICATION_SEND] },
      { label: 'SMS configuration', to: '/app/communication/config', icon: FcSettings, anyPermission: [PERMISSIONS.COMMUNICATION_CONFIG_MANAGE] },
    ],
  },
  {
    heading: 'Operations',
    items: [
      // Users/Roles/Departments/Branches/Audit log/Settings/Backups are deliberately NOT also
      // listed here — Control center already links to every one of them (with a description),
      // and every role that can reach any of those pages (only SUPER_ADMIN/LAB_ADMINISTRATOR)
      // also holds SETTINGS_READ, so nothing becomes unreachable. Listing the same destinations
      // twice, in two different shapes, was most of why this section felt bloated.
      { label: 'Control center', to: '/app/admin', icon: FcGrid, anyPermission: [PERMISSIONS.SETTINGS_READ] },
      { label: 'Inventory', to: '/app/inventory', icon: FcPackage, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { label: 'Suppliers', to: '/app/suppliers', icon: FcShipped, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { label: 'Purchase orders', to: '/app/purchase-orders', icon: FcInTransit, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { label: 'Analytics', to: '/app/analytics', icon: FcBarChart, anyPermission: [PERMISSIONS.REPORTING_READ] },
    ],
  },
  {
    heading: 'Support',
    items: [
      { label: 'Help', to: '/app/help', icon: FcFaq, anyPermission: [] },
      { label: 'Support & Inquiries', to: '/app/support', icon: FcComments, anyPermission: [] },
    ],
  },
];
