import type { ComponentType } from 'react';
import { PERMISSIONS } from '@/features/auth/permissions';
import { FlatDashTrendIcon } from '@/features/dashboard/components/DashboardFlatIcons';
import { FlatPosTerminalIcon } from '@/features/billing/BillingFlatIcons';
import {
  FlatDoctorDeskIcon,
  FlatQueueTvIcon,
  FlatTokenTicketIcon,
  FlatTriageVitalsIcon,
} from '@/features/opd/OpdFlatIcons';
import {
  FlatCatalogFlaskIcon,
  FlatDeliverReportIcon,
  FlatLabOrderIcon,
  FlatLabReportIcon,
  FlatQcChartIcon,
  FlatReflexBoltIcon,
  FlatResultEntryIcon,
  FlatSampleTubeIcon,
} from '@/features/pathology/PathologyFlatIcons';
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
  FlatCommAutomationIcon,
  FlatCommCampaignsIcon,
  FlatCommConfigIcon,
  FlatCommOptOutIcon,
  FlatCommOverviewIcon,
  FlatCommSendSmsIcon,
  FlatDentalCatalogIcon,
  FlatDentalDeskIcon,
  FlatDentalImplantIcon,
  FlatDermCatalogIcon,
  FlatDermDeskIcon,
  FlatDermLaserIcon,
  FlatDermPhotoIcon,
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
  FlatPharmExpiryIcon,
  FlatPharmGrnIcon,
  FlatPharmMedicinesIcon,
  FlatPharmPosIcon,
  FlatPharmTransferIcon,
  FlatRadMachinesIcon,
  FlatRadPacsIcon,
  FlatRadReportingIcon,
  FlatRadTemplatesIcon,
  FlatRadWorklistIcon,
  FlatSupportHelpIcon,
  FlatSupportTicketIcon,
} from '@/components/ui/SectionFlatIcons';

export interface NavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  /** Visible when the user has at least one of these permissions. Empty = always visible. */
  anyPermission: string[];
  /** Hidden unless the IPD module is enabled for the clinic (e.g. Pharmacy Ward Indents). */
  requiresIpd?: boolean;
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
      { label: 'System Health', to: '/app/platform/ops', icon: FlatOpsAnalyticsIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE] },
      { label: 'Control center', to: '/app/admin', icon: FlatOpsControlIcon, anyPermission: [PERMISSIONS.PLATFORM_MANAGE, PERMISSIONS.SETTINGS_READ] },
      { label: 'Database Backups', to: '/app/backups', icon: FlatPlatformCatalogIcon, anyPermission: [PERMISSIONS.BACKUP_READ, PERMISSIONS.PLATFORM_MANAGE] },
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
      { label: 'Patients', to: '/app/patients', icon: FlatFrontDeskPatientsIcon, anyPermission: [PERMISSIONS.PATIENT_READ] },
      { label: 'Appointments', to: '/app/appointments', icon: FlatFrontDeskAppointmentsIcon, anyPermission: [PERMISSIONS.APPOINTMENT_READ] },
      { label: 'Doctors & Referring Clients', to: '/app/doctors', icon: FlatFrontDeskDoctorsIcon, anyPermission: [PERMISSIONS.DOCTOR_READ] },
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
    heading: 'Inpatient (IPD)',
    items: [
      { label: 'Bed Census Matrix', to: '/app/ipd', icon: FlatIpdCensusIcon, anyPermission: [PERMISSIONS.IPD_READ] },
      { label: 'Admitted Roster', to: '/app/ipd/admissions', icon: FlatIpdRosterIcon, anyPermission: [PERMISSIONS.IPD_READ] },
      { label: 'Discharge Clearances', to: '/app/ipd/discharge', icon: FlatIpdDischargeIcon, anyPermission: [PERMISSIONS.IPD_READ] },
      { label: 'Wards & Tariffs', to: '/app/ipd/wards', icon: FlatIpdWardsIcon, anyPermission: [PERMISSIONS.IPD_READ] },
    ],
  },
  {
    heading: 'Dermatology',
    items: [
      { label: 'Consultations & EMR', to: '/app/dermatology', icon: FlatDermDeskIcon, anyPermission: [PERMISSIONS.DERMATOLOGY_READ] },
      { label: 'Laser & Procedures', to: '/app/dermatology/procedures', icon: FlatDermLaserIcon, anyPermission: [PERMISSIONS.DERMATOLOGY_READ] },
      { label: 'Before / After Gallery', to: '/app/dermatology/gallery', icon: FlatDermPhotoIcon, anyPermission: [PERMISSIONS.DERMATOLOGY_READ] },
      { label: 'Procedure Catalog', to: '/app/dermatology/catalog', icon: FlatDermCatalogIcon, anyPermission: [PERMISSIONS.DERMATOLOGY_READ] },
    ],
  },
  {
    heading: 'Dental & Oral Surgery',
    items: [
      { label: 'Consultations & Odontogram', to: '/app/dental', icon: FlatDentalDeskIcon, anyPermission: [PERMISSIONS.DENTAL_READ] },
      { label: 'Treatments & Packages', to: '/app/dental/treatments', icon: FlatDentalImplantIcon, anyPermission: [PERMISSIONS.DENTAL_READ] },
      { label: 'Dental Catalog', to: '/app/dental/catalog', icon: FlatDentalCatalogIcon, anyPermission: [PERMISSIONS.DENTAL_READ] },
    ],
  },
  {
    heading: 'Physiotherapy & Rehab',
    items: [
      { label: 'Physio Desk & Queue', to: '/app/physiotherapy', icon: FlatTokenTicketIcon, anyPermission: [PERMISSIONS.PHYSIO_READ] },
      { label: 'Rehab Plans & Attendance', to: '/app/physiotherapy/plans', icon: FlatFrontDeskAppointmentsIcon, anyPermission: [PERMISSIONS.PHYSIO_READ] },
      { label: 'Therapy Sessions', to: '/app/physiotherapy/sessions', icon: FlatDoctorDeskIcon, anyPermission: [PERMISSIONS.PHYSIO_READ] },
      { label: 'P1–P6 Rate Card', to: '/app/physiotherapy/catalog', icon: FlatFinSalesBookIcon, anyPermission: [PERMISSIONS.PHYSIO_READ] },
      { label: 'Therapist Payouts', to: '/app/physiotherapy/payouts', icon: FlatFinCommissionIcon, anyPermission: [PERMISSIONS.PHYSIO_READ] },
    ],
  },
  {
    heading: 'IVF & Fertility',
    items: [
      { label: 'Couples & Cycles', to: '/app/ivf', icon: FlatFrontDeskDoctorsIcon, anyPermission: [PERMISSIONS.IVF_READ] },
      { label: 'Stimulation Chart', to: '/app/ivf/stimulation', icon: FlatFrontDeskAppointmentsIcon, anyPermission: [PERMISSIONS.IVF_READ] },
      { label: 'Embryology Lab', to: '/app/ivf/embryology', icon: FlatCatalogFlaskIcon, anyPermission: [PERMISSIONS.IVF_READ] },
      { label: 'Andrology & Prep', to: '/app/ivf/andrology', icon: FlatSampleTubeIcon, anyPermission: [PERMISSIONS.IVF_READ] },
      { label: 'Cryo Tank (LN₂)', to: '/app/ivf/cryo', icon: FlatOpsInventoryIcon, anyPermission: [PERMISSIONS.IVF_READ] },
      { label: 'Dual Consents', to: '/app/ivf/consents', icon: FlatLabReportIcon, anyPermission: [PERMISSIONS.IVF_READ] },
    ],
  },
  {
    heading: 'Laboratory',
    items: [
      { label: 'Lab orders', to: '/app/orders', icon: FlatLabOrderIcon, anyPermission: [PERMISSIONS.LAB_ORDER_READ] },
      { label: 'Samples', to: '/app/samples', icon: FlatSampleTubeIcon, anyPermission: [PERMISSIONS.SAMPLE_READ] },
      { label: 'Results', to: '/app/results', icon: FlatResultEntryIcon, anyPermission: [PERMISSIONS.RESULT_READ] },
      { label: 'Reports', to: '/app/reports', icon: FlatLabReportIcon, anyPermission: [PERMISSIONS.REPORT_READ] },
      { label: 'Quality control', to: '/app/qc', icon: FlatQcChartIcon, anyPermission: [PERMISSIONS.RESULT_READ] },
      { label: 'Test catalog', to: '/app/tests', icon: FlatCatalogFlaskIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { label: 'Parameter dictionary', to: '/app/parameters', icon: FlatFrontDeskParametersIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { label: 'Reflex rules', to: '/app/reflex-rules', icon: FlatReflexBoltIcon, anyPermission: [PERMISSIONS.TEST_CATALOG_READ] },
      { label: 'Analyzer Bridge (LIS)', to: '/app/pathology/analyzers', icon: FlatReflexBoltIcon, anyPermission: [PERMISSIONS.RESULT_READ] },
      { label: 'Home Collection', to: '/app/pathology/home-collection', icon: FlatFrontDeskAppointmentsIcon, anyPermission: [PERMISSIONS.SAMPLE_READ] },
      { label: 'Outsourcing & B2B', to: '/app/pathology/outsource', icon: FlatPharmTransferIcon, anyPermission: [PERMISSIONS.SAMPLE_READ, PERMISSIONS.LAB_ORDER_READ] },
      { label: 'WhatsApp Reports', to: '/app/pathology/whatsapp', icon: FlatDeliverReportIcon, anyPermission: [PERMISSIONS.REPORT_READ] },
      { label: 'Histopathology', to: '/app/pathology/histopathology', icon: FlatCatalogFlaskIcon, anyPermission: [PERMISSIONS.REPORT_READ] },
      { label: 'IHC (Immunohistochemistry)', to: '/app/pathology/ihc', icon: FlatCatalogFlaskIcon, anyPermission: [PERMISSIONS.REPORT_READ] },
      { label: 'Molecular Pathology', to: '/app/pathology/molecular', icon: FlatLabReportIcon, anyPermission: [PERMISSIONS.REPORT_READ] },
    ],
  },
  {
    heading: 'Radiology & Imaging',
    items: [
      { label: 'Worklist Queue', to: '/app/radiology', icon: FlatRadWorklistIcon, anyPermission: [PERMISSIONS.RADIOLOGY_READ] },
      { label: 'PACS & DICOM Studies', to: '/app/radiology/studies', icon: FlatRadPacsIcon, anyPermission: [PERMISSIONS.RADIOLOGY_READ, PERMISSIONS.RADIOLOGY_ACQUIRE] },
      { label: 'Reporting Workstation', to: '/app/radiology/reporting', icon: FlatRadReportingIcon, anyPermission: [PERMISSIONS.RADIOLOGY_READ, PERMISSIONS.RADIOLOGY_REPORT, PERMISSIONS.RADIOLOGY_VERIFY] },
      { label: 'Clinical Templates', to: '/app/radiology/templates', icon: FlatRadTemplatesIcon, anyPermission: [PERMISSIONS.RADIOLOGY_READ] },
      { label: 'Formulary & Machines', to: '/app/radiology/catalog', icon: FlatRadMachinesIcon, anyPermission: [PERMISSIONS.RADIOLOGY_READ] },
    ],
  },
  {
    heading: 'Pharmacy',
    items: [
      {
        label: 'Dispensing Counter',
        to: '/app/pharmacy/pos',
        icon: FlatPharmPosIcon,
        anyPermission: [PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_MANAGE],
      },
      {
        label: 'Ward Indents (IPD)',
        to: '/app/pharmacy/ward-indents',
        icon: FlatIpdWardsIcon,
        anyPermission: [PERMISSIONS.PHARMACY_WARD_INDENT, PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_MANAGE],
        requiresIpd: true,
      },
      {
        label: 'Store & Purchasing',
        to: '/app/pharmacy/purchases',
        icon: FlatPharmGrnIcon,
        anyPermission: [PERMISSIONS.PHARMACY_PURCHASE, PERMISSIONS.PHARMACY_CATALOG, PERMISSIONS.PHARMACY_MANAGE],
      },
      {
        label: 'Safety & Compliance',
        to: '/app/pharmacy/expiry',
        icon: FlatPharmExpiryIcon,
        anyPermission: [
          PERMISSIONS.PHARMACY_NARCOTICS,
          PERMISSIONS.PHARMACY_CATALOG,
          PERMISSIONS.PHARMACY_PURCHASE,
          PERMISSIONS.PHARMACY_DISPENSE,
          PERMISSIONS.PHARMACY_MANAGE,
        ],
      },
    ],
  },
  {
    heading: 'Finance',
    items: [
      { label: 'Billing Counter', to: '/app/billing-counter', icon: FlatPosTerminalIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Revenue', to: '/app/revenue', icon: FlatFinRevenueIcon, anyPermission: [PERMISSIONS.REPORTING_READ] },
      { label: 'Invoices', to: '/app/invoices', icon: FlatFinInvoicesIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Refunds', to: '/app/refunds', icon: FlatFinRefundsIcon, anyPermission: [PERMISSIONS.PAYMENT_READ] },
      { label: 'Sales book', to: '/app/sales-book', icon: FlatFinSalesBookIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Master bill', to: '/app/master-bill', icon: FlatFinMasterBillIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'Corrections', to: '/app/corrections', icon: FlatFinCorrectionsIcon, anyPermission: [PERMISSIONS.INVOICE_READ] },
      { label: 'IRD / e-Billing', to: '/app/ird', icon: FlatFinIrdIcon, anyPermission: [PERMISSIONS.IRD_SUBMISSION_READ] },
      { label: 'SSF & HIB Claims', to: '/app/insurance-claims', icon: FlatFinMasterBillIcon, anyPermission: [PERMISSIONS.INVOICE_READ, PERMISSIONS.REPORTING_READ, PERMISSIONS.ACCOUNTING_READ] },
      { label: 'Doctor commission', to: '/app/commission', icon: FlatFinCommissionIcon, anyPermission: [PERMISSIONS.COMMISSION_READ] },
      { label: 'Accounting & Ledger', to: '/app/accounting', icon: FlatFinSalesBookIcon, anyPermission: [PERMISSIONS.ACCOUNTING_READ] },
      { label: 'Expenses & Payables', to: '/app/accounting/expenses', icon: FlatFinRefundsIcon, anyPermission: [PERMISSIONS.ACCOUNTING_READ] },
      { label: 'Financial Statements', to: '/app/accounting/reports', icon: FlatFinRevenueIcon, anyPermission: [PERMISSIONS.ACCOUNTING_READ] },
    ],
  },
  {
    heading: 'HR & Payroll',
    items: [
      { label: 'Staff Directory', to: '/app/hr', icon: FlatFrontDeskDoctorsIcon, anyPermission: [PERMISSIONS.HR_READ] },
      { label: 'Attendance & Leaves', to: '/app/hr/attendance', icon: FlatFrontDeskAppointmentsIcon, anyPermission: [PERMISSIONS.HR_READ] },
      { label: 'Payroll & Payslips', to: '/app/hr/payroll', icon: FlatFinCommissionIcon, anyPermission: [PERMISSIONS.HR_READ, PERMISSIONS.HR_PAYROLL_MANAGE] },
    ],
  },
  {
    heading: 'Communication',
    items: [
      { label: 'Overview', to: '/app/communication', icon: FlatCommOverviewIcon, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { label: 'Send SMS', to: '/app/communication/send', icon: FlatCommSendSmsIcon, anyPermission: [PERMISSIONS.COMMUNICATION_SEND] },
      { label: 'Bulk SMS campaigns', to: '/app/communication/campaigns', icon: FlatCommCampaignsIcon, anyPermission: [PERMISSIONS.COMMUNICATION_CAMPAIGN_MANAGE] },
      { label: 'SMS templates', to: '/app/communication/templates', icon: FlatRadTemplatesIcon, anyPermission: [PERMISSIONS.COMMUNICATION_TEMPLATE_MANAGE] },
      { label: 'Automated notifications', to: '/app/communication/automation', icon: FlatCommAutomationIcon, anyPermission: [PERMISSIONS.COMMUNICATION_AUTOMATION_MANAGE] },
      { label: 'SMS history', to: '/app/communication/history', icon: FlatFinInvoicesIcon, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { label: 'Delivery reports', to: '/app/communication/delivery-reports', icon: FlatOpsAnalyticsIcon, anyPermission: [PERMISSIONS.COMMUNICATION_READ] },
      { label: 'Opted-out numbers', to: '/app/communication/opt-outs', icon: FlatCommOptOutIcon, anyPermission: [PERMISSIONS.COMMUNICATION_SEND] },
      { label: 'SMS configuration', to: '/app/communication/config', icon: FlatCommConfigIcon, anyPermission: [PERMISSIONS.COMMUNICATION_CONFIG_MANAGE] },
    ],
  },
  {
    heading: 'Operations',
    items: [
      { label: 'Control center', to: '/app/admin', icon: FlatOpsControlIcon, anyPermission: [PERMISSIONS.SETTINGS_READ] },
      { label: 'Inventory', to: '/app/inventory', icon: FlatOpsInventoryIcon, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { label: 'Suppliers', to: '/app/suppliers', icon: FlatPharmMedicinesIcon, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { label: 'Purchase orders', to: '/app/purchase-orders', icon: FlatPharmGrnIcon, anyPermission: [PERMISSIONS.INVENTORY_READ] },
      { label: 'Analytics', to: '/app/analytics', icon: FlatOpsAnalyticsIcon, anyPermission: [PERMISSIONS.REPORTING_READ] },
      {
        label: 'HMIS 9.4 Report',
        to: '/app/hmis-report',
        icon: FlatLabReportIcon,
        anyPermission: [
          PERMISSIONS.REPORT_READ,
          PERMISSIONS.OPD_READ,
          PERMISSIONS.IPD_READ,
          PERMISSIONS.PHYSIO_READ,
          PERMISSIONS.DENTAL_READ,
          PERMISSIONS.DERMATOLOGY_READ,
          PERMISSIONS.REPORTING_READ,
        ],
      },
    ],
  },
  {
    heading: 'Support',
    items: [
      { label: 'Help', to: '/app/help', icon: FlatSupportHelpIcon, anyPermission: [] },
      { label: 'Support & Inquiries', to: '/app/support', icon: FlatSupportTicketIcon, anyPermission: [PERMISSIONS.INQUIRY_READ] },
    ],
  },
];
